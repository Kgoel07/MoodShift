# Chrome Web Store release checklist

The production ZIP is a release candidate. The checks below distinguish what was inspected from the remaining publication and operator work.

## Package and platform

- [x] Manifest V3 with Chrome 116 minimum, a service worker, side panel, and no action popup. Toolbar action starts capture for the selected audio tab. The offscreen document owns capture independently of the panel. [Chrome tabCapture](https://developer.chrome.com/docs/extensions/reference/api/tabCapture/)
- [x] Production host permissions and `connect-src` name only the configured HTTPS Vercel API and LRCLIB, with same-origin connections permitted by CSP. The YouTube content script reads the player clock and metadata and controls speed only when requested by Slowed + Reverb.
- [x] `activeTab` grants access to the chosen source. `scripting` installs the playback and Media Session bridge where granted. `tabCapture`, `offscreen`, `sidePanel`, and `storage` cover capture, its lifetime, controls, and settings. Tab-wide browsing, microphone manifest and wildcard host permissions are absent.
- [x] Executable scripts and the Signalsmith Stretch JavaScript/WebAssembly payload are packaged. CSP limits script sources to self and permits bundled WASM with `wasm-unsafe-eval`. Production uses the packaged worklet URL. Gemini returns structured data that is parsed, validated, and mapped to registered controls. [MV3 policy](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements) · [Chrome CSP](https://developer.chrome.com/docs/extensions/reference/manifest/content-security-policy)
- [x] The clean ZIP puts the manifest, extension bundle, icons, and `THIRD_PARTY_LICENSES.txt` at the expected paths. Development tools, env files and backend code stay outside the ZIP. [Prepare your extension](https://developer.chrome.com/docs/webstore/prepare)
- [ ] Confirm the public item version and free visibility in the Developer Dashboard. Upload the final ZIP, listing copy, screenshots, support details, and privacy-policy URL. State the single purpose as live audio controls and related playback displays for a user-selected tab. Complete the policy declarations and permission justifications. Provide reviewer access that can exercise the published Gemini flow. [Store listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) · [Privacy practices](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)

## Privacy disclosures to publish

- **On the device:** MoodShift processes audio from the selected tab, estimates chords and prepares diagrams, and calculates coarse signal descriptors locally. The capture path sends no tab audio to a server. The extension reads selected player metadata and timing and stores settings, custom presets and sound preferences in Chrome local storage. Capture metadata and recent lyrics results and corrections use Chrome session storage.
- **Gemini:** A user-submitted text command or short microphone recording is sent over HTTPS to the configured Vercel proxy and forwarded to Google Gemini. Requests also include current audio and display settings, coarse descriptors, availability of a YouTube watch player and available preset names. Relevant saved sound preferences are included for typed prompts only when enabled. The voice tab asks for browser microphone permission after the user chooses **Listen**. It sends on **Send command** or at the disclosed eight-second limit. Microphone access can be revoked in Chrome.
- **Other requests:** LRCLIB receives title and artist to find lyrics, and returns lyrics for display. YouTube's thumbnail service receives the video ID in a no-referrer image request. Disclose provider access to request metadata such as the user's IP address where applicable.
- [ ] Publish and link the maintained privacy policy. Identify the operator and contact, recipients, purposes, storage and deletion controls, and verified provider retention and model-improvement settings. Align extension and dashboard disclosures with the released behavior, including Limited Use and any applicable consent requirements. Verify fresh-install permission and disclosure screens. [Chrome user data policy](https://developer.chrome.com/docs/webstore/program-policies/user-data) · [Chrome privacy FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)

## Production backend

- [x] The release retains the Vercel origin and server-side credential model. The code checks exact browser origins and the authorization token, caps body sizes, validates inputs/outputs, times out the provider and has per-process limits. The configured Vercel alias returned HTTP 200 on `/health`.
- [ ] Validate a separately authorized release API deployment advertising `X-MoodShift-Release: 1`. The existing alias checked during this release advertised Controls 2 and Voice 1 without the release marker. Its older client request contract expects fields removed from this release. Validate text and voice with the assigned Store extension ID, actual authorization and the intended Gemini model.
- [ ] Resolve public Gemini access and scalable quota protection. The existing shared private-demo token and per-process limits are for operator-provisioned tests. Set an approved public access and abuse-control model, establish spending controls, and review logging and retention settings. Keep credentials on the server. [Vercel setup](docs/DEPLOY_VERCEL.md)

## Rights and provider terms

- [x] The packaged notices cover Signalsmith Stretch, Signalsmith Linear and WebAssembly runtime notices. The dependency audit records scope and versions. MoodShift's source licensing remains unchanged. [Dependency audit](docs/DEPENDENCY_AUDIT.md)
- [ ] **LRCLIB remains intentionally enabled.** Its software licensing is separate from rights in supplied lyrics. Lyrics display and distribution rights, terms and territory coverage remain unresolved. Confirm what is authorized before public distribution. [LRCLIB API documentation](https://lrclib.net/docs)
- [ ] **Gemini provider terms.** Check the configured service tier, audience, regions, and provider data handling before publishing. The terms include age restrictions, a paid-services requirement for availability in the EEA, Switzerland and the UK, and different content handling for paid and unpaid services. A free store listing does not establish the service tier. [Gemini API Additional Terms](https://ai.google.dev/gemini-api/terms)
- [ ] Confirm rights in the app's own branding/listing artwork and the use of platform artwork, logos and externally served thumbnails. Use authorized test and listing media.

## Manual release verification

- [ ] Load the final package on Windows and macOS. Listen for single audio output and normal direct audio after Stop. Switch sources, close/reopen the panel, and verify long-running capture on speakers or headphones.
- [ ] Verify ±3 semitone pitch, EQ, all reverb presets, echo, distortion and A/B by ear. Check synchronized labels after seek and rate changes, and verify chords track the audible music with pitch on/off.
- [ ] Test the actual microphone, provider failures, text and voice of supported and unsupported requests, source compatibility, and upgrade from the previous installed version. Compare the results with [TEST_RESULTS.md](TEST_RESULTS.md).
