import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  QuantAdsExchangeEngine,
  QuantMaxGamingEngine,
  QuantSocialGraphEngine,
  QuanTubeEngine,
  createQuantSocialServer,
  type FirehoseEvent,
  type LudoMatchState,
  type QuantSocialServerInstance,
  type WerewolfMatchState,
} from '../src/index.js';

describe('QuantSocialGraphEngine (Shared ATProto Graph for QuantWave & QuantGram)', () => {
  it('bridges unified did:plc + @handle.quantrinity.in to quantUserId with verifiable Ed25519 repo chain', () => {
    const social = new QuantSocialGraphEngine();
    const alice = social.createAccount({
      quantUserId: 'usr_alice_001',
      handle: '@alice',
      displayName: 'Alice Quant',
    });

    expect(alice.did).toMatch(/^did:plc:[a-z2-7]{24}$/);
    expect(alice.handle).toBe('alice.quantrinity.in');
    expect(alice.displayHandle).toBe('@alice.quantrinity.in');
    expect(alice.quantUserId).toBe('usr_alice_001');
    expect(social.resolveAccount('usr_alice_001').did).toBe(alice.did);
    expect(social.resolveAccount('@alice.quantrinity.in').did).toBe(alice.did);

    // Duplicate handle or userId must fail
    expect(() => social.createAccount({ quantUserId: 'usr_alice_001', handle: 'alice2' })).toThrow(
      /already has an ATProto account/,
    );
    expect(() => social.createAccount({ quantUserId: 'usr_alice_002', handle: 'alice' })).toThrow(
      /already registered/,
    );

    const post = social.publishWavePost({
      author: alice.did,
      text: 'Booting QuantSocial on ATProto! #quantos #atproto',
    });

    expect(social.verifyRecordSignature(post.uri)).toBe(true);
    const chain = social.verifyRepoChain(alice.did);
    expect(chain.valid).toBe(true);
    expect(chain.recordCount).toBe(2); // genesis profile + post
  });

  it('uses ONE shared follow graph powering BOTH QuantWave (threads/quotes/communities/Audio Spaces) and QuantGram (Reels/Stories/QuantCooks WASM)', () => {
    let fakeNow = Date.parse('2026-11-20T00:00:00.000Z');
    const social = new QuantSocialGraphEngine({ now: () => fakeNow });
    const firehoseSeen: FirehoseEvent[] = [];
    const unsubscribe = social.subscribeFirehose((evt) => firehoseSeen.push(evt));

    const creator = social.createAccount({ quantUserId: 'usr_creator', handle: 'creator' });
    const viewer = social.createAccount({ quantUserId: 'usr_viewer', handle: 'viewer' });
    const stranger = social.createAccount({ quantUserId: 'usr_stranger', handle: 'stranger' });

    const community = social.createCommunity({
      creator: creator.did,
      name: 'QuantOS Builders',
      tags: ['builders', 'rust'],
    });

    // Creator publishes Wave thread + Audio Space + QuantGram Reel (with QuantCooks WASM filter) + 24h Story
    const rootPost = social.publishWavePost({
      author: creator.did,
      text: 'Launching QuantWave live audio room! #quantos #ai',
      communityId: community.communityId,
      audioSpace: {
        title: 'QuantOS v3 Founder Townhall',
        speakerDids: [creator.did],
      },
    });
    const replyPost = social.publishWavePost({
      author: creator.did,
      text: 'Thread part 2: one ATProto graph powers Wave + Gram.',
      replyToUri: rootPost.uri,
    });
    expect(replyPost.rootUri).toBe(rootPost.uri);

    const quotePost = social.publishWavePost({
      author: creator.did,
      text: 'Quoting the launch announcement!',
      quoteUri: rootPost.uri,
    });
    expect(quotePost.quoteUri).toBe(rootPost.uri);

    const reel = social.publishGramReel({
      author: creator.did,
      mediaUrl: 'https://cdn.gram.quantrinity.in/reels/demo-9x16.mp4',
      aspectRatio: '9:16',
      durationSeconds: 42,
      caption: 'Obsidian LUT showcase #quantcooks #ai',
      carouselItems: [
        { mediaUrl: 'https://cdn.gram.quantrinity.in/slides/1.webp', mimeType: 'image/webp' },
      ],
      quantCooksFilter: {
        filterId: 'flt_obsidian_orange',
        engine: 'quantcooks-wasm',
        presetName: 'Luxury Industrial Obsidian',
        lutHash: 'sha256:9f86d081884c7d659a2feaa0c55ad015',
        intensity: 0.85,
        shaderParams: { contrast: 1.15, orangeGlow: true },
      },
    });
    expect(reel.quantCooksFilter?.engine).toBe('quantcooks-wasm');

    const story = social.publishGramStory({
      author: creator.did,
      mediaUrl: 'https://cdn.gram.quantrinity.in/stories/live.mp4',
      caption: '24h behind the scenes',
      ttlHours: 24,
    });

    social.publishGramReel({
      author: stranger.did,
      mediaUrl: 'https://cdn.gram.quantrinity.in/reels/stranger.mp4',
      caption: 'Should not appear before follow',
    });

    // Before following: viewer sees 0 items in both QuantWave & QuantGram
    expect(social.getWaveFeed(viewer.did, { includeSelf: false }).items).toHaveLength(0);
    expect(social.getGramFeed(viewer.did, { includeSelf: false }).reels).toHaveLength(0);

    // Follow creator ONCE on the shared ATProto graph
    const followRes = social.follow({ follower: viewer.did, subject: creator.did });
    expect(followRes.created).toBe(true);
    // Idempotent duplicate follow
    expect(social.follow({ follower: viewer.did, subject: creator.did }).created).toBe(false);

    // Immediately populates BOTH QuantWave AND QuantGram feeds!
    const waveFeed = social.getWaveFeed(viewer.did, { includeSelf: false });
    expect(waveFeed.items.map((i) => i.post.uri)).toContain(rootPost.uri);
    expect(waveFeed.items.find((i) => i.post.uri === rootPost.uri)?.post.audioSpace?.livekitRoomName).toMatch(
      /^quantwave-space-/,
    );

    const gramFeed = social.getGramFeed(viewer.did, { includeSelf: false });
    expect(gramFeed.reels).toHaveLength(1);
    expect(gramFeed.reels[0]?.reel.uri).toBe(reel.uri);
    expect(gramFeed.reels[0]?.reel.quantCooksFilter?.presetName).toBe('Luxury Industrial Obsidian');
    expect(gramFeed.stories).toHaveLength(1);
    expect(gramFeed.stories[0]?.story.uri).toBe(story.uri);

    // Advance clock past 24h — Story expires automatically while Reel persists
    fakeNow += 25 * 3_600_000;
    const gramFeedAfter25h = social.getGramFeed(viewer.did, { includeSelf: false });
    expect(gramFeedAfter25h.reels).toHaveLength(1);
    expect(gramFeedAfter25h.stories).toHaveLength(0);

    unsubscribe();
    expect(firehoseSeen.length).toBeGreaterThanOrEqual(8);
  });

  it('emits transactional cross-app user_interest_signals (+1 like / -1 unlike) idempotently by eventId', () => {
    const social = new QuantSocialGraphEngine();
    const creator = social.createAccount({ quantUserId: 'u_creator', handle: 'maker' });
    const fan = social.createAccount({ quantUserId: 'u_fan', handle: 'fan' });

    const reel = social.publishGramReel({
      author: creator.did,
      mediaUrl: 'https://cdn.gram.quantrinity.in/r/1.mp4',
      caption: 'Rust WASM color grading #rust #gaming',
    });

    // Like (+1)
    const liked = social.toggleLike({ actor: fan.did, targetUri: reel.uri, eventId: 'evt_like_001' });
    expect(liked.liked).toBe(true);
    expect(liked.likeCount).toBe(1);
    expect(liked.idempotentReplay).toBe(false);
    expect(liked.signal?.weight).toBe(1);
    expect(liked.signal?.sourceApp).toBe('quantgram');

    // Replay SAME eventId -> strictly idempotent, no duplicate signal or unlike!
    const replay = social.toggleLike({ actor: fan.did, targetUri: reel.uri, eventId: 'evt_like_001' });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.liked).toBe(true);
    expect(replay.likeCount).toBe(1);
    expect(social.getUserInterestProfile(fan.did).tagWeights['rust']).toBe(1);

    // Conflicting reuse of same eventId on different target must fail closed with conflict
    const wavePost = social.publishWavePost({ author: creator.did, text: 'Other #rust' });
    expect(() =>
      social.toggleLike({ actor: fan.did, targetUri: wavePost.uri, eventId: 'evt_like_001' }),
    ).toThrow(/already used/);

    // Unlike (-1)
    const unliked = social.toggleLike({ actor: fan.did, targetUri: reel.uri, eventId: 'evt_unlike_001' });
    expect(unliked.liked).toBe(false);
    expect(unliked.likeCount).toBe(0);
    expect(unliked.signal?.weight).toBe(-1);

    // Net interest score cleanly returns to 0 after +1 then -1
    const profile = social.getUserInterestProfile(fan.did);
    expect(profile.tagWeights['rust']).toBe(0);
    expect(profile.tagWeights['gaming']).toBe(0);
    expect(profile.netEngagementScore).toBe(0);
    expect(profile.signalCount).toBe(2);
  });
});

