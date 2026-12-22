# musicmonkey 1.0.4 · final release audit

December 22, 2026 · branch `release/store-1.0.2`. Incremental review of the working copy for the LRCLIB-only Store target. Compare the [archived 1.0.3 ZIP](backups/1.0.3/musicmonkey-1.0.3.zip) with [1.0.4](musicmonkey-1.0.4.zip). The prior upload status is unknown.

| Requirement | Initial status | Existing location | Issue identified | Recommended action | Blocks submission? |
|---|---|---|---|---|---|
| Manifest and ZIP | Packaged and tested | `scripts/build-extension.mjs`, `musicmonkey-1.0.4.zip` | Development base version differs | Verify dashboard version and use the 1.0.4 Store package | No |
| MV3 / Chrome 116+ | Present | `extension/dist-store/manifest.json` | Chrome version floor requires real compatibility testing. | Test supported OS versions. | Release gate |
| Permissions and CSP | Narrow | Production manifest, `background.ts` | Runtime injection needs explicit explanation. | Prepare each justification. | Declaration required |
| Local code and licenses | Present | `THIRD_PARTY_LICENSES.txt`, packager | WASM requires local compilation allowance. | Retain CSP and notices. | No |
| Brand / icons | Present | `extension/assets/`, `landing/` | RGB 128 px icon has no transparent outer padding. Older internal names and archives use MoodShift. | Preserve existing icon and review the dashboard frame. | Review icon guidance |
| Listing | Updated | `listing/store-listing.md` | Dashboard history unknown | Review version and paste copy | Owner action |
| Screenshots | Five verified 1280×800 RGB images | `assets/screenshots/` | Previous set archived | Upload in filename order | At least one required |
| Promotion | Existing 440×280 and 1400×560 preserved | `assets/promotional/` | None found | Upload both if desired | Optional |
| Privacy | Draft and landing page exist | `docs/store/PRIVACY.md`, `landing/privacy/` | Need owner confirmation of declarations, public hosting and lyric rights. | Trace data and complete dashboard worksheet. | Yes |
| Support / installation | Local pages exist | `landing/support/`, `landing/install/` | Support relies on preview inviter; no public contact or Store URL. | Obtain owner support channel; centralize future install URL through `/install/`. | Owner confirmation |
| Landing | Local content matches 1.0.4 | `landing/` | Live site advertises Chords | Set support email and deploy updated pages | Yes |
| Tests | 145 unit tests and Chrome sessions passed | `testing/production-test-report.md` | Hardware, longevity and Store lifecycle pending | Manual acceptance | Release gate |
| Video | Deferred by owner | None needed | No production plan in submission kit. | Write short future storyboard. | Optional |
| Publisher / trader | Owner-controlled | Checklist | Account identity, rights and certifications cannot be inferred. | Complete dashboard manually. | Yes |

## Implementation audit

- **Package:** MV3, 19 allowlisted files, manifest at root, no popup or persistent content script. The development manifest is overridden by the Store builder. The 214,889-byte archive has SHA-256 `0cc6bb626426fde0573629cc8627c60b0a064436289583286e71d9fd06c8fbeb`. Only manifest.json, sidepanel.html and sidepanel.js differ from 1.0.3. The name uses 11 of 75 characters and summary uses 105 of 132. All four icon dimensions match.
- **Permissions:** `activeTab`, `scripting`, `tabCapture`, `offscreen`, `sidePanel`, `storage`, and only `https://lrclib.net/*` host access. No `tabs`, `<all_urls>`, microphone, background content-script registration or AI proxy host. Injection is scoped to the user-selected tab's top frame. The CSP isolates scripts and fonts to package resources, disables object embedding and restricts connections to LRCLIB and the extension itself.
- **Executable code and dependencies:** esbuild bundles TypeScript; Signalsmith Stretch 1.3.2 embeds WASM in the packaged module. The packager checks allowed files, URLs, retired remote/provider strings and equality of the pitch module with its installed dependency. Development/online code is excluded by the Store build. Root `.pem`, `.env` files, media, landing assets, tests and backend do not appear in the archive. Internal `moodshift` identifiers preserve storage compatibility and are not a user-facing brand change. The old Vercel origin is confined to online development configuration.
- **Capture lifecycle:** `background.ts` serializes action clicks, stops the previous capture before starting another, and obtains a tab stream ID. `offscreen.ts` owns the context, stream, timers and DSP. Stop disconnects the graph, stops tracks, closes context, and releases playback rate and visual subscriptions. Tab removal and capture failures trigger cleanup. The idle offscreen document itself remains instantiated for reuse; assess idle resource cost before deciding whether to close it. Worker reconciliation uses session IDs. Browser restart clears session storage. Install handler clears a retired credential key. Uninstall relies on Chrome's extension teardown. Actual browser and resource tests are recorded separately.
- **DSP:** `audio-engine.ts`, pitch, EQ, reverb and shared range definitions implement bounded settings, one destination and dry/processed monitor. Limiting and gain smoothing mitigate peaks. Distortion is a deliberate effect; subjective audio quality and device/sleep behavior need listening tests. No DSP or permission changes suggested on audit alone.
- **Performance:** meters and visualization have bounded sample schedules; pitch and reverb are local. CPU, memory and long-session stability require instrumented measurement. Code review cannot establish a performance result.
- **UX and failure handling:** unsupported capture or unavailable playback controls produce user feedback; protected audio and embedded players remain compatibility risks. Side-panel pages use semantic controls, labels, keyboard tab navigation and internal scrolling. Verify actual narrow widths, keyboard use and contrast. Warnings are mainly operational failures; no analytics logging endpoint was found in the Store path.
- **Landing:** static Vercel setup, local fonts/logo, licensed demo audio, one playback engine, preview install route and privacy/support/licenses links. The static configuration is suitable for the owner’s pending content deployment. See tests and privacy documents for hosting limitations.

## Final findings

- The 1.0.4 panel looks up songs only while Lyrics is selected. Leaving cancels the timer, invalidates stale replies and requests cancellation. Current synchronized playback can continue locally on Listen. [Privacy audit](privacy/privacy-audit.md)
- Public homepage, privacy, install and support URLs returned HTTP 200. The homepage and policy still mentioned Chords and omitted LRCLIB. The policy lacked 1.0.4. The local site requires owner review and deployment.
- A fresh archive comparison confirmed the original DSP, permissions, CSP and licenses. Refer to [verification results](testing/production-test-report.md) for coverage and [artwork notes](assets/README.md) for the demo track.

## Official requirements reviewed

- [Chrome Web Store image specifications](https://developer.chrome.com/docs/webstore/images) and [dashboard listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) — icon and at least one screenshot required, maximum five screenshots. 1280×800 preferred (640×400 accepted); 440×280 tile and 1400×560 marquee optional. Use full-bleed imagery without padding at the outer screenshot edge; the icon has distinct transparent-padding guidance.
- [Manifest summary](https://developer.chrome.com/docs/extensions/reference/manifest/description) and [listing best practices](https://developer.chrome.com/docs/webstore/best-listing) — concise summary up to 132 characters and relevant, accurate long description.
- [Privacy practices](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) and [program policies](https://developer.chrome.com/docs/webstore/program-policies) — explain each permission, single purpose, collection and Limited Use; remote executable code restrictions apply to MV3.
- [Publishing](https://developer.chrome.com/docs/webstore/publish), [registration](https://developer.chrome.com/docs/webstore/register) and [distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution) — developer account and verification, correctly packaged ZIP, required listing and disclosures, review and distribution.
