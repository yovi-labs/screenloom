# Screenloom skill

This directory is self-contained and can be installed independently of the repo.
Requires Node.js 22 or newer. From this directory:

```sh
npm ci --no-audit --no-fund
node scripts/render.cjs examples/all-locales.json --out output/sample
```

Invoke `$screenloom` in Codex. Read SKILL.md for the capture-to-export workflow
and references/render-config.md for configuration. Keep the fonts' OFL notices
and LICENSE when copying this folder. The examples are real captures of the
included sample notebook, with English-only UI disclosed in translated artwork.

Config paths resolve relative to the JSON file. `--out` and `--tools` resolve
relative to the current working directory. A separate project can invoke this
script using its absolute path and pass `--tools` pointing to this directory.

No publisher backend, renderer network requests or telemetry. npm contacts the
package registry during setup. Original code/assets use MIT; included fonts
use SIL OFL 1.1; see THIRD_PARTY_NOTICES.md for dependency notices.

Support: https://github.com/yovi-labs/screenloom/issues