describe('QuanTubeEngine (LGPL ABR HLS Ladder, Live Ingest & QuantPay Tip Gifts)', () => {
  it('enforces LGPL-only codecs and generates valid RFC 8216 HLS .m3u8 master playlist with Music Dock audio-only track', () => {
    const tube = new QuanTubeEngine();

    // Reject banned GPL codecs (x264/x265/libx264)
    expect(() =>
      tube.registerVideo({
        creatorId: 'creator_1',
        title: 'Illegal GPL encode',
        durationSeconds: 120,
        codecFamily: 'libx264',
      }),
    ).toThrow(/LGPL-only codec firewall/);

    const video = tube.registerVideo({
      creatorId: 'creator_1',
      title: 'QuantOS Architecture Deep Dive',
      durationSeconds: 305,
      codecFamily: 'av01',
      musicDockEnabled: true,
    });

    expect(video.lgplCompliant).toBe(true);
    expect(video.renditions.map((r) => r.name)).toEqual(['1080p', '720p', '480p', 'audio-only']);

    const m3u8 = tube.generateMasterPlaylist(video.videoId);
    expect(m3u8.startsWith('#EXTM3U\n')).toBe(true);
    expect(m3u8).toContain('#EXT-X-VERSION:7');
    expect(m3u8).toContain('#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="music-dock"');
    expect(m3u8).toContain('RESOLUTION=1920x1080');
    expect(m3u8).toContain('RESOLUTION=1280x720');
    expect(m3u8).toContain('RESOLUTION=854x480');
    expect(m3u8).toContain('CODECS="av01.0.08M.08,mp4a.40.2"');
    expect(m3u8).toContain('renditions/audio-only/index.m3u8');

    const variant = tube.generateVariantPlaylist(video.videoId, 'audio-only');
    expect(variant).toContain('#EXT-X-PLAYLIST-TYPE:VOD');
    expect(variant).toContain('#EXT-X-ENDLIST');
  });

  it('provisions secure per-creator RTMP/SRT live ingest keys and idempotent QuantPay tip envelopes', () => {
    const tube = new QuanTubeEngine();
    const channel = tube.provisionLiveStream({
      creatorId: 'streamer_aria',
      title: 'Live Rust Coding Session',
      ingestEngine: 'mediamtx',
      lowLatency: true,
    });

    expect(channel.streamKey).toMatch(/^qt_live_[a-f0-9]{48}$/);
    expect(channel.rtmpIngestUrl).toContain('rtmp://');
    expect(channel.srtIngestUrl).toContain('srt://');
    expect(channel.hlsPlaybackUrl).toMatch(/master\.m3u8$/);

    // Wrong ingest key rejected
    expect(() => tube.startLiveStream(channel.streamId, 'qt_live_forged')).toThrow(/authentication failed/);
    const live = tube.startLiveStream(channel.streamId, channel.streamKey);
    expect(live.status).toBe('live');

    // Tip gift produces signed idempotent QuantPay credit transfer envelope
    const tip1 = tube.sendLiveTipGift({
      streamId: channel.streamId,
      senderUserId: 'fan_rohan',
      amountMinorUnits: 50000, // ₹500.00 in paise
      currency: 'INR',
      giftType: 'super_spark',
      message: 'Awesome stream!',
      idempotencyKey: 'tip_idem_001',
    });
    expect(tip1.idempotentReplay).toBe(false);
    expect(tip1.envelope.creatorPayoutMinorUnits).toBe(35000);
    expect(tip1.envelope.platformFeeMinorUnits).toBe(15000);
    expect(tip1.envelope.creatorPayoutMinorUnits + tip1.envelope.platformFeeMinorUnits).toBe(50000);
    expect(tip1.envelope.signature).toMatch(/^[a-f0-9]{64}$/);

    // Replay same idempotencyKey -> identical envelope, zero double counting
    const tipReplay = tube.sendLiveTipGift({
      streamId: channel.streamId,
      senderUserId: 'fan_rohan',
      amountMinorUnits: 50000,
      currency: 'INR',
      giftType: 'super_spark',
      idempotencyKey: 'tip_idem_001',
    });
    expect(tipReplay.idempotentReplay).toBe(true);
    expect(tipReplay.envelope.envelopeId).toBe(tip1.envelope.envelopeId);
    expect(tube.getLiveStream(channel.streamId).totalTipsMinor).toBe(50000);

    // Conflicting amount with same idempotencyKey fails closed
    expect(() =>
      tube.sendLiveTipGift({
        streamId: channel.streamId,
        senderUserId: 'fan_rohan',
        amountMinorUnits: 99999,
        currency: 'INR',
        giftType: 'super_spark',
        idempotencyKey: 'tip_idem_001',
      }),
    ).toThrow(/different tip payload/);
  });
});

