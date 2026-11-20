import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import {
  QuantSocialGraphEngine,
  QuantSocialGraphError,
  type CreateAccountInput,
  type CreateCommunityInput,
  type FollowInput,
  type PublishGramReelInput,
  type PublishGramStoryInput,
  type PublishWavePostInput,
  type RecordLikeActionInput,
  type ToggleLikeInput,
} from './atproto-social.js';
import {
  QuanTubeEngine,
  QuanTubeError,
  type LiveStreamProvisionInput,
  type RegisterVideoInput,
  type SendLiveTipGiftInput,
  type VideoRendition,
} from './quantube.js';
import {
  QuantMaxGamingEngine,
  QuantMaxGamingError,
  type CreateLobbyInput,
  type GameActionInput,
} from './quantmax-gaming.js';
import {
  QuantAdsError,
  QuantAdsExchangeEngine,
  type AdPlacement,
  type AuctionRequestInput,
  type CreateCampaignInput,
  type SettleAuctionInput,
} from './quantads-exchange.js';
import { renderQuantSocialHtml } from './quant-social-ui.js';

export class QuantSocialServerError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'QuantSocialServerError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ApprovalGrant {
  approvalGrantId: string;
  toolName: string;
  ownerId: string;
  approvedBy: string;
  issuedAt: string;
  expiresAt: string;
  singleUse: boolean;
  usedAt: string | null;
  revoked: boolean;
}

export interface IssueApprovalGrantInput {
  toolName: string;
  ownerId: string;
  approvedBy: string;
  ttlMs?: number;
  singleUse?: boolean;
}

export type ApprovalGrantCheckResult =
  | { valid: true; grant: ApprovalGrant }
  | {
      valid: false;
      reason:
        | 'MISSING_GRANT'
        | 'UNKNOWN_GRANT'
        | 'GRANT_REVOKED'
        | 'GRANT_EXPIRED'
        | 'TOOL_MISMATCH'
        | 'OWNER_MISMATCH'
        | 'GRANT_ALREADY_USED';
    };

/**
 * Fail-closed approval grant store guarding destructive Quanty MCP tools (`ads_launch_campaign`).
 */
export class ApprovalGrantStore {
  private readonly grants = new Map<string, ApprovalGrant>();
  private readonly now: () => number;

  constructor(options: { now?: () => number } = {}) {
    this.now = options.now ?? (() => Date.now());
  }

  issueGrant(input: IssueApprovalGrantInput): ApprovalGrant {
    if (!input.toolName?.trim()) {
      throw new QuantSocialServerError('INVALID_TOOL_NAME', 'toolName is required', 400);
    }
    if (!input.ownerId?.trim()) {
      throw new QuantSocialServerError('INVALID_OWNER_ID', 'ownerId is required', 400);
    }
    if (!input.approvedBy?.trim()) {
      throw new QuantSocialServerError('INVALID_APPROVER', 'approvedBy is required', 400);
    }

    const nowMs = this.now();
    const ttlMs = input.ttlMs ?? 300_000;
    const grant: ApprovalGrant = {
      approvalGrantId: `apr_${randomUUID()}`,
      toolName: input.toolName.trim(),
      ownerId: input.ownerId.trim(),
      approvedBy: input.approvedBy.trim(),
      issuedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + ttlMs).toISOString(),
      singleUse: input.singleUse ?? true,
      usedAt: null,
      revoked: false,
    };

