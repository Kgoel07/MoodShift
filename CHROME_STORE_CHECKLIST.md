# musicmonkey 1.0.2 · Chrome Web Store

**Upload only musicmonkey-1.0.2.zip** after the final installation checks. Earlier ZIPs include Chords. This checklist is for the free offline edition. The [online build](docs/ONLINE_BUILD_CHECKLIST.md) has separate provider and rights requirements.

## 1. Prepare the developer account

- [ ] Register in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) with a Google account the publisher will retain. Enable two-step verification, review the terms and pay the one-time fee shown by Google.
- [ ] Confirm the public publisher name, verified contact email, legal identity and any trader or regional declarations requested by the dashboard. The product name is musicmonkey. Use accurate legal information where requested.
- [ ] Confirm ownership or authorization for the icon and brand. Review the [privacy policy](https://musicmonkey.net/privacy/), [support channel](https://musicmonkey.net/support/), listing copy and permissions. Keep those public links available after launch.

## 2. Test the candidate

- [x] [Download the candidate ZIP](docs/store/musicmonkey-1.0.2.zip). SHA-256 is `d1f6106b81df7d83d3e1f9c96f838b24a77a1140e0b178899685d76ce4550798`.
- [x] Node 22 builds, typecheck, unit tests, dependency audit, standalone audio tests, offline package checks and panel layout checks. See [test results](TEST_RESULTS.md).
- [ ] Extract the ZIP into a new folder. Disable previous copies. In Chrome, open `chrome://extensions`, enable Developer mode and load the folder containing manifest.json. Confirm version 1.0.2, exactly three pages (Listen, Effects and Presets), and absence of the voice, AI and lyrics controls.
- [ ] On a clean Windows and macOS profile, test single output, Stop, source switching, track and ad resets, panel reopening, pitch extremes, EQ, reverb speed restoration, and saved presets after restart. Check for external requests from extension contexts. Test sleep, output-device changes and an extended two-hour session while tracking CPU and memory.
- [ ] Resolve any blocking defects. For changed packages use a higher manifest version, repeat checks and refresh the ZIP, checksum and screenshots.

## 3. Submit to a private test group first

- [ ] Publish the matching landing and privacy pages. Check that the public policy describes 1.0.2 and the website no longer advertises Chords.
- [ ] Create one new item, upload the tested ZIP, and use [the listing kit](docs/store/LISTING.md) for the listing, screenshots, privacy declarations and reviewer steps. Do not upload a source archive, developer build or connected test package.
- [ ] Select private distribution and add trusted testers. Review the actual permission prompts and the publisher contact in the preview. Submit for review with automatic publishing disabled if a final manual release is preferred.
- [ ] Test Store installation and updates after approval. Check beta feedback before switching to public distribution. Review the dashboard again for further review requirements.

## Rebuild from source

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
