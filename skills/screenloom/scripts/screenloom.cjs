#!/usr/bin/env node
// Screenloom CLI: one entry point over lib/index.cjs.
const fs = require("node:fs/promises");
const path = require("node:path");
const api = require("../lib/index.cjs");
const { ScreenloomError } = api;

const HELP = `Screenloom ${require("../package.json").version} — store screenshots from real app captures

Usage: node scripts/screenloom.cjs <command> [options]

Commands
  doctor                                   Check Node, sharp, resvg and bundled fonts
  palette <project> [--captures <p>]...    Learn the app palette from source + captures
          [--out report.json] [--json]
  init <project> --captures <dir>          Write a starter config (copy marked TODO)
       --config <file> [--locales en,fr] [--targets play-phone,ios-6.9]
       [--name "App"] [--force]
  validate <config> [--target <id>]...     Check layout, contrast and glyphs; writes nothing
  render <config> --out <dir>              Render PNGs, contact sheets and manifest.json
         [--target <id>]... [--overwrite [--prune]]
  export <render-dir> --to fastlane        Copy a verified render into fastlane folders
         [--dest fastlane] [--locale en=en-US]... [--overwrite] [--dry-run]
  targets                                  List store size presets

Global options
  --tools <dir>   directory containing node_modules with sharp and @resvg/resvg-js
  --json          machine-readable output (render/validate/export/init always print JSON)

Exit codes: 0 success, 1 failure (stderr starts with error[E_CODE]), 2 usage error.`;

const VALUE_FLAGS = new Set(["--out", "--tools", "--captures", "--config", "--locales", "--targets", "--target", "--name", "--to", "--dest", "--locale"]);
const BOOL_FLAGS = new Set(["--overwrite", "--prune", "--json", "--force", "--dry-run", "--help", "-h"]);
const REPEATABLE = new Set(["--captures", "--target", "--locale"]);

function usage(message) {
  const error = new ScreenloomError(`${message}\nRun with --help for usage.`, "E_USAGE");
  error.exitCode = 2;
  return error;
}
function parse(argv) {
  const positional = [];
  const flags = {};
  const args = [...argv];
  while (args.length) {
    const arg = args.shift();
    if (VALUE_FLAGS.has(arg)) {
      const value = args.shift();
      if (!value || value.startsWith("--")) throw usage(`Missing value for ${arg}`);
      if (REPEATABLE.has(arg)) (flags[arg] ??= []).push(value);
      else flags[arg] = value;
    } else if (BOOL_FLAGS.has(arg)) flags[arg] = true;
    else if (arg.startsWith("-")) throw usage(`Unknown option: ${arg}`);
    else positional.push(arg);
  }
  return { positional, flags };
}
const list = (value) => (value ? value.split(",").map((s) => s.trim()).filter(Boolean) : undefined);
const print = (value) => console.log(JSON.stringify(value, null, 2));

