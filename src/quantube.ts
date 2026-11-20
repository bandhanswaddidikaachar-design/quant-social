import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';

export class QuanTubeError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'QuanTubeError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type LgplVideoCodecFamily = 'avc1' | 'vp09' | 'av01';
export type AudioCodec = 'mp4a.40.2' | 'opus';

export interface VideoRendition {
  name: '1080p' | '720p' | '480p' | 'audio-only';
  bandwidth: number;
  averageBandwidth: number;
  resolution: string | null;
  frameRate: number | null;
  codecs: string;
  playlistUri: string;
  audioOnly: boolean;
}

export interface QuantTubeVideo {
  videoId: string;
  creatorId: string;
  creatorDid: string | null;
  title: string;
  description: string;
  durationSeconds: number;
  codecFamily: LgplVideoCodecFamily;
  audioCodec: AudioCodec;
  lgplCompliant: true;
  musicDockEnabled: boolean;
  category: string;
  tags: string[];
  thumbnailUrl: string;
  masterPlaylistPath: string;
  renditions: VideoRendition[];
  status: 'ready' | 'processing';
  createdAt: string;
}

export interface RegisterVideoInput {
  creatorId: string;
  creatorDid?: string | null;
  title: string;
  description?: string;
  durationSeconds: number;
  codecFamily?: string;
  audioCodec?: AudioCodec;
  frameRate?: number;
  musicDockEnabled?: boolean;
  category?: string;
  tags?: string[];
  thumbnailUrl?: string;
}

export interface LiveStreamProvisionInput {
  creatorId: string;
  creatorDid?: string | null;
  title: string;
  category?: string;
  codecFamily?: string;
  lowLatency?: boolean;
  ingestEngine?: 'mediamtx' | 'srs';
}

export interface LiveStreamChannel {
  streamId: string;
  channelSlug: string;
  creatorId: string;
  creatorDid: string | null;
  title: string;
  category: string;
  status: 'provisioned' | 'live' | 'ended';
  ingestEngine: 'mediamtx' | 'srs';
  codecFamily: LgplVideoCodecFamily;
  streamKey: string;
  streamKeyHash: string;
  rtmpIngestUrl: string;
  srtIngestUrl: string;
  whipIngestUrl: string;
  hlsPlaybackUrl: string;
  whepPlaybackUrl: string;
  livepeerTranscodeProfile: 'lgpl-abr-1080p-ladder';
  viewerCount: number;
  totalTipsMinor: number;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
}

export interface SendLiveTipGiftInput {
  streamId: string;
  senderUserId: string;
  amountMinorUnits: number;
  currency?: string;
  giftType: string;
  message?: string;
  idempotencyKey: string;
}

export interface QuantPayCreditLeg {
  account: string;
  role: 'creator_payout' | 'platform_treasury';
  amountMinorUnits: number;
}

export interface QuantPayTipEnvelope {
  envelopeId: string;
  protocol: 'quantpay.transfer.v1';
  cloudEventType: 'quant.social.tube.tip_gift';
  idempotencyKey: string;
  streamId: string;
  senderUserId: string;
  creatorId: string;
  giftType: string;
  message: string;
  currency: string;
  grossAmountMinorUnits: number;
  creatorPayoutMinorUnits: number;
  platformFeeMinorUnits: number;
  creatorShareBps: number;
  debitAccount: string;
  creditLegs: [QuantPayCreditLeg, QuantPayCreditLeg];
  signature: string;
  createdAt: string;
}

export interface SendLiveTipGiftResult {
  envelope: QuantPayTipEnvelope;
  idempotentReplay: boolean;
}

const BANNED_GPL_CODEC_PATTERNS = ['x264', 'x265', 'libx264', 'libx265', 'gpl', 'fdk-aac'];

const LGPL_CODEC_PROFILES: Record<
  LgplVideoCodecFamily,
  { p1080: string; p720: string; p480: string }
