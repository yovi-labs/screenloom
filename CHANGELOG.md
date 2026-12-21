# Changelog

## 2.0.0 — 2026-12-21

**Engine and architecture**

- Split the single renderer into a modular engine in `skills/screenloom/lib/`
  (config, design, text, layers, compose, output, render, palette, fonts,
  export, scaffold, doctor) with a public API in `lib/index.cjs`. See
  ARCHITECTURE.md.
- Added a unified CLI, `scripts/screenloom.cjs`: `doctor`, `palette`, `init`,
  `validate`, `render`, `export` and `targets`. `scripts/render.cjs` and
  `scripts/palette.cjs` remain as compatible entry points.
- Errors now carry stable codes (`E_CONFIG`, `E_LAYOUT`, `E_CONTRAST`,
  `E_GLYPH`, `E_OUTPUT`, `E_DEPS`, `E_EXPORT`, `E_USAGE`). The CLI prints
  `error[CODE]` and exits 1, or 2 for usage errors.
- Existing 1080×1920 renders are pixel-identical to 1.1.0.

**Features**

- Store targets: `play-phone`, `play-tablet`, `ios-6.9`, `ios-6.5`, `ipad-13`
  and custom sizes, all rendered from one config into `<out>/<target>/`.
- Google Play feature graphic: 1024×500 RGB per locale, with a localized
  tagline, an optional real capture, RTL mirroring and a language notice.
- Glyph coverage check: font character maps are read before rendering. A
  missing glyph or an unknown `fontFamily` stops the run, and fallbacks are
  reported as warnings.
- `validate`: a full dry run (layout, contrast, glyphs, disclosure) that
  writes nothing.
- `init`: scaffolds a config from the palette scan and capture folder. Its
  copy is marked TODO, and placeholder copy (`TODO`, `TBD`, `FIXME`, lorem
  ipsum) is now refused at render time.
- `export --to fastlane`: copies hash-verified exports into the
  `supply`/`deliver` folder layout, with locale mapping and no silent overwrites.
- JSON Schema (`schema/screenloom.schema.json`) for editor autocomplete.
  Unknown config keys and unknown color roles are now rejected.
- Manifest `schemaVersion: 2` with `generator`, per-target sections,
  `featureGraphic` and `warnings`. `SOURCE_DATE_EPOCH` sets a reproducible
  `generatedAt`.

**Distribution and development**

- Claude Code plugin and marketplace manifests (`.claude-plugin/`), alongside
  the existing Codex skill install.
- GitHub Actions test matrix (Ubuntu, Windows, macOS), `.github/FUNDING.yml`,
  ARCHITECTURE.md and CONTRIBUTING.md.
- Test suite moved to `test/check.cjs` and grown from 20 to 32 checks.
- New `examples/stores.json`, `expected/feature-graphics.png` and
  `expected/preview-ios-6.9-ar.png`.

**Breaking changes**

- Configs with unknown top-level keys or unknown color roles now fail.
- `subtitle` is now optional; 1.1.0 crashed when it was omitted.

## 1.1.0 — 2026-12-17

- Adds `scripts/palette.cjs` to learn the app's palette from local source files
  and real captures, with role suggestions, contrast ratios and provenance.
- Adds four layout templates (classic, spotlight, split, minimal), dark/light
  themes, rings/grid/glow/plain backgrounds, framed/outlined/bare devices,
  alignment and notice options, all derived from the app palette.
- Enforces measured text contrast and text/capture bounds; records contrast and
  text sizes in the manifest.
- Adds atomic staging, directory locking, hardlink/symlink overwrite guards and
  stale-export detection with `--overwrite --prune`.
- Adds `examples/variants-en.json` and `expected/preview-variants-en.png`;
  updates examples, provenance, validation tests and docs.

## 1.0.0 — 2026-11-04

Initial GitHub skill release: original screenshot renderer, configurable
branding and ordered slides, localized English/French/Arabic examples,
provenance exports, validation safeguards, original Screenloom identity,
pinned dependencies and distributable sample captures.
