# Dependency license inventory

Frontend lockfile snapshot at 70188ad1aaeec150728bb402971e85a0315807e2. This is a preliminary inventory of all lock entries, including optional and development packages. It is not a list of files distributed in a desktop installer. The labels come from npm metadata and require confirmation against the actual distributed packages.

Review Apache-2.0 notices, MPL-2.0 source availability and CC-BY-4.0 attribution for any shipped material. Preserve the existing src/App.tsx notice and accompanying Apache text. Verify upstream notices and the SBOM against the packaged artifacts. The project-wide license awaits owner approval.

Rust and .NET inventories are pending locked restores. The baseline uses Tauri 2, the dialog and shell plugins, serde, serde_json, keyring, tokio and Microsoft.Data.Sqlite 9.0.4. Resolve transitive dependencies by platform before distribution.

| Package | Version | Declared license | Lock classification |
| --- | --- | --- | --- |
| @emnapi/core | 1.11.3 | MIT | optional |
| @emnapi/runtime | 1.11.3 | MIT | optional |
| @emnapi/wasi-threads | 1.2.3 | MIT | optional |
| @esbuild/aix-ppc64 | 0.28.2 | MIT | dev |
| @esbuild/android-arm | 0.28.2 | MIT | dev |
| @esbuild/android-arm64 | 0.28.2 | MIT | dev |
| @esbuild/android-x64 | 0.28.2 | MIT | dev |
| @esbuild/darwin-arm64 | 0.28.2 | MIT | dev |
| @esbuild/darwin-x64 | 0.28.2 | MIT | dev |
| @esbuild/freebsd-arm64 | 0.28.2 | MIT | dev |
| @esbuild/freebsd-x64 | 0.28.2 | MIT | dev |
| @esbuild/linux-arm | 0.28.2 | MIT | dev |
| @esbuild/linux-arm64 | 0.28.2 | MIT | dev |
| @esbuild/linux-ia32 | 0.28.2 | MIT | dev |
| @esbuild/linux-loong64 | 0.28.2 | MIT | dev |
| @esbuild/linux-mips64el | 0.28.2 | MIT | dev |
| @esbuild/linux-ppc64 | 0.28.2 | MIT | dev |
| @esbuild/linux-riscv64 | 0.28.2 | MIT | dev |
| @esbuild/linux-s390x | 0.28.2 | MIT | dev |
| @esbuild/linux-x64 | 0.28.2 | MIT | dev |
| @esbuild/netbsd-arm64 | 0.28.2 | MIT | dev |
| @esbuild/netbsd-x64 | 0.28.2 | MIT | dev |
| @esbuild/openbsd-arm64 | 0.28.2 | MIT | dev |
| @esbuild/openbsd-x64 | 0.28.2 | MIT | dev |
| @esbuild/openharmony-arm64 | 0.28.2 | MIT | dev |
| @esbuild/sunos-x64 | 0.28.2 | MIT | dev |
| @esbuild/win32-arm64 | 0.28.2 | MIT | dev |
| @esbuild/win32-ia32 | 0.28.2 | MIT | dev |
| @esbuild/win32-x64 | 0.28.2 | MIT | dev |
| @google/genai | 2.32.0 | Apache-2.0 | runtime tree |
| @jridgewell/gen-mapping | 0.3.13 | MIT | runtime tree |
| @jridgewell/remapping | 2.3.5 | MIT | runtime tree |
| @jridgewell/resolve-uri | 3.1.3 | MIT | runtime tree |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT | runtime tree |
| @jridgewell/trace-mapping | 0.3.31 | MIT | runtime tree |
| @napi-rs/wasm-runtime | 1.2.2 | MIT | optional |
| @oxc-project/types | 0.164.0 | MIT | runtime tree |
| @protobufjs/aspromise | 1.1.2 | BSD-3-Clause | runtime tree |
| @protobufjs/base64 | 1.1.2 | BSD-3-Clause | runtime tree |
| @protobufjs/codegen | 2.0.5 | BSD-3-Clause | runtime tree |
| @protobufjs/eventemitter | 1.1.1 | BSD-3-Clause | runtime tree |
| @protobufjs/fetch | 1.1.1 | BSD-3-Clause | runtime tree |
| @protobufjs/float | 1.0.2 | BSD-3-Clause | runtime tree |
| @protobufjs/path | 1.1.2 | BSD-3-Clause | runtime tree |
| @protobufjs/pool | 1.1.0 | BSD-3-Clause | runtime tree |
| @protobufjs/utf8 | 1.1.2 | BSD-3-Clause | runtime tree |
| @rolldown/binding-android-arm-eabi | 1.6.0 | MIT | optional |
| @rolldown/binding-android-arm64 | 1.6.0 | MIT | optional |
| @rolldown/binding-darwin-arm64 | 1.6.0 | MIT | optional |
| @rolldown/binding-darwin-x64 | 1.6.0 | MIT | optional |
| @rolldown/binding-freebsd-x64 | 1.6.0 | MIT | optional |
| @rolldown/binding-linux-arm-gnueabihf | 1.6.0 | MIT | optional |
| @rolldown/binding-linux-arm64-gnu | 1.6.0 | MIT | optional |
| @rolldown/binding-linux-arm64-musl | 1.6.0 | MIT | optional |
| @rolldown/binding-linux-ppc64-gnu | 1.6.0 | MIT | optional |
| @rolldown/binding-linux-s390x-gnu | 1.6.0 | MIT | optional |
| @rolldown/binding-linux-x64-gnu | 1.6.0 | MIT | optional |
| @rolldown/binding-linux-x64-musl | 1.6.0 | MIT | optional |
| @rolldown/binding-openharmony-arm64 | 1.6.0 | MIT | optional |
| @rolldown/binding-wasm32-wasi | 1.6.0 | MIT | optional |
| @rolldown/binding-win32-arm64-msvc | 1.6.0 | MIT | optional |
| @rolldown/binding-win32-x64-msvc | 1.6.0 | MIT | optional |
| @rolldown/pluginutils | 1.1.2 | MIT | runtime tree |
| @tailwindcss/node | 4.3.5 | MIT | runtime tree |
| @tailwindcss/oxide | 4.3.5 | MIT | runtime tree |
| @tailwindcss/oxide-android-arm64 | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-darwin-arm64 | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-darwin-x64 | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-freebsd-x64 | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-linux-arm-gnueabihf | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-linux-arm64-gnu | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-linux-arm64-musl | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-linux-x64-gnu | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-linux-x64-musl | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-wasm32-wasi | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-win32-arm64-msvc | 4.3.5 | MIT | optional |
| @tailwindcss/oxide-win32-x64-msvc | 4.3.5 | MIT | optional |
| @tailwindcss/vite | 4.3.5 | MIT | runtime tree |
| @tybys/wasm-util | 0.10.3 | MIT | optional |
| @types/body-parser | 2.2.0 | MIT | dev |
| @types/connect | 3.4.38 | MIT | dev |
| @types/express | 4.17.25 | MIT | dev |
| @types/express-serve-static-core | 4.19.9 | MIT | dev |
| @types/http-errors | 2.0.5 | MIT | dev |
| @types/mime | 1.3.5 | MIT | dev |
| @types/node | 22.20.8 | MIT | runtime tree |
| @types/qs | 6.15.1 | MIT | dev |
| @types/range-parser | 1.2.7 | MIT | dev |
| @types/react | 19.3.4 | MIT | dev |
| @types/react-dom | 19.3.0 | MIT | dev |
| @types/retry | 0.12.0 | MIT | runtime tree |
| @types/send | 0.17.6 | MIT | dev |
| @types/send | 1.2.1 | MIT | dev |
| @types/serve-static | 1.15.10 | MIT | dev |
| @typescript/typescript-aix-ppc64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-android-arm64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-darwin-arm64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-darwin-x64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-freebsd-arm64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-freebsd-x64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-arm | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-arm64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-loong64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-mips64el | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-ppc64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-riscv64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-s390x | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-linux-x64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-netbsd-arm64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-netbsd-x64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-openbsd-arm64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-openbsd-x64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-sunos-x64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-win32-arm64 | 7.1.2 | Apache-2.0 | dev |
| @typescript/typescript-win32-x64 | 7.1.2 | Apache-2.0 | dev |
| @vitejs/plugin-react | 6.4.0 | MIT | runtime tree |
| accepts | 1.3.9 | MIT | runtime tree |
| agent-base | 7.1.4 | MIT | runtime tree |
| array-flatten | 1.1.1 | MIT | runtime tree |
| autoprefixer | 10.7.1 | MIT | dev |
| axe-core | 4.14.1 | MPL-2.0 | dev |
| base64-js | 1.5.1 | MIT | runtime tree |
| baseline-browser-mapping | 2.11.46 | Apache-2.0 | dev |
| bignumber.js | 9.3.1 | MIT | runtime tree |
| body-parser | 1.20.9 | MIT | runtime tree |
| browserslist | 4.30.0 | MIT | dev |
| buffer-equal-constant-time | 1.0.1 | BSD-3-Clause | runtime tree |
| bytes | 3.1.2 | MIT | runtime tree |
| call-bind-apply-helpers | 1.0.2 | MIT | runtime tree |
| call-bound | 1.0.4 | MIT | runtime tree |
| caniuse-lite | 1.0.30001835 | CC-BY-4.0 | dev |
| content-disposition | 0.5.4 | MIT | runtime tree |
| content-type | 1.0.5 | MIT | runtime tree |
| cookie | 0.7.2 | MIT | runtime tree |
| cookie-signature | 1.0.7 | MIT | runtime tree |
| csstype | 3.2.4 | MIT | dev |
| data-uri-to-buffer | 4.0.1 | MIT | runtime tree |
| debug | 2.6.9 | MIT | runtime tree |
| debug | 4.4.3 | MIT | runtime tree |
| depd | 2.0.0 | MIT | runtime tree |
| destroy | 1.2.0 | MIT | runtime tree |
| detect-libc | 2.1.2 | Apache-2.0 | runtime tree |
| dotenv | 17.4.2 | BSD-2-Clause | runtime tree |
| dunder-proto | 1.0.1 | MIT | runtime tree |
| ecdsa-sig-formatter | 1.0.11 | Apache-2.0 | runtime tree |
| ee-first | 1.1.1 | MIT | runtime tree |
| electron-to-chromium | 1.5.515 | ISC | dev |
| encodeurl | 2.0.3 | MIT | runtime tree |
| enhanced-resolve | 5.27.3 | MIT | runtime tree |
| es-define-property | 1.0.1 | MIT | runtime tree |
| es-errors | 1.3.0 | MIT | runtime tree |
| es-object-atoms | 1.1.2 | MIT | runtime tree |
| esbuild | 0.28.2 | MIT | runtime tree |
| escalade | 3.2.0 | MIT | dev |
| escape-html | 1.0.3 | MIT | runtime tree |
| etag | 1.8.1 | MIT | runtime tree |
| express | 4.22.3 | MIT | runtime tree |
| extend | 3.0.2 | MIT | runtime tree |
| fdir | 6.5.0 | MIT | runtime tree |
| fetch-blob | 3.2.0 | MIT | runtime tree |
| finalhandler | 1.3.2 | MIT | runtime tree |
| formdata-polyfill | 4.0.10 | MIT | runtime tree |
| forwarded | 0.2.0 | MIT | runtime tree |
| fraction.js | 5.3.4 | MIT | dev |
| fresh | 0.5.2 | MIT | runtime tree |
| fsevents | 2.3.3 | MIT | optional |
| function-bind | 1.1.2 | MIT | runtime tree |
| gaxios | 7.3.1 | Apache-2.0 | runtime tree |
| gcp-metadata | 8.1.2 | Apache-2.0 | runtime tree |
| get-intrinsic | 1.3.0 | MIT | runtime tree |
| get-proto | 1.0.1 | MIT | runtime tree |
| google-auth-library | 10.9.1 | Apache-2.0 | runtime tree |
| google-logging-utils | 1.1.3 | Apache-2.0 | runtime tree |
| gopd | 1.2.0 | MIT | runtime tree |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 | runtime tree |
| has-symbols | 1.1.0 | MIT | runtime tree |
| hasown | 2.0.4 | MIT | runtime tree |
| http-errors | 2.0.1 | MIT | runtime tree |
| https-proxy-agent | 7.0.6 | MIT | runtime tree |
| iconv-lite | 0.4.24 | MIT | runtime tree |
| inherits | 2.0.4 | ISC | runtime tree |
| ipaddr.js | 1.9.1 | MIT | runtime tree |
| jiti | 2.7.0 | MIT | runtime tree |
| json-bigint | 1.0.0 | MIT | runtime tree |
| jwa | 2.0.2 | MIT | runtime tree |
| jws | 4.0.1 | MIT | runtime tree |
| lightningcss | 1.33.0 | MPL-2.0 | runtime tree |
| lightningcss-android-arm64 | 1.33.0 | MPL-2.0 | optional |
| lightningcss-darwin-arm64 | 1.33.0 | MPL-2.0 | optional |
| lightningcss-darwin-x64 | 1.33.0 | MPL-2.0 | optional |
| lightningcss-freebsd-x64 | 1.33.0 | MPL-2.0 | optional |
| lightningcss-linux-arm-gnueabihf | 1.33.0 | MPL-2.0 | optional |
| lightningcss-linux-arm64-gnu | 1.33.0 | MPL-2.0 | optional |
| lightningcss-linux-arm64-musl | 1.33.0 | MPL-2.0 | optional |
| lightningcss-linux-x64-gnu | 1.33.0 | MPL-2.0 | optional |
| lightningcss-linux-x64-musl | 1.33.0 | MPL-2.0 | optional |
| lightningcss-win32-arm64-msvc | 1.33.0 | MPL-2.0 | optional |
| lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 | optional |
| long | 5.3.2 | Apache-2.0 | runtime tree |
| lucide-react | 0.546.0 | ISC | runtime tree |
| magic-string | 1.5.3 | MIT | runtime tree |
| math-intrinsics | 1.1.0 | MIT | runtime tree |
| media-typer | 0.3.0 | MIT | runtime tree |
| merge-descriptors | 1.0.3 | MIT | runtime tree |
| methods | 1.1.2 | MIT | runtime tree |
| mime | 1.6.0 | MIT | runtime tree |
| mime-db | 1.52.0 | MIT | runtime tree |
| mime-types | 2.1.35 | MIT | runtime tree |
| ms | 2.0.0 | MIT | runtime tree |
| ms | 2.1.3 | MIT | runtime tree |
| ms | 2.1.3 | MIT | runtime tree |
| nanoid | 3.3.20 | MIT | runtime tree |
| napi-windows-process-start-time | 0.1.0 | MIT | optional |
| negotiator | 0.6.5 | MIT | runtime tree |
| node-domexception | 1.0.0 | MIT | runtime tree |
| node-fetch | 3.3.2 | MIT | runtime tree |
| node-releases | 2.0.71 | MIT | dev |
| object-inspect | 1.14.0 | MIT | runtime tree |
| on-finished | 2.4.2 | MIT | runtime tree |
| p-retry | 4.6.2 | MIT | runtime tree |
| parseurl | 1.3.3 | MIT | runtime tree |
| path-to-regexp | 0.1.13 | MIT | runtime tree |
| picocolors | 1.1.1 | ISC | runtime tree |
| picomatch | 4.0.7 | MIT | runtime tree |
| playwright-core | 1.66.1 | Apache-2.0 | dev |
| postcss | 8.5.35 | MIT | runtime tree |
| postcss-value-parser | 4.2.0 | MIT | dev |
| protobufjs | 7.6.6 | BSD-3-Clause | runtime tree |
| proxy-addr | 2.0.8 | MIT | runtime tree |
| qs | 6.16.3 | BSD-3-Clause | runtime tree |
| range-parser | 1.2.1 | MIT | runtime tree |
| raw-body | 2.5.3 | MIT | runtime tree |
| react | 19.3.1 | MIT | runtime tree |
| react-dom | 19.3.1 | MIT | runtime tree |
| retry | 0.13.1 | MIT | runtime tree |
| rolldown | 1.6.0 | MIT | runtime tree |
| safe-buffer | 5.2.1 | MIT | runtime tree |
| safer-buffer | 2.1.2 | MIT | runtime tree |
| scheduler | 0.28.0 | MIT | runtime tree |
| send | 0.19.2 | MIT | runtime tree |
| serve-static | 1.16.3 | MIT | runtime tree |
| setprototypeof | 1.2.0 | ISC | runtime tree |
| side-channel | 1.1.1 | MIT | runtime tree |
| side-channel-list | 1.0.1 | MIT | runtime tree |
| side-channel-map | 1.0.1 | MIT | runtime tree |
| side-channel-weakmap | 1.0.2 | MIT | runtime tree |
| source-map-js | 1.3.0 | BSD-3-Clause | runtime tree |
| statuses | 2.0.2 | MIT | runtime tree |
| tailwindcss | 4.3.5 | MIT | runtime tree |
| tapable | 2.3.6 | MIT | runtime tree |
| tinyglobby | 0.2.17 | MIT | runtime tree |
| toidentifier | 1.0.1 | MIT | runtime tree |
| tslib | 2.8.1 | 0BSD | optional |
| tsx | 4.23.16 | MIT | runtime tree |
| type-is | 1.6.18 | MIT | runtime tree |
| typescript | 7.1.2 | Apache-2.0 | dev |
| undici-types | 6.21.0 | MIT | runtime tree |
| unpipe | 1.0.0 | MIT | runtime tree |
| update-browserslist-db | 1.4.1 | MIT | dev |
| utils-merge | 1.0.1 | MIT | runtime tree |
| vary | 1.1.2 | MIT | runtime tree |
| vite | 8.4.6 | MIT | runtime tree |
| web-streams-polyfill | 3.3.3 | MIT | runtime tree |
| ws | 8.23.4 | MIT | runtime tree |
