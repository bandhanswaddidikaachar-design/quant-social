# quant-social

> **Wave:** W3 · **Domains:** wave.quantrinity.in, gram.quantrinity.in, tube.quantrinity.in, max.quantrinity.in, ads.quantrinity.in

Social, Media, Gaming & Ads Flywheel (ATProto PDS + QuantWave [X] + QuantGram [IG/Reels] + QuanTube [YouTube/Live] + QuantMax [WePlay] + QuantAds)

## Verified Permissive Open-Source Stack

| Upstream Repository | License | Integration Pattern |
| :--- | :---: | :---: |
| `bluesky-social/atproto` | `MIT OR Apache-2.0` | `soft-fork` |
| `bluesky-social/social-app` | `MIT` | `hard-ui-fork` |
| `penpenpng/skylight` | `MIT` | `pinned-crate` |
| `bluenviron/mediamtx` | `MIT` | `sidecar` |
| `ossrs/srs` | `MIT` | `sidecar` |
| `owncast/owncast` | `MIT` | `sidecar` |
| `livepeer/go-livepeer` | `MIT` | `sidecar` |
| `heroiclabs/nakama` | `Apache-2.0` | `soft-fork` |
| `colyseus/colyseus` | `MIT` | `pinned-crate` |
| `prebid/prebid-server` | `Apache-2.0` | `sidecar` |
| `seanZhang414/openadserver` | `Apache-2.0` | `soft-fork` |
| `apache/superset` | `Apache-2.0` | `sidecar` |

## Architectural Laws
- **Isolated Database(s):** `quant_pds`, `quant_wave`, `quant_gram`, `quant_tube`, `quant_max`, `quant_ads`
- **Event Spine Prefix:** `quant.social.*`
- **Quanty MCP Endpoint:** `/mcp`
- **License Policy:** Strictly permissive (`MIT`, `Apache-2.0`, `BSD-2/3`, isolated `MPL-2.0`). Zero AGPL/GPL.
