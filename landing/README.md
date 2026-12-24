# musicmonkey landing page

The site is a static application. No package installation, API keys, backend or build step are needed to serve the checked-in landing files.

From the repository root:

```powershell
python -m http.server 8123 --bind 127.0.0.1 --directory landing
```

Open `http://127.0.0.1:8123/` in a current browser. Serve the directory over localhost or HTTPS so the pitch AudioWorklet can load. Vercel continues to publish the `landing/` directory with the existing static configuration.

## Demo audio and assets

The demo offers four full tracks by Kevin MacLeod (Incompetech), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The local AAC audio files load only when requested by playback or seeking. [Music credits](licenses/index.html#music) identifies the original recordings and changes. Both the hero and Listening Room share the selected song and audio engine.

The homepage credits Kartikey and Aayushman as co-founders. The privacy policy identifies musicmonkey. The homepage preview and social card use the Store overview from `chrome-store-release/assets/screenshots/01-overview.png`.

The record sleeves are procedural CSS artwork. The logo, icon, vinyl, typefaces and product screenshots are local assets from this repository. `licenses/notices.txt` includes the packaged Signalsmith processor notices.

The demo uses the release's `PitchStage` and `LocalReverb` classes with the existing reverb preset definitions. To refresh the static DSP bundle after those sources change, run from the repository root with dependencies installed:

```powershell
'export { PitchStage } from "./extension/src/pitch-stage"; export { LocalReverb } from "./extension/src/reverb"; export { reverbPresets } from "./extension/src/shared/reverb";' | node node_modules/esbuild/bin/esbuild --bundle --format=esm --target=es2022 --sourcefile=landing-dsp.ts --loader=ts --outfile=landing/dsp.js
Copy-Item node_modules/signalsmith-stretch/SignalsmithStretch.mjs landing/pitch-processor.mjs
```

The original and processed paths share one media element, master gain and audio destination. Slowed + Reverb uses the browser's pitch-preserving 0.85× media speed in the demo. The release supports that speed change on supported YouTube playback.

The public information pages are served at `/privacy/`, `/support/`, `/install/`, and `/licenses/`. Installation instructions are available on the website until the Store listing is available.

Once the public support email is verified, add a mail link to `support/index.html`. All website contact links use this support page. Check the address in the developer dashboard separately. Review the publisher name and Limited Use statement in `privacy/index.html`. After publication, replace the preview instructions at `install/index.html` with the official Chrome Web Store listing link. All installation CTAs already lead to `/install/`; update their preview wording after launch. Verify the canonical and social sharing URLs against the final custom domain.
