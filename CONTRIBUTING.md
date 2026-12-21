# Contributing

Thanks for helping improve Screenloom. Read [ARCHITECTURE.md](ARCHITECTURE.md)
first; it explains where each concern lives.

## Setup

```sh
cd skills/screenloom
npm ci --no-audit --no-fund
node scripts/screenloom.cjs doctor
npm test
```

Node.js 22 or newer. Tests create temporary directories and remove them.

## Ground rules

- **Keep v1 output stable.** The `play-phone` target and the plain 1080×1920
  canvas must stay pixel-identical unless a change is intentional and noted in
  the changelog. Render `examples/all-locales.json` before and after a change
  and compare the PNG hashes in the manifests.
- **Never weaken a safeguard to make a test pass.** Contrast, glyph coverage,
  language disclosure, placeholder copy, overwrite/lock/link guards exist to
  stop misleading or destructive output.
- **Add a test for each behavior** in `test/check.cjs`: a passing render for a
  feature, a `rejected(...)` case for a new validation.
- **Update the docs with the code:** `references/render-config.md` for config
  keys, `references/cli.md` for commands, `schema/screenloom.schema.json` for
  structure and `CHANGELOG.md`.
- **No network or telemetry** in the engine. New runtime dependencies need a
  strong reason, a pinned version and an entry in `THIRD_PARTY_NOTICES.md`.
- Store specifications change. When you touch `lib/presets.cjs`, cite the
  official page and the date you checked it.

## Pull requests

Describe what changed and how you verified it (commands run, platforms, which
renders you inspected). Include before/after contact sheets for visual changes.
Captures in examples must be real, distributable and free of personal data.
