# Screenloom by Yovi Labs

**Real screens. Store-ready.**

![Screenloom](assets/listing-banner.png)

A Codex skill for creating professional, branded and localized store screenshot
sets from **real application captures**, using the app's own palette. Extract
the app's colors from its source and captures, configure your branding, fonts
and slide order, choose among four layout templates and device treatments, then
export RGB PNGs, contact sheets and a provenance manifest. English, French and
Arabic examples are included.

## Install in Codex

Ask Codex:

> Use skill-installer to install https://github.com/yovi-labs/screenloom/tree/main/skills/screenloom

Or clone this repository and copy the entire `skills/screenloom` folder into
your Codex skills directory (`~/.codex/skills/screenloom`, or the equivalent
under your configured CODEX_HOME). The skill is self-contained; keep its
scripts, examples, fonts, notices and dependency files together.

From the installed `screenloom` folder, install its pinned dependencies:

```sh
npm ci --no-audit --no-fund
```

Requires Node.js 22 or newer and a local execution environment. Invoke it as
`$screenloom` after your client discovers the installed skill.

## Quick start

From a clone of this repository:

```sh
cd skills/screenloom
npm ci --no-audit --no-fund
node scripts/palette.cjs ../my-app --captures ../my-app/captures
node scripts/render.cjs examples/all-locales.json --out output/sample
node scripts/render.cjs examples/variants-en.json --out output/variants
```

The result is two ordered 1080 × 1920 screenshots per locale, three contact
sheets and a JSON provenance manifest; the variants example adds one card per
layout (`classic`, `spotlight`, `split`, `minimal`, the last on a light
palette). Single-locale configurations are `examples/en.json`,
`examples/fr.json` and `examples/ar.json`.

Run `npm test` from the skill folder to check its example exports, palette scan
and validation safeguards. Tests use temporary directories and remove their
generated files.

Example prompt:

> Use $screenloom to create English, French and Arabic store artwork from my
> real app captures. Match my app's own colors and make the app's supported UI
> languages clear.

## What it does

- Learns the app's palette from its source files and real captures
  (`scripts/palette.cjs`), then records where each color came from.
- Composes benefit-led marketing copy around unaltered app captures.
- Offers four layout templates (`classic`, `spotlight`, `split`, `minimal`) with
  dark/light themes, rings/grid/glow/plain backgrounds, framed/outlined/bare
  devices, start/center alignment and pill/line language notices. Every theme
  derives its chrome from the app palette; nothing assumes Screenloom's colors.
- Preserves screenshot proportions and records any explicit crop.
- Supports localized copy and Arabic shaping with RTL text alignment.
- Distinguishes marketing languages from the app's actual UI languages.
- Exports ordered RGB PNGs, contact sheets and capture/output SHA-256 hashes.
- Measures text contrast and refuses lines below 4.5:1 regular / 3:1 large.
- Rejects missing translations, invalid crops, overly long text, unknown design
  options, stale exports and accidental overwrites, including hardlinked or
  symlinked source assets.
- Stages writes atomically in a hidden folder, moves the manifest last, and
  locks the output directory against concurrent renders.

Copy an example config into your project's artwork directory and replace its
captures, brand, fonts and copy with authorized assets and truthful benefits.
Config paths resolve relative to the JSON file. Use a fresh output directory;
`--overwrite` regenerates owned exports and `--prune` removes earlier exports
that are no longer part of the set. See the
[configuration reference](skills/screenloom/references/render-config.md), the
[palette guide](skills/screenloom/references/app-palette.md) and the
[skill workflow](skills/screenloom/SKILL.md).

## Real sample captures

The examples use browser captures of the included, functional
[sample notebook](skills/screenloom/examples/demo.html). A note was typed and
saved through its actual UI, and persistence was verified by reloading. If
browser storage is unavailable the page reports that instead of failing. The
notebook supports English only; French and Arabic artwork explicitly discloses
that fact. It is a distributable renderer example, not a customer app.

![English example](skills/screenloom/examples/expected/preview-en.png)
![Arabic example](skills/screenloom/examples/expected/preview-ar.png)
![Layout variants](skills/screenloom/examples/expected/preview-variants-en.png)

## Limits

This is a portrait composition template, not a universal store compliance tool.
The included preset is 1080 × 1920; Apple device-specific sizes have not been
implemented or verified. Check the destination store's current requirements.
Inspect every locale and every distinct template/theme for copy accuracy,
shaping, glyph coverage, legibility and layout. Text fitting does not detect
every vertical collision or semantic error. The palette scan is heuristic and
must be verified against the real app. Rounded frames mask small capture
corners. Device capture and store publishing require available tools and
task-specific authorization; the renderer performs neither action automatically.

## Privacy and support

The renderer and palette scan process local files and make no network requests
or telemetry calls. They need no API key, hosted server or database. Codex usage
follows your existing account terms; npm contacts package distributors during
setup. See [privacy behavior](PRIVACY.md), [support](SUPPORT.md) and
[validation results](VALIDATION.md).

## License

Original code, documentation, demo and artwork: [MIT](LICENSE).
Included Noto fonts: SIL Open Font License 1.1, with notices beside the fonts.
Runtime dependency licenses remain separate; see
[third-party notices](skills/screenloom/THIRD_PARTY_NOTICES.md).

Screenloom is an independent Yovi Labs project, with no implied OpenAI or store
endorsement. This repository distributes a skill directly through GitHub; it is
not an approved listing in the OpenAI public plugin directory.
