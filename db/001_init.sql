-- QuantSocial Isolated PostgreSQL Schema (ADR-001)
-- Covers: Shared ATProto PDS Graph (Wave + Gram), QuanTube VOD/Live, QuantMax Lobbies, QuantAds 70/30 Settlements
CREATE SCHEMA IF NOT EXISTS quant_social;

CREATE TABLE IF NOT EXISTS quant_social.atproto_accounts (
  did TEXT PRIMARY KEY,
  quant_user_id TEXT NOT NULL UNIQUE,
  handle TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quant_social.atproto_follows (
  follower_did TEXT NOT NULL REFERENCES quant_social.atproto_accounts(did) ON DELETE CASCADE,
  subject_did TEXT NOT NULL REFERENCES quant_social.atproto_accounts(did) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_did, subject_did)
);

CREATE TABLE IF NOT EXISTS quant_social.tube_videos (
  video_id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  duration_seconds INTEGER NOT NULL,
  codec_family TEXT NOT NULL CHECK (codec_family IN ('av01', 'vp09', 'avc1')),
  music_dock_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quant_social.ads_campaigns (
  campaign_id TEXT PRIMARY KEY,
  advertiser_id TEXT NOT NULL,
  name TEXT NOT NULL,
  bid_cpm_micros BIGINT NOT NULL CHECK (bid_cpm_micros > 0),
  total_budget_micros BIGINT NOT NULL CHECK (total_budget_micros > 0),
  spent_micros BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quant_social.ads_settlements (
  auction_id TEXT PRIMARY KEY,
  campaign_id TEXT NOT NULL REFERENCES quant_social.ads_campaigns(campaign_id),
  creator_id TEXT NOT NULL,
  clearing_micros BIGINT NOT NULL,
  creator_payout_micros BIGINT NOT NULL,
  platform_treasury_micros BIGINT NOT NULL,
  CHECK (creator_payout_micros + platform_treasury_micros = clearing_micros),
  settled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