describe('QuantMaxGamingEngine (Authoritative Ludo, Werewolf, LiveKit Rooms & QuantChat Mini-Program)', () => {
  it('enforces authoritative Ludo turn validation, captures, win detection, Elo leaderboard & Mini-Program export', () => {
    const gaming = new QuantMaxGamingEngine();
    // Deterministic dice sequence to test enter on 6, capture on non-safe tile, and win:
    // P1 (red, offset 0): rolls 6 -> enters token 0 (pos 0, global 0). Bonus turn: rolls 5 -> pos 5 (global 5).
    // P2 (green, offset 13): rolls 4 -> no legal move (all in yard) -> skipped!
    // P1 rolls 6 -> pos 11 (global 11). Bonus turn: rolls 4 -> pos 15 (global 15).
    // P2 rolls 6 -> enters token 0 (pos 0, global 13). Bonus turn: rolls 2 -> pos 2 (global 15) -> CAPTURES P1!
    // Then fast win for P2 using 1 token per player:
    // P2 bonus turn (from capture): rolls 6 (pos 8), bonus rolls 6 (pos 14), wait 3rd six forfeits, so use 5s & 6s cleanly:
    // Let's craft exact rolls cleanly for P2 reaching 56!
    const rolls = [
      6, // P1 enters token 0 -> pos 0 (bonus)
      5, // P1 moves -> pos 5 (turn passes to P2)
      4, // P2 cannot leave yard -> skipped (turn passes to P1)
      6, // P1 moves -> pos 11 (bonus)
      4, // P1 moves -> pos 15 (global 15, non-safe! turn passes to P2)
      6, // P2 enters token 0 -> pos 0 (global 13, bonus)
      2, // P2 moves -> pos 2 (global 15) -> CAPTURES P1 back to -1! (bonus turn for P2)
      5, // P2 -> pos 7 (turn passes to P1)
      1, // P1 in yard -> skipped (turn passes to P2)
      5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 5, 1, 4, // P2 advances 7 + 9*5 + 4 = 56 EXACT WIN!
    ];

    const lobby = gaming.createLobby({
      hostPlayerId: 'p1',
      gameType: 'ludo',
      tokensPerPlayer: 1,
      players: [{ playerId: 'p2' }],
      deterministicRolls: rolls,
      autoStart: true,
    });

    expect(lobby.voiceRoom.roomName).toContain('quantmax-ludo-');
    expect(lobby.voiceRoom.participantTokens['p1']?.split('.')).toHaveLength(3);

    // Export QuantChat Mini-Program descriptor
    const miniApp = gaming.exportMiniProgramDescriptor(lobby.lobbyId);
    expect(miniApp.protocol).toBe('quantchat.miniapp.v1');
    expect(miniApp.runtime).toBe('quickjs-sandbox');
    expect(miniApp.deepLink).toContain(lobby.lobbyId);
    expect(miniApp.signature).toMatch(/^[a-f0-9]{64}$/);

    // Out-of-turn action MUST be rejected
    expect(() => gaming.submitAction(lobby.lobbyId, { playerId: 'p2', type: 'roll_dice' })).toThrow(
      /currently "p1"'s turn/,
    );
    // Moving before rolling MUST be rejected
    expect(() =>
      gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'move_token', tokenIndex: 0 }),
    ).toThrow(/must roll_dice first/);

    // P1 rolls 6, enters token 0
    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'roll_dice' });
    // Rolling twice in MOVE phase rejected
    expect(() => gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'roll_dice' })).toThrow(
      /must move_token first/,
    );
    // Invalid tokenIndex rejected
    expect(() =>
      gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'move_token', tokenIndex: 3 }),
    ).toThrow(/not a legal move/);

    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'move_token', tokenIndex: 0 });
    // P1 bonus rolls 5 -> pos 5
    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'roll_dice' });
    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'move_token', tokenIndex: 0 });

    // P2 rolls 4 -> skipped automatically
    const skippedRes = gaming.submitAction(lobby.lobbyId, { playerId: 'p2', type: 'roll_dice' });
    const skippedState = skippedRes.state as LudoMatchState;
    expect(skippedState.lastEvent?.skipped).toBe(true);
    expect(skippedState.currentTurnPlayerId).toBe('p1');

    // P1 rolls 6 (+6 -> 11) and 4 (+4 -> 15)
    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'roll_dice' });
    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'move_token', tokenIndex: 0 });
    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'roll_dice' });
    gaming.submitAction(lobby.lobbyId, { playerId: 'p1', type: 'move_token', tokenIndex: 0 });

    // P2 rolls 6 (enters -> global 13), then rolls 2 -> global 15 -> CAPTURES P1!
    gaming.submitAction(lobby.lobbyId, { playerId: 'p2', type: 'roll_dice' });
    gaming.submitAction(lobby.lobbyId, { playerId: 'p2', type: 'move_token', tokenIndex: 0 });
    gaming.submitAction(lobby.lobbyId, { playerId: 'p2', type: 'roll_dice' });
    const captureRes = gaming.submitAction(lobby.lobbyId, {
      playerId: 'p2',
      type: 'move_token',
      tokenIndex: 0,
    });
    const captureState = captureRes.state as LudoMatchState;
    expect(captureState.lastEvent?.captures).toHaveLength(1);
    expect(captureState.lastEvent?.captures?.[0]?.capturedPlayerId).toBe('p1');
    expect(captureState.players[0]?.tokens[0]).toBe(-1); // P1 sent back to yard
    expect(captureState.currentTurnPlayerId).toBe('p2'); // Capture bonus turn!

    // Drive P2 to exact Home Triangle (56) victory
    let lastOutcome = captureRes;
    while (lastOutcome.status === 'in_progress') {
      const st = lastOutcome.state as LudoMatchState;
      const turnPlayer = st.currentTurnPlayerId;
      lastOutcome = gaming.submitAction(lobby.lobbyId, { playerId: turnPlayer, type: 'roll_dice' });
      const afterRoll = lastOutcome.state as LudoMatchState;
      if (afterRoll.phase === 'MOVE') {
        lastOutcome = gaming.submitAction(lobby.lobbyId, {
          playerId: turnPlayer,
          type: 'move_token',
          tokenIndex: afterRoll.legalTokenIndices[0]!,
        });
      }
    }

    expect(lastOutcome.status).toBe('finished');
    expect((lastOutcome.state as LudoMatchState).winnerPlayerId).toBe('p2');
    expect(lastOutcome.eloDeltas?.['p2']).toBeGreaterThan(0);
    expect(lastOutcome.eloDeltas?.['p1']).toBeLessThan(0);

    const board = gaming.getLeaderboard();
    expect(board[0]?.playerId).toBe('p2');
    expect(board[0]?.wins).toBe(1);
  });

  it('enforces authoritative Werewolf night/day phase cycle, doctor saves, seer inspect, voting elimination & win detection', () => {
    const gaming = new QuantMaxGamingEngine();
    const lobby = gaming.createLobby({
      hostPlayerId: 'w_wolf',
      gameType: 'werewolf',
      players: [
        { playerId: 'w_seer' },
        { playerId: 'w_doc' },
        { playerId: 'w_vil1' },
        { playerId: 'w_vil2' },
      ],
      deterministicRoleOrder: ['werewolf', 'seer', 'doctor', 'villager', 'villager'],
      autoStart: true,
    });

    // Reject day_vote during NIGHT
    expect(() =>
      gaming.submitAction(lobby.lobbyId, {
        playerId: 'w_vil1',
        type: 'day_vote',
        targetPlayerId: 'w_wolf',
      }),
    ).toThrow(/during NIGHT phase/);

    // Reject non-werewolf trying night_kill
    expect(() =>
      gaming.submitAction(lobby.lobbyId, {
        playerId: 'w_vil1',
        type: 'night_kill',
        targetPlayerId: 'w_vil2',
      }),
    ).toThrow(/Only alive werewolves/);

    // Round 1 NIGHT: werewolf targets w_vil1, doctor saves w_vil1, seer inspects w_wolf
    gaming.submitAction(lobby.lobbyId, {
      playerId: 'w_wolf',
      type: 'night_kill',
      targetPlayerId: 'w_vil1',
    });
    gaming.submitAction(lobby.lobbyId, {
      playerId: 'w_doc',
      type: 'night_protect',
      targetPlayerId: 'w_vil1',
    });
    const inspectRes = gaming.submitAction(lobby.lobbyId, {
      playerId: 'w_seer',
      type: 'night_inspect',
      targetPlayerId: 'w_wolf',
    });

    // Seer discovers werewolf AND night auto-resolves because all 3 night roles acted!
    expect(inspectRes.privateResult?.['alignment']).toBe('werewolf');
    const dayState = inspectRes.state as WerewolfMatchState;
    expect(dayState.phase).toBe('DAY_VOTE');
    expect(dayState.lastResolution?.savedByDoctor).toBe(true);
    expect(dayState.lastResolution?.eliminatedPlayerId).toBeNull();

    // Reject night_kill during DAY_VOTE
    expect(() =>
      gaming.submitAction(lobby.lobbyId, {
        playerId: 'w_wolf',
        type: 'night_kill',
        targetPlayerId: 'w_vil2',
      }),
    ).toThrow(/during DAY_VOTE phase/);

    // Day voting: village votes out w_wolf
    gaming.submitAction(lobby.lobbyId, { playerId: 'w_seer', type: 'day_vote', targetPlayerId: 'w_wolf' });
    // Duplicate vote rejected
    expect(() =>
      gaming.submitAction(lobby.lobbyId, { playerId: 'w_seer', type: 'day_vote', targetPlayerId: 'w_vil2' }),
    ).toThrow(/already voted/);

    gaming.submitAction(lobby.lobbyId, { playerId: 'w_doc', type: 'day_vote', targetPlayerId: 'w_wolf' });
    gaming.submitAction(lobby.lobbyId, { playerId: 'w_vil1', type: 'day_vote', targetPlayerId: 'w_wolf' });
    gaming.submitAction(lobby.lobbyId, { playerId: 'w_vil2', type: 'day_vote', targetPlayerId: 'w_wolf' });
    const finalRes = gaming.submitAction(lobby.lobbyId, {
      playerId: 'w_wolf',
      type: 'day_vote',
      targetPlayerId: 'w_seer',
    });

    expect(finalRes.status).toBe('finished');
    const finalState = finalRes.state as WerewolfMatchState;
    expect(finalState.winnerFaction).toBe('village');
    expect(finalState.eliminatedHistory).toHaveLength(1);
    expect(finalState.eliminatedHistory[0]?.playerId).toBe('w_wolf');
    expect(finalRes.eloDeltas?.['w_seer']).toBeGreaterThan(0);
    expect(finalRes.eloDeltas?.['w_wolf']).toBeLessThan(0);
  });
});