const commands = {
  async doctor({ flags }) {
    const report = await api.doctor({ toolDirectory: flags["--tools"] });
    if (flags["--json"]) print(report);
    else {
      console.log(`Screenloom ${report.version} at ${report.skillRoot}`);
      for (const c of report.checks) console.log(`  ${c.ok ? "ok  " : "FAIL"} ${c.name.padEnd(22)} ${c.detail}`);
    }
    if (!report.ok) process.exitCode = 1;
  },

  async palette({ positional, flags }) {
    if (!positional[0]) throw usage("palette needs a project directory");
    const report = await api.suggestPalette(null, positional[0], flags["--captures"] ?? [], flags["--tools"]);
    if (flags["--out"]) await fs.writeFile(path.resolve(flags["--out"]), JSON.stringify(report, null, 2) + "\n");
    if (flags["--json"]) return print(report);
    const s = report.suggested;
    console.log(`Screenloom palette scan: ${report.project}`);
    console.log(`Scanned ${report.scanned.files} files, found ${report.scanned.colors} distinct colors, sampled ${report.captures.length} capture(s).`);
    for (const capture of report.captures.slice(0, 4))
      console.log(
        capture.error
          ? `  capture ${capture.file}: ${capture.error}`
          : `  capture ${capture.file}: ${capture.dominant.slice(0, 3).map((d) => `${d.hex} ${Math.round(d.share * 100)}%`).join(", ")}`
      );
    console.log("Suggested palette:");
    for (const role of ["background", "ink", "muted", "accent"])
      console.log(`  ${role.padEnd(10)} ${s.brand.colors[role]}  contrast ${s.contrast[role]}:1  (${s.reasons[role]})`);
    console.log("Paste into your config:");
    print({ brand: { colors: s.brand.colors, paletteSource: s.brand.paletteSource }, design: s.design });
    for (const note of report.notes) console.log(`Note: ${note}`);
  },

  async init({ positional, flags }) {
    if (!positional[0] || !flags["--captures"] || !flags["--config"])
      throw usage("init needs <project> --captures <dir> --config <file>");
    print(
      await api.initConfig({
        project: positional[0],
        captures: flags["--captures"][0],
        out: flags["--config"],
        locales: list(flags["--locales"]),
        targets: list(flags["--targets"]),
        name: flags["--name"],
        force: Boolean(flags["--force"]),
        toolDirectory: flags["--tools"],
      })
    );
  },

  async validate({ positional, flags }) {
    if (!positional[0]) throw usage("validate needs a config file");
    const result = await api.validateConfig({ configPath: positional[0], toolDirectory: flags["--tools"], targets: flags["--target"] });
    const cards = Object.values(result.manifest.targets ?? { canvas: result.manifest }).flatMap((t) => Object.values(t.languages).flat());
    const ratios = cards.flatMap((c) => c.contrast.map((x) => x.ratio / x.required));
    print({
      ok: true,
      targets: result.targets,
      locales: result.locales,
      screenshots: result.screenshots,
      featureGraphics: result.featureGraphics,
      tightestContrastMargin: ratios.length ? Number(Math.min(...ratios).toFixed(2)) : null,
      smallestHeadline: Math.min(...cards.flatMap((c) => c.textSizes.filter((t) => t.label.startsWith("title")).map((t) => t.size))),
      warnings: result.warnings,
      files: result.files,
    });
  },

  async render({ positional, flags }) {
    if (!positional[0]) throw usage("render needs a config file");
    if (!flags["--out"]) throw usage("--out is required");
    if (flags["--prune"] && !flags["--overwrite"])
      throw usage("--prune removes old exports in the output directory; combine it with --overwrite");
    print(
      await api.renderConfig({
        configPath: positional[0],
        outDirectory: flags["--out"],
        toolDirectory: flags["--tools"],
        overwrite: Boolean(flags["--overwrite"]),
        prune: Boolean(flags["--prune"]),
        targets: flags["--target"],
      })
    );
  },

  async export({ positional, flags }) {
    if (!positional[0]) throw usage("export needs a render output directory");
    if (flags["--to"] !== "fastlane") throw usage('export supports --to fastlane');
    print(
      await api.exportFastlane({
        from: positional[0],
        dest: flags["--dest"] ?? "fastlane",
        localeMap: api.parseLocaleMap(flags["--locale"]),
        overwrite: Boolean(flags["--overwrite"]),
        dryRun: Boolean(flags["--dry-run"]),
      })
    );
  },

  async targets() {
    for (const [id, t] of Object.entries(api.TARGETS)) console.log(`${id.padEnd(12)} ${`${t.width}×${t.height}`.padEnd(11)} ${t.label}`);
    console.log(`${"feature".padEnd(12)} ${`${api.FEATURE_GRAPHIC.width}×${api.FEATURE_GRAPHIC.height}`.padEnd(11)} Google Play feature graphic (featureGraphic in config)`);
    console.log("Sizes change: confirm against the store's current specifications before upload.");
  },
};

async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h" || command === "help") return console.log(HELP);
  const run = commands[command];
  if (!run) throw usage(`Unknown command: ${command}`);
  const parsed = parse(rest);
  if (parsed.flags["--help"] || parsed.flags["-h"]) return console.log(HELP);
  await run(parsed);
}

module.exports = { main };
if (require.main === module)
  main(process.argv.slice(2)).catch((error) => {
    console.error(`error[${error.code ?? "E_INTERNAL"}]: ${error.message}`);
    if (!(error instanceof ScreenloomError) && process.env.SCREENLOOM_DEBUG) console.error(error.stack);
    process.exitCode = error.exitCode ?? 1;
  });
