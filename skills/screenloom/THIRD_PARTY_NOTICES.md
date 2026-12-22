# Third-party notices

Original Screenloom code, documentation, demo and SVG artwork: MIT, see LICENSE.

## Bundled fonts

`NotoSans.ttf` and `NotoNaskhArabic.ttf` are unmodified variable fonts downloaded from google/fonts (ofl/notosans and ofl/notonaskharabic) on 4 November 2026. `NotoSans-Bold.ttf` and `NotoNaskhArabic-Bold.ttf` are static weight-700 instances of those two files, made with fontTools 4.60.1 (`varLib.instancer`) because the renderer cannot select a variable font's weight. All four use SIL Open Font License 1.1. Full copyright and license notices are beside the font files in examples/fonts/. These fonts may be bundled and rendered into images under those terms. The font licenses are not replaced by MIT.

## Runtime dependencies

The package ships no node_modules, native library binaries or third-party source code. npm ci retrieves the pinned dependencies. The downloaded packages keep their own notices. sharp uses Apache-2.0; @resvg/resvg-js uses MPL-2.0. Native runtime libraries have additional upstream notices (including libvips distribution packages declaring LGPL-3.0-or-later); do not repackage dependency binaries without reviewing those notices.

The following lockfile package metadata was inspected. Optional packages cover platforms beyond the Windows x64 environment tested here.

| Package | Version | Declared license |
| --- | --- | --- |
| @emnapi/runtime | 1.11.3 | MIT |
| @img/colour | 1.1.0 | MIT |
| @img/sharp-darwin-arm64 | 0.35.5 | Apache-2.0 |
| @img/sharp-darwin-x64 | 0.35.5 | Apache-2.0 |
| @img/sharp-freebsd-wasm32 | 0.35.5 | Apache-2.0 |
| @img/sharp-libvips-darwin-arm64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-darwin-x64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linux-arm | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linux-arm64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linux-ppc64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linux-riscv64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linux-s390x | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linux-x64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linuxmusl-arm64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-libvips-linuxmusl-x64 | 1.3.4 | LGPL-3.0-or-later |
| @img/sharp-linux-arm | 0.35.5 | Apache-2.0 |
| @img/sharp-linux-arm64 | 0.35.5 | Apache-2.0 |
| @img/sharp-linux-ppc64 | 0.35.5 | Apache-2.0 |
| @img/sharp-linux-riscv64 | 0.35.5 | Apache-2.0 |
| @img/sharp-linux-s390x | 0.35.5 | Apache-2.0 |
| @img/sharp-linux-x64 | 0.35.5 | Apache-2.0 |
| @img/sharp-linuxmusl-arm64 | 0.35.5 | Apache-2.0 |
| @img/sharp-linuxmusl-x64 | 0.35.5 | Apache-2.0 |
| @img/sharp-wasm32 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT |
| @img/sharp-webcontainers-wasm32 | 0.35.5 | Apache-2.0 |
| @img/sharp-win32-arm64 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| @img/sharp-win32-ia32 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| @img/sharp-win32-x64 | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| @resvg/resvg-js | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-android-arm-eabi | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-android-arm64 | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-darwin-arm64 | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-darwin-x64 | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-linux-arm-gnueabihf | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-linux-arm64-gnu | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-linux-arm64-musl | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-linux-x64-gnu | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-linux-x64-musl | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-win32-arm64-msvc | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-win32-ia32-msvc | 2.6.2 | MPL-2.0 |
| @resvg/resvg-js-win32-x64-msvc | 2.6.2 | MPL-2.0 |
| detect-libc | 2.1.2 | Apache-2.0 |
| semver | 7.8.6 | ISC |
| sharp | 0.35.5 | Apache-2.0 |
| tslib | 2.9.1 | 0BSD |
