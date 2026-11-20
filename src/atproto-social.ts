import {
  createHash,
  generateKeyPairSync,
  randomUUID,
  sign as cryptoSign,
  verify as cryptoVerify,
  type KeyObject,
} from 'node:crypto';

export class QuantSocialGraphError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'QuantSocialGraphError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type SocialAppSource = 'quantwave' | 'quantgram';

export type AtProtoCollection =
  | 'app.quant.actor.profile'
  | 'app.quant.graph.follow'
  | 'app.quant.graph.unfollow'
  | 'app.quant.wave.post'
  | 'app.quant.wave.community'
  | 'app.quant.gram.reel'
  | 'app.quant.gram.story'
  | 'app.quant.feed.like'
  | 'app.quant.feed.unlike';

export interface AtProtoAccount {
  did: string;
  handle: string;
  displayHandle: string;
  quantUserId: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  publicKeyPem: string;
  headCid: string;
  createdAt: string;
}

export interface CreateAccountInput {
  quantUserId: string;
  handle: string;
  displayName?: string;
  bio?: string;
  avatarUrl?: string | null;
}

export interface FollowRecord {
  uri: string;
  cid: string;
  followerDid: string;
  subjectDid: string;
  createdAt: string;
}

export interface FollowInput {
  follower: string;
  subject: string;
}

export interface WaveCommunity {
  communityId: string;
  slug: string;
  name: string;
  description: string;
  creatorDid: string;
  tags: string[];
  memberDids: string[];
  createdAt: string;
}

export interface CreateCommunityInput {
  creator: string;
  name: string;
  slug?: string;
  description?: string;
  tags?: string[];
}

export interface LiveKitAudioSpaceInput {
  title: string;
  speakerDids?: string[];
  livekitUrl?: string;
}

export interface LiveKitAudioSpace {
  spaceId: string;
  title: string;
  livekitRoomName: string;
  livekitUrl: string;
  hostDid: string;
  speakerDids: string[];
  listenerCount: number;
  status: 'live' | 'ended';
  startedAt: string;
}

export interface WavePostRecord {
  $type: 'app.quant.wave.post';
  uri: string;
  cid: string;
  rkey: string;
  authorDid: string;
  text: string;
  replyToUri: string | null;
  rootUri: string | null;
  quoteUri: string | null;
  communityId: string | null;
  audioSpace: LiveKitAudioSpace | null;
  mediaUrls: string[];
  tags: string[];
  createdAt: string;
}

export interface PublishWavePostInput {
  author: string;
  text: string;
  replyToUri?: string | null;
  quoteUri?: string | null;
  communityId?: string | null;
  audioSpace?: LiveKitAudioSpaceInput | null;
  mediaUrls?: string[];
  tags?: string[];
}

export interface QuantCooksFilterMetadata {
  filterId: string;
  engine: 'quantcooks-wasm';
  presetName: string;
  lutHash: string;
  intensity: number;
  shaderParams?: Record<string, number | string | boolean>;
}

export interface GramCarouselItem {
  mediaUrl: string;
  mimeType: string;
  altText?: string;
  aspectRatio?: '9:16' | '4:5' | '1:1' | '16:9';
}

export interface GramReelRecord {
  $type: 'app.quant.gram.reel';
  uri: string;
  cid: string;
  rkey: string;
  authorDid: string;
  mediaUrl: string;
  aspectRatio: '9:16' | '4:5' | '1:1';
  durationSeconds: number;
  caption: string;
  carouselItems: GramCarouselItem[];
  quantCooksFilter: QuantCooksFilterMetadata | null;
  audioTrackId: string | null;
  tags: string[];
  createdAt: string;
}

export interface PublishGramReelInput {
  author: string;
  mediaUrl: string;
  caption?: string;
  aspectRatio?: '9:16' | '4:5' | '1:1';
  durationSeconds?: number;
  carouselItems?: GramCarouselItem[];
  quantCooksFilter?: QuantCooksFilterMetadata | null;
  audioTrackId?: string | null;
  tags?: string[];
}

export interface GramStoryRecord {
  $type: 'app.quant.gram.story';
  uri: string;
  cid: string;
  rkey: string;
  authorDid: string;
  mediaUrl: string;
  aspectRatio: '9:16';
  caption: string;
  quantCooksFilter: QuantCooksFilterMetadata | null;
  tags: string[];
  createdAt: string;
  expiresAt: string;
}

export interface PublishGramStoryInput {
  author: string;
  mediaUrl: string;
  caption?: string;
  quantCooksFilter?: QuantCooksFilterMetadata | null;
  ttlHours?: number;
  tags?: string[];
}

export interface SignedAtProtoRecord {
  seq: number;
  uri: string;
  did: string;
  collection: AtProtoCollection;
  rkey: string;
  cid: string;
  prevCid: string | null;
  record: Record<string, unknown>;
  signature: string;
  createdAt: string;
}

export interface FirehoseEvent {
  seq: number;
  eventId: string;
  cloudEventType: string;
  did: string;
  collection: AtProtoCollection | 'app.quant.signal.interest';
  uri: string;
  cid: string | null;
  signature: string | null;
  payload: Record<string, unknown>;
  occurredAt: string;
}

export interface UserInterestSignal {
  eventId: string;
  cloudEventType: 'quant.social.interest.signal';
  quantUserId: string;
  did: string;
  targetUri: string;
  sourceApp: SocialAppSource;
  action: 'like' | 'unlike';
  weight: 1 | -1;
  tags: string[];
  occurredAt: string;
}

export interface ToggleLikeInput {
  actor: string;
  targetUri: string;
  eventId?: string;
}

export interface RecordLikeActionInput {
  actor: string;
  targetUri: string;
  action: 'like' | 'unlike';
  eventId?: string;
}

