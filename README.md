<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/wordmark-dark.png">
  <img src="assets/wordmark-light.png" alt="Screenloom" width="360">
</picture>

# Screenloom

**Real screens. Store-ready.**

A Codex skill that turns real app captures into branded, localized Google Play and App Store screenshot sets.

![Node 22+](https://img.shields.io/badge/Node.js-22%2B-339933)
[![MIT license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Install](#install-in-codex) · [Quick start](#quick-start) · [Samples](#real-sample-captures) · [Privacy](PRIVACY.md) · [Support](SUPPORT.md)

</div>

![Screenloom listing banner](assets/listing-banner.png)

## Features

- Composes benefit-led marketing copy around unaltered app captures.
- Preserves screenshot proportions and records any explicit crop.
- Supports localized copy and Arabic shaping with RTL text alignment.
- Distinguishes marketing languages from the app's actual UI languages.
- Exports ordered RGB PNGs, contact sheets and capture/output SHA-256 hashes.
- Rejects missing translations, invalid crops, overly long text and accidental
  overwrites, including attempts to overwrite input assets.

Copy an example config into your project's artwork directory and replace its
captures, brand, fonts and copy with authorized assets and truthful benefits.
Config paths resolve relative to the JSON file. Use a fresh output directory.
See the [configuration reference](skills/screenloom/references/render-config.md)
and [skill workflow](skills/screenloom/SKILL.md).

## Real sample captures

The examples use browser captures of the included, functional
[sample notebook](skills/screenloom/examples/demo.html). A note was typed and
saved through its actual UI, and persistence was verified by reloading.
The notebook supports English only; French and Arabic artwork explicitly
discloses that fact. It is a distributable renderer example, not a customer app.

![English example](skills/screenloom/examples/expected/preview-en.png)
![Arabic example](skills/screenloom/examples/expected/preview-ar.png)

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
node scripts/render.cjs examples/all-locales.json --out output/sample
```

The result is two ordered 1080 × 1920 screenshots per locale, three contact
sheets and a JSON provenance manifest. Single-locale configurations are
`examples/en.json`, `examples/fr.json` and `examples/ar.json`.

Run `npm test` from the skill folder to check its example exports and validation
safeguards. Tests use temporary directories and remove their generated files.

Example prompt:

> Use $screenloom to create English, French and Arabic store artwork from my
> real app captures. Use my brand and make the app's supported UI languages clear.

## Limits

This is a portrait composition template, not a universal store compliance tool.
The included preset is 1080 × 1920; Apple device-specific sizes have not been
implemented or verified. Check the destination store's current requirements.
Inspect every locale for copy accuracy, shaping, glyph coverage, legibility and
layout. Text fitting does not detect every vertical collision or semantic error.
Rounded frames mask small capture corners. Device capture and store publishing
require available tools and task-specific authorization; the renderer performs
neither action automatically.

## Privacy and support

The renderer processes local files and makes no network requests or telemetry
calls. It needs no API key, hosted server or database. Codex usage follows your
existing account terms; npm contacts package distributors during setup.
See [privacy behavior](PRIVACY.md), [support](SUPPORT.md) and
[validation results](VALIDATION.md).

## License

Original code, documentation, demo and artwork: [MIT](LICENSE).
Included Noto fonts: SIL Open Font License 1.1, with notices beside the fonts.
Runtime dependency licenses remain separate; see
[third-party notices](skills/screenloom/THIRD_PARTY_NOTICES.md).

Screenloom is an independent Yovi Labs project, with no implied OpenAI or store
endorsement. This repository distributes a skill directly through GitHub; it is
not an approved listing in the OpenAI public plugin directory.
