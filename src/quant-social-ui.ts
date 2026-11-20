/**
 * QuantSocial (QuantWave + QuantGram + QuanTube + QuantMax + QuantAds) — Standalone Luxury Obsidian UI (Port: 4270)
 *
 * Wired 100% live to:
 *  - Shared ATProto PDS (`POST /v1/atproto/accounts`, `/follow`, `/v1/wave/posts`, `/v1/wave/feed`, `/v1/gram/reels`, `/v1/gram/feed`)
 *  - QuanTube ABR HLS `.m3u8` + Music Dock & Live Ingest (`POST /v1/tube/videos`, `GET .../master.m3u8`, `POST /v1/tube/live`)
 *  - QuantMax Authoritative Ludo Voice Lobby (`POST /v1/max/lobbies`, `POST /v1/max/lobbies/:id/action`)
 *  - QuantAds OpenRTB Auction + 70/30 Settlement & Analytics (`POST /v1/ads/campaigns`, `/auction`, `/settle/:id`, `GET /v1/ads/analytics`)
 */

export function renderQuantSocialHtml(): string {
  return `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#090A0E" />
  <title>QuantSocial — QuantWave, QuantGram, QuanTube, QuantMax &amp; QuantAds</title>
  <style>
    :root {
      --bg-canvas: #090A0E; --bg-panel: #111318; --bg-elevated: #161922;
      --border: #1C1F26; --border-strong: #2A2F3D; --accent: #FF7A00;
      --accent-dim: rgba(255,122,0,0.14); --text-primary: #F3F4F6;
      --text-secondary: #9CA3AF; --text-muted: #6B7280;
      --green: #10B981; --red: #EF4444;
      --font-sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { min-height: 100%; max-width: 100vw; overflow-x: hidden; background: var(--bg-canvas); color: var(--text-primary); font-family: var(--font-sans); font-size: 13px; line-height: 1.5; }
    button, input, select { font-family: inherit; color: inherit; }

    .topbar { position: sticky; top: 0; z-index: 40; height: 52px; padding: 0 14px; background: rgba(17,19,24,0.95); backdrop-filter: blur(12px); border-bottom: 1px solid var(--border); display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .brand { display: flex; align-items: center; gap: 9px; font-weight: 700; font-size: 13.5px; }
    .brand-mark { width: 28px; height: 28px; border-radius: 7px; background: linear-gradient(135deg,#FF7A00,#C45300); color: #090A0E; font-weight: 800; display: grid; place-items: center; }
    .tabs { display: flex; gap: 4px; overflow-x: auto; }
    .tab-btn { height: 32px; padding: 0 11px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--text-secondary); font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; }
    .tab-btn.active { background: var(--bg-elevated); color: var(--text-primary); border-color: var(--accent); }

    .shell { max-width: 1380px; margin: 0 auto; padding: 16px; }
    .grid-2 { display: grid; grid-template-columns: minmax(300px, 410px) minmax(0, 1fr); gap: 16px; align-items: start; }
    @media (max-width: 900px) { .grid-2 { grid-template-columns: 1fr; } }

    .card { background: var(--bg-panel); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; min-width: 0; }
    .card-head { padding: 11px 14px; border-bottom: 1px solid var(--border); background: rgba(22,25,34,0.6); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .card-title { font-size: 13px; font-weight: 700; }
    .card-body { padding: 14px; display: flex; flex-direction: column; gap: 10px; }

    .input, .select { width: 100%; height: 34px; padding: 0 10px; border-radius: 7px; border: 1px solid var(--border-strong); background: var(--bg-canvas); font-size: 12.5px; outline: none; }
    .input:focus, .select:focus { border-color: var(--accent); }
    .btn { height: 33px; padding: 0 12px; border-radius: 7px; border: 1px solid var(--border-strong); background: var(--bg-elevated); font-size: 12px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; }
    .btn:hover { border-color: var(--accent); }
    .btn.primary { background: var(--accent); color: #090A0E; border-color: var(--accent); font-weight: 700; }

    .badge { font-family: var(--font-mono); font-size: 10px; padding: 2px 7px; border-radius: 4px; border: 1px solid var(--border-strong); text-transform: uppercase; }
    .badge.green { color: #34D399; border-color: rgba(16,185,129,0.4); background: rgba(16,185,129,0.12); }
    .badge.orange { color: #FFA34D; border-color: rgba(255,122,0,0.45); background: var(--accent-dim); }
    .mono { font-family: var(--font-mono); font-size: 11px; color: var(--text-muted); word-break: break-all; }
    .view { display: none; }
    .view.active { display: block; }
  </style>
</head>
<body data-app="quant-social">
  <header class="topbar">
    <div class="brand"><div class="brand-mark">Q</div><span>QuantSocial Flywheel</span></div>
    <nav class="tabs" role="tablist">
      <button class="tab-btn active" data-view="wavegram" type="button">Wave &amp; Gram (ATProto)</button>
      <button class="tab-btn" data-view="tube" type="button">QuanTube &amp; Music Dock</button>
      <button class="tab-btn" data-view="max" type="button">QuantMax Voice Games</button>
      <button class="tab-btn" data-view="ads" type="button">QuantAds (70/30)</button>
    </nav>
    <span class="badge green">SHARED ATPROTO PDS</span>
  </header>

  <main class="shell">
    <!-- TAB 1: QuantWave + QuantGram Shared ATProto Graph -->
    <section class="view active" id="view-wavegram">
      <div class="grid-2">
        <div class="card">
          <div class="card-head"><span class="card-title">Shared ATProto Social Graph</span></div>
          <div class="card-body">
            <button class="btn primary" id="wg-init-btn" type="button">Provision Creator &amp; Viewer DIDs + Follow</button>
            <input class="input" id="wg-text" value="Building sovereign creator flywheel on QuantWave! #quantos" />
            <button class="btn" id="wg-post-btn" type="button">Publish QuantWave Post + QuantGram 9:16 Reel</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><span class="card-title">Unified Feed Proof (1 Follow -> Wave + Gram)</span></div>
          <div class="card-body"><pre class="mono" id="wg-out" style="white-space:pre-wrap;max-height:420px;overflow:auto;">Click Provision DIDs on the left to test the shared ATProto PDS graph.</pre></div>
        </div>
      </div>
    </section>

    <!-- TAB 2: QuanTube -->
    <section class="view" id="view-tube">
      <div class="grid-2">
        <div class="card">
          <div class="card-head"><span class="card-title">QuanTube VOD (AV1) &amp; Live Ingest</span></div>
          <div class="card-body">
            <input class="input" id="tb-title" value="QuantOS Sovereign Architecture Keynote" />
            <button class="btn primary" id="tb-vod-btn" type="button">Publish AV1 VOD + Fetch RFC 8216 master.m3u8</button>
            <button class="btn" id="tb-live-btn" type="button">Provision RTMP/SRT Live Stream Key</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><span class="card-title">HLS Master Playlist &amp; Music Dock Track</span></div>
          <div class="card-body"><pre class="mono" id="tb-out" style="white-space:pre-wrap;max-height:420px;overflow:auto;">Ready.</pre></div>
        </div>
      </div>
    </section>

    <!-- TAB 3: QuantMax Voice Games -->
    <section class="view" id="view-max">
      <div class="grid-2">
        <div class="card">
          <div class="card-head"><span class="card-title">Authoritative Ludo + LiveKit Voice Lobby</span></div>
          <div class="card-body">
            <button class="btn primary" id="mx-create-btn" type="button">Create Ludo Lobby (p1 vs p2)</button>
            <button class="btn" id="mx-cheat-btn" type="button">Test Out-Of-Turn Move by p2 (Expect 409!)</button>
            <button class="btn" id="mx-roll-btn" type="button">Valid Roll by p1 (200 OK)</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><span class="card-title">Authoritative Match State</span></div>
          <div class="card-body"><pre class="mono" id="mx-out" style="white-space:pre-wrap;max-height:420px;overflow:auto;">Ready.</pre></div>
        </div>
      </div>
    </section>

    <!-- TAB 4: QuantAds OpenRTB 70/30 -->
    <section class="view" id="view-ads">
      <div class="grid-2">
        <div class="card">
          <div class="card-head"><span class="card-title">OpenRTB Real-Time Auction &amp; 70/30 Split</span></div>
          <div class="card-body">
            <button class="btn primary" id="ad-run-btn" type="button">Create Campaign -> Run OpenRTB Auction -> Settle 70/30</button>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><span class="card-title">Auction Clearing &amp; Creator Payout Ledger</span></div>
          <div class="card-body"><pre class="mono" id="ad-out" style="white-space:pre-wrap;max-height:420px;overflow:auto;">Ready.</pre></div>
        </div>
      </div>
    </section>
  </main>

  <script>
    (function () {
      async function reqJson(url, opts) {
        const res = await fetch(url, Object.assign({ headers: { 'content-type': 'application/json' } }, opts || {}));
        const data = await res.json().catch(() => ({}));
        return { status: res.status, ok: res.ok, data };
      }

      let creatorDid = null, viewerDid = null, lobbyId = null;

      document.querySelectorAll('.tab-btn').forEach((b) => b.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((x) => x.classList.remove('active'));
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        b.classList.add('active');
        document.getElementById('view-' + b.getAttribute('data-view')).classList.add('active');
      }));

      document.getElementById('wg-init-btn').addEventListener('click', async () => {
        const suffix = String(Date.now()).slice(-4);
        const c = await reqJson('/v1/atproto/accounts', { method: 'POST', body: JSON.stringify({ quantUserId: 'creator_' + suffix, handle: 'creator' + suffix }) });
        const v = await reqJson('/v1/atproto/accounts', { method: 'POST', body: JSON.stringify({ quantUserId: 'viewer_' + suffix, handle: 'viewer' + suffix }) });
        creatorDid = c.data.did; viewerDid = v.data.did;
        await reqJson('/v1/atproto/follow', { method: 'POST', body: JSON.stringify({ follower: viewerDid, subject: creatorDid }) });
        document.getElementById('wg-out').textContent = JSON.stringify({ creatorDid, viewerDid, followed: true }, null, 2);
      });

      document.getElementById('wg-post-btn').addEventListener('click', async () => {
        if (!creatorDid) return;
        const text = document.getElementById('wg-text').value;
        await reqJson('/v1/wave/posts', { method: 'POST', body: JSON.stringify({ author: creatorDid, text }) });
        await reqJson('/v1/gram/reels', { method: 'POST', body: JSON.stringify({ author: creatorDid, mediaUrl: 'https://cdn.gram.quantrinity.in/r.mp4', aspectRatio: '9:16', caption: text }) });
        const wf = await reqJson('/v1/wave/feed?viewer=' + encodeURIComponent(viewerDid));
        const gf = await reqJson('/v1/gram/feed?viewer=' + encodeURIComponent(viewerDid));
        document.getElementById('wg-out').textContent = JSON.stringify({ waveItems: wf.data.items, gramReels: gf.data.reels }, null, 2);
      });

      document.getElementById('tb-vod-btn').addEventListener('click', async () => {
        const vod = await reqJson('/v1/tube/videos', { method: 'POST', body: JSON.stringify({ creatorId: 'founder-1', title: document.getElementById('tb-title').value, durationSeconds: 240, codecFamily: 'av01', musicDockEnabled: true }) });
        const m3u8 = await (await fetch('/v1/tube/videos/' + encodeURIComponent(vod.data.videoId) + '/master.m3u8')).text();
        document.getElementById('tb-out').textContent = m3u8;
      });
      document.getElementById('tb-live-btn').addEventListener('click', async () => {
        const live = await reqJson('/v1/tube/live', { method: 'POST', body: JSON.stringify({ creatorId: 'founder-1', title: 'Live Coding Jam' }) });
        document.getElementById('tb-out').textContent = JSON.stringify(live.data, null, 2);
      });

      document.getElementById('mx-create-btn').addEventListener('click', async () => {
        const r = await reqJson('/v1/max/lobbies', { method: 'POST', body: JSON.stringify({ hostPlayerId: 'p1', gameType: 'ludo', players: [{ playerId: 'p2' }], deterministicRolls: [6, 4], autoStart: true }) });
        lobbyId = r.data.lobbyId;
        document.getElementById('mx-out').textContent = JSON.stringify(r.data, null, 2);
      });
      document.getElementById('mx-cheat-btn').addEventListener('click', async () => {
        if (!lobbyId) return;
        const r = await reqJson('/v1/max/lobbies/' + encodeURIComponent(lobbyId) + '/action', { method: 'POST', body: JSON.stringify({ playerId: 'p2', type: 'roll_dice' }) });
        document.getElementById('mx-out').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(r.data, null, 2);
      });
      document.getElementById('mx-roll-btn').addEventListener('click', async () => {
        if (!lobbyId) return;
        const r = await reqJson('/v1/max/lobbies/' + encodeURIComponent(lobbyId) + '/action', { method: 'POST', body: JSON.stringify({ playerId: 'p1', type: 'roll_dice' }) });
        document.getElementById('mx-out').textContent = 'HTTP ' + r.status + '\\n' + JSON.stringify(r.data, null, 2);
      });

      document.getElementById('ad-run-btn').addEventListener('click', async () => {
        await reqJson('/v1/ads/campaigns', {
          method: 'POST',
          body: JSON.stringify({
            advertiserId: 'adv_live', name: 'QuantOS Sovereign Launch', bidCpmMicros: 5000000, totalBudgetMicros: 500000,
            targeting: { geos: ['IN'], categories: ['quantos'] },
            creative: { title: 'QuantOS', mediaUrl: 'https://cdn.ads.quantrinity.in/a.mp4', clickUrl: 'https://quantrinity.in', format: 'wave_promoted' },
          }),
        });
        const auc = await reqJson('/v1/ads/auction', { method: 'POST', body: JSON.stringify({ placement: 'wave_feed', creatorId: 'creator_1', viewerUserId: 'viewer_1', geo: 'IN', categories: ['quantos'], floorCpmMicros: 1000000 }) });
        const settle = await reqJson('/v1/ads/settle/' + encodeURIComponent(auc.data.auctionId), { method: 'POST', body: JSON.stringify({ eventType: 'impression' }) });
        const stats = await reqJson('/v1/ads/analytics');
        document.getElementById('ad-out').textContent = JSON.stringify({ auction: auc.data, settlement: settle.data, analytics: stats.data }, null, 2);
      });
    })();
  </script>
</body>
</html>`;
}
