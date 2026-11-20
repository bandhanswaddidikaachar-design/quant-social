import { createHmac, randomUUID } from 'node:crypto';

export class QuantAdsError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'QuantAdsError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export type AdPlacement = 'wave_feed' | 'gram_reel' | 'tube_preroll' | 'max_lobby';
export type AdCreativeFormat = 'wave_promoted' | 'reel_native' | 'tube_preroll' | 'max_banner';
export type AuctionType = 'second_price' | 'first_price';
export type OpenRtbVersion = '2.5' | '3.0';
export type CampaignStatus = 'active' | 'paused' | 'exhausted';
export type PacingMode = 'asap' | 'even';

export interface AdCreative {
  title: string;
  mediaUrl: string;
  clickUrl: string;
  format: AdCreativeFormat;
}

export interface CampaignTargeting {
  geos: string[];
  categories: string[];
  placements: AdPlacement[];
}

export interface FrequencyCapRule {
  maxImpressionsPerUser: number;
  windowSeconds: number;
}

export interface AdCampaign {
  campaignId: string;
  advertiserId: string;
  name: string;
  currency: string;
  status: CampaignStatus;
  pacingMode: PacingMode;
  bidCpmMicros: number;
  totalBudgetMicros: number;
  dailyBudgetMicros: number;
  spentTotalMicros: number;
  spentTodayMicros: number;
  reservedMicros: number;
  budgetDayKey: string;
  basePredictedCtr: number;
  targeting: CampaignTargeting;
  frequencyCap: FrequencyCapRule | null;
  creative: AdCreative;
  impressions: number;
  clicks: number;
  createdAt: string;
}

export interface CreateCampaignInput {
  advertiserId: string;
  name: string;
  currency?: string;
  bidCpmMicros: number;
  totalBudgetMicros: number;
  dailyBudgetMicros?: number;
  pacingMode?: PacingMode;
  basePredictedCtr?: number;
  targeting?: {
    geos?: string[];
    categories?: string[];
    placements?: AdPlacement[];
  };
  frequencyCap?: FrequencyCapRule | null;
  creative: AdCreative;
}

export interface AuctionRequestInput {
  auctionId?: string;
  openRtbVersion?: OpenRtbVersion;
  auctionType?: AuctionType;
  placement: AdPlacement;
  creatorId: string;
  viewerUserId: string;
  geo: string;
  categories?: string[];
  floorCpmMicros?: number;
  predictedCtrByCampaign?: Record<string, number>;
  viewerInterestWeights?: Record<string, number>;
}

export interface ScoredBid {
  bidId: string;
  campaignId: string;
  advertiserId: string;
  bidCpmMicros: number;
  predictedCtr: number;
  /** OpenRTB eCPM ranking score: bidCpmMicros * predictedCtr */
  eCpmScore: number;
  creative: AdCreative;
}

export interface RejectedBidReason {
  campaignId: string;
  reason:
    | 'CAMPAIGN_NOT_ACTIVE'
    | 'GEO_MISMATCH'
    | 'CATEGORY_MISMATCH'
    | 'PLACEMENT_MISMATCH'
    | 'FREQUENCY_CAP_REACHED'
    | 'BUDGET_EXHAUSTED'
    | 'DAILY_BUDGET_EXHAUSTED'
    | 'PACING_THROTTLED'
    | 'BELOW_FLOOR';
}

export interface OpenRtbAuctionResult {
  auctionId: string;
  openRtbVersion: OpenRtbVersion;
  openRtbAt: 1 | 2;
  auctionType: AuctionType;
  status: 'won' | 'no_bid';
  placement: AdPlacement;
  creatorId: string;
  viewerUserId: string;
  geo: string;
  floorCpmMicros: number;
  winner: ScoredBid | null;
  runnerUp: ScoredBid | null;
  clearingCpmMicros: number;
  clearingImpressionMicros: number;
  rankedBids: ScoredBid[];
  rejected: RejectedBidReason[];
  settled: boolean;
  createdAt: string;
}

export interface SettleAuctionInput {
  eventType?: 'impression' | 'click';
  clickBonusMicros?: number;
}

export interface QuantPayAdSettlementEnvelope {
  settlementId: string;
  protocol: 'quantpay.settlement.v1';
  cloudEventType: 'quant.social.ads.settled';
  idempotencyKey: string;
  auctionId: string;
  campaignId: string;
  advertiserId: string;
  creatorId: string;
  currency: string;
  eventType: 'impression' | 'click';
  grossAmountMicros: number;
  creatorPayoutMicros: number;
  platformTreasuryMicros: number;
  splitRatio: '70/30';
  debitAccount: string;
  creditLegs: [
    { account: string; role: 'creator_payout'; amountMicros: number },
    { account: string; role: 'platform_treasury'; amountMicros: number },
  ];
  signature: string;
  settledAt: string;
}