export interface EngagementResult {
  targetUri: string;
  actorDid: string;
  liked: boolean;
  likeCount: number;
  changed: boolean;
  idempotentReplay: boolean;
  signal: UserInterestSignal | null;
}

export interface HydratedAuthorSummary {
  did: string;
  handle: string;
  displayHandle: string;
  quantUserId: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface WaveFeedItem {
  post: WavePostRecord;
  author: HydratedAuthorSummary;
  likeCount: number;
  likedByViewer: boolean;
  replyCount: number;
  quoteCount: number;
  seq: number;
}

export interface WaveFeedResponse {
  viewerDid: string;
  followedDids: string[];
  items: WaveFeedItem[];
  total: number;
}

export interface GramReelFeedItem {
  reel: GramReelRecord;
  author: HydratedAuthorSummary;
  likeCount: number;
  likedByViewer: boolean;
  seq: number;
}

export interface GramStoryFeedItem {
  story: GramStoryRecord;
  author: HydratedAuthorSummary;
  seq: number;
}

export interface GramFeedResponse {
  viewerDid: string;
  followedDids: string[];
  reels: GramReelFeedItem[];
  stories: GramStoryFeedItem[];
  totalReels: number;
  totalActiveStories: number;
}

export interface UserInterestProfile {
  quantUserId: string;
  did: string;
  tagWeights: Record<string, number>;
  signalCount: number;
  netEngagementScore: number;
}

const HANDLE_DOMAIN = 'quantrinity.in';
const BASE32_ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
const DEFAULT_LIVEKIT_URL = 'wss://livekit.social.quantrinity.in';

function encodeBase32Lower(bytes: Buffer, length: number): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && output.length < length) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    if (output.length >= length) break;
  }
  while (output.length < length) {
    output += 'a';
  }
  return output;
}