> = {
  avc1: {
    p1080: 'avc1.640028',
    p720: 'avc1.64001f',
    p480: 'avc1.4d401e',
  },
  vp09: {
    p1080: 'vp09.00.41.08',
    p720: 'vp09.00.31.08',
    p480: 'vp09.00.21.08',
  },
  av01: {
    p1080: 'av01.0.08M.08',
    p720: 'av01.0.05M.08',
    p480: 'av01.0.04M.08',
  },
};

function validateLgplCodecFamily(raw?: string): LgplVideoCodecFamily {
  const normalized = (raw?.trim().toLowerCase() || 'avc1');
  for (const banned of BANNED_GPL_CODEC_PATTERNS) {
    if (normalized.includes(banned)) {
      throw new QuanTubeError(
        'BANNED_CODEC_LICENSE',
        `Codec "${raw}" violates QuantOS LGPL-only codec firewall. Allowed families: avc1, vp09, av01.`,
        400,
      );
    }
  }
  if (normalized === 'avc1' || normalized === 'vp09' || normalized === 'av01') {
    return normalized;
  }
  throw new QuanTubeError(
    'UNSUPPORTED_CODEC',
    `Unsupported video codec family "${raw}". Allowed LGPL families: avc1, vp09, av01.`,
    400,
  );
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/**
 * QuanTube Engine modeled on MediaMTX, SRS, Owncast, Livepeer (MIT) & HLS.js (Apache-2.0).
 * Enforces LGPL-only codec ladders (`avc1`/`vp09`/`av01`), generates RFC 8216 HLS `.m3u8`
 * master playlists (including background Music Dock audio-only variants), provisions secure
 * per-creator RTMP/SRT live ingest channels, and emits signed idempotent `QuantPay` tip envelopes.
 */
export class QuanTubeEngine {
  private readonly now: () => number;
  private readonly ingestHost: string;
  private readonly cdnOrigin: string;
  private readonly tipSigningSecret: string;
  private readonly creatorShareBps: number;

  private readonly videos = new Map<string, QuantTubeVideo>();
  private readonly liveStreams = new Map<string, LiveStreamChannel>();
  private readonly tipEnvelopesByIdempotencyKey = new Map<string, QuantPayTipEnvelope>();
  private readonly tipEnvelopes: QuantPayTipEnvelope[] = [];

  constructor(
    options: {
      now?: () => number;
      ingestHost?: string;
      cdnOrigin?: string;
      tipSigningSecret?: string;
      creatorShareBps?: number;
    } = {},
  ) {
    this.now = options.now ?? (() => Date.now());
    this.ingestHost = options.ingestHost ?? 'ingest.tube.quantrinity.in';
    this.cdnOrigin = (options.cdnOrigin ?? 'https://cdn.tube.quantrinity.in').replace(/\/+$/, '');
    this.tipSigningSecret = options.tipSigningSecret ?? 'quantube-quantpay-tip-signing-key-v3';
    this.creatorShareBps = options.creatorShareBps ?? 7000; // 70% creator / 30% platform
  }

  registerVideo(input: RegisterVideoInput): QuantTubeVideo {
    const creatorId = input.creatorId?.trim();
    if (!creatorId) {
      throw new QuanTubeError('INVALID_CREATOR_ID', 'creatorId is required', 400);
    }
    const title = input.title?.trim();
    if (!title) {
      throw new QuanTubeError('INVALID_TITLE', 'Video title is required', 400);
    }
    if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0) {
      throw new QuanTubeError('INVALID_DURATION', 'durationSeconds must be a positive number', 400);
    }

    const codecFamily = validateLgplCodecFamily(input.codecFamily);
    const audioCodec: AudioCodec = input.audioCodec ?? (codecFamily === 'vp09' ? 'opus' : 'mp4a.40.2');
    const frameRate = input.frameRate && input.frameRate > 0 ? Math.min(input.frameRate, 120) : 30;
    const videoId = `vid_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const profiles = LGPL_CODEC_PROFILES[codecFamily];
    const musicDockEnabled = input.musicDockEnabled ?? true;

    const renditions: VideoRendition[] = [
      {
        name: '1080p',
        bandwidth: 5_200_000,
        averageBandwidth: 4_800_000,
        resolution: '1920x1080',
        frameRate,
        codecs: `${profiles.p1080},${audioCodec}`,
        playlistUri: `/v1/tube/videos/${videoId}/renditions/1080p/index.m3u8`,
        audioOnly: false,
      },
      {
        name: '720p',
        bandwidth: 2_950_000,
        averageBandwidth: 2_650_000,
        resolution: '1280x720',
        frameRate,
        codecs: `${profiles.p720},${audioCodec}`,
        playlistUri: `/v1/tube/videos/${videoId}/renditions/720p/index.m3u8`,
        audioOnly: false,
      },
      {
        name: '480p',
        bandwidth: 1_450_000,
        averageBandwidth: 1_250_000,
        resolution: '854x480',
        frameRate,
        codecs: `${profiles.p480},${audioCodec}`,
        playlistUri: `/v1/tube/videos/${videoId}/renditions/480p/index.m3u8`,
        audioOnly: false,
      },
      {
        name: 'audio-only',
        bandwidth: 128_000,
        averageBandwidth: 128_000,
        resolution: null,
        frameRate: null,
        codecs: audioCodec,
        playlistUri: `/v1/tube/videos/${videoId}/renditions/audio-only/index.m3u8`,
        audioOnly: true,
      },
    ];

    const video: QuantTubeVideo = {
      videoId,
      creatorId,
      creatorDid: input.creatorDid?.trim() || null,
      title,
      description: input.description?.trim() ?? '',
      durationSeconds: Math.round(input.durationSeconds),
      codecFamily,
      audioCodec,
      lgplCompliant: true,
      musicDockEnabled,
      category: input.category?.trim() || 'general',
      tags: (input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
      thumbnailUrl: input.thumbnailUrl?.trim() || `${this.cdnOrigin}/vod/${videoId}/thumb.jpg`,
      masterPlaylistPath: `/v1/tube/videos/${videoId}/master.m3u8`,
      renditions,
      status: 'ready',
      createdAt: new Date(this.now()).toISOString(),
    };

    this.videos.set(videoId, video);
    return this.cloneVideo(video);
  }

  getVideo(videoId: string): QuantTubeVideo {
    const video = this.videos.get(videoId);
    if (!video) {
      throw new QuanTubeError('VIDEO_NOT_FOUND', `Video "${videoId}" not found`, 404);
    }
    return this.cloneVideo(video);
  }

  listVideos(creatorId?: string): QuantTubeVideo[] {
    return [...this.videos.values()]
      .filter((v) => (!creatorId ? true : v.creatorId === creatorId))
      .map((v) => this.cloneVideo(v));
  }

  /**
   * Generates a standards-compliant RFC 8216 HLS Master Playlist (`.m3u8`)
   * with 1080p, 720p, 480p video variants + Background Music Dock `audio-only` variant,
   * using strictly LGPL-compliant codecs (`avc1`, `vp09`, `av01`).
   */
  generateMasterPlaylist(videoId: string, options: { baseUrl?: string } = {}): string {
    const video = this.videos.get(videoId);
    if (!video) {
      throw new QuanTubeError('VIDEO_NOT_FOUND', `Video "${videoId}" not found`, 404);
    }

    const prefix = options.baseUrl ? options.baseUrl.replace(/\/+$/, '') : '';
    const audioRendition = video.renditions.find((r) => r.audioOnly)!;
    const videoRenditions = video.renditions.filter((r) => !r.audioOnly);

    const lines: string[] = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      '#EXT-X-INDEPENDENT-SEGMENTS',
      `# QuantTube ABR Ladder (${video.videoId}) — LGPL Codec Family: ${video.codecFamily}`,
      `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="music-dock",NAME="Background Music Dock",LANGUAGE="und",DEFAULT=YES,AUTOSELECT=YES,URI="${prefix}${audioRendition.playlistUri}"`,
    ];

    for (const r of videoRenditions) {
      lines.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${r.bandwidth},AVERAGE-BANDWIDTH=${r.averageBandwidth},RESOLUTION=${r.resolution},FRAME-RATE=${r.frameRate?.toFixed(3) ?? '30.000'},CODECS="${r.codecs}",AUDIO="music-dock"`,
      );
      lines.push(`${prefix}${r.playlistUri}`);
    }

    // Dedicated standalone audio-only stream for Background Music Dock / low-bandwidth players
    if (video.musicDockEnabled) {
      lines.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${audioRendition.bandwidth},AVERAGE-BANDWIDTH=${audioRendition.averageBandwidth},CODECS="${audioRendition.codecs}"`,
      );
      lines.push(`${prefix}${audioRendition.playlistUri}`);
    }

    return `${lines.join('\n')}\n`;
  }

  generateVariantPlaylist(videoId: string, renditionName: VideoRendition['name']): string {
    const video = this.videos.get(videoId);
    if (!video) {
      throw new QuanTubeError('VIDEO_NOT_FOUND', `Video "${videoId}" not found`, 404);
    }
    const rendition = video.renditions.find((r) => r.name === renditionName);
    if (!rendition) {
      throw new QuanTubeError('RENDITION_NOT_FOUND', `Rendition "${renditionName}" not found`, 404);
    }

    const segmentDuration = 6;
    const segmentCount = Math.max(1, Math.ceil(video.durationSeconds / segmentDuration));
    const lines: string[] = [
      '#EXTM3U',
      '#EXT-X-VERSION:7',
      `#EXT-X-TARGETDURATION:${segmentDuration}`,
      '#EXT-X-MEDIA-SEQUENCE:0',
      '#EXT-X-PLAYLIST-TYPE:VOD',
    ];

    let remaining = video.durationSeconds;
    for (let i = 0; i < segmentCount; i++) {
      const segLen = Math.min(segmentDuration, remaining);
      remaining = Math.max(0, remaining - segLen);
      lines.push(`#EXTINF:${segLen.toFixed(3)},`);
      lines.push(`${this.cdnOrigin}/vod/${video.videoId}/${rendition.name}/seg_${String(i).padStart(4, '0')}.m4s`);
    }
    lines.push('#EXT-X-ENDLIST');
    return `${lines.join('\n')}\n`;
  }

  provisionLiveStream(input: LiveStreamProvisionInput): LiveStreamChannel {
    const creatorId = input.creatorId?.trim();
    if (!creatorId) {
      throw new QuanTubeError('INVALID_CREATOR_ID', 'creatorId is required', 400);
    }
    const title = input.title?.trim();
    if (!title) {
      throw new QuanTubeError('INVALID_TITLE', 'Live stream title is required', 400);
    }

    const codecFamily = validateLgplCodecFamily(input.codecFamily);
    const ingestEngine = input.ingestEngine ?? 'mediamtx';
    const streamId = `live_${randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const safeCreatorSlug = creatorId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'creator';
    const channelSlug = `${safeCreatorSlug}-${streamId.slice(-6)}`;
    const streamKey = `qt_live_${randomBytes(24).toString('hex')}`;
    const streamKeyHash = sha256Hex(streamKey);

    const channel: LiveStreamChannel = {
      streamId,
      channelSlug,
      creatorId,
      creatorDid: input.creatorDid?.trim() || null,
      title,
      category: input.category?.trim() || 'live',
      status: 'provisioned',
      ingestEngine,
      codecFamily,
      streamKey,
      streamKeyHash,
      rtmpIngestUrl: `rtmp://${this.ingestHost}:1935/live/${channelSlug}?key=${streamKey}`,
      srtIngestUrl: `srt://${this.ingestHost}:8890?streamid=publish:live/${channelSlug}:${streamKey}&latency=${input.lowLatency ? 120000 : 250000}`,
      whipIngestUrl: `https://${this.ingestHost}/live/${channelSlug}/whip`,
      hlsPlaybackUrl: `${this.cdnOrigin}/live/${channelSlug}/master.m3u8`,
      whepPlaybackUrl: `https://${this.ingestHost}/live/${channelSlug}/whep`,
      livepeerTranscodeProfile: 'lgpl-abr-1080p-ladder',
      viewerCount: 0,
      totalTipsMinor: 0,
      createdAt: new Date(this.now()).toISOString(),
      startedAt: null,
      endedAt: null,
    };

    this.liveStreams.set(streamId, channel);
    return { ...channel };
  }

  verifyStreamKey(streamId: string, providedKey: string): boolean {
    const channel = this.liveStreams.get(streamId);
    if (!channel || !providedKey) return false;
    const expectedHash = Buffer.from(channel.streamKeyHash, 'hex');
    const actualHash = Buffer.from(sha256Hex(providedKey), 'hex');
    if (expectedHash.length !== actualHash.length) return false;
    return timingSafeEqual(expectedHash, actualHash);
  }

  startLiveStream(streamId: string, streamKey: string): LiveStreamChannel {
    const channel = this.liveStreams.get(streamId);
    if (!channel) {
      throw new QuanTubeError('STREAM_NOT_FOUND', `Live stream "${streamId}" not found`, 404);
    }
    if (!this.verifyStreamKey(streamId, streamKey)) {
      throw new QuanTubeError('INVALID_STREAM_KEY', 'Ingest stream key authentication failed', 403);
    }
    channel.status = 'live';
    channel.startedAt = new Date(this.now()).toISOString();
    return { ...channel };
  }

  endLiveStream(streamId: string): LiveStreamChannel {
    const channel = this.liveStreams.get(streamId);
    if (!channel) {
      throw new QuanTubeError('STREAM_NOT_FOUND', `Live stream "${streamId}" not found`, 404);
    }
    channel.status = 'ended';
    channel.endedAt = new Date(this.now()).toISOString();
    return { ...channel };
  }

  getLiveStream(streamId: string): LiveStreamChannel {
    const channel = this.liveStreams.get(streamId);
    if (!channel) {
      throw new QuanTubeError('STREAM_NOT_FOUND', `Live stream "${streamId}" not found`, 404);
    }
    return { ...channel };
  }

  /**
   * Processes a Live Tip Gift and returns a signed, idempotent `QuantPay` credit
   * transfer envelope with exact integer split accounting.
   */
  sendLiveTipGift(input: SendLiveTipGiftInput): SendLiveTipGiftResult {
    const stream = this.liveStreams.get(input.streamId);
    if (!stream) {
      throw new QuanTubeError('STREAM_NOT_FOUND', `Live stream "${input.streamId}" not found`, 404);
    }
    const senderUserId = input.senderUserId?.trim();
    if (!senderUserId) {
      throw new QuanTubeError('INVALID_SENDER', 'senderUserId is required', 400);
    }
    if (senderUserId === stream.creatorId) {
      throw new QuanTubeError('SELF_TIP_FORBIDDEN', 'Creators cannot tip their own live stream', 400);
    }
    if (!Number.isSafeInteger(input.amountMinorUnits) || input.amountMinorUnits <= 0) {
      throw new QuanTubeError(
        'INVALID_TIP_AMOUNT',
        'amountMinorUnits must be a positive safe integer',
        400,
      );
    }
    const idempotencyKey = input.idempotencyKey?.trim();
    if (!idempotencyKey) {
      throw new QuanTubeError('MISSING_IDEMPOTENCY_KEY', 'idempotencyKey is required for QuantPay transfers', 400);
    }
    const currency = (input.currency?.trim() || 'INR').toUpperCase();
    const giftType = input.giftType?.trim();
    if (!giftType) {
      throw new QuanTubeError('INVALID_GIFT_TYPE', 'giftType is required', 400);
    }

    const existing = this.tipEnvelopesByIdempotencyKey.get(idempotencyKey);
    if (existing) {
      if (
        existing.streamId !== stream.streamId ||
        existing.senderUserId !== senderUserId ||
        existing.grossAmountMinorUnits !== input.amountMinorUnits ||
        existing.currency !== currency ||
        existing.giftType !== giftType
      ) {
        throw new QuanTubeError(
          'IDEMPOTENCY_CONFLICT',
          `idempotencyKey "${idempotencyKey}" already used with a different tip payload`,
          409,
        );
      }
      return {
        envelope: {
          ...existing,
          creditLegs: [{ ...existing.creditLegs[0] }, { ...existing.creditLegs[1] }],
        },
        idempotentReplay: true,
      };
    }

    const creatorPayoutMinorUnits = Math.floor((input.amountMinorUnits * this.creatorShareBps) / 10_000);
    const platformFeeMinorUnits = input.amountMinorUnits - creatorPayoutMinorUnits;
    const envelopeId = `qpay_tip_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const createdAt = new Date(this.now()).toISOString();

    const debitAccount = `user:${senderUserId}:wallet:${currency}`;
    const creditLegs: [QuantPayCreditLeg, QuantPayCreditLeg] = [
      {
        account: `creator:${stream.creatorId}:earnings:${currency}`,
        role: 'creator_payout',
        amountMinorUnits: creatorPayoutMinorUnits,
      },
      {
        account: `treasury:quantube:gifts:${currency}`,
        role: 'platform_treasury',
        amountMinorUnits: platformFeeMinorUnits,
      },
    ];

    const signingInput = [
      envelopeId,
      idempotencyKey,
      stream.streamId,
      senderUserId,
      stream.creatorId,
      currency,
      String(input.amountMinorUnits),
      String(creatorPayoutMinorUnits),
      String(platformFeeMinorUnits),
      createdAt,
    ].join('|');

    const signature = createHmac('sha256', this.tipSigningSecret).update(signingInput, 'utf8').digest('hex');

    const envelope: QuantPayTipEnvelope = {
      envelopeId,
      protocol: 'quantpay.transfer.v1',
      cloudEventType: 'quant.social.tube.tip_gift',
      idempotencyKey,
      streamId: stream.streamId,
      senderUserId,
      creatorId: stream.creatorId,
      giftType,
      message: input.message?.trim() ?? '',
      currency,
      grossAmountMinorUnits: input.amountMinorUnits,
      creatorPayoutMinorUnits,
      platformFeeMinorUnits,
      creatorShareBps: this.creatorShareBps,
      debitAccount,
      creditLegs,
      signature,
      createdAt,
    };

    this.tipEnvelopesByIdempotencyKey.set(idempotencyKey, envelope);
    this.tipEnvelopes.push(envelope);
    stream.totalTipsMinor += input.amountMinorUnits;

    return {
      envelope: {
        ...envelope,
        creditLegs: [{ ...creditLegs[0] }, { ...creditLegs[1] }],
      },
      idempotentReplay: false,
    };
  }

  getTipEnvelopes(streamId?: string): QuantPayTipEnvelope[] {
    return this.tipEnvelopes
      .filter((e) => (!streamId ? true : e.streamId === streamId))
      .map((e) => ({
        ...e,
        creditLegs: [{ ...e.creditLegs[0] }, { ...e.creditLegs[1] }],
      }));
  }

  getStats(): { videos: number; liveStreams: number; activeLiveStreams: number; tipTransfers: number } {
    let activeLiveStreams = 0;
    for (const s of this.liveStreams.values()) {
      if (s.status === 'live') activeLiveStreams++;
    }
    return {
      videos: this.videos.size,
      liveStreams: this.liveStreams.size,
      activeLiveStreams,
      tipTransfers: this.tipEnvelopes.length,
    };
  }

  private cloneVideo(video: QuantTubeVideo): QuantTubeVideo {
    return {
      ...video,
      tags: [...video.tags],
      renditions: video.renditions.map((r) => ({ ...r })),
    };
  }
}