describe('QuantAdsExchangeEngine (OpenRTB eCPM Auction, Budget Pacing, Idempotent 70/30 Settlement & ClickHouse)', () => {
  it('ranks bids by eCPM (bidCpm * predictedCtr), applies GSP second-price math, settles exact 70/30 splits idempotently & fails closed on budget exhaustion', () => {
    const nowMs = Date.parse('2026-11-20T12:00:00.000Z');
    const ads = new QuantAdsExchangeEngine({ now: () => nowMs });

    // Campaign A: Higher raw CPM (10M micros = 10.00) but low CTR (0.01) => eCPM = 100,000
    const cmpHighBidLowCtr = ads.createCampaign({
      advertiserId: 'adv_a',
      name: 'Broad Banner',
      bidCpmMicros: 10_000_000,
      totalBudgetMicros: 1_000_000,
      basePredictedCtr: 0.01,
      targeting: { geos: ['IN'], categories: ['tech'] },
      creative: {
        title: 'Generic Cloud',
        mediaUrl: 'https://cdn.ads.quantrinity.in/a.mp4',
        clickUrl: 'https://example.com/a',
        format: 'reel_native',
      },
    });

    // Campaign B: Lower raw CPM (8M micros = 8.00) but HIGH CTR (0.05) => eCPM = 400,000 (WINS!)
    // Exact budget of 9,000 micros so after 1 settled impression it fails closed on next auction!
    const cmpWinner = ads.createCampaign({
      advertiserId: 'adv_b',
      name: 'QuantOS Pro Reel',
      bidCpmMicros: 8_000_000,
      totalBudgetMicros: 9_000,
      basePredictedCtr: 0.05,
      targeting: { geos: ['IN'], categories: ['tech'] },
      frequencyCap: { maxImpressionsPerUser: 2, windowSeconds: 3600 },
      creative: {
        title: 'Build on QuantOS',
        mediaUrl: 'https://cdn.ads.quantrinity.in/b.mp4',
        clickUrl: 'https://quantrinity.in',
        format: 'reel_native',
      },
    });

    const auction = ads.runAuction({
      auctionId: 'auc_test_001',
      openRtbVersion: '3.0',
      auctionType: 'second_price',
      placement: 'gram_reel',
      creatorId: 'creator_dev',
      viewerUserId: 'viewer_1',
      geo: 'IN',
      categories: ['tech'],
      floorCpmMicros: 500_000,
    });

    expect(auction.status).toBe('won');
    expect(auction.openRtbVersion).toBe('3.0');
    expect(auction.winner?.campaignId).toBe(cmpWinner.campaignId);
    expect(auction.runnerUp?.campaignId).toBe(cmpHighBidLowCtr.campaignId);
    expect(auction.winner?.eCpmScore).toBeCloseTo(400_000);
    // GSP clearing CPM = ceil(100_000 / 0.05) + 1 = 2_000_001 micros -> 2_000 micros per impression!
    expect(auction.clearingCpmMicros).toBe(2_000_001);
    expect(auction.clearingImpressionMicros).toBe(2_000);

    // Atomic settlement with click bonus: 2,000 + 1,001 = 3,001 micros (odd number tests exact integer split!)
    const settled = ads.settleAuction('auc_test_001', {
      eventType: 'click',
      clickBonusMicros: 1_001,
    });
    expect(settled.idempotentReplay).toBe(false);
    expect(settled.settlement.splitRatio).toBe('70/30');
    expect(settled.settlement.grossAmountMicros).toBe(3_001);
    expect(settled.settlement.creatorPayoutMicros).toBe(2_100); // floor(3001 * 70 / 100)
    expect(settled.settlement.platformTreasuryMicros).toBe(901); // 3001 - 2100
    expect(settled.settlement.creatorPayoutMicros + settled.settlement.platformTreasuryMicros).toBe(3_001);
    expect(settled.campaignRemainingBudgetMicros).toBe(5_999);
    // Remaining 5,999 < worst-case 8,000 impression cost => campaign automatically marked exhausted!
    expect(settled.campaignStatus).toBe('exhausted');

    // Idempotent replay of SAME auctionId -> ZERO double settlement!
    const replay = ads.settleAuction('auc_test_001', {
      eventType: 'click',
      clickBonusMicros: 1_001,
    });
    expect(replay.idempotentReplay).toBe(true);
    expect(replay.settlement.settlementId).toBe(settled.settlement.settlementId);
    expect(ads.getCampaign(cmpWinner.campaignId).spentTotalMicros).toBe(3_001);

    // Next auction fails closed on exhausted campaign B, falling back to campaign A!
    const secondAuction = ads.runAuction({
      placement: 'gram_reel',
      creatorId: 'creator_dev',
      viewerUserId: 'viewer_1',
      geo: 'IN',
      categories: ['tech'],
      floorCpmMicros: 500_000,
    });
    expect(secondAuction.winner?.campaignId).toBe(cmpHighBidLowCtr.campaignId);
    expect(secondAuction.rejected.some((r) => r.campaignId === cmpWinner.campaignId)).toBe(true);

    // ClickHouse-compatible analytics summary
    const analytics = ads.getAnalytics();
    expect(analytics.engine).toBe('clickhouse-mergetree-compatible');
    expect(analytics.totals.impressions).toBe(1);
    expect(analytics.totals.clicks).toBe(1);
    expect(analytics.totals.grossRevenueMicros).toBe(3_001);
    expect(analytics.totals.creatorPayoutMicros).toBe(2_100);
    expect(analytics.totals.platformTreasuryMicros).toBe(901);
    expect(analytics.factRowsCount).toBe(1);
    expect(analytics.clickhouseTableDdl).toContain('ENGINE = MergeTree()');
  });

  it('enforces even budget pacing and per-user frequency caps', () => {
    // 00:10 UTC: elapsed fraction clamped to 1/24 (~4.167%), +10% burst => ~4.58% of daily budget allowed
    const earlyMorning = Date.parse('2026-11-20T00:10:00.000Z');
    const ads = new QuantAdsExchangeEngine({ now: () => earlyMorning });

    const pacedCmp = ads.createCampaign({
      advertiserId: 'adv_paced',
      name: 'Paced Even Campaign',
      bidCpmMicros: 5_000_000, // 5,000 micros / impression
      totalBudgetMicros: 100_000,
      dailyBudgetMicros: 100_000, // 4.58% allowance = 4,584 micros < 5,000 => throttled!
      pacingMode: 'even',
      creative: {
        title: 'Even Paced Ad',
        mediaUrl: 'https://cdn.ads.quantrinity.in/p.png',
        clickUrl: 'https://quantrinity.in/p',
        format: 'wave_promoted',
      },
    });

    const throttledAuction = ads.runAuction({
      placement: 'wave_feed',
      creatorId: 'creator_1',
      viewerUserId: 'u_1',
      geo: 'IN',
      categories: ['finance'],
    });
    expect(throttledAuction.status).toBe('no_bid');
    expect(throttledAuction.rejected).toContainEqual({
      campaignId: pacedCmp.campaignId,
      reason: 'PACING_THROTTLED',
    });

    // Frequency cap test (max 1 impression per user per hour)
    const freqCmp = ads.createCampaign({
      advertiserId: 'adv_freq',
      name: 'Freq Capped Campaign',
      bidCpmMicros: 2_000_000,
      totalBudgetMicros: 100_000,
      pacingMode: 'asap',
      frequencyCap: { maxImpressionsPerUser: 1, windowSeconds: 3600 },
      creative: {
        title: 'Once Per Hour',
        mediaUrl: 'https://cdn.ads.quantrinity.in/f.png',
        clickUrl: 'https://quantrinity.in/f',
        format: 'wave_promoted',
      },
    });

    const first = ads.runAuction({
      placement: 'wave_feed',
      creatorId: 'creator_1',
      viewerUserId: 'u_capped',
      geo: 'IN',
    });
    expect(first.winner?.campaignId).toBe(freqCmp.campaignId);
    ads.settleAuction(first.auctionId);

    const second = ads.runAuction({
      placement: 'wave_feed',
      creatorId: 'creator_1',
      viewerUserId: 'u_capped',
      geo: 'IN',
    });
    expect(second.status).toBe('no_bid');
    expect(second.rejected).toContainEqual({
      campaignId: freqCmp.campaignId,
      reason: 'FREQUENCY_CAP_REACHED',
    });
  });
});