function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(',')}}`;
}

function computeCid(payload: unknown): string {
  const digest = createHash('sha256').update(canonicalStringify(payload)).digest();
  return `bafyrei${encodeBase32Lower(digest, 52)}`;
}

function normalizeHandle(rawHandle: string): { handle: string; displayHandle: string } {
  const trimmed = rawHandle.trim().toLowerCase().replace(/^@+/, '');
  if (!trimmed) {
    throw new QuantSocialGraphError('INVALID_HANDLE', 'Handle is required', 400);
  }
  const suffix = `.${HANDLE_DOMAIN}`;
  const slug = trimmed.endsWith(suffix) ? trimmed.slice(0, -suffix.length) : trimmed;
  if (!/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(slug)) {
    throw new QuantSocialGraphError(
      'INVALID_HANDLE',
      `Handle slug "${slug}" must be 1-32 lowercase alphanumeric/hyphen characters`,
      400,
    );
  }
  const handle = `${slug}${suffix}`;
  return { handle, displayHandle: `@${handle}` };
}

function extractTags(text: string, explicitTags?: string[]): string[] {
  const set = new Set<string>();
  const matches = text.matchAll(/#([a-zA-Z0-9_]{2,40})/g);
  for (const match of matches) {
    const tag = match[1]?.toLowerCase();
    if (tag) set.add(tag);
  }
  if (explicitTags) {
    for (const raw of explicitTags) {
      const cleaned = raw.trim().toLowerCase().replace(/^#+/, '');
      if (cleaned) set.add(cleaned);
    }
  }
  return [...set];
}

function validateQuantCooksFilter(filter: QuantCooksFilterMetadata | null | undefined): QuantCooksFilterMetadata | null {
  if (!filter) return null;
  if (filter.engine !== 'quantcooks-wasm') {
    throw new QuantSocialGraphError(
      'INVALID_FILTER_ENGINE',
      'QuantGram filter metadata must specify engine "quantcooks-wasm"',
      400,
    );
  }
  if (!filter.filterId?.trim() || !filter.presetName?.trim() || !filter.lutHash?.trim()) {
    throw new QuantSocialGraphError(
      'INVALID_FILTER_METADATA',
      'quantCooksFilter requires filterId, presetName, and lutHash',
      400,
    );
  }
  if (!Number.isFinite(filter.intensity) || filter.intensity < 0 || filter.intensity > 1) {
    throw new QuantSocialGraphError(
      'INVALID_FILTER_INTENSITY',
      'quantCooksFilter.intensity must be a number in [0, 1]',
      400,
    );
  }
  return {
    filterId: filter.filterId.trim(),
    engine: 'quantcooks-wasm',
    presetName: filter.presetName.trim(),
    lutHash: filter.lutHash.trim(),
    intensity: filter.intensity,
    ...(filter.shaderParams ? { shaderParams: { ...filter.shaderParams } } : {}),
  };
}

/**
 * Shared ATProto Social Graph Engine powering both QuantWave (`app.quant.wave.post`)
 * and QuantGram (`app.quant.gram.reel`, `app.quant.gram.story`) on a single follow graph,
 * Ed25519-signed append-only record log, firehose stream, and transactional
 * cross-app `user_interest_signals` emitter.
 */
export class QuantSocialGraphEngine {
  private readonly now: () => number;
  private readonly livekitUrl: string;

  private readonly accountsByDid = new Map<string, AtProtoAccount>();
  private readonly didByHandle = new Map<string, string>();
  private readonly didByUserId = new Map<string, string>();
  private readonly privateKeysByDid = new Map<string, KeyObject>();
  private readonly publicKeysByDid = new Map<string, KeyObject>();

  // ONE Shared Follow Graph: followerDid -> Map<subjectDid, FollowRecord>
  private readonly followingByDid = new Map<string, Map<string, FollowRecord>>();
  private readonly followersByDid = new Map<string, Set<string>>();

  // QuantWave state
  private readonly communitiesById = new Map<string, WaveCommunity>();
  private readonly wavePostsByUri = new Map<string, { post: WavePostRecord; seq: number }>();

  // QuantGram state
  private readonly gramReelsByUri = new Map<string, { reel: GramReelRecord; seq: number }>();
  private readonly gramStoriesByUri = new Map<string, { story: GramStoryRecord; seq: number }>();

  // Signed append-only repo log + Firehose
  private seqCounter = 0;
  private readonly recordLog: SignedAtProtoRecord[] = [];
  private readonly recordByUri = new Map<string, SignedAtProtoRecord>();
  private readonly repoRecordsByDid = new Map<string, SignedAtProtoRecord[]>();
  private readonly firehose: FirehoseEvent[] = [];
  private readonly firehoseListeners = new Set<(event: FirehoseEvent) => void>();

  // Transactional likes & cross-app user_interest_signals (idempotent by eventId)
  private readonly likesByTargetUri = new Map<string, Set<string>>();
  private readonly signalsByEventId = new Map<string, UserInterestSignal>();
  private readonly interestSignals: UserInterestSignal[] = [];
  private readonly userInterestTagWeights = new Map<string, Map<string, number>>();

  constructor(options: { now?: () => number; livekitUrl?: string } = {}) {
    this.now = options.now ?? (() => Date.now());
    this.livekitUrl = options.livekitUrl ?? DEFAULT_LIVEKIT_URL;
  }

  createAccount(input: CreateAccountInput): AtProtoAccount {
    const quantUserId = input.quantUserId?.trim();
    if (!quantUserId) {
      throw new QuantSocialGraphError('INVALID_USER_ID', 'quantUserId is required', 400);
    }
    if (this.didByUserId.has(quantUserId)) {
      throw new QuantSocialGraphError(
        'USER_ALREADY_LINKED',
        `quantUserId "${quantUserId}" already has an ATProto account`,
        409,
      );
    }

    const { handle, displayHandle } = normalizeHandle(input.handle);
    if (this.didByHandle.has(handle)) {
      throw new QuantSocialGraphError(
        'HANDLE_TAKEN',
        `Handle "${displayHandle}" is already registered`,
        409,
      );
    }

    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const publicKeyPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const publicKeyDer = publicKey.export({ type: 'spki', format: 'der' });

    const plcHash = createHash('sha256')
      .update(`quant-atproto-plc-v1:${quantUserId}:${handle}:`)
      .update(publicKeyDer)
      .digest();
    const did = `did:plc:${encodeBase32Lower(plcHash, 24)}`;
    const createdAt = new Date(this.now()).toISOString();

    const account: AtProtoAccount = {
      did,
      handle,
      displayHandle,
      quantUserId,
      displayName: input.displayName?.trim() || handle.split('.')[0] || handle,
      bio: input.bio?.trim() ?? '',
      avatarUrl: input.avatarUrl ?? null,
      publicKeyPem,
      headCid: '',
      createdAt,
    };

    this.accountsByDid.set(did, account);
    this.didByHandle.set(handle, did);
    this.didByUserId.set(quantUserId, did);
    this.privateKeysByDid.set(did, privateKey);
    this.publicKeysByDid.set(did, publicKey);
    this.followingByDid.set(did, new Map());
    this.followersByDid.set(did, new Set());
    this.repoRecordsByDid.set(did, []);
    this.userInterestTagWeights.set(did, new Map());

    const genesisRecord = this.appendSignedRecord(
      did,
      'app.quant.actor.profile',
      'self',
      {
        $type: 'app.quant.actor.profile',
        quantUserId,
        handle,
        displayName: account.displayName,
        bio: account.bio,
        createdAt,
      },
      'quant.social.account.created',
    );
    account.headCid = genesisRecord.cid;

    return { ...account };
  }

  resolveAccount(identifier: string): AtProtoAccount {
    const trimmed = identifier?.trim();
    if (!trimmed) {
      throw new QuantSocialGraphError('ACCOUNT_NOT_FOUND', 'Actor identifier is required', 404);
    }
    const byDid = this.accountsByDid.get(trimmed);
    if (byDid) return { ...byDid };

    const didFromUser = this.didByUserId.get(trimmed);
    if (didFromUser) {
      const acc = this.accountsByDid.get(didFromUser);
      if (acc) return { ...acc };
    }

    const lowered = trimmed.toLowerCase().replace(/^@+/, '');
    const normalizedCandidate = lowered.endsWith(`.${HANDLE_DOMAIN}`)
      ? lowered
      : `${lowered}.${HANDLE_DOMAIN}`;
    const didFromHandle = this.didByHandle.get(normalizedCandidate);
    if (didFromHandle) {
      const acc = this.accountsByDid.get(didFromHandle);
      if (acc) return { ...acc };
    }

    throw new QuantSocialGraphError(
      'ACCOUNT_NOT_FOUND',
      `No ATProto account found for "${identifier}"`,
      404,
    );
  }

  listAccounts(): AtProtoAccount[] {
    return [...this.accountsByDid.values()].map((acc) => ({ ...acc }));
  }

  /**
   * Creates a follow edge in the ONE shared ATProto social graph.
   * Immediately applies to both QuantWave and QuantGram feeds.
   */
  follow(input: FollowInput): { follow: FollowRecord; created: boolean } {
    const follower = this.resolveAccount(input.follower);
    const subject = this.resolveAccount(input.subject);

    if (follower.did === subject.did) {
      throw new QuantSocialGraphError('SELF_FOLLOW_FORBIDDEN', 'An account cannot follow itself', 400);
    }

    const followerMap = this.followingByDid.get(follower.did)!;
    const existing = followerMap.get(subject.did);
    if (existing) {
      return { follow: { ...existing }, created: false };
    }

    const createdAt = new Date(this.now()).toISOString();
    const rkey = this.nextRkey();
    const signed = this.appendSignedRecord(
      follower.did,
      'app.quant.graph.follow',
      rkey,
      {
        $type: 'app.quant.graph.follow',
        subject: subject.did,
        createdAt,
      },
      'quant.social.graph.followed',
    );

    const record: FollowRecord = {
      uri: signed.uri,
      cid: signed.cid,
      followerDid: follower.did,
      subjectDid: subject.did,
      createdAt,
    };

    followerMap.set(subject.did, record);
    this.followersByDid.get(subject.did)!.add(follower.did);

    return { follow: { ...record }, created: true };
  }

  unfollow(input: FollowInput): { removed: boolean; followerDid: string; subjectDid: string } {
    const follower = this.resolveAccount(input.follower);
    const subject = this.resolveAccount(input.subject);

    const followerMap = this.followingByDid.get(follower.did)!;
    const existing = followerMap.get(subject.did);
    if (!existing) {
      return { removed: false, followerDid: follower.did, subjectDid: subject.did };
    }

    followerMap.delete(subject.did);
    this.followersByDid.get(subject.did)!.delete(follower.did);

    this.appendSignedRecord(
      follower.did,
      'app.quant.graph.unfollow',
      this.nextRkey(),
      {
        $type: 'app.quant.graph.unfollow',
        subject: subject.did,
        revokedFollowUri: existing.uri,
        createdAt: new Date(this.now()).toISOString(),
      },
      'quant.social.graph.unfollowed',
    );

    return { removed: true, followerDid: follower.did, subjectDid: subject.did };
  }

  getFollowing(actor: string): string[] {
    const account = this.resolveAccount(actor);
    return [...(this.followingByDid.get(account.did)?.keys() ?? [])];
  }

  getFollowers(actor: string): string[] {
    const account = this.resolveAccount(actor);
    return [...(this.followersByDid.get(account.did) ?? [])];
  }

  isFollowing(follower: string, subject: string): boolean {
    const f = this.resolveAccount(follower);
    const s = this.resolveAccount(subject);
    return this.followingByDid.get(f.did)?.has(s.did) ?? false;
  }

  createCommunity(input: CreateCommunityInput): WaveCommunity {
    const creator = this.resolveAccount(input.creator);
    const name = input.name?.trim();
    if (!name) {
      throw new QuantSocialGraphError('INVALID_COMMUNITY', 'Community name is required', 400);
    }

    const communityId = `comm_${randomUUID().slice(0, 12)}`;
    const slug = (input.slug?.trim() || name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const createdAt = new Date(this.now()).toISOString();
    const community: WaveCommunity = {
      communityId,
      slug: slug || communityId,
      name,
      description: input.description?.trim() ?? '',
      creatorDid: creator.did,
      tags: extractTags(input.description ?? '', input.tags),
      memberDids: [creator.did],
      createdAt,
    };

    this.communitiesById.set(communityId, community);
    this.appendSignedRecord(
      creator.did,
      'app.quant.wave.community',
      communityId,
      { ...community },
      'quant.social.wave.community_created',
    );

    return { ...community, memberDids: [...community.memberDids], tags: [...community.tags] };
  }

  joinCommunity(member: string, communityId: string): WaveCommunity {
    const account = this.resolveAccount(member);
    const community = this.communitiesById.get(communityId);
    if (!community) {
      throw new QuantSocialGraphError('COMMUNITY_NOT_FOUND', `Community "${communityId}" not found`, 404);
    }
    if (!community.memberDids.includes(account.did)) {
      community.memberDids.push(account.did);
    }
    return { ...community, memberDids: [...community.memberDids], tags: [...community.tags] };
  }

  publishWavePost(input: PublishWavePostInput): WavePostRecord {
    const author = this.resolveAccount(input.author);
    const text = input.text?.trim();
    if (!text) {
      throw new QuantSocialGraphError('INVALID_POST_TEXT', 'Wave post text is required', 400);
    }
    if (text.length > 2000) {
      throw new QuantSocialGraphError('POST_TOO_LONG', 'Wave post exceeds 2000 character limit', 400);
    }

    let replyToUri: string | null = null;
    let rootUri: string | null = null;
    if (input.replyToUri) {
      const parent = this.wavePostsByUri.get(input.replyToUri);
      if (!parent) {
        throw new QuantSocialGraphError(
          'REPLY_TARGET_NOT_FOUND',
          `Reply target "${input.replyToUri}" not found`,
          404,
        );
      }
      replyToUri = parent.post.uri;
      rootUri = parent.post.rootUri ?? parent.post.uri;
    }

    let quoteUri: string | null = null;
    if (input.quoteUri) {
      if (!this.wavePostsByUri.has(input.quoteUri) && !this.gramReelsByUri.has(input.quoteUri)) {
        throw new QuantSocialGraphError(
          'QUOTE_TARGET_NOT_FOUND',
          `Quote target "${input.quoteUri}" not found`,
          404,
        );
      }
      quoteUri = input.quoteUri;
    }

    let communityId: string | null = null;
    if (input.communityId) {
      if (!this.communitiesById.has(input.communityId)) {
        throw new QuantSocialGraphError(
          'COMMUNITY_NOT_FOUND',
          `Community "${input.communityId}" not found`,
          404,
        );
      }
      communityId = input.communityId;
    }

    const createdAt = new Date(this.now()).toISOString();
    let audioSpace: LiveKitAudioSpace | null = null;
    if (input.audioSpace) {
      const title = input.audioSpace.title?.trim();
      if (!title) {
        throw new QuantSocialGraphError('INVALID_AUDIO_SPACE', 'Audio Space title is required', 400);
      }
      const spaceId = `space_${randomUUID().slice(0, 10)}`;
      const speakers = new Set<string>([author.did]);
      for (const sp of input.audioSpace.speakerDids ?? []) {
        speakers.add(this.resolveAccount(sp).did);
      }
      audioSpace = {
        spaceId,
        title,
        livekitRoomName: `quantwave-space-${spaceId}`,
        livekitUrl: input.audioSpace.livekitUrl?.trim() || this.livekitUrl,
        hostDid: author.did,
        speakerDids: [...speakers],
        listenerCount: speakers.size,
        status: 'live',
        startedAt: createdAt,
      };
    }

    const tags = extractTags(text, input.tags);
    const mediaUrls = (input.mediaUrls ?? []).map((u) => u.trim()).filter(Boolean);
    const rkey = this.nextRkey();
    const recordPayload = {
      $type: 'app.quant.wave.post' as const,
      text,
      replyToUri,
      rootUri,
      quoteUri,
      communityId,
      audioSpace,
      mediaUrls,
      tags,
      createdAt,
    };

    const signed = this.appendSignedRecord(
      author.did,
      'app.quant.wave.post',
      rkey,
      recordPayload,
      'quant.social.wave.post_created',
    );

    const post: WavePostRecord = {
      ...recordPayload,
      uri: signed.uri,
      cid: signed.cid,
      rkey,
      authorDid: author.did,
    };

    this.wavePostsByUri.set(post.uri, { post, seq: signed.seq });
    this.likesByTargetUri.set(post.uri, new Set());
    return { ...post, tags: [...post.tags], mediaUrls: [...post.mediaUrls] };
  }

  getWaveFeed(
    viewer: string,
    options: { communityId?: string; includeSelf?: boolean; limit?: number } = {},
  ): WaveFeedResponse {
    const viewerAccount = this.resolveAccount(viewer);
    const followedDids = this.getFollowing(viewerAccount.did);
    const allowedAuthors = new Set<string>(followedDids);
    if (options.includeSelf ?? true) {
      allowedAuthors.add(viewerAccount.did);
    }
    const limit = Math.max(1, Math.min(options.limit ?? 50, 200));

    // Precompute reply and quote counts
    const replyCounts = new Map<string, number>();
    const quoteCounts = new Map<string, number>();
    for (const entry of this.wavePostsByUri.values()) {
      if (entry.post.replyToUri) {
        replyCounts.set(entry.post.replyToUri, (replyCounts.get(entry.post.replyToUri) ?? 0) + 1);
      }
      if (entry.post.quoteUri) {
        quoteCounts.set(entry.post.quoteUri, (quoteCounts.get(entry.post.quoteUri) ?? 0) + 1);
      }
    }

    const items: WaveFeedItem[] = [];
    for (const entry of this.wavePostsByUri.values()) {
      const { post, seq } = entry;
      const matchesCommunity = options.communityId
        ? post.communityId === options.communityId
        : allowedAuthors.has(post.authorDid);
      if (!matchesCommunity) continue;

      const likes = this.likesByTargetUri.get(post.uri) ?? new Set<string>();
      items.push({
        post: { ...post, tags: [...post.tags], mediaUrls: [...post.mediaUrls] },
        author: this.toAuthorSummary(post.authorDid),
        likeCount: likes.size,
        likedByViewer: likes.has(viewerAccount.did),
        replyCount: replyCounts.get(post.uri) ?? 0,
        quoteCount: quoteCounts.get(post.uri) ?? 0,
        seq,
      });
    }

    items.sort((a, b) => b.seq - a.seq);
    const sliced = items.slice(0, limit);

    return {
      viewerDid: viewerAccount.did,
      followedDids,
      items: sliced,
      total: items.length,
    };
  }

  publishGramReel(input: PublishGramReelInput): GramReelRecord {
    const author = this.resolveAccount(input.author);
    const mediaUrl = input.mediaUrl?.trim();
    if (!mediaUrl) {
      throw new QuantSocialGraphError('INVALID_MEDIA_URL', 'Reel mediaUrl is required', 400);
    }

    const aspectRatio = input.aspectRatio ?? '9:16';
    if (aspectRatio !== '9:16' && aspectRatio !== '4:5' && aspectRatio !== '1:1') {
      throw new QuantSocialGraphError(
        'INVALID_ASPECT_RATIO',
        `Unsupported QuantGram aspect ratio "${aspectRatio}"`,
        400,
      );
    }

    const durationSeconds = input.durationSeconds ?? 30;
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > 180) {
      throw new QuantSocialGraphError(
        'INVALID_DURATION',
        'Reel durationSeconds must be between 1 and 180 seconds',
        400,
      );
    }

    const quantCooksFilter = validateQuantCooksFilter(input.quantCooksFilter);
    const caption = input.caption?.trim() ?? '';
    const tags = extractTags(caption, input.tags);
    const carouselItems: GramCarouselItem[] = (input.carouselItems ?? []).map((item) => ({
      mediaUrl: item.mediaUrl.trim(),
      mimeType: item.mimeType.trim(),
      ...(item.altText ? { altText: item.altText.trim() } : {}),
      ...(item.aspectRatio ? { aspectRatio: item.aspectRatio } : {}),
    }));

    const createdAt = new Date(this.now()).toISOString();
    const rkey = this.nextRkey();
    const recordPayload = {
      $type: 'app.quant.gram.reel' as const,
      mediaUrl,
      aspectRatio,
      durationSeconds,
      caption,
      carouselItems,
      quantCooksFilter,
      audioTrackId: input.audioTrackId?.trim() || null,
      tags,
      createdAt,
    };

    const signed = this.appendSignedRecord(
      author.did,
      'app.quant.gram.reel',
      rkey,
      recordPayload,
      'quant.social.gram.reel_created',
    );

    const reel: GramReelRecord = {
      ...recordPayload,
      uri: signed.uri,
      cid: signed.cid,
      rkey,
      authorDid: author.did,
    };

    this.gramReelsByUri.set(reel.uri, { reel, seq: signed.seq });
    this.likesByTargetUri.set(reel.uri, new Set());
    return { ...reel, tags: [...reel.tags], carouselItems: [...reel.carouselItems] };
  }

  publishGramStory(input: PublishGramStoryInput): GramStoryRecord {
    const author = this.resolveAccount(input.author);
    const mediaUrl = input.mediaUrl?.trim();
    if (!mediaUrl) {
      throw new QuantSocialGraphError('INVALID_MEDIA_URL', 'Story mediaUrl is required', 400);
    }

    const ttlHours = input.ttlHours ?? 24;
    if (!Number.isFinite(ttlHours) || ttlHours <= 0 || ttlHours > 48) {
      throw new QuantSocialGraphError('INVALID_STORY_TTL', 'Story ttlHours must be in (0, 48]', 400);
    }

    const quantCooksFilter = validateQuantCooksFilter(input.quantCooksFilter);
    const caption = input.caption?.trim() ?? '';
    const tags = extractTags(caption, input.tags);
    const nowMs = this.now();
    const createdAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + ttlHours * 3_600_000).toISOString();
    const rkey = this.nextRkey();

    const recordPayload = {
      $type: 'app.quant.gram.story' as const,
      mediaUrl,
      aspectRatio: '9:16' as const,
      caption,
      quantCooksFilter,
      tags,
      createdAt,
      expiresAt,
    };

    const signed = this.appendSignedRecord(
      author.did,
      'app.quant.gram.story',
      rkey,
      recordPayload,
      'quant.social.gram.story_created',
    );

    const story: GramStoryRecord = {
      ...recordPayload,
      uri: signed.uri,
      cid: signed.cid,
      rkey,
      authorDid: author.did,
    };

    this.gramStoriesByUri.set(story.uri, { story, seq: signed.seq });
    return { ...story, tags: [...story.tags] };
  }

  /**
   * Computes the QuantGram Reels + active 24h Stories feed directly from
   * the SAME shared ATProto follow graph used by QuantWave.
   */
  getGramFeed(
    viewer: string,
    options: { includeSelf?: boolean; limit?: number } = {},
  ): GramFeedResponse {
    const viewerAccount = this.resolveAccount(viewer);
    const followedDids = this.getFollowing(viewerAccount.did);
    const allowedAuthors = new Set<string>(followedDids);
    if (options.includeSelf ?? true) {
      allowedAuthors.add(viewerAccount.did);
    }
    const limit = Math.max(1, Math.min(options.limit ?? 50, 200));
    const nowMs = this.now();

    const reels: GramReelFeedItem[] = [];
    for (const entry of this.gramReelsByUri.values()) {
      const { reel, seq } = entry;
      if (!allowedAuthors.has(reel.authorDid)) continue;
      const likes = this.likesByTargetUri.get(reel.uri) ?? new Set<string>();
      reels.push({
        reel: { ...reel, tags: [...reel.tags], carouselItems: [...reel.carouselItems] },
        author: this.toAuthorSummary(reel.authorDid),
        likeCount: likes.size,
        likedByViewer: likes.has(viewerAccount.did),
        seq,
      });
    }
    reels.sort((a, b) => b.seq - a.seq);

    const stories: GramStoryFeedItem[] = [];
    for (const entry of this.gramStoriesByUri.values()) {
      const { story, seq } = entry;
      if (!allowedAuthors.has(story.authorDid)) continue;
      if (Date.parse(story.expiresAt) <= nowMs) continue;
      stories.push({
        story: { ...story, tags: [...story.tags] },
        author: this.toAuthorSummary(story.authorDid),
        seq,
      });
    }
    stories.sort((a, b) => b.seq - a.seq);

    return {
      viewerDid: viewerAccount.did,
      followedDids,
      reels: reels.slice(0, limit),
      stories: stories.slice(0, limit),
      totalReels: reels.length,
      totalActiveStories: stories.length,
    };
  }

  /**
   * Toggles like/unlike on any QuantWave post or QuantGram reel and atomically emits
   * a transactional cross-app `user_interest_signals` event (`+1` like / `-1` unlike),
   * idempotent by `eventId`.
   */
  toggleLike(input: ToggleLikeInput): EngagementResult {
    const actor = this.resolveAccount(input.actor);
    if (input.eventId) {
      const existingSignal = this.signalsByEventId.get(input.eventId);
      if (existingSignal) {
        if (existingSignal.did !== actor.did || existingSignal.targetUri !== input.targetUri) {
          throw new QuantSocialGraphError(
            'IDEMPOTENCY_CONFLICT',
            `eventId "${input.eventId}" was already used for a different actor or target`,
            409,
          );
        }
        const likes = this.likesByTargetUri.get(input.targetUri) ?? new Set<string>();
        return {
          targetUri: input.targetUri,
          actorDid: actor.did,
          liked: likes.has(actor.did),
          likeCount: likes.size,
          changed: false,
          idempotentReplay: true,
          signal: { ...existingSignal, tags: [...existingSignal.tags] },
        };
      }
    }

    const targetMeta = this.resolveTargetContent(input.targetUri);
    const likes = this.likesByTargetUri.get(targetMeta.uri)!;
    const action: 'like' | 'unlike' = likes.has(actor.did) ? 'unlike' : 'like';
    return this.recordLikeAction({
      actor: actor.did,
      targetUri: targetMeta.uri,
      action,
      ...(input.eventId ? { eventId: input.eventId } : {}),
    });
  }

  recordLikeAction(input: RecordLikeActionInput): EngagementResult {
    const actor = this.resolveAccount(input.actor);
    const targetMeta = this.resolveTargetContent(input.targetUri);
    const eventId = input.eventId?.trim() || `evt_${randomUUID()}`;

    const existingSignal = this.signalsByEventId.get(eventId);
    if (existingSignal) {
      if (
        existingSignal.did !== actor.did ||
        existingSignal.targetUri !== targetMeta.uri ||
        existingSignal.action !== input.action
      ) {
        throw new QuantSocialGraphError(
          'IDEMPOTENCY_CONFLICT',
          `eventId "${eventId}" already exists with conflicting payload`,
          409,
        );
      }
      const likes = this.likesByTargetUri.get(targetMeta.uri)!;
      return {
        targetUri: targetMeta.uri,
        actorDid: actor.did,
        liked: likes.has(actor.did),
        likeCount: likes.size,
        changed: false,
        idempotentReplay: true,
        signal: { ...existingSignal, tags: [...existingSignal.tags] },
      };
    }

    const likes = this.likesByTargetUri.get(targetMeta.uri)!;
    const alreadyLiked = likes.has(actor.did);

    if (input.action === 'like' && alreadyLiked) {
      return {
        targetUri: targetMeta.uri,
        actorDid: actor.did,
        liked: true,
        likeCount: likes.size,
        changed: false,
        idempotentReplay: false,
        signal: null,
      };
    }
    if (input.action === 'unlike' && !alreadyLiked) {
      return {
        targetUri: targetMeta.uri,
        actorDid: actor.did,
        liked: false,
        likeCount: likes.size,
        changed: false,
        idempotentReplay: false,
        signal: null,
      };
    }

    const occurredAt = new Date(this.now()).toISOString();
    const weight: 1 | -1 = input.action === 'like' ? 1 : -1;

    if (input.action === 'like') {
      likes.add(actor.did);
      this.appendSignedRecord(
        actor.did,
        'app.quant.feed.like',
        this.nextRkey(),
        {
          $type: 'app.quant.feed.like',
          subjectUri: targetMeta.uri,
          eventId,
          createdAt: occurredAt,
        },
        'quant.social.feed.liked',
      );
    } else {
      likes.delete(actor.did);
      this.appendSignedRecord(
        actor.did,
        'app.quant.feed.unlike',
        this.nextRkey(),
        {
          $type: 'app.quant.feed.unlike',
          subjectUri: targetMeta.uri,
          eventId,
          createdAt: occurredAt,
        },
        'quant.social.feed.unliked',
      );
    }

    const signal: UserInterestSignal = {
      eventId,
      cloudEventType: 'quant.social.interest.signal',
      quantUserId: actor.quantUserId,
      did: actor.did,
      targetUri: targetMeta.uri,
      sourceApp: targetMeta.sourceApp,
      action: input.action,
      weight,
      tags: [...targetMeta.tags],
      occurredAt,
    };

    // Transactional interest signal persistence + aggregated vector update
    this.signalsByEventId.set(eventId, signal);
    this.interestSignals.push(signal);

    const tagMap = this.userInterestTagWeights.get(actor.did)!;
    for (const tag of signal.tags) {
      tagMap.set(tag, (tagMap.get(tag) ?? 0) + weight);
    }

    this.emitFirehoseEvent({
      eventId: signal.eventId,
      cloudEventType: signal.cloudEventType,
      did: actor.did,
      collection: 'app.quant.signal.interest',
      uri: targetMeta.uri,
      cid: null,
      signature: null,
      payload: { ...signal },
      occurredAt,
    });

    return {
      targetUri: targetMeta.uri,
      actorDid: actor.did,
      liked: likes.has(actor.did),
      likeCount: likes.size,
      changed: true,
      idempotentReplay: false,
      signal: { ...signal, tags: [...signal.tags] },
    };
  }

  getUserInterestSignals(actor?: string): UserInterestSignal[] {
    if (!actor) {
      return this.interestSignals.map((s) => ({ ...s, tags: [...s.tags] }));
    }
    const account = this.resolveAccount(actor);
    return this.interestSignals
      .filter((s) => s.did === account.did)
      .map((s) => ({ ...s, tags: [...s.tags] }));
  }

  getUserInterestProfile(actor: string): UserInterestProfile {
    const account = this.resolveAccount(actor);
    const tagMap = this.userInterestTagWeights.get(account.did) ?? new Map<string, number>();
    const tagWeights: Record<string, number> = {};
    for (const [tag, weight] of tagMap.entries()) {
      tagWeights[tag] = weight;
    }
    const signals = this.interestSignals.filter((s) => s.did === account.did);
    const netEngagementScore = signals.reduce((sum, s) => sum + s.weight, 0);
    return {
      quantUserId: account.quantUserId,
      did: account.did,
      tagWeights,
      signalCount: signals.length,
      netEngagementScore,
    };
  }

  verifyRecordSignature(uri: string): boolean {
    const record = this.recordByUri.get(uri);
    if (!record) return false;
    const publicKey = this.publicKeysByDid.get(record.did);
    if (!publicKey) return false;

    const signingEnvelope = this.buildSigningEnvelope(
      record.did,
      record.collection,
      record.rkey,
      record.cid,
      record.prevCid,
      record.createdAt,
    );
    return cryptoVerify(null, Buffer.from(signingEnvelope, 'utf8'), publicKey, Buffer.from(record.signature, 'base64'));
  }

  verifyRepoChain(actor: string): { valid: boolean; recordCount: number; headCid: string | null } {
    const account = this.resolveAccount(actor);
    const records = this.repoRecordsByDid.get(account.did) ?? [];
    let expectedPrevCid: string | null = null;
    for (const entry of records) {
      if (entry.prevCid !== expectedPrevCid) {
        return { valid: false, recordCount: records.length, headCid: account.headCid || null };
      }
      if (!this.verifyRecordSignature(entry.uri)) {
        return { valid: false, recordCount: records.length, headCid: account.headCid || null };
      }
      expectedPrevCid = entry.cid;
    }
    return {
      valid: expectedPrevCid === (account.headCid || null),
      recordCount: records.length,
      headCid: expectedPrevCid,
    };
  }

  getRecordLog(options: { did?: string; collection?: AtProtoCollection } = {}): SignedAtProtoRecord[] {
    let source = this.recordLog;
    if (options.did) {
      const account = this.resolveAccount(options.did);
      source = this.repoRecordsByDid.get(account.did) ?? [];
    }
    return source
      .filter((r) => (!options.collection ? true : r.collection === options.collection))
      .map((r) => ({ ...r, record: { ...r.record } }));
  }

  getFirehoseEvents(
    options: { sinceSeq?: number; limit?: number; collection?: FirehoseEvent['collection'] } = {},
  ): FirehoseEvent[] {
    const sinceSeq = options.sinceSeq ?? 0;
    const limit = Math.max(1, Math.min(options.limit ?? 100, 1000));
    return this.firehose
      .filter((e) => e.seq > sinceSeq && (!options.collection || e.collection === options.collection))
      .slice(0, limit)
      .map((e) => ({ ...e, payload: { ...e.payload } }));
  }

  subscribeFirehose(listener: (event: FirehoseEvent) => void): () => void {
    this.firehoseListeners.add(listener);
    return () => {
      this.firehoseListeners.delete(listener);
    };
  }

  getStats(): {
    accounts: number;
    wavePosts: number;
    gramReels: number;
    gramStories: number;
    signedRecords: number;
    interestSignals: number;
    firehoseSeq: number;
  } {
    return {
      accounts: this.accountsByDid.size,
      wavePosts: this.wavePostsByUri.size,
      gramReels: this.gramReelsByUri.size,
      gramStories: this.gramStoriesByUri.size,
      signedRecords: this.recordLog.length,
      interestSignals: this.interestSignals.length,
      firehoseSeq: this.seqCounter,
    };
  }

  private resolveTargetContent(uri: string): { uri: string; sourceApp: SocialAppSource; tags: string[] } {
    const wave = this.wavePostsByUri.get(uri);
    if (wave) {
      return { uri: wave.post.uri, sourceApp: 'quantwave', tags: wave.post.tags };
    }
    const reel = this.gramReelsByUri.get(uri);
    if (reel) {
      return { uri: reel.reel.uri, sourceApp: 'quantgram', tags: reel.reel.tags };
    }
    throw new QuantSocialGraphError(
      'TARGET_NOT_FOUND',
      `Target record "${uri}" was not found in QuantWave or QuantGram`,
      404,
    );
  }

  private toAuthorSummary(did: string): HydratedAuthorSummary {
    const account = this.accountsByDid.get(did)!;
    return {
      did: account.did,
      handle: account.handle,
      displayHandle: account.displayHandle,
      quantUserId: account.quantUserId,
      displayName: account.displayName,
      avatarUrl: account.avatarUrl,
    };
  }

  private nextRkey(): string {
    const ts = this.now().toString(36).padStart(9, '0');
    const rand = randomUUID().replace(/-/g, '').slice(0, 8);
    return `${ts}${rand}`;
  }

  private buildSigningEnvelope(
    did: string,
    collection: AtProtoCollection,
    rkey: string,
    cid: string,
    prevCid: string | null,
    createdAt: string,
  ): string {
    return canonicalStringify({ did, collection, rkey, cid, prevCid, createdAt });
  }

  private appendSignedRecord(
    did: string,
    collection: AtProtoCollection,
    rkey: string,
    record: Record<string, unknown>,
    cloudEventType: string,
  ): SignedAtProtoRecord {
    const account = this.accountsByDid.get(did);
    const privateKey = this.privateKeysByDid.get(did);
    if (!account || !privateKey) {
      throw new QuantSocialGraphError('SIGNING_KEY_MISSING', `No signing key found for ${did}`, 500);
    }

    const repoRecords = this.repoRecordsByDid.get(did)!;
    const prevCid = repoRecords.length > 0 ? (repoRecords[repoRecords.length - 1]?.cid ?? null) : null;
    const createdAt = new Date(this.now()).toISOString();
    const cid = computeCid({ did, collection, rkey, prevCid, record });
    const signingEnvelope = this.buildSigningEnvelope(did, collection, rkey, cid, prevCid, createdAt);
    const signature = cryptoSign(null, Buffer.from(signingEnvelope, 'utf8'), privateKey).toString('base64');
    const seq = ++this.seqCounter;
    const uri = `at://${did}/${collection}/${rkey}`;

    const signedRecord: SignedAtProtoRecord = {
      seq,
      uri,
      did,
      collection,
      rkey,
      cid,
      prevCid,
      record: { ...record },
      signature,
      createdAt,
    };

    repoRecords.push(signedRecord);
    this.recordLog.push(signedRecord);
    this.recordByUri.set(uri, signedRecord);
    account.headCid = cid;

    this.emitFirehoseEvent({
      seq,
      eventId: `fh_${seq}_${cid.slice(0, 14)}`,
      cloudEventType,
      did,
      collection,
      uri,
      cid,
      signature,
      payload: { ...record, uri, cid, prevCid },
      occurredAt: createdAt,
    });

    return signedRecord;
  }

  private emitFirehoseEvent(event: Omit<FirehoseEvent, 'seq'> & { seq?: number }): void {
    const seq = event.seq ?? ++this.seqCounter;
    const fullEvent: FirehoseEvent = {
      ...event,
      seq,
    };
    this.firehose.push(fullEvent);
    for (const listener of this.firehoseListeners) {
      listener(fullEvent);
    }
  }
}
