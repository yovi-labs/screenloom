# Validation

Screenloom 2.1.0 was tested on Windows x64 (Node.js 24.22.1) and Linux (Node.js 22 in Docker): `npm test`
passed all checks, and the example cards were re-rendered and inspected for the
Play phone, iPhone 6.9″ and iPad 13″ sizes. The scan, `init` and render flow was
also run on four recolored copies of the sample app (violet on dark, orange,
yellow and blue). Each time the scan returned the app's exact background, text
and accent colors. Contrast inside a capture is the app's own and is not checked.
The Arabic and French copy has not been reviewed by a native speaker.

The pixel comparison with 1.1.0 below applies to 2.0.0 only, because 2.1.0
changes text weight. The rest of this page describes 2.0.0 and its sample app.

Screenloom 2.0.0 was tested on Windows x64 with Node.js 24.22.3, from the
standalone `skills/screenloom` folder with its own `npm ci` dependencies
(sharp 0.35.5, @resvg/resvg-js 2.6.2).

- `npm test` (`test/check.cjs`, 32 checks): all passed. The checks cover:
  - skill metadata, links, schema/preset parity and the reference docs
  - the palette scan
  - the English/French/Arabic and variants renders
  - rejection cases: missing translation, invalid crop, text overflow,
    undisclosed UI language, duplicate slides, unsafe locale, landscape canvas,
    missing palette role, low contrast, unknown design option, canvas plus
    targets, unknown target, unknown root key, placeholder copy, missing glyph,
    unsupplied font family, feature graphic without tagline
  - output safeguards: nonempty output, hardlink guard, stale exports and
    pruning, lock, abandoned staging
  - store targets and feature graphics
  - the dry-run validate
  - fastlane export, including refusing to overwrite and detecting tampered files
  - `init` scaffolding
  - CLI exit and error codes, and `doctor`
- **Regression:** `examples/all-locales.json` and `examples/variants-en.json`
  were rendered with 1.1.0 and 2.0.0. All 14 PNGs (cards and contact sheets)
  had identical SHA-256 hashes. In the suite, the `play-phone` target is
  asserted to match the classic canvas byte for byte.
- **Store targets:** `examples/stores.json` rendered 18 cards (Play phone
  1080×1920, iPhone 6.9″ 1320×2868, iPad 13″ 2064×2752) and three 1024×500
  feature graphics, all flattened RGB PNGs. Contact sheets and full-size cards
  were inspected: Arabic shaping and RTL mirroring (including the feature
  graphic), French accents, and the language notice on French and Arabic.
- **Schema:** all seven example and template configs validate against
  `schema/screenloom.schema.json` (Ajv, draft 2020-12). A config with both
  `canvas` and `targets` is rejected.
- **Glyph check:** the bundled Noto Sans (3,094 code points) and Noto Naskh
  Arabic (1,551) parse correctly. Chinese characters in English copy were
  rejected with `E_GLYPH` before any output was created.

Store sizes were checked in December 2026 against Apple's App Store Connect
screenshot specifications and Google Play's preview-assets help. Apple's page
was only partly readable, so its iPhone sizes need a check against the live
page.

Not yet verified:

- macOS runs (Linux was first tested with 2.1.0, see above).
- Installing through a live Claude Code marketplace or Codex skill installer.
- Uploading through fastlane `supply`/`deliver`. Folder layouts follow
  fastlane's documented conventions, but no upload was run.

Automated checks cannot establish that a translation is accurate, that a
claim is true, or that every layout case looks good. Inspect the output.