describe('QuantSocial Live HTTP Server & Fail-Closed Quanty MCP Integration', () => {
  let instance: QuantSocialServerInstance;
  let baseUrl = '';

  beforeAll(async () => {
    instance = createQuantSocialServer();
    const bound = await instance.listen(0, '127.0.0.1');
    baseUrl = bound.url;
  });

  afterAll(async () => {
    await instance.close();
  });

  async function requestJson(
    path: string,
    init?: { method?: string; body?: unknown },
  ): Promise<{ status: number; data: Record<string, unknown> }> {
    const res = await fetch(`${baseUrl}${path}`, {
      method: init?.method ?? 'GET',
      headers: init?.body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    const data = (await res.json()) as Record<string, unknown>;
    return { status: res.status, data };
  }

  it('serves GET /health and runs full live HTTP workflow across ATProto, QuantWave, QuantGram, QuanTube, QuantMax & QuantAds', async () => {
    const health = await requestJson('/health');
    expect(health.status).toBe(200);
    expect(health.data['status']).toBe('ok');
    expect(health.data['service']).toBe('quant-social');

    // 1. ATProto accounts + shared follow
    const acc1 = await requestJson('/v1/atproto/accounts', {
      method: 'POST',
      body: { quantUserId: 'http_creator', handle: 'neha' },
    });
    expect(acc1.status).toBe(201);
    const creatorDid = String(acc1.data['did']);

    const acc2 = await requestJson('/v1/atproto/accounts', {
      method: 'POST',
      body: { quantUserId: 'http_viewer', handle: 'arjun' },
    });
    expect(acc2.status).toBe(201);
    const viewerDid = String(acc2.data['did']);

    const follow = await requestJson('/v1/atproto/follow', {
      method: 'POST',
      body: { follower: viewerDid, subject: creatorDid },
    });
    expect(follow.status).toBe(201);

    // 2. QuantWave post + QuantGram reel via shared follow graph
    const wavePost = await requestJson('/v1/wave/posts', {
      method: 'POST',
      body: { author: creatorDid, text: 'Hello QuantWave live! #fintech' },
    });
    expect(wavePost.status).toBe(201);

    const gramReel = await requestJson('/v1/gram/reels', {
      method: 'POST',
      body: {
        author: creatorDid,
        mediaUrl: 'https://cdn.gram.quantrinity.in/live/reel.mp4',
        aspectRatio: '9:16',
        caption: 'QuantGram vertical reel #fintech',
      },
    });
    expect(gramReel.status).toBe(201);

    const waveFeed = await requestJson(`/v1/wave/feed?viewer=${encodeURIComponent(viewerDid)}`);
    expect(waveFeed.status).toBe(200);
    expect((waveFeed.data['items'] as unknown[]).length).toBe(1);

    const gramFeed = await requestJson(`/v1/gram/feed?viewer=${encodeURIComponent(viewerDid)}`);
    expect(gramFeed.status).toBe(200);
    expect((gramFeed.data['reels'] as unknown[]).length).toBe(1);

    // 3. QuanTube VOD + master.m3u8 + Live stream
    const vod = await requestJson('/v1/tube/videos', {
      method: 'POST',
      body: {
        creatorId: 'http_creator',
        title: 'QuanTube Live Demo',
        durationSeconds: 180,
        codecFamily: 'avc1',
      },
    });
    expect(vod.status).toBe(201);
    const videoId = String(vod.data['videoId']);

    const m3u8Res = await fetch(`${baseUrl}/v1/tube/videos/${encodeURIComponent(videoId)}/master.m3u8`);
    expect(m3u8Res.status).toBe(200);
    expect(m3u8Res.headers.get('content-type')).toContain('application/vnd.apple.mpegurl');
    const m3u8Body = await m3u8Res.text();
    expect(m3u8Body).toContain('#EXTM3U');
    expect(m3u8Body).toContain('RESOLUTION=1920x1080');
    expect(m3u8Body).toContain('audio-only/index.m3u8');

    const live = await requestJson('/v1/tube/live', {
      method: 'POST',
      body: { creatorId: 'http_creator', title: 'Live Music Dock Jam' },
    });
    expect(live.status).toBe(201);
    expect(String(live.data['streamKey'])).toMatch(/^qt_live_/);

    // 4. QuantMax voice lobby + authoritative Ludo move + out-of-turn rejection
    const lobby = await requestJson('/v1/max/lobbies', {
      method: 'POST',
      body: {
        hostPlayerId: 'http_creator',
        gameType: 'ludo',
        players: [{ playerId: 'http_viewer' }],
        deterministicRolls: [6, 3],
        autoStart: true,
      },
    });
    expect(lobby.status).toBe(201);
    const lobbyId = String(lobby.data['lobbyId']);

    const outOfTurn = await requestJson(`/v1/max/lobbies/${encodeURIComponent(lobbyId)}/action`, {
      method: 'POST',
      body: { playerId: 'http_viewer', type: 'roll_dice' },
    });
    expect(outOfTurn.status).toBe(409);
    expect((outOfTurn.data['error'] as Record<string, unknown>)['code']).toBe('OUT_OF_TURN');

    const validRoll = await requestJson(`/v1/max/lobbies/${encodeURIComponent(lobbyId)}/action`, {
      method: 'POST',
      body: { playerId: 'http_creator', type: 'roll_dice' },
    });
    expect(validRoll.status).toBe(200);
    expect((validRoll.data['state'] as Record<string, unknown>)['pendingRoll']).toBe(6);

    // 5. QuantAds campaign + OpenRTB auction + idempotent 70/30 settlement + analytics
    const campaign = await requestJson('/v1/ads/campaigns', {
      method: 'POST',
      body: {
        advertiserId: 'adv_http',
        name: 'Fintech Launch',
        bidCpmMicros: 5_000_000,
        totalBudgetMicros: 500_000,
        targeting: { geos: ['IN'], categories: ['fintech'] },
        creative: {
          title: 'Zero-Fee QuantPay',
          mediaUrl: 'https://cdn.ads.quantrinity.in/qp.mp4',
          clickUrl: 'https://pay.quantrinity.in',
          format: 'wave_promoted',
        },
      },
    });
    expect(campaign.status).toBe(201);

    const auction = await requestJson('/v1/ads/auction', {
      method: 'POST',
      body: {
        placement: 'wave_feed',
        creatorId: 'http_creator',
        viewerUserId: 'http_viewer',
        geo: 'IN',
        categories: ['fintech'],
        floorCpmMicros: 1_000_000,
      },
    });
    expect(auction.status).toBe(200);
    expect(auction.data['status']).toBe('won');
    const auctionId = String(auction.data['auctionId']);

    const settle1 = await requestJson(`/v1/ads/settle/${encodeURIComponent(auctionId)}`, {
      method: 'POST',
      body: { eventType: 'impression' },
    });
    expect(settle1.status).toBe(200);
    expect(settle1.data['idempotentReplay']).toBe(false);
    const settlement = settle1.data['settlement'] as Record<string, unknown>;
    expect(settlement['splitRatio']).toBe('70/30');
    expect(settlement['creatorPayoutMicros']).toBe(700);
    expect(settlement['platformTreasuryMicros']).toBe(300);

    const settle2 = await requestJson(`/v1/ads/settle/${encodeURIComponent(auctionId)}`, {
      method: 'POST',
      body: { eventType: 'impression' },
    });
    expect(settle2.status).toBe(200);
    expect(settle2.data['idempotentReplay']).toBe(true);

    const analytics = await requestJson('/v1/ads/analytics');
    expect(analytics.status).toBe(200);
    expect((analytics.data['totals'] as Record<string, unknown>)['impressions']).toBe(1);
    expect((analytics.data['totals'] as Record<string, unknown>)['creatorPayoutMicros']).toBe(700);
  });

  it('exposes GET /mcp manifest and FAILS CLOSED with 403 APPROVAL_REQUIRED on ads_launch_campaign without valid approvalGrantId', async () => {
    const manifest = await requestJson('/mcp');
    expect(manifest.status).toBe(200);
    const tools = manifest.data['tools'] as Array<Record<string, unknown>>;
    expect(tools.map((t) => t['name'])).toEqual([
      'social_get_feed',
      'social_publish_post',
      'ads_launch_campaign',
    ]);
    expect(tools[0]?.['riskLevel']).toBe('read');
    expect(tools[1]?.['riskLevel']).toBe('write');
    expect(tools[2]?.['riskLevel']).toBe('destructive');
    expect(tools[2]?.['approvalRequired']).toBe(true);

    // MCP write + read tools work directly
    const pubRes = await requestJson('/mcp/invoke', {
      method: 'POST',
      body: {
        tool: 'social_publish_post',
        arguments: {
          surface: 'wave',
          author: 'http_creator',
          text: 'Published via Quanty MCP! #mcp',
        },
      },
    });
    expect(pubRes.status).toBe(200);
    expect(pubRes.data['ok']).toBe(true);

    const feedRes = await requestJson('/mcp/invoke', {
      method: 'POST',
      body: {
        tool: 'social_get_feed',
        arguments: { viewer: 'http_viewer', surface: 'both' },
      },
    });
    expect(feedRes.status).toBe(200);
    expect(feedRes.data['ok']).toBe(true);

    const campaignPayload = {
      advertiserId: 'adv_mcp_owner',
      name: 'MCP Autonomous Launch',
      bidCpmMicros: 3_000_000,
      totalBudgetMicros: 300_000,
      creative: {
        title: 'QuantAI Pro',
        mediaUrl: 'https://cdn.ads.quantrinity.in/ai.mp4',
        clickUrl: 'https://ai.quantrinity.in',
        format: 'reel_native',
      },
    };

    // 1. Missing approvalGrantId -> FAILS CLOSED 403 APPROVAL_REQUIRED
    const noGrant = await requestJson('/mcp/invoke', {
      method: 'POST',
      body: { tool: 'ads_launch_campaign', arguments: campaignPayload },
    });
    expect(noGrant.status).toBe(403);
    expect((noGrant.data['error'] as Record<string, unknown>)['code']).toBe('APPROVAL_REQUIRED');

    // 2. Forged approvalGrantId -> FAILS CLOSED 403 APPROVAL_REQUIRED
    const forgedGrant = await requestJson('/mcp/invoke', {
      method: 'POST',
      body: {
        tool: 'ads_launch_campaign',
        approvalGrantId: 'apr_forged_12345',
        arguments: campaignPayload,
      },
    });
    expect(forgedGrant.status).toBe(403);
    expect((forgedGrant.data['error'] as Record<string, unknown>)['code']).toBe('APPROVAL_REQUIRED');

    // 3. Wrong owner grant -> FAILS CLOSED 403 APPROVAL_REQUIRED
    const wrongOwnerGrant = instance.issueApprovalGrant({
      toolName: 'ads_launch_campaign',
      ownerId: 'some_other_advertiser',
      approvedBy: 'founder',
    });
    const wrongOwnerRes = await requestJson('/mcp/invoke', {
      method: 'POST',
      body: {
        tool: 'ads_launch_campaign',
        approvalGrantId: wrongOwnerGrant.approvalGrantId,
        arguments: campaignPayload,
      },
    });
    expect(wrongOwnerRes.status).toBe(403);
    expect((wrongOwnerRes.data['error'] as Record<string, unknown>)['code']).toBe('APPROVAL_REQUIRED');

    // 4. Valid single-use grant -> SUCCEEDS 200
    const validGrant = instance.issueApprovalGrant({
      toolName: 'ads_launch_campaign',
      ownerId: 'adv_mcp_owner',
      approvedBy: 'founder',
    });
    const approvedRes = await requestJson('/mcp/invoke', {
      method: 'POST',
      body: {
        tool: 'ads_launch_campaign',
        approvalGrantId: validGrant.approvalGrantId,
        arguments: campaignPayload,
      },
    });
    expect(approvedRes.status).toBe(200);
    expect(approvedRes.data['ok']).toBe(true);
    expect(
      String((approvedRes.data['result'] as Record<string, unknown>)['campaignId']),
    ).toMatch(/^cmp_/);

    // 5. Replaying single-use grant -> FAILS CLOSED 403 APPROVAL_REQUIRED (GRANT_ALREADY_USED)
    const replayGrantRes = await requestJson('/mcp/invoke', {
      method: 'POST',
      body: {
        tool: 'ads_launch_campaign',
        approvalGrantId: validGrant.approvalGrantId,
        arguments: campaignPayload,
      },
    });
    expect(replayGrantRes.status).toBe(403);
    expect((replayGrantRes.data['error'] as Record<string, unknown>)['code']).toBe('APPROVAL_REQUIRED');
    expect((replayGrantRes.data['error'] as Record<string, unknown>)['reason']).toBe('GRANT_ALREADY_USED');
  });
});