export interface SettleAuctionResult {
  settlement: QuantPayAdSettlementEnvelope;
  idempotentReplay: boolean;
  campaignRemainingBudgetMicros: number;
  campaignStatus: CampaignStatus;
}

export interface ClickHouseAdEventFactRow {
  event_date: string;
  event_time: string;
  auction_id: string;
  settlement_id: string;
  campaign_id: string;
  advertiser_id: string;
  creator_id: string;
  viewer_user_id: string;
  placement: AdPlacement;
  geo: string;
  event_type: 'impression' | 'click';
  clearing_cpm_micros: number;
  predicted_ctr: number;
  ecpm_score: number;
  gross_micros: number;
  creator_payout_micros: number;
  platform_treasury_micros: number;
}

export interface AdsAnalyticsGroupMetric {
  key: string;
  impressions: number;
  clicks: number;
  ctr: number;
  grossRevenueMicros: number;
  creatorPayoutMicros: number;
  platformTreasuryMicros: number;
}

export interface ClickHouseAnalyticsSummary {
  engine: 'clickhouse-mergetree-compatible';
  table: 'quant_ads.ad_events_fact';
  totals: {
    totalAuctions: number;
    wonAuctions: number;
    noBidAuctions: number;
    fillRate: number;
    impressions: number;
    clicks: number;
    ctr: number;
    grossRevenueMicros: number;
    creatorPayoutMicros: number;
    platformTreasuryMicros: number;
    avgClearingCpmMicros: number;
    effectiveEcpmMicros: number;
  };
  byCampaign: AdsAnalyticsGroupMetric[];
  byCreator: AdsAnalyticsGroupMetric[];
  byPlacement: AdsAnalyticsGroupMetric[];
  byGeo: AdsAnalyticsGroupMetric[];
  factRowsCount: number;
  recentFactRows: ClickHouseAdEventFactRow[];
  clickhouseTableDdl: string;
}

const DEFAULT_FLOOR_CPM_MICROS = 100_000; // 0.10 currency units per 1000 impressions
const CREATOR_REVENUE_SHARE_PCT = 70;

const CLICKHOUSE_AD_EVENTS_DDL = `CREATE TABLE IF NOT EXISTS quant_ads.ad_events_fact (
  event_date Date,
  event_time DateTime64(3, 'UTC'),
  auction_id String,
  settlement_id String,
  campaign_id String,
  advertiser_id String,
  creator_id String,
  viewer_user_id String,
  placement LowCardinality(String),
  geo LowCardinality(String),
  event_type LowCardinality(String),
  clearing_cpm_micros Int64,
  predicted_ctr Float64,
  ecpm_score Float64,
  gross_micros Int64,
  creator_payout_micros Int64,
  platform_treasury_micros Int64
) ENGINE = MergeTree()
PARTITION BY toYYYYMM(event_date)
ORDER BY (event_date, campaign_id, creator_id, auction_id);`;

