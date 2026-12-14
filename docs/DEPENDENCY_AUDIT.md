# Third-party dependency audit

The inventory below covers all 179 non-root lockfile entries, including development and optional platform packages. The release has the same npm dependency graph as the original project. The removed Python and GPU tooling used separate requirements files. Regenerating the npm lockfile produced no changes.

## Packages distributed in the extension

The esbuild entrypoints only bundle MoodShift modules. The build separately copies `signalsmith-stretch` 1.3.2's published ES module as `pitch-processor.mjs`. It includes the MIT-licensed Signalsmith Stretch and Signalsmith Linear DSP and their inline WebAssembly. The pinned upstream source uses Emscripten single-file output and disables dynamic execution. Its build uses the installed Emscripten SDK, and npm does not identify the exact SDK version used for the published binary. The extension archive includes the Stretch, Linear, Emscripten, musl and LLVM runtime notices. The upstream Web build script does not enable Accelerate, IPP or PFFFT. [Pinned Web build](https://github.com/Signalsmith-Audio/signalsmith-stretch/blob/222093b4cc13ddb4d07c826bc3c1559326091731/web/emscripten/compile.sh) · [Packaged notices](../THIRD_PARTY_LICENSES.txt)

MIT requires preservation of copyright and permission notices. Emscripten offers MIT or NCSA terms, musl includes per-component notices, and LLVM runtime libraries carry Apache-2.0 with LLVM exceptions. Notices for the shipped pitch module are consolidated at the package root. Re-audit the binary and refresh the notices when updating the package. For stricter build provenance, confirm the SDK and linked runtime components with upstream.

## Backend-only and development packages

Express and Zod run on the backend. dotenv is used by the loopback server and the extension build tool. Their npm dependency trees contain MIT, BSD-2-Clause, BSD-3-Clause and ISC licenses. Type definitions, esbuild, Vitest, tsx, TypeScript, and both native and WASM development binaries are tooling and are excluded from the ZIP. Their license set also includes Apache-2.0, MPL-2.0 and 0BSD. These licenses apply to the tooling packages. If redistributing backend or development binaries separately, preserve their original notices and assess Apache-2.0 NOTICE and MPL-covered source obligations for any covered files distributed. Store packaging does not redistribute these packages.

