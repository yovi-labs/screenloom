# Screenloom skill

This folder is self-contained. You can install it without the rest of the
repository: copy it to `~/.claude/skills/screenloom`, `~/.codex/skills/screenloom`
or your agent's skills directory. Requires Node.js 22 or newer. From this
folder:

```sh
npm ci --no-audit --no-fund
node scripts/screenloom.cjs doctor
node scripts/screenloom.cjs render examples/all-locales.json --out output/sample
npm test
```

| Path | Contents |
| --- | --- |
| `SKILL.md` | The agent workflow, loaded when the skill triggers |
| `references/` | CLI, config, store targets, palette and upload guides, read on demand |
| `schema/` | JSON Schema for configs |
| `scripts/screenloom.cjs` | CLI (`render.cjs` and `palette.cjs` are v1-compatible entry points) |
| `lib/` | The engine; `lib/index.cjs` is the programmatic API |
| `examples/` | Real captures of the bundled sample reading journal, configs and expected previews |
| `test/check.cjs` | End-to-end tests |

Config paths resolve relative to the JSON file. `--out`, `--dest`, `--config`
and `--tools` resolve relative to the current directory. Keep project configs,
captures and exports in the project, not in this folder.

There is no publisher backend, no network access from the engine and no
telemetry. npm contacts the package registry during setup. Original code and
assets are MIT, and the included fonts are SIL OFL 1.1. See
`THIRD_PARTY_NOTICES.md`.

Support: https://github.com/yovi-labs/screenloom/issues
