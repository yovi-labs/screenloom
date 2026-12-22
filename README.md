<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/wordmark-dark.png">
  <img src="assets/wordmark-light.png" alt="Screenloom" width="360">
</picture>

# Screenloom

**Real screens. Store-ready.**

An agent skill for Claude Code, Codex and other coding agents. It turns real
app captures into branded, localized App Store and Google Play screenshot
sets, Play feature graphics and fastlane-ready folders.

![Node 22+](https://img.shields.io/badge/Node.js-22%2B-339933)
[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![test](https://github.com/yovi-labs/screenloom/actions/workflows/test.yml/badge.svg)](https://github.com/yovi-labs/screenloom/actions/workflows/test.yml)

[Install](#install) · [Quick start](#quick-start) · [Docs](#documentation) · [Samples](#real-sample-captures) · [Privacy](PRIVACY.md) · [Support](SUPPORT.md)

</div>

![Screenloom listing banner](assets/listing-banner.png)

## Features

Screenloom is a skill (the workflow and judgment rules for the agent) backed
by a small engine. The engine handles the repeatable parts and refuses the
unsafe ones:

- **Palette scan.** Learns the app's colors from its source code and captures,
  and records where each color came from.
- **Store sizes from one config.** Google Play phone and tablet, iPhone 6.9″
  and 6.5″, iPad 13″, or custom sizes.
- **Play feature graphic.** A 1024 × 500 banner with a localized tagline and an
  optional real capture.
- **Your app's colors.** Every card color is made from the app's own background
  and accent, so each app's set looks like that app.
- **Layouts that show the app big.** `hero`, `page` and `closeup` use a flat color
  and one large headline. Four framed layouts (`classic`, `spotlight`, `split`,
  `minimal`) are also included.
- **Text that holds up.** Copy is fitted to the real glyph widths, and every
  line's contrast is measured. Text below 4.5:1 (3:1 for large text) is
  refused.
- **Glyph check.** Each font's character map is read before rendering, so
  missing glyphs (empty boxes) fail before any image is drawn.
- **Honest localization.** Arabic and other RTL scripts are shaped properly.
  If a translated card frames an untranslated UI, a visible notice is required.
  Placeholder copy such as `TODO` is refused.
- **Safe, traceable output.** Writes are staged and locked, and an export can
  never overwrite a source file. `manifest.json` records SHA-256 hashes of every
  capture and export.
- **fastlane export.** Copies each file into the folder layout fastlane uploads
  from, after checking it against the manifest hash.

## Real sample captures

The examples use browser captures of the included, functional
[sample reading journal](skills/screenloom/examples/demo.html). Its pages were
opened and used through the real UI, and saved data was verified by reloading.
The journal supports English only, so the French and Arabic artwork discloses
that on every card.

![English example](skills/screenloom/examples/expected/preview-en.png)
![Arabic example](skills/screenloom/examples/expected/preview-ar.png)
![Feature graphics](skills/screenloom/examples/expected/feature-graphics.png)

<details>
<summary>The four framed layouts</summary>

![Framed layouts](skills/screenloom/examples/expected/preview-variants-en.png)

</details>

## Install

### Claude Code (plugin)

```text
/plugin marketplace add yovi-labs/screenloom
/plugin install screenloom@screenloom
```

Then install the pinned rendering dependencies once, inside the installed skill
folder. Ask Claude to do it ("set up screenloom"), or run it yourself:

```sh
cd ~/.claude/plugins/cache/screenloom/screenloom/<version>/skills/screenloom
npm ci --no-audit --no-fund
```

### Claude Code (personal skill), Codex and other agents

Copy the whole `skills/screenloom` folder into your agent's skills directory,
then run `npm ci` inside it:

| Agent | Skills directory |
| --- | --- |
| Claude Code | `~/.claude/skills/screenloom` (or `.claude/skills/` in a project) |
| Codex | `~/.codex/skills/screenloom` (or ask Codex: *use skill-installer to install https://github.com/yovi-labs/screenloom/tree/main/skills/screenloom*) |

The folder is self-contained. Keep its scripts, schema, examples, fonts and
notices together. Requires **Node.js 22+**.

## Quick start

```sh
cd skills/screenloom
npm ci --no-audit --no-fund
node scripts/screenloom.cjs doctor
node scripts/screenloom.cjs render examples/stores.json --out output/stores
node scripts/screenloom.cjs export output/stores --to fastlane --dest output/fastlane --locale en=en-US --locale fr=fr-FR
```

For your own app:

```sh
node scripts/screenloom.cjs init ../my-app --captures ../my-app/captures \
  --config ../my-app/store-art/screenloom.json --locales en,fr --targets play-phone,ios-6.9
# replace the TODO copy with true, specific benefits, then:
node scripts/screenloom.cjs validate ../my-app/store-art/screenloom.json
node scripts/screenloom.cjs render ../my-app/store-art/screenloom.json --out ../my-app/store-art/v1
```

Or just ask your agent:

> Use screenloom to make English, French and Arabic App Store and Play
> screenshots from my real app captures, plus a Play feature graphic. Match
> my app's colors and make the supported UI languages clear.

## Documentation

| | |
| --- | --- |
| [SKILL.md](skills/screenloom/SKILL.md) | The agent workflow: capture → palette → config → validate → render → inspect → export |
| [CLI and API](skills/screenloom/references/cli.md) | Every command, flag, exit code and output layout |
| [Config reference](skills/screenloom/references/render-config.md) | Brand, design variants, targets, fonts, locales, slides, feature graphic |
| [JSON Schema](skills/screenloom/schema/screenloom.schema.json) | Editor autocomplete: add `"$schema"` to your config |
| [Store targets](skills/screenloom/references/store-targets.md) | Preset sizes and the store rules they were checked against |
| [Palette guide](skills/screenloom/references/app-palette.md) | Extracting and verifying the app's colors |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Engine design, render pipeline, extension points |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, ground rules and tests |

## Limits

These are portrait screenshot templates and a fixed feature-graphic layout,
not a universal store-compliance tool:

- Store sizes were checked in December 2026. Confirm the live specifications
  before you submit.
- Phone captures on iPad cards are allowed, but real iPad captures are better.
- The palette scan is heuristic. Verify its suggestions against the real app.
- Automated checks cannot judge whether a translation or claim is true, or
  catch every layout problem. Inspect every locale, target and template.
- Capturing devices and publishing to stores need tools and authorization
  outside the engine. The engine does neither.

## Privacy and support

The engine reads local files and writes only to the folder you choose. It
makes no network requests and sends no telemetry. npm contacts the package
registry during setup. See [privacy behavior](PRIVACY.md), [support](SUPPORT.md)
and [validation results](VALIDATION.md).

## License

Original code, documentation, demo and artwork: [MIT](LICENSE). The included
Noto fonts are under the SIL Open Font License 1.1, with notices beside the
fonts. Runtime dependency licenses are separate; see
[third-party notices](skills/screenloom/THIRD_PARTY_NOTICES.md).

Screenloom is an independent Yovi Labs project. It implies no endorsement by
Anthropic, OpenAI, Apple or Google.