LRCLIB and Gemini are network services with separate terms and rights considerations. See the [Store checklist](../CHROME_STORE_CHECKLIST.md#rights-and-provider-terms).

## Locked dependency inventory

| Package path under node_modules | Version | Declared license | Scope |
| --- | --- | --- | --- |
| `@emnapi/core` | 2.0.0-beta.2 | MIT | Development (optional) |
| `@emnapi/runtime` | 2.0.0-beta.2 | MIT | Development (optional) |
| `@emnapi/wasi-threads` | 2.2.0 | MIT | Development (optional) |
| `@esbuild/aix-ppc64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/android-arm` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/android-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/android-x64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/darwin-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/darwin-x64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/freebsd-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/freebsd-x64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-arm` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-ia32` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-loong64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-mips64el` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-ppc64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-riscv64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-s390x` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/linux-x64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/netbsd-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/netbsd-x64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/openbsd-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/openbsd-x64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/openharmony-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/sunos-x64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/win32-arm64` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/win32-ia32` | 0.28.2 | MIT | Development (optional) |
| `@esbuild/win32-x64` | 0.28.2 | MIT | Development (optional) |
| `@jridgewell/resolve-uri` | 3.1.3 | MIT | Development |
| `@jridgewell/sourcemap-codec` | 1.6.0 | MIT | Development |
| `@jridgewell/trace-mapping` | 0.3.31 | MIT | Development |
| `@napi-rs/wasm-runtime` | 1.2.6 | MIT | Development (optional) |
| `@oxc-project/types` | 0.156.0 | MIT | Development |
| `@rolldown/binding-android-arm-eabi` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-android-arm64` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-darwin-arm64` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-darwin-x64` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-freebsd-x64` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-linux-arm-gnueabihf` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-linux-arm64-gnu` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-linux-arm64-musl` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-linux-ppc64-gnu` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-linux-s390x-gnu` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-linux-x64-gnu` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-linux-x64-musl` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-openharmony-arm64` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-wasm32-wasi` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-win32-arm64-msvc` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/binding-win32-x64-msvc` | 1.2.19 | MIT | Development (optional) |
| `@rolldown/pluginutils` | 1.1.1 | MIT | Development |
| `@tybys/wasm-util` | 0.10.4 | MIT | Development (optional) |
| `@types/body-parser` | 1.19.6 | MIT | Development |
| `@types/chai` | 5.2.3 | MIT | Development |
| `@types/chrome` | 0.1.43 | MIT | Development |
| `@types/connect` | 3.4.38 | MIT | Development |
| `@types/deep-eql` | 4.0.2 | MIT | Development |
| `@types/estree` | 1.0.10 | MIT | Development |
| `@types/express` | 5.0.6 | MIT | Development |
| `@types/express-serve-static-core` | 5.1.3 | MIT | Development |
| `@types/filesystem` | 0.0.36 | MIT | Development |
| `@types/filewriter` | 0.0.33 | MIT | Development |
| `@types/har-format` | 1.2.16 | MIT | Development |
| `@types/http-errors` | 2.0.5 | MIT | Development |
| `@types/node` | 22.20.5 | MIT | Development |
| `@types/qs` | 6.15.1 | MIT | Development |
| `@types/range-parser` | 1.2.7 | MIT | Development |
| `@types/send` | 1.2.1 | MIT | Development |
| `@types/serve-static` | 2.2.0 | MIT | Development |
| `@vitest/mocker` | 5.1.0 | MIT | Development |
| `@vitest/spy` | 5.1.0 | MIT | Development |
| `accepts` | 2.0.0 | MIT | Backend |
| `assertion-error` | 2.0.1 | MIT | Development |
| `body-parser` | 2.4.0 | MIT | Backend |
| `bytes` | 3.1.2 | MIT | Backend |
| `call-bind-apply-helpers` | 1.0.2 | MIT | Backend |
| `call-bound` | 1.0.4 | MIT | Backend |
| `chai` | 6.3.0 | MIT | Development |
| `content-disposition` | 2.0.1 | MIT | Backend |
| `content-type` | 2.1.0 | MIT | Backend |
| `cookie` | 0.7.2 | MIT | Backend |
| `cookie-signature` | 1.2.2 | MIT | Backend |
| `debug` | 4.4.3 | MIT | Backend |
| `depd` | 2.0.0 | MIT | Backend |
| `detect-libc` | 2.1.2 | Apache-2.0 | Development |
| `dotenv` | 16.6.1 | BSD-2-Clause | Backend and build |
| `dunder-proto` | 1.0.1 | MIT | Backend |
| `ee-first` | 1.1.1 | MIT | Backend |
| `encodeurl` | 2.0.3 | MIT | Backend |
| `es-define-property` | 1.0.1 | MIT | Backend |
| `es-errors` | 1.3.0 | MIT | Backend |
| `es-module-lexer` | 2.3.2 | MIT | Development |
| `es-object-atoms` | 1.1.2 | MIT | Backend |
| `esbuild` | 0.28.2 | MIT | Development |
| `escape-html` | 1.0.3 | MIT | Backend |
| `estree-walker` | 3.0.3 | MIT | Development |
| `etag` | 1.8.1 | MIT | Backend |
| `expect-type` | 1.4.0 | Apache-2.0 | Development |
| `express` | 5.3.0 | MIT | Backend |
| `fdir` | 6.5.0 | MIT | Development |
| `finalhandler` | 2.1.1 | MIT | Backend |
| `forwarded` | 0.2.0 | MIT | Backend |
| `fresh` | 2.0.0 | MIT | Backend |
| `fsevents` | 2.3.3 | MIT | Development (optional) |
| `function-bind` | 1.1.2 | MIT | Backend |
| `get-intrinsic` | 1.3.0 | MIT | Backend |
| `get-proto` | 1.0.1 | MIT | Backend |
| `gopd` | 1.2.0 | MIT | Backend |
| `has-symbols` | 1.1.0 | MIT | Backend |
| `hasown` | 2.0.4 | MIT | Backend |
| `http-errors` | 2.0.1 | MIT | Backend |
| `iconv-lite` | 0.7.3 | MIT | Backend |
| `inherits` | 2.0.4 | ISC | Backend |
| `ipaddr.js` | 1.9.1 | MIT | Backend |
| `is-promise` | 4.0.0 | MIT | Backend |
| `lightningcss` | 1.33.0 | MPL-2.0 | Development |
| `lightningcss-android-arm64` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-darwin-arm64` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-darwin-x64` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-freebsd-x64` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-linux-arm-gnueabihf` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-linux-arm64-gnu` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-linux-arm64-musl` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-linux-x64-gnu` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-linux-x64-musl` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-win32-arm64-msvc` | 1.33.0 | MPL-2.0 | Development (optional) |
| `lightningcss-win32-x64-msvc` | 1.33.0 | MPL-2.0 | Development (optional) |
| `magic-string` | 1.4.5 | MIT | Development |
| `math-intrinsics` | 1.1.0 | MIT | Backend |
| `media-typer` | 1.1.1 | MIT | Backend |
| `merge-descriptors` | 2.0.0 | MIT | Backend |
| `mime-db` | 1.54.0 | MIT | Backend |
| `mime-types` | 3.0.2 | MIT | Backend |
| `ms` | 2.1.3 | MIT | Backend |
| `nanoid` | 3.3.20 | MIT | Development |
| `negotiator` | 1.1.0 | MIT | Backend |
| `object-inspect` | 1.13.4 | MIT | Backend |
| `obug` | 3.0.0 | MIT | Development |
| `on-finished` | 2.4.2 | MIT | Backend |
| `once` | 1.4.0 | ISC | Backend |
| `parseurl` | 1.3.3 | MIT | Backend |
| `path-to-regexp` | 8.4.2 | MIT | Backend |
| `picocolors` | 1.1.1 | ISC | Development |
| `picomatch` | 4.0.7 | MIT | Development |
| `postcss` | 8.5.33 | MIT | Development |
| `proxy-addr` | 2.0.8 | MIT | Backend |
| `qs` | 6.17.1 | BSD-3-Clause | Backend |
| `range-parser` | 1.3.0 | MIT | Backend |
| `raw-body` | 3.0.2 | MIT | Backend |
| `rolldown` | 1.2.19 | MIT | Development |
| `router` | 2.2.0 | MIT | Backend |
| `safer-buffer` | 2.1.2 | MIT | Backend |
| `send` | 1.2.1 | MIT | Backend |
| `serve-static` | 2.2.1 | MIT | Backend |
| `setprototypeof` | 1.2.0 | ISC | Backend |
| `side-channel` | 1.1.1 | MIT | Backend |
| `side-channel-list` | 1.0.1 | MIT | Backend |
| `side-channel-map` | 1.0.1 | MIT | Backend |
| `side-channel-weakmap` | 1.0.2 | MIT | Backend |
| `signalsmith-stretch` | 1.3.2 | MIT | Extension |
| `source-map-js` | 1.2.2 | BSD-3-Clause | Development |
| `statuses` | 2.0.2 | MIT | Backend |
| `std-env` | 4.3.0 | MIT | Development |
| `tinybench` | 6.2.3 | MIT | Development |
| `tinyexec` | 1.3.1 | MIT | Development |
| `tinyglobby` | 0.2.17 | MIT | Development |
| `toidentifier` | 1.0.1 | MIT | Backend |
| `tslib` | 2.9.1 | 0BSD | Development (optional) |
| `tsx` | 4.23.15 | MIT | Development |
| `type-is` | 2.1.0 | MIT | Backend |
| `typescript` | 5.9.3 | Apache-2.0 | Development |
| `undici-types` | 6.21.0 | MIT | Development |
| `unpipe` | 1.0.0 | MIT | Backend |
| `vary` | 1.1.2 | MIT | Backend |
| `vite` | 8.3.8 | MIT | Development |
| `vitest` | 5.1.0 | MIT | Development |
| `why-is-node-running` | 3.2.1 | MIT | Development |
| `wrappy` | 1.0.2 | ISC | Backend |
| `zod` | 4.6.7 | MIT | Backend |

## Locally bundled interface font

IBM Plex Sans Latin variable WOFF2 from `@fontsource-variable/ibm-plex-sans@5.3.1`, distributed under SIL OFL 1.1. The original font file is packaged locally with its complete notice in THIRD_PARTY_LICENSES.txt; no network requests or additional host permissions. System fonts supply other scripts.
