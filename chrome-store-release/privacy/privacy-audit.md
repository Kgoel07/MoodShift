# Privacy audit · Store 1.0.7

Scope is the [1.0.7 Store ZIP](../1.0.7/musicmonkey-1.0.7.zip). Trace the manifest and 19-file package against `1.0.7/extension/` and `scripts/package-public.mjs`.

| Data | Access and purpose | Storage | Transfer |
|---|---|---|---|
| Selected tab audio (including possible speech) | `background.js` obtains the tab stream ID. `offscreen.js` processes samples for playback and meters | In-memory stream, DSP buffers and meter state until capture ends | No audio upload or recording file |
| Selected tab title, URL, mute/playback status, media metadata and source information | `background.js` and `youtube-playback.js` identify tracks, reset effects and control supported playback speed | Transient player/session state, IDs in `chrome.storage.session` | Local processing only |
| Settings and custom presets | `sidepanel.js` and `domain.js` preserve user-selected controls and names; Store build excludes optional AI personalization | `chrome.storage.local` and panel localStorage, temporary tuning/session IDs in session storage | None by Store code |
| AI / microphone / chords / lyrics / installation ID | Connected builds have separate code. Store validation checks the approved runtime and three-tab UI. | No active Store collection | None in Store package |
| Telemetry / ads | No analytics or advertising network endpoint found in packaged Store code | No tracking database | None found |

## Store data boundary

The 1.0.7 manifest has no host permissions. Its CSP restricts connections to self. The worker uses selected-tab injection for local playback data. The schema.org identifier in the metadata parser is a string comparison. The installation handler removes legacy recording selection keys and an old demo access key. There is no lyrics provider request in this package. Connected editions have their own provider and rights review.

Review the [public policy](../../landing/privacy/index.html), [dashboard worksheet](dashboard-declarations.md), support workflow and website hosting separately. Confirm actual business practices and Limited Use language before certification.
