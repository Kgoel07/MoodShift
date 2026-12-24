# musicmonkey 1.0.7 · Chrome Web Store

For this release, use the [consolidated release kit](chrome-store-release/README.md) and its [current test report](chrome-store-release/testing/production-test-report.md) for the verified package, graphic uploads and dashboard walkthrough.

**Upload only 1.0.7/musicmonkey-1.0.7.zip** after the final installation checks. Earlier ZIPs have different feature sets. This checklist is for the free edition with local audio processing. The [online build](docs/ONLINE_BUILD_CHECKLIST.md) has separate provider and rights requirements.

## 1. Prepare the developer account

- [ ] Register in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) with a Google account the publisher will retain. Enable two-step verification, review the terms and pay the one-time fee shown by Google.
- [ ] Confirm the public publisher name, verified contact email, legal identity and any trader or regional declarations requested by the dashboard. The product name is musicmonkey. Use accurate legal information where requested.
- [ ] Confirm ownership or authorization for the icon and brand. Review the [privacy policy](https://musicmonkey.net/privacy/), [support channel](https://musicmonkey.net/support/), listing copy and permissions. Keep those public links available after launch.

## 2. Test the candidate

- [x] [Download the candidate ZIP](chrome-store-release/1.0.7/musicmonkey-1.0.7.zip). SHA-256 is `02209ce6ce1b11eefeb40dfec9b3f21195a311f1a62a98c7f43e8fdfbaac6026`.
- [x] Node 22 builds, typecheck, unit tests, dependency audit, package checks, real Chrome capture and fixture panel layout checks. See [test results](TEST_RESULTS.md).
- [ ] Extract the ZIP into a new folder. Disable previous copies. In Chrome, open `chrome://extensions`, enable Developer mode and load the folder containing manifest.json. Confirm version 1.0.7, three pages (Listen, Effects and Presets) and no host permissions.
- [ ] On a clean Windows and macOS profile, test single output, Settings → End session, source switching, track and ad resets, panel reopening, pitch extremes, EQ, reverb speed restoration, and saved presets after restart. Verify local processing. Test sleep, output-device changes and an extended two-hour session while tracking CPU and memory.
- [ ] Resolve any blocking defects. For changed packages use a higher manifest version, repeat checks and refresh the ZIP, checksum and screenshots.

## 3. Submit to a private test group first

- [ ] Set `PUBLISHER_EMAIL` in `landing/support/index.html`, uncomment the contact paragraph and publish the matching landing and privacy pages. Check that the public policy describes 1.0.7 and the website no longer advertises Chords.
- [ ] Check whether 1.0.7 was uploaded. Use the existing dashboard item if present, verify the version, upload the tested ZIP and use [the listing kit](chrome-store-release/submission-checklist.md) for the listing, screenshots, privacy declarations and reviewer steps. Do not upload a source archive, developer build or connected test package.
- [ ] Select private distribution and add trusted testers. Review the actual permission prompts and the publisher contact in the preview. Submit for review with automatic publishing disabled if a final manual release is preferred.
- [ ] Test Store installation and updates after approval. Check beta feedback before switching to public distribution. Review the dashboard again for further review requirements.

## Verify the approved runtime

On Node.js 22, from the repository root, run the following commands individually and stop if any fails.

```powershell
npm ci
npm run typecheck
npm test
npm run build:extension:store
npm run package:extension:store
node tests/chrome-smoke.mjs --store --pitch-only
npm run test:store
```

The package is `extension/moodshift-offline-store.zip`. Its unpacked folder is `extension/dist-store`. The final test needs a browser that permits loading an unpacked extension using Chrome's extension debugging protocol. No production API, Redis, microphone, Gemini key or online service subscription is needed.

[Registration](https://developer.chrome.com/docs/webstore/register) · [Privacy practices](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [Distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)
