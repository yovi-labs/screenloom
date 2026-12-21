# Validation

Screenloom 1.1.0 was tested on Windows x64 with Node.js v24.22.1, from the
standalone `skills/screenloom` folder with its own `npm ci` dependencies.

- Ran `node scripts/check.cjs` (20 checks): skill metadata, links and standalone
  docs; palette scan; example and variants renders; rejection cases; overwrite,
  hardlink, stale-export, lock and staging safeguards. All passed.
- Palette scan on `demo.html` plus two real captures suggested background
  `#F6F8F2`, ink `#11243B`, muted `#616E7B` (4.88:1) and accent `#087D66`
  (4.75:1), minimal/light/plain/bare design, with provenance naming the source
  and captures. A synthetic low-contrast accent case was lifted to ≥3:1.
- Generated six RGB PNGs at 1080 × 1920, ordered write/saved slides for English,
  French and Arabic, three contact sheets and a provenance manifest. Checked
  format, dimensions, absence of alpha, ordering, source/output hashes, crop
  proportions, UI locale, marketing direction, design, palette, paletteSource
  and every measured contrast ratio against 4.5:1 / 3:1 thresholds.
- Rendered `examples/variants-en.json`: classic (dark rings framed), spotlight
  (dark glow framed), split (dark grid framed) and minimal (light plain bare with
  per-slide light palette). Inspected its contact sheet and full-size cards along
  with the three locale contact sheets: Arabic shaping and RTL alignment, French
  accents, pill notices, framing and palette matched the app's colors.
- Exercised missing translations, invalid crops, text overflow, undisclosed UI
  language mismatch, duplicate slide IDs, unsafe locale paths, landscape canvas,
  missing palette role, low-contrast accent, unknown design option, existing
  outputs and source-asset overwrites (including a hardlink). Each was rejected
  without leaving output behind or changing source bytes.
- Confirmed stale exports block without `--prune`, leave the previous manifest
  intact, and are removed by `--overwrite --prune` without touching unrelated
  files. Confirmed `.screenloom.lock` blocks a concurrent run and abandoned
  staging folders are cleaned up.
- The plugin build's 26-check suite (`tools/validate.cjs`) also verified shared
  files are byte-identical to this standalone copy.

Limits: macOS/Linux execution, client skill discovery and Apple device-specific
presets were not tested. The palette scan is a heuristic; verify suggestions
against the real app. Automated text checks do not establish translation truth,
complete glyph coverage or every layout case. The bundled Skill Creator Python
validator requires PyYAML, which was unavailable; Node YAML checks were used.

Real sample captures show the included functional notebook. Save and persistence
were exercised through its browser UI; the page now reports unavailable browser
storage instead of throwing. French and Arabic marketing accurately disclose
that the sample UI supports English only.