    this.grants.set(grant.approvalGrantId, grant);
    return { ...grant };
  }

  verifyGrant(
    approvalGrantId: string | null | undefined,
    expectedToolName: string,
    expectedOwnerId?: string,
  ): ApprovalGrantCheckResult {
    const trimmed = approvalGrantId?.trim();
    if (!trimmed) {
      return { valid: false, reason: 'MISSING_GRANT' };
    }
    const grant = this.grants.get(trimmed);
    if (!grant) {
      return { valid: false, reason: 'UNKNOWN_GRANT' };
    }
    if (grant.revoked) {
      return { valid: false, reason: 'GRANT_REVOKED' };
    }
    if (this.now() > Date.parse(grant.expiresAt)) {
      return { valid: false, reason: 'GRANT_EXPIRED' };
    }
    if (grant.toolName !== expectedToolName) {
      return { valid: false, reason: 'TOOL_MISMATCH' };
    }
    if (expectedOwnerId && grant.ownerId !== expectedOwnerId) {
      return { valid: false, reason: 'OWNER_MISMATCH' };
    }
    if (grant.singleUse && grant.usedAt !== null) {
      return { valid: false, reason: 'GRANT_ALREADY_USED' };
    }
    return { valid: true, grant: { ...grant } };
  }

  consumeGrant(approvalGrantId: string): void {
    const grant = this.grants.get(approvalGrantId);
    if (grant && grant.singleUse && grant.usedAt === null) {
      grant.usedAt = new Date(this.now()).toISOString();
    }
  }

  revokeGrant(approvalGrantId: string): boolean {
    const grant = this.grants.get(approvalGrantId);
    if (!grant) return false;
    grant.revoked = true;
    return true;
  }
}

export interface QuantSocialServerDeps {
  social?: QuantSocialGraphEngine;
  tube?: QuanTubeEngine;
  gaming?: QuantMaxGamingEngine;
  ads?: QuantAdsExchangeEngine;
  approvalGrants?: ApprovalGrantStore;
  now?: () => number;
}

export interface QuantSocialServerInstance {
  server: Server;
  social: QuantSocialGraphEngine;
  tube: QuanTubeEngine;
  gaming: QuantMaxGamingEngine;
  ads: QuantAdsExchangeEngine;
  issueApprovalGrant: (input: IssueApprovalGrantInput) => ApprovalGrant;
  listen: (port?: number, host?: string) => Promise<{ port: number; host: string; url: string }>;
  close: () => Promise<void>;
}

const DEFAULT_PORT = 4270;
const MAX_BODY_BYTES = 2_097_152; // 2 MiB

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'x-powered-by': 'QuantSocial/3.0',
  });
  res.write(body);
  res.end();
}

function sendM3u8(res: ServerResponse, playlist: string): void {
  res.writeHead(200, {
    'content-type': 'application/vnd.apple.mpegurl; charset=utf-8',
    'cache-control': 'public, max-age=60',
    'x-powered-by': 'QuantSocial/3.0',
  });
  res.write(playlist);
  res.end();
}

async function readRawBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new QuantSocialServerError('PAYLOAD_TOO_LARGE', 'Request body exceeds 2 MiB limit', 413);
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

function parseJsonBuffer<T>(rawBuffer: Buffer): T {
  const text = rawBuffer.toString('utf8').trim();
  if (!text) {
    return {} as T;
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new QuantSocialServerError('INVALID_JSON', 'Request body must be valid JSON', 400);
  }
}

export function getQuantSocialMcpManifest() {
  return {
    service: 'quant-social',
    protocolVersion: '2025-03-26',
    natsPrefix: 'quant.social',
    endpoint: '/mcp',
    invokeEndpoint: '/mcp/invoke',
    tools: [
      {
        name: 'social_get_feed',
        category: 'read',
        riskLevel: 'read',
        approvalRequired: false,
        requiredScopes: ['social:read'],
        description:
          'Fetch personalized QuantWave and/or QuantGram feeds computed from the unified ATProto follow graph.',
        inputSchema: {
          type: 'object',
          required: ['viewer'],
          properties: {
            viewer: { type: 'string', description: 'Viewer DID, @handle.quantrinity.in, or quantUserId' },
            surface: { type: 'string', enum: ['wave', 'gram', 'both'], default: 'both' },
            communityId: { type: 'string' },
            limit: { type: 'integer', minimum: 1, maximum: 200 },
          },
        },
      },
      {
        name: 'social_publish_post',
        category: 'write',
        riskLevel: 'write',
        approvalRequired: false,
        requiredScopes: ['social:write'],
        description:
          'Publish an Ed25519-signed post to QuantWave (app.quant.wave.post) or Reel to QuantGram (app.quant.gram.reel).',
        inputSchema: {
          type: 'object',
          required: ['author'],
          properties: {
            surface: { type: 'string', enum: ['wave', 'gram'], default: 'wave' },
            author: { type: 'string' },
            text: { type: 'string' },
            replyToUri: { type: 'string' },
            quoteUri: { type: 'string' },
            communityId: { type: 'string' },
            mediaUrl: { type: 'string' },
            caption: { type: 'string' },
            aspectRatio: { type: 'string', enum: ['9:16', '4:5', '1:1'] },
            tags: { type: 'array', items: { type: 'string' } },
          },
        },
      },
      {
        name: 'ads_launch_campaign',
        category: 'destructive',
        riskLevel: 'destructive',
        approvalRequired: true,
        requiredScopes: ['ads:campaign:launch'],
        description:
          'Launch a live money-spending QuantAds OpenRTB campaign. Destructive financial action: FAILS CLOSED with 403 APPROVAL_REQUIRED without a valid approvalGrantId.',
        inputSchema: {
          type: 'object',
          required: ['advertiserId', 'name', 'bidCpmMicros', 'totalBudgetMicros', 'creative'],
          properties: {
            advertiserId: { type: 'string' },
            name: { type: 'string' },
            currency: { type: 'string' },
            bidCpmMicros: { type: 'integer' },
            totalBudgetMicros: { type: 'integer' },
            dailyBudgetMicros: { type: 'integer' },
            pacingMode: { type: 'string', enum: ['asap', 'even'] },
            targeting: { type: 'object' },
            frequencyCap: { type: 'object' },
            creative: { type: 'object' },
            approvalGrantId: { type: 'string' },
          },
        },
      },
    ],
  };
}

