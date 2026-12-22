# Manual submission walkthrough · musicmonkey 1.0.4

## 1. Prepare the owner and candidate

- [ ] Use a long-lived Google account owned by the publisher. Register in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole), review Google's terms, enable two-step verification, and pay the registration fee displayed by Google if required.
- [ ] Complete publisher display name, verified contact details and any identity verification. Determine and declare trader/non-trader status as appropriate. See [registration](https://developer.chrome.com/docs/webstore/register) and [trader verification FAQ](https://developer.chrome.com/docs/webstore/program-policies/trader-verification-faq).
- [ ] Confirm brand rights, permission to display LRCLIB lyrics in your chosen territories, provider logging and retention, the policy’s Limited Use statement and the existing developer name Kgoel07. Software licensing alone does not settle lyrics rights.
- [ ] Review [test results and manual acceptance](testing/production-test-report.md).
- [ ] Deploy the matching website using the steps below and confirm public privacy and support links work without authentication.
- [x] Package format, manifest root, permissions, allowlist and checksum verified. Upload the [1.0.4 ZIP](musicmonkey-1.0.4.zip), SHA-256 `0cc6bb626426fde0573629cc8627c60b0a064436289583286e71d9fd06c8fbeb`.

### Website and email

1. In [landing/support/index.html](../landing/support/index.html), replace `PUBLISHER_EMAIL` with the verified address. Remove the surrounding comment including the instruction line, leaving the paragraph and mail link visible. This is the only website address setting. Verify your publisher contact email separately in the dashboard account settings.
2. Preview locally with `python -m http.server 8123 --bind 127.0.0.1 --directory landing`. Check the email link and the policy at `/privacy/`.
3. Use the existing Vercel landing project associated with musicmonkey.net. Supply the updated `landing/` directory as its static project root. Keep its existing `vercel.json` settings. Verify the preview includes 1.0.4, the Lyrics disclosure, audio demo and invitation instructions. Promote the verified site to production when ready.
4. Recheck `https://musicmonkey.net/`, `/support/`, `/privacy/`, `/licenses/` and `/install/` in a signed-out browser. Confirm the live copy describes the four Store views and the contact link works. Keep preview installation instructions until the listing is public.

## 2. Dashboard item and package

Check the developer account for a musicmonkey draft or published item, including any upload of 1.0.3. Use **Package → Upload new package** on the existing item where available. Choose **New item** only if none exists. Confirm the latest uploaded version is lower than 1.0.4 before uploading. If it is already 1.0.4 or higher, compare the package and increment, rebuild and retest if a new upload is necessary. Inspect the item ID, name, version, Chrome 116 minimum and requested permissions. [Publishing](https://developer.chrome.com/docs/webstore/publish) · [Updating an item](https://developer.chrome.com/docs/webstore/update)

## 3. Store listing tab

1. Verify the manifest name and summary. Enter the detailed description, Entertainment category and English language from [store-listing.md](listing/store-listing.md).
2. Set homepage `https://musicmonkey.net/` and support `https://musicmonkey.net/support/` in the corresponding fields. Verify both live routes.
3. Upload the [128 px icon](assets/icon-128.png) wherever the dashboard asks for it; the same image is in the ZIP.
4. Upload the five screenshots in the [specified order](assets/README.md). At least one is mandatory. Drag/reorder in the listing preview if necessary.
5. Upload [small tile](assets/promotional/small-tile.png) and [marquee banner](assets/promotional/marquee-banner.png) in their individual optional fields. Leave the promo video field empty for now. Preview graphics at their displayed size.
6. Paste [initial release notes](listing/release-notes.md) in a relevant update/notes area if available, otherwise keep them for announcement copy.

See [listing fields](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) and [image rules](https://developer.chrome.com/docs/webstore/images).

## 4. Privacy practices and review instructions

1. Paste [single purpose](privacy/dashboard-declarations.md#single-purpose).
2. Paste each API and host permission justification from [permission-justifications.md](privacy/permission-justifications.md).
3. Select the remote-code answer after checking the matching manifest. Use the same document's explanation of bundled WASM.
4. Review [data categories and certifications](privacy/dashboard-declarations.md) against [source audit](privacy/privacy-audit.md), the provider's terms and business practices. Select all applicable categories and certify only after owner verification.
5. Add privacy policy URL `https://musicmonkey.net/privacy/`.
6. Supply [reviewer instructions](listing/store-listing.md#reviewer-instructions) wherever testing instructions are requested. Review needs no login, AI backend or payment.

## 5. Distribution and visibility

Choose free pricing, supported territories and private/tester distribution initially per the existing release checklist. Alternatively use the dashboard's available unlisted/public option when ready for its intended audience. Review the installed permission warning and regional obligations. If using a trusted tester group, configure actual authorized testers. See [distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution).

Preview the listing. Submit for review only after the blocking items are resolved. If offered, disable automatic publication to allow a manual final release. Monitor review notices in the dashboard and publisher email; respond with actual evidence. No item has been submitted by this preparation.

## 6. After approval

- [ ] Install from the approved Store listing in clean Chrome profiles, verify the extension ID and actual permissions, and exercise the acceptance checklist. Confirm updates preserve saved presets.
- [ ] Review tester feedback, then set public visibility and publish when ready. A visibility change may prompt another review.
- [ ] Copy the exact Store listing URL. Edit `landing/install/index.html` to point to it, update preview wording and CTA labels on the homepage and support page, and test public links before deploying the website.
- [ ] Optional later updates include additional localized screenshots, video using the [future storyboard](future/promotional-video-plan.md), and approved marketing assets. Respect review requirements for changes.
