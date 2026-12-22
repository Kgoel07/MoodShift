# Chrome Web Store graphics

| Upload | File | Size |
|---|---|---|
| Store icon (matches ZIP) | [icon-128.png](icon-128.png) | 128 × 128 |
| Screenshot 1 | [01-overview.png](screenshots/01-overview.png) | 1280 × 800 |
| Screenshot 2 | [02-equalizer.png](screenshots/02-equalizer.png) | 1280 × 800 |
| Screenshot 3 | [03-pitch.png](screenshots/03-pitch.png) | 1280 × 800 |
| Screenshot 4 | [04-reverb.png](screenshots/04-reverb.png) | 1280 × 800 |
| Screenshot 5 | [05-presets.png](screenshots/05-presets.png) | 1280 × 800 |
| Small tile | [small-tile.png](promotional/small-tile.png) | 440 × 280 |
| Marquee | [marquee-banner.png](promotional/marquee-banner.png) | 1400 × 560 |

[Contact sheet](contact-sheet.png). All final PNG dimensions and RGB modes are validated by the contact-sheet tool. The icon uses the existing brand artwork and matches the packaged RGB icon byte-for-byte; Chrome's guidance describes transparent padding and notes that opaque icons are framed. Review its appearance in the dashboard before submission.

## Provenance and regeneration

Every product screenshot on the right side of each composition is a genuine side-panel capture from `extension/dist-store`, Chrome 159, at 440×720 CSS pixels and device scale factor 2. The real captured source is a locally synthesized Test tone. UI controls were used to apply the depicted mix, pitch and EQ and save a preset. The artwork's waveform motif is decorative. No interface mockup, third-party song artwork or copyrighted lyrics are included. The existing logo, locally packaged typefaces, palette and landing vinyl provide the common design language.

From the repository root after the Store build, run:

```powershell
$env:MUSICMONKEY_STORE_CAPTURE_DIR = 'chrome-store-release/assets/source/raw'
npm run test:store
Remove-Item Env:MUSICMONKEY_STORE_CAPTURE_DIR
node chrome-store-release/assets/source/render-and-test.mjs
python chrome-store-release/assets/source/contact-sheet.py
```

The capture uses the existing Chrome DevTools Protocol smoke runner and its isolated profile. `source/artwork.html` contains editable layouts and copy. `source/raw/` retains lossless original captures. `source/render-and-test.mjs` renders each artwork size with the existing brand fonts and verifies the local landing site. `source/contact-sheet.py` uses Pillow to validate/export RGB PNGs and regenerate the overview. Set `MOODSHIFT_CHROME_PATH` if Chromium is elsewhere.

The older three `docs/store/assets/` graphics remain useful for the existing landing page; this folder provides the coordinated five-image Store upload set.
