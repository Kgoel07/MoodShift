# musicmonkey 1.0.7 · final release audit

December 24, 2026 · branch `release/store-1.0.2`. Incremental review of the working copy for the offline Store target. Compare the [archived 1.0.3 ZIP](backups/1.0.3/musicmonkey-1.0.3.zip) with [1.0.7](1.0.7/musicmonkey-1.0.7.zip). The prior upload status is unknown.

| Requirement | Initial status | Existing location | Issue identified | Recommended action | Blocks submission? |
|---|---|---|---|---|---|
| Manifest and ZIP | Packaged and tested | `scripts/build-extension.mjs`, `1.0.7/musicmonkey-1.0.7.zip` | Development base version differs | Verify dashboard version and use the 1.0.7 Store package | No |
| MV3 / Chrome 116+ | Present | `extension/dist-store/manifest.json` | Chrome version floor requires real compatibility testing. | Test supported OS versions. | Release gate |
| Permissions and CSP | Narrow | Production manifest, `background.js` | Runtime injection needs explicit explanation. | Prepare each justification. | Declaration required |
| Local code and licenses | Present | `THIRD_PARTY_LICENSES.txt`, packager | WASM requires local compilation allowance. | Retain CSP and notices. | No |
| Brand / icons | Present | `extension/assets/`, `landing/` | RGB 128 px icon has no transparent outer padding. Older internal names and archives use MoodShift. | Preserve existing icon and review the dashboard frame. | Review icon guidance |
| Listing | Updated | `listing/store-listing.md` | Dashboard history unknown | Review version and paste copy | Owner action |
| Screenshots | Five verified 1280×800 RGB images | `assets/screenshots/` | Previous set archived | Upload in filename order | At least one required |
| Promotion | Existing 440×280 and 1400×560 preserved | `assets/promotional/` | None found | Upload both if desired | Optional |
| Privacy | Draft and landing page exist | `docs/store/PRIVACY.md`, `landing/privacy/` | Need owner confirmation of declarations, public hosting and brand rights. | Trace data and complete dashboard worksheet. | Yes |
| Support / installation | Local pages exist | `landing/support/`, `landing/install/` | Support relies on preview inviter; no public contact or Store URL. | Obtain owner support channel; centralize future install URL through `/install/`. | Owner confirmation |
| Landing | Local content matches 1.0.7 | `landing/` | Verify production deployment | Set support email and check live pages | Yes |
| Tests | 145 unit tests and Chrome sessions passed | `testing/production-test-report.md` | Hardware, longevity and Store lifecycle pending | Manual acceptance | Release gate |
| Video | Deferred by owner | None needed | No production plan in submission kit. | Write short future storyboard. | Optional |
| Publisher / trader | Owner-controlled | Checklist | Account identity, rights and certifications cannot be inferred. | Complete dashboard manually. | Yes |

## Implementation audit

- **Package** · MV3, 19 files, root manifest, 199,781 bytes, SHA-256 `02209ce6ce1b11eefeb40dfec9b3f21195a311f1a62a98c7f43e8fdfbaac6026`. The 120-character summary matches the dashboard text. The 1.0.4 ZIP contained the earlier Transform summary.
- **Permissions** · activeTab, scripting, tabCapture, offscreen, sidePanel and storage. No host permissions. CSP restricts connections to self. Selected-tab injection handles playback locally.
- **Runtime** · The approved snapshot is staged byte-for-byte. The packager checks the archive hash, manifest, allowed files, forbidden network and credential strings and the installed Signalsmith module. The TypeScript tree supports connected builds.
- **Capture lifecycle:** `background.js` serializes action clicks, stops the previous capture before starting another, and obtains a tab stream ID. `offscreen.js` owns the context, stream, timers and DSP. Stop disconnects the graph, stops tracks, closes context, and releases playback rate and visual subscriptions. Tab removal and capture failures trigger cleanup. The idle offscreen document itself remains instantiated for reuse; assess idle resource cost before deciding whether to close it. Worker reconciliation uses session IDs. Browser restart clears session storage. Install handler clears a retired credential key. Uninstall relies on Chrome's extension teardown. Actual browser and resource tests are recorded separately.
- **DSP:** The local engine, pitch, EQ, reverb and shared range definitions implement bounded settings, one destination and dry/processed monitor. Limiting and gain smoothing mitigate peaks. Distortion is a deliberate effect; subjective audio quality and device/sleep behavior need listening tests. No DSP or permission changes suggested on audit alone.
- **Performance:** meters and visualization have bounded sample schedules; pitch and reverb are local. CPU, memory and long-session stability require instrumented measurement. Code review cannot establish a performance result.
- **UX and failure handling:** unsupported capture or unavailable playback controls produce user feedback; protected audio and embedded players remain compatibility risks. Side-panel pages use semantic controls, labels, keyboard tab navigation and internal scrolling. Verify actual narrow widths, keyboard use and contrast. Warnings are mainly operational failures; no analytics logging endpoint was found in the Store path.
- **Landing:** static Vercel setup, local fonts/logo, licensed demo audio, one playback engine, preview install route and privacy/support/licenses links. The static configuration is suitable for the production site. See tests and privacy documents for hosting limitations.


See the [test report](testing/production-test-report.md) for results and remaining acceptance checks.