interface McpInvokeBody {
  tool?: string;
  toolName?: string;
  arguments?: Record<string, unknown>;
  args?: Record<string, unknown>;
  input?: Record<string, unknown>;
  approvalGrantId?: string;
}

export function createQuantSocialServer(deps: QuantSocialServerDeps = {}): QuantSocialServerInstance {
  const clock = deps.now ?? (() => Date.now());
  const social = deps.social ?? new QuantSocialGraphEngine({ now: clock });
  const tube = deps.tube ?? new QuanTubeEngine({ now: clock });
  const gaming = deps.gaming ?? new QuantMaxGamingEngine({ now: clock });
  const ads = deps.ads ?? new QuantAdsExchangeEngine({ now: clock });
  const approvalGrants = deps.approvalGrants ?? new ApprovalGrantStore({ now: clock });
  const startedAtMs = clock();

  const server = createServer(async (req, res) => {
    try {
      const method = (req.method ?? 'GET').toUpperCase();
      const urlObj = new URL(req.url ?? '/', `http://${req.headers.host ?? '127.0.0.1'}`);
      const pathname = urlObj.pathname;

      // GET / — Standalone QuantSocial Flywheel Luxury Obsidian Web UI
      if ((method === 'GET' || method === 'HEAD') && (pathname === '/' || pathname === '')) {
        const html = renderQuantSocialHtml();
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'x-powered-by': 'QuantSocial/3.0',
        });
        if (method === 'HEAD') res.end();
        else { res.write(html); res.end(); }
        return;
      }

      // GET /health
      if (method === 'GET' && pathname === '/health') {
        sendJson(res, 200, {
          status: 'ok',
          service: 'quant-social',
          version: '3.0.0',
          uptimeMs: Math.max(0, clock() - startedAtMs),
          modules: {
            atproto: social.getStats(),
            quantube: tube.getStats(),
            quantmax: gaming.getStats(),
            quantads: ads.getStats(),
          },
        });
        return;
      }

      // GET /mcp
      if (method === 'GET' && pathname === '/mcp') {
        sendJson(res, 200, getQuantSocialMcpManifest());
        return;
      }

      // POST /mcp/invoke
      if (method === 'POST' && pathname === '/mcp/invoke') {
        const body = parseJsonBuffer<McpInvokeBody>(await readRawBody(req));
        const toolName = (body.tool ?? body.toolName ?? '').trim();
        const args = body.arguments ?? body.args ?? body.input ?? {};
        if (!toolName) {
          throw new QuantSocialServerError('INVALID_MCP_REQUEST', 'Field "tool" is required', 400);
        }

        if (toolName === 'social_get_feed') {
          const viewer = typeof args['viewer'] === 'string' ? args['viewer'] : '';
          const surface = typeof args['surface'] === 'string' ? args['surface'] : 'both';
          const limit = typeof args['limit'] === 'number' ? args['limit'] : undefined;
          const communityId = typeof args['communityId'] === 'string' ? args['communityId'] : undefined;

          if (surface === 'wave') {
            sendJson(res, 200, {
              ok: true,
              tool: 'social_get_feed',
              result: { wave: social.getWaveFeed(viewer, { communityId, limit }) },
            });
            return;
          }
          if (surface === 'gram') {
            sendJson(res, 200, {
              ok: true,
              tool: 'social_get_feed',
              result: { gram: social.getGramFeed(viewer, { limit }) },
            });
            return;
          }
          sendJson(res, 200, {
            ok: true,
            tool: 'social_get_feed',
            result: {
              wave: social.getWaveFeed(viewer, { communityId, limit }),
              gram: social.getGramFeed(viewer, { limit }),
            },
          });
          return;
        }

        if (toolName === 'social_publish_post') {
          const surface = typeof args['surface'] === 'string' ? args['surface'] : 'wave';
          if (surface === 'gram') {
            const reel = social.publishGramReel(args as unknown as PublishGramReelInput);
            sendJson(res, 200, {
              ok: true,
              tool: 'social_publish_post',
              surface: 'gram',
              result: reel,
            });
            return;
          }
          const post = social.publishWavePost(args as unknown as PublishWavePostInput);
          sendJson(res, 200, {
            ok: true,
            tool: 'social_publish_post',
            surface: 'wave',
            result: post,
          });
          return;
        }

        if (toolName === 'ads_launch_campaign') {
          const grantId =
            (typeof body.approvalGrantId === 'string' ? body.approvalGrantId : undefined) ??
            (typeof args['approvalGrantId'] === 'string' ? args['approvalGrantId'] : undefined);
          const ownerId =
            typeof args['advertiserId'] === 'string' && args['advertiserId'].trim()
              ? args['advertiserId'].trim()
              : undefined;

          const check = approvalGrants.verifyGrant(grantId, 'ads_launch_campaign', ownerId);
          if (!check.valid) {
            sendJson(res, 403, {
              error: {
                code: 'APPROVAL_REQUIRED',
                reason: check.reason,
                tool: 'ads_launch_campaign',
                message: `Tool "ads_launch_campaign" requires a valid approvalGrantId (failed: ${check.reason})`,
              },
            });
            return;
          }

          const campaign = ads.createCampaign(args as unknown as CreateCampaignInput);
          approvalGrants.consumeGrant(check.grant.approvalGrantId);
          sendJson(res, 200, {
            ok: true,
            tool: 'ads_launch_campaign',
            approvalGrantId: check.grant.approvalGrantId,
            result: campaign,
          });
          return;
        }

        throw new QuantSocialServerError('UNKNOWN_MCP_TOOL', `Unknown MCP tool "${toolName}"`, 404);
      }

      // === ATProto Shared Graph Routes ===

      // POST /v1/atproto/accounts
      if (method === 'POST' && pathname === '/v1/atproto/accounts') {
        const body = parseJsonBuffer<CreateAccountInput>(await readRawBody(req));
        const account = social.createAccount(body);
        sendJson(res, 201, account);
        return;
      }

      // POST /v1/atproto/follow
      if (method === 'POST' && pathname === '/v1/atproto/follow') {
        const body = parseJsonBuffer<FollowInput>(await readRawBody(req));
        const result = social.follow(body);
        sendJson(res, result.created ? 201 : 200, result);
        return;
      }

      // POST /v1/atproto/unfollow
      if (method === 'POST' && pathname === '/v1/atproto/unfollow') {
        const body = parseJsonBuffer<FollowInput>(await readRawBody(req));
        sendJson(res, 200, social.unfollow(body));
        return;
      }

      // POST /v1/atproto/likes
      if (method === 'POST' && pathname === '/v1/atproto/likes') {
        const body = parseJsonBuffer<Partial<RecordLikeActionInput> & ToggleLikeInput>(
          await readRawBody(req),
        );
        const result = body.action
          ? social.recordLikeAction({
              actor: body.actor,
              targetUri: body.targetUri,
              action: body.action,
              ...(body.eventId ? { eventId: body.eventId } : {}),
            })
          : social.toggleLike(body);
        sendJson(res, 200, result);
        return;
      }

      // GET /v1/atproto/firehose
      if (method === 'GET' && pathname === '/v1/atproto/firehose') {
        const sinceSeqParam = urlObj.searchParams.get('sinceSeq');
        const limitParam = urlObj.searchParams.get('limit');
        const events = social.getFirehoseEvents({
          ...(sinceSeqParam ? { sinceSeq: Number(sinceSeqParam) } : {}),
          ...(limitParam ? { limit: Number(limitParam) } : {}),
        });
        sendJson(res, 200, { events, count: events.length });
        return;
      }

      // === QuantWave Routes ===

      // POST /v1/wave/communities
      if (method === 'POST' && pathname === '/v1/wave/communities') {
        const body = parseJsonBuffer<CreateCommunityInput>(await readRawBody(req));
        sendJson(res, 201, social.createCommunity(body));
        return;
      }

      // POST /v1/wave/posts
      if (method === 'POST' && pathname === '/v1/wave/posts') {
        const body = parseJsonBuffer<PublishWavePostInput>(await readRawBody(req));
        const post = social.publishWavePost(body);
        sendJson(res, 201, post);
        return;
      }

      // GET /v1/wave/feed
      if (method === 'GET' && pathname === '/v1/wave/feed') {
        const viewer =
          urlObj.searchParams.get('viewer') ??
          urlObj.searchParams.get('viewerDid') ??
          urlObj.searchParams.get('userId') ??
          '';
        const communityId = urlObj.searchParams.get('communityId') ?? undefined;
        const limitParam = urlObj.searchParams.get('limit');
        const includeSelfParam = urlObj.searchParams.get('includeSelf');
        const feed = social.getWaveFeed(viewer, {
          ...(communityId ? { communityId } : {}),
          ...(limitParam ? { limit: Number(limitParam) } : {}),
          ...(includeSelfParam !== null ? { includeSelf: includeSelfParam !== 'false' } : {}),
        });
        sendJson(res, 200, feed);
        return;
      }

      // === QuantGram Routes ===

      // POST /v1/gram/reels
      if (method === 'POST' && pathname === '/v1/gram/reels') {
        const body = parseJsonBuffer<PublishGramReelInput>(await readRawBody(req));
        const reel = social.publishGramReel(body);
        sendJson(res, 201, reel);
        return;
      }

      // POST /v1/gram/stories
      if (method === 'POST' && pathname === '/v1/gram/stories') {
        const body = parseJsonBuffer<PublishGramStoryInput>(await readRawBody(req));
        const story = social.publishGramStory(body);
        sendJson(res, 201, story);
        return;
      }

      // GET /v1/gram/feed
      if (method === 'GET' && pathname === '/v1/gram/feed') {
        const viewer =
          urlObj.searchParams.get('viewer') ??
          urlObj.searchParams.get('viewerDid') ??
          urlObj.searchParams.get('userId') ??
          '';
        const limitParam = urlObj.searchParams.get('limit');
        const includeSelfParam = urlObj.searchParams.get('includeSelf');
        const feed = social.getGramFeed(viewer, {
          ...(limitParam ? { limit: Number(limitParam) } : {}),
          ...(includeSelfParam !== null ? { includeSelf: includeSelfParam !== 'false' } : {}),
        });
        sendJson(res, 200, feed);
        return;
      }

      // === QuanTube Routes ===

      // POST /v1/tube/videos
      if (method === 'POST' && pathname === '/v1/tube/videos') {
        const body = parseJsonBuffer<RegisterVideoInput>(await readRawBody(req));
        const video = tube.registerVideo(body);
        sendJson(res, 201, video);
        return;
      }

      // GET /v1/tube/videos/:id/master.m3u8
      const masterPlaylistMatch = /^\/v1\/tube\/videos\/([^/]+)\/master\.m3u8$/.exec(pathname);
      if (method === 'GET' && masterPlaylistMatch) {
        const videoId = decodeURIComponent(masterPlaylistMatch[1]!);
        const playlist = tube.generateMasterPlaylist(videoId);
        sendM3u8(res, playlist);
        return;
      }

      // GET /v1/tube/videos/:id/renditions/:rendition/index.m3u8
      const variantPlaylistMatch = /^\/v1\/tube\/videos\/([^/]+)\/renditions\/([^/]+)\/index\.m3u8$/.exec(
        pathname,
      );
      if (method === 'GET' && variantPlaylistMatch) {
        const videoId = decodeURIComponent(variantPlaylistMatch[1]!);
        const rendition = decodeURIComponent(variantPlaylistMatch[2]!) as VideoRendition['name'];
        const playlist = tube.generateVariantPlaylist(videoId, rendition);
        sendM3u8(res, playlist);
        return;
      }

      // POST /v1/tube/live
      if (method === 'POST' && pathname === '/v1/tube/live') {
        const body = parseJsonBuffer<LiveStreamProvisionInput>(await readRawBody(req));
        const stream = tube.provisionLiveStream(body);
        sendJson(res, 201, stream);
        return;
      }

      // POST /v1/tube/live/:id/tips
      const liveTipsMatch = /^\/v1\/tube\/live\/([^/]+)\/tips$/.exec(pathname);
      if (method === 'POST' && liveTipsMatch) {
        const streamId = decodeURIComponent(liveTipsMatch[1]!);
        const body = parseJsonBuffer<Omit<SendLiveTipGiftInput, 'streamId'>>(await readRawBody(req));
        const tipResult = tube.sendLiveTipGift({ ...body, streamId });
        sendJson(res, tipResult.idempotentReplay ? 200 : 201, tipResult);
        return;
      }

      // === QuantMax Gaming Routes ===

      // POST /v1/max/lobbies
      if (method === 'POST' && pathname === '/v1/max/lobbies') {
        const body = parseJsonBuffer<CreateLobbyInput>(await readRawBody(req));
        const lobby = gaming.createLobby(body);
        sendJson(res, 201, lobby);
        return;
      }

      // POST /v1/max/lobbies/:id/join
      const joinLobbyMatch = /^\/v1\/max\/lobbies\/([^/]+)\/join$/.exec(pathname);
      if (method === 'POST' && joinLobbyMatch) {
        const lobbyId = decodeURIComponent(joinLobbyMatch[1]!);
        const body = parseJsonBuffer<{ playerId: string; displayName?: string }>(await readRawBody(req));
        const lobby = gaming.joinLobby({ lobbyId, ...body });
        sendJson(res, 200, lobby);
        return;
      }

      // POST /v1/max/lobbies/:id/start
      const startLobbyMatch = /^\/v1\/max\/lobbies\/([^/]+)\/start$/.exec(pathname);
      if (method === 'POST' && startLobbyMatch) {
        const lobbyId = decodeURIComponent(startLobbyMatch[1]!);
        const lobby = gaming.startMatch(lobbyId);
        sendJson(res, 200, lobby);
        return;
      }

      // POST /v1/max/lobbies/:id/action
      const lobbyActionMatch = /^\/v1\/max\/lobbies\/([^/]+)\/action$/.exec(pathname);
      if (method === 'POST' && lobbyActionMatch) {
        const lobbyId = decodeURIComponent(lobbyActionMatch[1]!);
        const body = parseJsonBuffer<GameActionInput>(await readRawBody(req));
        const outcome = gaming.submitAction(lobbyId, body);
        sendJson(res, 200, outcome);
        return;
      }

      // GET /v1/max/lobbies/:id/miniapp
      const miniAppMatch = /^\/v1\/max\/lobbies\/([^/]+)\/miniapp$/.exec(pathname);
      if (method === 'GET' && miniAppMatch) {
        const lobbyId = decodeURIComponent(miniAppMatch[1]!);
        sendJson(res, 200, gaming.exportMiniProgramDescriptor(lobbyId));
        return;
      }

      // GET /v1/max/leaderboard
      if (method === 'GET' && pathname === '/v1/max/leaderboard') {
        const limitParam = urlObj.searchParams.get('limit');
        sendJson(res, 200, {
          leaderboard: gaming.getLeaderboard(limitParam ? Number(limitParam) : 50),
        });
        return;
      }

      // === QuantAds Exchange Routes ===

      // POST /v1/ads/campaigns
      if (method === 'POST' && pathname === '/v1/ads/campaigns') {
        const body = parseJsonBuffer<CreateCampaignInput>(await readRawBody(req));
        const campaign = ads.createCampaign(body);
        sendJson(res, 201, campaign);
        return;
      }

      // POST /v1/ads/auction
      if (method === 'POST' && pathname === '/v1/ads/auction') {
        const body = parseJsonBuffer<AuctionRequestInput>(await readRawBody(req));
        let viewerInterestWeights = body.viewerInterestWeights;
        if (!viewerInterestWeights && body.viewerUserId) {
          try {
            viewerInterestWeights = social.getUserInterestProfile(body.viewerUserId).tagWeights;
          } catch {
            // Viewer may not have an ATProto profile yet; proceed cleanly without signal boost
          }
        }
        const auction = ads.runAuction({
          ...body,
          ...(viewerInterestWeights ? { viewerInterestWeights } : {}),
        });
        sendJson(res, 200, auction);
        return;
      }

      // POST /v1/ads/settle/:auctionId
      const settleMatch = /^\/v1\/ads\/settle\/([^/]+)$/.exec(pathname);
      if (method === 'POST' && settleMatch) {
        const auctionId = decodeURIComponent(settleMatch[1]!);
        const body = parseJsonBuffer<SettleAuctionInput>(await readRawBody(req));
        const settled = ads.settleAuction(auctionId, body);
        sendJson(res, 200, settled);
        return;
      }

      // GET /v1/ads/analytics
      if (method === 'GET' && pathname === '/v1/ads/analytics') {
        const campaignId = urlObj.searchParams.get('campaignId') ?? undefined;
        const creatorId = urlObj.searchParams.get('creatorId') ?? undefined;
        const placement = (urlObj.searchParams.get('placement') as AdPlacement | null) ?? undefined;
        const geo = urlObj.searchParams.get('geo') ?? undefined;
        const summary = ads.getAnalytics({
          ...(campaignId ? { campaignId } : {}),
          ...(creatorId ? { creatorId } : {}),
          ...(placement ? { placement } : {}),
          ...(geo ? { geo } : {}),
        });
        sendJson(res, 200, summary);
        return;
      }

      sendJson(res, 404, {
        error: {
          code: 'NOT_FOUND',
          message: `Route ${method} ${pathname} not found`,
        },
      });
    } catch (error) {
      if (
        error instanceof QuantSocialServerError ||
        error instanceof QuantSocialGraphError ||
        error instanceof QuanTubeError ||
        error instanceof QuantMaxGamingError ||
        error instanceof QuantAdsError
      ) {
        sendJson(res, error.statusCode, {
          error: {
            code: error.code,
            message: error.message,
          },
        });
        return;
      }

      sendJson(res, 500, {
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred in QuantSocial server',
        },
      });
    }
  });

  const listen = (
    port = DEFAULT_PORT,
    host = '127.0.0.1',
  ): Promise<{ port: number; host: string; url: string }> =>
    new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        const address = server.address();
        const boundPort = typeof address === 'object' && address ? address.port : port;
        const boundHost = typeof address === 'object' && address ? address.address : host;
        resolve({
          port: boundPort,
          host: boundHost,
          url: `http://${boundHost}:${boundPort}`,
        });
      });
    });

  const close = (): Promise<void> =>
    new Promise((resolve, reject) => {
      server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });

  return {
    server,
    social,
    tube,
    gaming,
    ads,
    issueApprovalGrant: (input: IssueApprovalGrantInput) => approvalGrants.issueGrant(input),
    listen,
    close,
  };
}

// Direct CLI entrypoint (`node dist/src/server.js`)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env['PORT'] ?? DEFAULT_PORT);
  const host = process.env['HOST'] ?? '127.0.0.1';
  const instance = createQuantSocialServer();
  instance
    .listen(port, host)
    .then(({ url }) => {
      console.log(`[quant-social] Full Growth & Monetization Flywheel listening on ${url}`);
    })
    .catch((err) => {
      console.error('[quant-social] Failed to start server:', err);
      process.exitCode = 1;
    });
}