function utcDayKey(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function clampCtr(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 0.001;
  return Math.min(1, Math.max(0.0001, raw));
}

/**
 * QuantAds Exchange Engine modeled on Prebid Server (Apache-2.0), OpenAdServer (Apache-2.0),
 * and ClickHouse (Apache-2.0). Implements self-serve campaign budget pacing & fail-closed
 * exhaustion checks, OpenRTB 2.5/3.0 second-price/first-price eCPM auctions (`bidCpm * predictedCtr`),
 * atomic idempotent 70/30 Creator/Platform `QuantPay` settlement, and ClickHouse analytics export.
 */
export class QuantAdsExchangeEngine {
  private readonly now: () => number;
  private readonly settlementSigningSecret: string;

  private readonly campaigns = new Map<string, AdCampaign>();
  private readonly auctions = new Map<string, OpenRtbAuctionResult>();
  private readonly settlementsByAuctionId = new Map<string, QuantPayAdSettlementEnvelope>();
  private readonly frequencyLog = new Map<string, number[]>(); // `${campaignId}:${viewerUserId}` -> timestamps ms
  private readonly factRows: ClickHouseAdEventFactRow[] = [];

  constructor(options: { now?: () => number; settlementSigningSecret?: string } = {}) {
    this.now = options.now ?? (() => Date.now());
    this.settlementSigningSecret = options.settlementSigningSecret ?? 'quantads-quantpay-settlement-hmac-v3';
  }

  createCampaign(input: CreateCampaignInput): AdCampaign {
    const advertiserId = input.advertiserId?.trim();
    if (!advertiserId) {
      throw new QuantAdsError('INVALID_ADVERTISER', 'advertiserId is required', 400);
    }
    const name = input.name?.trim();
    if (!name) {
      throw new QuantAdsError('INVALID_CAMPAIGN_NAME', 'Campaign name is required', 400);
    }
    if (!Number.isSafeInteger(input.bidCpmMicros) || input.bidCpmMicros < 1000) {
      throw new QuantAdsError(
        'INVALID_BID_CPM',
        'bidCpmMicros must be a safe integer >= 1000 (at least 1 micro per impression)',
        400,
      );
    }
    if (!Number.isSafeInteger(input.totalBudgetMicros) || input.totalBudgetMicros <= 0) {
      throw new QuantAdsError('INVALID_BUDGET', 'totalBudgetMicros must be a positive safe integer', 400);
    }
    const dailyBudgetMicros = input.dailyBudgetMicros ?? input.totalBudgetMicros;
    if (!Number.isSafeInteger(dailyBudgetMicros) || dailyBudgetMicros <= 0 || dailyBudgetMicros > input.totalBudgetMicros) {
      throw new QuantAdsError(
        'INVALID_DAILY_BUDGET',
        'dailyBudgetMicros must be a positive safe integer <= totalBudgetMicros',
        400,
      );
    }
    if (!input.creative?.title?.trim() || !input.creative?.mediaUrl?.trim() || !input.creative?.clickUrl?.trim()) {
      throw new QuantAdsError('INVALID_CREATIVE', 'Creative title, mediaUrl, and clickUrl are required', 400);
    }

    let frequencyCap: FrequencyCapRule | null = null;
    if (input.frequencyCap) {
      if (
        !Number.isInteger(input.frequencyCap.maxImpressionsPerUser) ||
        input.frequencyCap.maxImpressionsPerUser <= 0 ||
        !Number.isInteger(input.frequencyCap.windowSeconds) ||
        input.frequencyCap.windowSeconds <= 0
      ) {
        throw new QuantAdsError(
          'INVALID_FREQUENCY_CAP',
          'frequencyCap requires positive integers maxImpressionsPerUser and windowSeconds',
          400,
        );
      }
      frequencyCap = {
        maxImpressionsPerUser: input.frequencyCap.maxImpressionsPerUser,
        windowSeconds: input.frequencyCap.windowSeconds,
      };
    }

    const nowMs = this.now();
    const campaignId = `cmp_${randomUUID().replace(/-/g, '').slice(0, 14)}`;
    const minImpressionCost = Math.max(1, Math.floor(input.bidCpmMicros / 1000));

    const campaign: AdCampaign = {
      campaignId,
      advertiserId,
      name,
      currency: (input.currency?.trim() || 'INR').toUpperCase(),
      status: input.totalBudgetMicros >= minImpressionCost ? 'active' : 'exhausted',
      pacingMode: input.pacingMode ?? 'asap',
      bidCpmMicros: input.bidCpmMicros,
      totalBudgetMicros: input.totalBudgetMicros,
      dailyBudgetMicros,
      spentTotalMicros: 0,
      spentTodayMicros: 0,
      reservedMicros: 0,
      budgetDayKey: utcDayKey(nowMs),
      basePredictedCtr: clampCtr(input.basePredictedCtr ?? 0.025),
      targeting: {
        geos: (input.targeting?.geos ?? []).map((g) => g.trim().toUpperCase()).filter(Boolean),
        categories: (input.targeting?.categories ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean),
        placements: [...(input.targeting?.placements ?? [])],
      },
      frequencyCap,
      creative: {
        title: input.creative.title.trim(),
        mediaUrl: input.creative.mediaUrl.trim(),
        clickUrl: input.creative.clickUrl.trim(),
        format: input.creative.format,
      },
      impressions: 0,
      clicks: 0,
      createdAt: new Date(nowMs).toISOString(),
    };

    this.campaigns.set(campaignId, campaign);
    return this.cloneCampaign(campaign);
  }

  getCampaign(campaignId: string): AdCampaign {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign) {
      throw new QuantAdsError('CAMPAIGN_NOT_FOUND', `Campaign "${campaignId}" not found`, 404);
    }
    this.rolloverDailyBudgetIfNeeded(campaign, this.now());
    return this.cloneCampaign(campaign);
  }

  listCampaigns(advertiserId?: string): AdCampaign[] {
    const nowMs = this.now();
    return [...this.campaigns.values()]
      .filter((c) => (!advertiserId ? true : c.advertiserId === advertiserId))
      .map((c) => {
        this.rolloverDailyBudgetIfNeeded(c, nowMs);
        return this.cloneCampaign(c);
      });
  }

  pauseCampaign(campaignId: string): AdCampaign {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign) {
      throw new QuantAdsError('CAMPAIGN_NOT_FOUND', `Campaign "${campaignId}" not found`, 404);
    }
    if (campaign.status !== 'exhausted') {
      campaign.status = 'paused';
    }
    return this.cloneCampaign(campaign);
  }

  /**
   * Executes an OpenRTB 2.5 / 3.0 Second-Price or First-Price auction scoring bids
   * by `eCPM = bidCpmMicros * predictedCtr` with fail-closed budget exhaustion,
   * pacing, targeting, and frequency cap checks.
   */
  runAuction(input: AuctionRequestInput): OpenRtbAuctionResult {
    const creatorId = input.creatorId?.trim();
    if (!creatorId) {
      throw new QuantAdsError('INVALID_CREATOR_ID', 'creatorId is required for ad auction', 400);
    }
    const viewerUserId = input.viewerUserId?.trim();
    if (!viewerUserId) {
      throw new QuantAdsError('INVALID_VIEWER_ID', 'viewerUserId is required for ad auction', 400);
    }
    const geo = input.geo?.trim().toUpperCase();
    if (!geo) {
      throw new QuantAdsError('INVALID_GEO', 'geo is required for ad auction', 400);
    }

    const auctionId = input.auctionId?.trim() || `auc_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    if (this.auctions.has(auctionId)) {
      throw new QuantAdsError('DUPLICATE_AUCTION_ID', `Auction "${auctionId}" already exists`, 409);
    }

    const openRtbVersion: OpenRtbVersion = input.openRtbVersion ?? '2.5';
    const auctionType: AuctionType = input.auctionType ?? 'second_price';
    const openRtbAt: 1 | 2 = auctionType === 'first_price' ? 1 : 2;
    const floorCpmMicros = input.floorCpmMicros ?? DEFAULT_FLOOR_CPM_MICROS;
    if (!Number.isSafeInteger(floorCpmMicros) || floorCpmMicros < 1000) {
      throw new QuantAdsError('INVALID_FLOOR_CPM', 'floorCpmMicros must be a safe integer >= 1000', 400);
    }

    const requestCategories = new Set(
      (input.categories ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean),
    );
    const nowMs = this.now();
    const rankedBids: ScoredBid[] = [];
    const rejected: RejectedBidReason[] = [];

    for (const campaign of this.campaigns.values()) {
      this.rolloverDailyBudgetIfNeeded(campaign, nowMs);

      if (campaign.status !== 'active') {
        rejected.push({ campaignId: campaign.campaignId, reason: 'CAMPAIGN_NOT_ACTIVE' });
        continue;
      }

      // Targeting checks
      if (campaign.targeting.geos.length > 0 && !campaign.targeting.geos.includes(geo)) {
        rejected.push({ campaignId: campaign.campaignId, reason: 'GEO_MISMATCH' });
        continue;
      }
      if (
        campaign.targeting.placements.length > 0 &&
        !campaign.targeting.placements.includes(input.placement)
      ) {
        rejected.push({ campaignId: campaign.campaignId, reason: 'PLACEMENT_MISMATCH' });
        continue;
      }
      if (campaign.targeting.categories.length > 0) {
        const hasIntersection = campaign.targeting.categories.some((c) => requestCategories.has(c));
        if (!hasIntersection) {
          rejected.push({ campaignId: campaign.campaignId, reason: 'CATEGORY_MISMATCH' });
          continue;
        }
      }

      // Frequency cap check
      if (campaign.frequencyCap && this.isFrequencyCapped(campaign, viewerUserId, nowMs)) {
        rejected.push({ campaignId: campaign.campaignId, reason: 'FREQUENCY_CAP_REACHED' });
        continue;
      }

      // Floor check
      if (campaign.bidCpmMicros < floorCpmMicros) {
        rejected.push({ campaignId: campaign.campaignId, reason: 'BELOW_FLOOR' });
        continue;
      }

      // Fail-closed budget & pacing checks (worst-case reservation at campaign's own bid)
      const maxImpressionCost = Math.max(1, Math.floor(campaign.bidCpmMicros / 1000));
      const availableTotal = campaign.totalBudgetMicros - campaign.spentTotalMicros - campaign.reservedMicros;
      if (availableTotal < maxImpressionCost) {
        if (campaign.reservedMicros === 0 && availableTotal < maxImpressionCost) {
          campaign.status = 'exhausted';
        }
        rejected.push({ campaignId: campaign.campaignId, reason: 'BUDGET_EXHAUSTED' });
        continue;
      }

      const availableDaily = campaign.dailyBudgetMicros - campaign.spentTodayMicros - campaign.reservedMicros;
      if (availableDaily < maxImpressionCost) {
        rejected.push({ campaignId: campaign.campaignId, reason: 'DAILY_BUDGET_EXHAUSTED' });
        continue;
      }

      if (campaign.pacingMode === 'even' && this.isPacingThrottled(campaign, maxImpressionCost, nowMs)) {
        rejected.push({ campaignId: campaign.campaignId, reason: 'PACING_THROTTLED' });
        continue;
      }

      // Compute predicted CTR and eCPM = bidCpm * predictedCtr
      const predictedCtr = this.estimatePredictedCtr(
        campaign,
        requestCategories,
        input.predictedCtrByCampaign,
        input.viewerInterestWeights,
      );
      const eCpmScore = campaign.bidCpmMicros * predictedCtr;

      rankedBids.push({
        bidId: `bid_${randomUUID().replace(/-/g, '').slice(0, 12)}`,
        campaignId: campaign.campaignId,
        advertiserId: campaign.advertiserId,
        bidCpmMicros: campaign.bidCpmMicros,
        predictedCtr,
        eCpmScore,
        creative: { ...campaign.creative },
      });
    }

    // Rank bids descending by eCpmScore (`bidCpm * predictedCtr`)
    rankedBids.sort(
      (a, b) =>
        b.eCpmScore - a.eCpmScore ||
        b.bidCpmMicros - a.bidCpmMicros ||
        a.campaignId.localeCompare(b.campaignId),
    );

    const winner = rankedBids[0] ?? null;
    const runnerUp = rankedBids[1] ?? null;
    let clearingCpmMicros = 0;
    let clearingImpressionMicros = 0;

    if (winner) {
      if (auctionType === 'first_price') {
        clearingCpmMicros = winner.bidCpmMicros;
      } else if (runnerUp) {
        // Generalized Second-Price (GSP) clearing price for eCPM-ranked auctions:
        // Minimum bid needed for winner to just beat runner-up's eCPM + 1 micro, bounded by [floor, winner.bid]
        const gspMinBid = Math.ceil(runnerUp.eCpmScore / winner.predictedCtr) + 1;
        clearingCpmMicros = Math.min(winner.bidCpmMicros, Math.max(floorCpmMicros, gspMinBid));
      } else {
        clearingCpmMicros = Math.min(winner.bidCpmMicros, floorCpmMicros);
      }

      clearingImpressionMicros = Math.max(1, Math.floor(clearingCpmMicros / 1000));

      // Fail-closed reserve winning impression cost immediately on campaign
      const winnerCampaign = this.campaigns.get(winner.campaignId)!;
      winnerCampaign.reservedMicros += clearingImpressionMicros;
    }

    const result: OpenRtbAuctionResult = {
      auctionId,
      openRtbVersion,
      openRtbAt,
      auctionType,
      status: winner ? 'won' : 'no_bid',
      placement: input.placement,
      creatorId,
      viewerUserId,
      geo,
      floorCpmMicros,
      winner,
      runnerUp,
      clearingCpmMicros,
      clearingImpressionMicros,
      rankedBids,
      rejected,
      settled: false,
      createdAt: new Date(nowMs).toISOString(),
    };

    this.auctions.set(auctionId, result);
    return structuredClone(result);
  }

  /**
   * Atomically settles a won auction impression or click, computing exact integer
   * 70% Creator Payout / 30% Platform Treasury splits for `QuantPay`.
   * Strictly idempotent by `auctionId` — zero double-settlement!
   */
  settleAuction(auctionId: string, input: SettleAuctionInput = {}): SettleAuctionResult {
    const auction = this.auctions.get(auctionId);
    if (!auction) {
      throw new QuantAdsError('AUCTION_NOT_FOUND', `Auction "${auctionId}" not found`, 404);
    }
    if (auction.status !== 'won' || !auction.winner) {
      throw new QuantAdsError('AUCTION_NO_WINNER', `Auction "${auctionId}" had no winning bid to settle`, 409);
    }

    const campaign = this.campaigns.get(auction.winner.campaignId)!;

    // Idempotency guarantee: replay returns exact prior settlement with zero side effects
    const existing = this.settlementsByAuctionId.get(auctionId);
    if (existing) {
      return {
        settlement: structuredClone(existing),
        idempotentReplay: true,
        campaignRemainingBudgetMicros: campaign.totalBudgetMicros - campaign.spentTotalMicros,
        campaignStatus: campaign.status,
      };
    }

    const eventType: 'impression' | 'click' = input.eventType ?? 'impression';
    const clickBonusMicros = eventType === 'click' ? (input.clickBonusMicros ?? 0) : 0;
    if (!Number.isSafeInteger(clickBonusMicros) || clickBonusMicros < 0) {
      throw new QuantAdsError('INVALID_CLICK_BONUS', 'clickBonusMicros must be a non-negative safe integer', 400);
    }

    const nowMs = this.now();
    this.rolloverDailyBudgetIfNeeded(campaign, nowMs);

    const grossAmountMicros = auction.clearingImpressionMicros + clickBonusMicros;
    const unreservedTotalAvailable =
      campaign.totalBudgetMicros - campaign.spentTotalMicros - (campaign.reservedMicros - auction.clearingImpressionMicros);
    if (grossAmountMicros > unreservedTotalAvailable) {
      throw new QuantAdsError(
        'BUDGET_EXHAUSTED',
        `Campaign "${campaign.campaignId}" lacks remaining budget for settlement (${grossAmountMicros} > ${unreservedTotalAvailable})`,
        409,
      );
    }

    // Exact integer 70% Creator / 30% Platform split — zero floating-point drift!
    const creatorPayoutMicros = Math.floor((grossAmountMicros * CREATOR_REVENUE_SHARE_PCT) / 100);
    const platformTreasuryMicros = grossAmountMicros - creatorPayoutMicros;

    // Atomic state commit
    campaign.reservedMicros = Math.max(0, campaign.reservedMicros - auction.clearingImpressionMicros);
    campaign.spentTotalMicros += grossAmountMicros;
    campaign.spentTodayMicros += grossAmountMicros;
    campaign.impressions += 1;
    if (eventType === 'click') {
      campaign.clicks += 1;
    }

    const remainingTotal = campaign.totalBudgetMicros - campaign.spentTotalMicros;
    const minNextImpression = Math.max(1, Math.floor(campaign.bidCpmMicros / 1000));
    if (remainingTotal < minNextImpression && campaign.reservedMicros === 0) {
      campaign.status = 'exhausted';
    }

    this.recordFrequencyImpression(campaign.campaignId, auction.viewerUserId, nowMs);

    const settledAt = new Date(nowMs).toISOString();
    const settlementId = `qpay_ads_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const idempotencyKey = `quantads:settle:${auctionId}`;

    const signingInput = [
      settlementId,
      idempotencyKey,
      auctionId,
      campaign.campaignId,
      auction.creatorId,
      campaign.currency,
      String(grossAmountMicros),
      String(creatorPayoutMicros),
      String(platformTreasuryMicros),
      settledAt,
    ].join('|');

    const signature = createHmac('sha256', this.settlementSigningSecret)
      .update(signingInput, 'utf8')
      .digest('hex');

    const settlement: QuantPayAdSettlementEnvelope = {
      settlementId,
      protocol: 'quantpay.settlement.v1',
      cloudEventType: 'quant.social.ads.settled',
      idempotencyKey,
      auctionId,
      campaignId: campaign.campaignId,
      advertiserId: campaign.advertiserId,
      creatorId: auction.creatorId,
      currency: campaign.currency,
      eventType,
      grossAmountMicros,
      creatorPayoutMicros,
      platformTreasuryMicros,
      splitRatio: '70/30',
      debitAccount: `advertiser:${campaign.advertiserId}:ad_budget:${campaign.currency}`,
      creditLegs: [
        {
          account: `creator:${auction.creatorId}:ad_earnings:${campaign.currency}`,
          role: 'creator_payout',
          amountMicros: creatorPayoutMicros,
        },
        {
          account: `treasury:quantads:exchange:${campaign.currency}`,
          role: 'platform_treasury',
          amountMicros: platformTreasuryMicros,
        },
      ],
      signature,
      settledAt,
    };

    auction.settled = true;
    this.settlementsByAuctionId.set(auctionId, settlement);

    this.factRows.push({
      event_date: settledAt.slice(0, 10),
      event_time: settledAt,
      auction_id: auctionId,
      settlement_id: settlementId,
      campaign_id: campaign.campaignId,
      advertiser_id: campaign.advertiserId,
      creator_id: auction.creatorId,
      viewer_user_id: auction.viewerUserId,
      placement: auction.placement,
      geo: auction.geo,
      event_type: eventType,
      clearing_cpm_micros: auction.clearingCpmMicros,
      predicted_ctr: auction.winner.predictedCtr,
      ecpm_score: auction.winner.eCpmScore,
      gross_micros: grossAmountMicros,
      creator_payout_micros: creatorPayoutMicros,
      platform_treasury_micros: platformTreasuryMicros,
    });

    return {
      settlement: structuredClone(settlement),
      idempotentReplay: false,
      campaignRemainingBudgetMicros: remainingTotal,
      campaignStatus: campaign.status,
    };
  }

  getAnalytics(
    filter: { campaignId?: string; creatorId?: string; placement?: AdPlacement; geo?: string } = {},
  ): ClickHouseAnalyticsSummary {
    const normalizedGeo = filter.geo?.trim().toUpperCase();
    const filteredAuctions = [...this.auctions.values()].filter((a) => {
      if (filter.campaignId && a.winner?.campaignId !== filter.campaignId) return false;
      if (filter.creatorId && a.creatorId !== filter.creatorId) return false;
      if (filter.placement && a.placement !== filter.placement) return false;
      if (normalizedGeo && a.geo !== normalizedGeo) return false;
      return true;
    });

    const filteredRows = this.factRows.filter((row) => {
      if (filter.campaignId && row.campaign_id !== filter.campaignId) return false;
      if (filter.creatorId && row.creator_id !== filter.creatorId) return false;
      if (filter.placement && row.placement !== filter.placement) return false;
      if (normalizedGeo && row.geo !== normalizedGeo) return false;
      return true;
    });

    const totalAuctions = filteredAuctions.length;
    const wonAuctions = filteredAuctions.filter((a) => a.status === 'won').length;
    const noBidAuctions = totalAuctions - wonAuctions;
    const fillRate = totalAuctions > 0 ? Number((wonAuctions / totalAuctions).toFixed(4)) : 0;

    let impressions = 0;
    let clicks = 0;
    let grossRevenueMicros = 0;
    let creatorPayoutMicros = 0;
    let platformTreasuryMicros = 0;
    let clearingCpmSum = 0;

    for (const row of filteredRows) {
      impressions += 1;
      if (row.event_type === 'click') clicks += 1;
      grossRevenueMicros += row.gross_micros;
      creatorPayoutMicros += row.creator_payout_micros;
      platformTreasuryMicros += row.platform_treasury_micros;
      clearingCpmSum += row.clearing_cpm_micros;
    }

    const ctr = impressions > 0 ? Number((clicks / impressions).toFixed(4)) : 0;
    const avgClearingCpmMicros = impressions > 0 ? Math.round(clearingCpmSum / impressions) : 0;
    const effectiveEcpmMicros = impressions > 0 ? Math.round((grossRevenueMicros * 1000) / impressions) : 0;

    return {
      engine: 'clickhouse-mergetree-compatible',
      table: 'quant_ads.ad_events_fact',
      totals: {
        totalAuctions,
        wonAuctions,
        noBidAuctions,
        fillRate,
        impressions,
        clicks,
        ctr,
        grossRevenueMicros,
        creatorPayoutMicros,
        platformTreasuryMicros,
        avgClearingCpmMicros,
        effectiveEcpmMicros,
      },
      byCampaign: this.aggregateFactRows(filteredRows, (r) => r.campaign_id),
      byCreator: this.aggregateFactRows(filteredRows, (r) => r.creator_id),
      byPlacement: this.aggregateFactRows(filteredRows, (r) => r.placement),
      byGeo: this.aggregateFactRows(filteredRows, (r) => r.geo),
      factRowsCount: filteredRows.length,
      recentFactRows: filteredRows.slice(-50).map((r) => ({ ...r })),
      clickhouseTableDdl: CLICKHOUSE_AD_EVENTS_DDL,
    };
  }

  getStats(): { campaigns: number; activeCampaigns: number; auctions: number; settlements: number } {
    let activeCampaigns = 0;
    for (const c of this.campaigns.values()) {
      if (c.status === 'active') activeCampaigns++;
    }
    return {
      campaigns: this.campaigns.size,
      activeCampaigns,
      auctions: this.auctions.size,
      settlements: this.settlementsByAuctionId.size,
    };
  }

  private estimatePredictedCtr(
    campaign: AdCampaign,
    requestCategories: Set<string>,
    overrides?: Record<string, number>,
    viewerInterestWeights?: Record<string, number>,
  ): number {
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, campaign.campaignId)) {
      return clampCtr(overrides[campaign.campaignId]!);
    }

    let ctr = campaign.basePredictedCtr;
    if (viewerInterestWeights) {
      let netInterest = 0;
      const relevantTags =
        campaign.targeting.categories.length > 0 ? campaign.targeting.categories : [...requestCategories];
      for (const tag of relevantTags) {
        netInterest += viewerInterestWeights[tag] ?? 0;
      }
      if (netInterest > 0) {
        // Positive cross-app interest signals lift predicted CTR (bounded boost)
        ctr *= 1 + Math.min(1.5, netInterest * 0.15);
      } else if (netInterest < 0) {
        ctr *= Math.max(0.25, 1 + netInterest * 0.1);
      }
    }
    return clampCtr(ctr);
  }

  private rolloverDailyBudgetIfNeeded(campaign: AdCampaign, nowMs: number): void {
    const today = utcDayKey(nowMs);
    if (campaign.budgetDayKey !== today) {
      campaign.budgetDayKey = today;
      campaign.spentTodayMicros = 0;
    }
  }

  private isPacingThrottled(campaign: AdCampaign, nextCostMicros: number, nowMs: number): boolean {
    const date = new Date(nowMs);
    const secondsIntoDay =
      date.getUTCHours() * 3600 + date.getUTCMinutes() * 60 + date.getUTCSeconds();
    // Minimum 1-hour bucket (1/24 of day) so campaigns can serve at day start, +10% burst tolerance
    const elapsedFraction = Math.min(1, Math.max(1 / 24, (secondsIntoDay + 1) / 86_400));
    const pacingAllowance = Math.ceil(campaign.dailyBudgetMicros * elapsedFraction * 1.1);
    const projectedDailySpend = campaign.spentTodayMicros + campaign.reservedMicros + nextCostMicros;
    return projectedDailySpend > pacingAllowance;
  }

  private isFrequencyCapped(campaign: AdCampaign, viewerUserId: string, nowMs: number): boolean {
    const cap = campaign.frequencyCap;
    if (!cap) return false;
    const key = `${campaign.campaignId}:${viewerUserId}`;
    const timestamps = this.frequencyLog.get(key);
    if (!timestamps || timestamps.length === 0) return false;
    const cutoff = nowMs - cap.windowSeconds * 1000;
    const recent = timestamps.filter((ts) => ts > cutoff);
    this.frequencyLog.set(key, recent);
    return recent.length >= cap.maxImpressionsPerUser;
  }

  private recordFrequencyImpression(campaignId: string, viewerUserId: string, nowMs: number): void {
    const key = `${campaignId}:${viewerUserId}`;
    const existing = this.frequencyLog.get(key) ?? [];
    existing.push(nowMs);
    this.frequencyLog.set(key, existing);
  }

  private aggregateFactRows(
    rows: ClickHouseAdEventFactRow[],
    keyFn: (row: ClickHouseAdEventFactRow) => string,
  ): AdsAnalyticsGroupMetric[] {
    const buckets = new Map<
      string,
      { impressions: number; clicks: number; gross: number; creator: number; treasury: number }
    >();
    for (const row of rows) {
      const key = keyFn(row);
      const bucket = buckets.get(key) ?? {
        impressions: 0,
        clicks: 0,
        gross: 0,
        creator: 0,
        treasury: 0,
      };
      bucket.impressions += 1;
      if (row.event_type === 'click') bucket.clicks += 1;
      bucket.gross += row.gross_micros;
      bucket.creator += row.creator_payout_micros;
      bucket.treasury += row.platform_treasury_micros;
      buckets.set(key, bucket);
    }

    return [...buckets.entries()]
      .map(([key, b]) => ({
        key,
        impressions: b.impressions,
        clicks: b.clicks,
        ctr: b.impressions > 0 ? Number((b.clicks / b.impressions).toFixed(4)) : 0,
        grossRevenueMicros: b.gross,
        creatorPayoutMicros: b.creator,
        platformTreasuryMicros: b.treasury,
      }))
      .sort((a, b) => b.grossRevenueMicros - a.grossRevenueMicros || a.key.localeCompare(b.key));
  }

  private cloneCampaign(campaign: AdCampaign): AdCampaign {
    return structuredClone(campaign);
  }
}
