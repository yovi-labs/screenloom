# Changelog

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
