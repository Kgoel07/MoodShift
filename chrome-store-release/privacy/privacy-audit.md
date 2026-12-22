# Privacy audit · Store 1.0.4

Scope is the [1.0.4 Store ZIP](../musicmonkey-1.0.4.zip). Trace the manifest and 19-file package against `extension/src/` and `scripts/package-public.mjs`.

| Data | Access and purpose | Storage | Transfer |
|---|---|---|---|
| Selected tab audio (including possible speech) | `background.ts` obtains tab stream ID; `offscreen.ts`, `audio-engine.ts`, `audio-features.ts` process samples for playback and meters | In-memory stream, DSP buffers and meter state until capture ends | No audio upload or recording file |
| Selected tab title, URL, mute/playback status, media metadata and source information | `background.ts`, `media-boundary.ts`, `media-session-bridge.ts`, `youtube-playback.ts`, `player-metadata.ts`, `player-captions.ts` identify track, reset effects, control supported speed, display captions | Transient player/session state, IDs in `chrome.storage.session` | Track title and artist may be derived from this information for lyrics; no raw tab URL sent by lookup code |
| Lyrics queries and results | `lyrics-panel.ts`, `lyrics-provider.ts` find and match song title and artist | Session cache, corrected metadata and backoff state. Local recording selections and timing offsets | HTTPS GET to `https://lrclib.net/api/search` with normalized `track_name` and `artist_name`, product/version `X-User-Agent`; request IP is visible to provider. Credentials omitted, redirects rejected. |
| Settings and custom presets | `saved-presets.ts`, `tuning-panel.ts`, `background.ts` preserve user-selected controls and names; Store build excludes optional AI personalization | `chrome.storage.local` and panel localStorage, temporary tuning/session IDs in session storage | None by Store code |
| AI / microphone / chords / installation ID | Source includes connected development features; packager rejects related Store executable strings and removes UI and shortcut | No active Store collection | None in Store package |
| Telemetry / ads | No analytics or advertising network endpoint found in packaged Store code | No tracking database | None found |

## Request lifecycle

In 1.0.3 the panel could schedule a search after recognizing a track on Listen. In 1.0.4, `panel-tabs.ts` signals the active view to `lyrics-panel.ts`. Local playback tracking remains available on every page. An eligible track schedules a search only in Lyrics. That includes entry from the Listen preview, keyboard navigation and changes while Lyrics stays open. An ad or missing duration defers search. Edited details require Search. Closing the panel from Lyrics restores Listen next time.

The 700 ms debounce runs before reading session corrections. Leaving the view clears the timer, invalidates the lookup revision and requests cancellation by document and request ID. Stale results are ignored. Cancellation cannot retract a request already received by LRCLIB. A resolved match can continue powering the current-line preview on Listen. A new track clears it. Reopening a resolved song avoids another lookup. A manual retry can bypass the session cache.

The worker keeps at most 12 cache entries. Synced and plain results are reusable for 30 minutes, other cacheable results for five. Expired entries are filtered on lookup. Session corrections are capped at 12. Album and duration support local ranking. The provider receives title and artist, including user corrections, plus ordinary connection details and the extension version. A selected recording ID can be stored locally under a key containing track identity, normalized title and artist. Session data clears at browser restart. User-created presets can be deleted individually.

## Owner review

Confirm provider logs, retention, downstream use, regional rights to display lyrics and the publisher's Limited Use statement. Open-source software terms alone do not license underlying lyrics. Contact via the separate website and host request logs fall outside the extension package. Review those practices independently.

The policy already exists in [landing/privacy/index.html](../../landing/privacy/index.html) and [docs/store/PRIVACY.md](../../docs/store/PRIVACY.md). It describes access, local processing, storage, provider transfers, removal and Limited Use. Verify owner identity, public support contact and the policy's certification language before publication. Uninstall relies on Chrome to remove extension profile data; provider network logs remain subject to the provider's practices.
