# musicmonkey · Chrome Web Store release kit

## Current candidate 1.0.7

[Upload ZIP](1.0.7/musicmonkey-1.0.7.zip) · [Unpacked extension](1.0.7/extension/) · [Panel preview](1.0.7/musicmonkey-1.0.7-preview.png) · [Submission guide](1.0.7/musicmonkey-1.0.7-submission.md)

This snapshot of the supplied store package removes lyrics and host permissions, adds the centered header and moves End session into Settings. Use Original to bypass effects and Live mix to restore them. The repository's TypeScript build still targets the earlier release. Use the versioned ZIP for 1.0.7. Refresh listing images and verify native Chrome playback before submission.

ZIP SHA-256 `02209ce6ce1b11eefeb40dfec9b3f21195a311f1a62a98c7f43e8fdfbaac6026`

## Historical release kit

**Candidate 1.0.4** — free desktop Chrome extension with local audio effects and LRCLIB lyrics. Prepared for owner review and manual submission. Opening Lyrics now starts LRCLIB lookup. Listen, Effects and Presets keep track detection local. The ZIP is 214,889 bytes with SHA-256 `0cc6bb626426fde0573629cc8627c60b0a064436289583286e71d9fd06c8fbeb`. The [previous ZIP](backups/1.0.3/musicmonkey-1.0.3.zip) and [artwork](backups/1.0.3/assets/contact-sheet.png) are archived.

## Start here

| Deliverable | File |
|---|---|
| Upload ZIP | [musicmonkey-1.0.4.zip](musicmonkey-1.0.4.zip) |
| Audit | [audit-report.md](audit-report.md) |
| Dashboard workflow | [submission-checklist.md](submission-checklist.md) |
| Listing | [store-listing.md](listing/store-listing.md) · [release-notes.md](listing/release-notes.md) |
| Privacy | [privacy-audit.md](privacy/privacy-audit.md) · [permissions](privacy/permission-justifications.md) · [dashboard declarations](privacy/dashboard-declarations.md) |
| All graphics | [contact sheet](assets/contact-sheet.png) · [individual upload files and source](assets/README.md) |
| Test results | [production-test-report.md](testing/production-test-report.md) |
| Deferred video | [promotional-video-plan.md](future/promotional-video-plan.md) |

## Readiness

The technical candidate builds and packages successfully and is suitable for owner-led acceptance. The public website is reachable but still mentions Chords, and the hosted policy does not identify 1.0.4. Publication remains gated by the matching public content, owner/publisher verification and data declarations, lyric/brand rights, and final acceptance on supported devices. See the test report for external-provider and subjective listening limitations.

### Required before submission

- Set the verified address once in [support/index.html](../landing/support/index.html) at `PUBLISHER_EMAIL`, uncomment the paragraph and verify the dashboard contact separately. Confirm publisher identity. Host the matching privacy policy on a public HTTPS URL.
- Confirm lyrics and artwork rights for the intended distribution, privacy data categories and Limited Use statements, and trader status.
- Check the dashboard for an existing 1.0.3 upload. Use that item if present. Verify 1.0.4 exceeds its latest version and complete the [submission walkthrough](submission-checklist.md).

### Recommended before publication

- Review artwork in actual dashboard preview, including the opaque Store icon's frame and the small tile at thumbnail size.
- Assess extended CPU and memory use, audible clipping/latency, protected media, device/sleep behavior, and minimum supported Chrome and macOS compatibility. Resolve faults before launch.
- Listen to synchronized lyrics on authorized music (the live LRCLIB generated timing fixture passed), test update/uninstall behavior through the Store, and verify the website custom domain/social preview.
- Once the listing is public, add its URL to the installation page and adjust the landing copy.

### Optional after launch

- Consider additional localization and broader site and device testing.

Existing uncommitted work remains in place. This kit is the consolidated guide for the current candidate. The landing page uses its existing three preview images.
