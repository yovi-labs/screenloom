#!/usr/bin/env node
// Learn an app's palette from its source and real captures, then suggest screenshot roles.
const fs = require("node:fs/promises");
const fss = require("node:fs");
const path = require("node:path");

const SKIP_DIRS = new Set([
  "node_modules", ".git", ".hg", ".svn", "build", "dist", "out", "output",
  ".next", ".nuxt", ".expo", ".dart_tool", ".gradle", "Pods", "DerivedData",
  "vendor", "coverage", "__pycache__", ".venv", "venv", "target", ".idea",
  ".vscode", "artifacts", ".turbo", ".cache",
]);
const SOURCE_EXT = new Set([
  ".css", ".scss", ".sass", ".less", ".html", ".htm", ".js", ".jsx", ".ts",
  ".tsx", ".mjs", ".cjs", ".json", ".dart", ".swift", ".kt", ".kts", ".java",
  ".xml", ".yaml", ".yml", ".toml", ".svg", ".plist", ".storyboard", ".xib",
  ".vue", ".svelte", ".astro",
]);
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const MAX_FILE_BYTES = 600 * 1024;
const MAX_FILES = 5000;
const MAX_CAPTURES = 24;

const HEX = /^#[0-9a-f]{6}$/i;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}
function rgbToHex(rgb) {
  return (
    "#" +
    rgb
      .map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0"))
      .join("")
  ).toUpperCase();
}
function mix(a, b, t) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
}
function luminance(hex) {
  const channel = (v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = hexToRgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function saturation(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max === 0 ? 0 : (max - min) / max;
}
const normKey = (key) => String(key).toLowerCase().replace(/[^a-z0-9]/g, "");

const ROLE_HINTS = {
  background: ["background", "bg", "surface", "canvas", "paper", "base", "page", "backdrop", "scaffold", "backgroundcolor", "systembackground", "windowbackground"],
  ink: ["text", "ink", "foreground", "fg", "onsurface", "onbackground", "title", "label", "primarytext", "bodytext", "textprimary"],
  muted: ["muted", "secondary", "subtext", "subtle", "hint", "caption", "placeholder", "tertiary", "secondarytext", "textsecondary", "outline"],
  accent: ["accent", "primary", "brand", "tint", "action", "button", "cta", "link", "highlight", "primarycolor", "primarycontainer"],
};

async function walk(root, options) {
  const files = [];
  async function visit(dir) {
    if (files.length >= options.maxFiles) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= options.maxFiles) return;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        await visit(full);
      } else if (entry.isFile()) {
        if (entry.name.endsWith(".min.js") || entry.name.endsWith(".map")) continue;
        const ext = path.extname(entry.name).toLowerCase();
        let ok = options.exts.has(ext);
        if (!ok && options.images && IMAGE_EXT.has(ext)) ok = true;
        if (!ok) continue;
        try {
          const stat = await fs.stat(full);
          if (stat.size > 0 && stat.size <= options.maxBytes) files.push(full);
        } catch {
          // skip unreadable files
        }
      }
    }
  }
  await visit(root);
  return files;
}

function addColor(map, hex, meta) {
  if (!HEX.test(hex)) return;
  let item = map.get(hex);
  if (!item) {
    item = { hex, count: 0, keys: new Set(), sources: [] };
    map.set(hex, item);
  }
  item.count += 1;
  if (meta.key) item.keys.add(meta.key);
  if (meta.source && item.sources.length < 4) item.sources.push(meta.source);
}

function scanLine(line, file, lineNo, rel, map, ext) {
  const record = (hex, index, length, extraKey) => {
    const before = line.slice(0, index);
    let key = "";
    const cssVar = before.match(/--([A-Za-z][\w-]*)\s*:/);
    if (cssVar) key = cssVar[1];
    else {
      const named = before.match(/([A-Za-z_$][\w-]*)\s*[:=]\s*["']?\s*$/);
      if (named) key = named[1];
    }
    if (!key && extraKey) key = extraKey;
    addColor(map, hex.toUpperCase(), {
      key,
      source: `${rel}:${lineNo}${key ? ` (${key})` : ""}`,
    });
    return length;
  };
  // Flutter / Android / Swift integer colors: 0xAARRGGBB
  if ([".dart", ".kt", ".kts", ".java", ".swift", ".xml"].includes(ext)) {
    for (const m of line.matchAll(/0x([0-9a-fA-F]{8})\b/g)) {
      const raw = m[1];
      if (raw.slice(0, 2).toUpperCase() === "FF") record(`#${raw.slice(2)}`, m.index, m[0].length);
    }
  }
  // Hex colors (3, 4, 6, 8 digits). 8-digit CSS colors keep RGB and drop alpha.
  for (const m of line.matchAll(/#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g)) {
    if (m.index > 0 && /[A-Za-z0-9_]/.test(line[m.index - 1])) continue;
    const value = m[1];
    let hex;
    if (value.length === 3) hex = `#${value.split("").map((c) => c + c).join("")}`;
    else if (value.length === 4) hex = `#${value.slice(0, 3).split("").map((c) => c + c).join("")}`;
    else if (value.length === 6) hex = `#${value}`;
    else {
      // 8 digits: Android XML uses AARRGGBB; CSS uses RRGGBBAA.
      if (ext === ".xml" && value.slice(0, 2).toUpperCase() !== "FF") continue;
      hex = ext === ".xml" ? `#${value.slice(2)}` : `#${value.slice(0, 6)}`;
    }
    record(hex, m.index, m[0].length);
  }
  // rgb()/rgba()
  for (const m of line.matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+))?/gi)) {
    if (m[4] !== undefined && Number(m[4]) < 0.5) continue;
    const rgb = [m[1], m[2], m[3]].map((v) => clamp(Number(v), 0, 255));
    record(rgbToHex(rgb), m.index, m[0].length);
  }
}

async function sampleCaptures(sharp, files, root) {
  if (!sharp) return { note: "sharp is unavailable; capture sampling was skipped", captures: [], overall: [] };
  const captures = [];
  const totals = new Map();
  for (const file of files.slice(0, MAX_CAPTURES)) {
    try {
      const { data, info } = await sharp(file)
        .rotate()
        .resize(64, 64, { fit: "inside" })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const channels = info.channels || 3;
      const buckets = new Map();
      let total = 0;
      for (let i = 0; i + channels <= data.length; i += channels) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { count: 0, r: 0, g: 0, b: 0 };
          buckets.set(key, bucket);
        }
        bucket.count += 1;
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        total += 1;
        let t = totals.get(key);
        if (!t) {
          t = { count: 0, r: 0, g: 0, b: 0 };
          totals.set(key, t);
        }
        t.count += 1;
        t.r += r;
        t.g += g;
        t.b += b;
      }
      const top = [...buckets.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 6)
        .map((bucket) => ({
          hex: rgbToHex([bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count]),
          share: Number((bucket.count / total).toFixed(3)),
        }));
      captures.push({
        file: path.relative(root, file).replace(/\\/g, "/"),
        dominant: top,
      });
    } catch (error) {
      captures.push({ file: path.relative(root, file).replace(/\\/g, "/"), error: error.message });
    }
  }
  const totalPixels = [...totals.values()].reduce((sum, t) => sum + t.count, 0) || 1;
  const overall = [...totals.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((t) => ({
      hex: rgbToHex([t.r / t.count, t.g / t.count, t.b / t.count]),
      share: Number((t.count / totalPixels).toFixed(3)),
    }));
  return { captures, overall, note: null };
}

function roleMatches(keys, role) {
  const hints = ROLE_HINTS[role];
  for (const key of keys) {
    const n = normKey(key);
    for (const hint of hints)
      if (n === hint || n.startsWith(hint) || n.endsWith(hint)) return true;
  }
  return false;
}
function adjustToContrast(fg, bg, target) {
  if (contrast(fg, bg) >= target) return { hex: fg, adjusted: false };
  const backgroundIsLight = luminance(bg) > 0.4;
  const anchors = backgroundIsLight ? ["#000000", "#FFFFFF"] : ["#FFFFFF", "#000000"];
  for (const anchor of anchors) {
    for (let step = 1; step <= 20; step++) {
      const candidate = mix(fg, anchor, step / 20);
      if (contrast(candidate, bg) >= target)
        return { hex: candidate, adjusted: true, from: fg, target };
    }
  }
  return { hex: backgroundIsLight ? "#000000" : "#FFFFFF", adjusted: true, from: fg, target };
}

async function suggest(sharp, projectDir, captureArgs, toolsDir) {
  const project = path.resolve(projectDir);
  const stat = await fs.stat(project).catch(() => null);
  if (!stat || !stat.isDirectory())
    throw new Error(`Project directory not found: ${projectDir}`);
  const sourceFiles = await walk(project, {
    exts: SOURCE_EXT,
    maxFiles: MAX_FILES,
    maxBytes: MAX_FILE_BYTES,
  });
  const candidates = new Map();
  let scanned = 0;
  for (const file of sourceFiles) {
    const ext = path.extname(file).toLowerCase();
    let text;
    try {
      text = await fs.readFile(file, "utf8");
    } catch {
      continue;
    }
    if (text.includes("\u0000")) continue;
    scanned += 1;
    const rel = path.relative(project, file).replace(/\\/g, "/");
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) scanLine(lines[i], file, i + 1, rel, candidates, ext);
  }
  const captureFiles = [];
  for (const arg of captureArgs) {
    const resolved = path.resolve(arg);
    const info = await fs.stat(resolved).catch(() => null);
    if (!info) continue;
    if (info.isDirectory())
      captureFiles.push(
        ...(await walk(resolved, {
          exts: new Set(),
          images: true,
          maxFiles: MAX_CAPTURES,
          maxBytes: 25 * 1024 * 1024,
        }))
      );
    else if (IMAGE_EXT.has(path.extname(resolved).toLowerCase())) captureFiles.push(resolved);
  }
  let sharpModule = sharp;
  if (!sharpModule) {
    const paths = [toolsDir, process.cwd(), __dirname].filter(Boolean).map((p) => path.resolve(p));
    try {
      sharpModule = require(require.resolve("sharp", { paths }));
    } catch {
      sharpModule = null;
    }
  }
  const sampled = await sampleCaptures(sharpModule, captureFiles, project);

  const list = [...candidates.values()]
    .map((c) => ({ ...c, saturated: saturation(c.hex), lum: luminance(c.hex) }))
    .sort((a, b) => b.count - a.count || a.hex.localeCompare(b.hex));
  const notes = [];
  const paletteSource = [];
  const byRole = (role) =>
    list
      .filter((c) => roleMatches(c.keys, role))
      .sort((a, b) => {
        const ac = a.count + (role === "accent" ? a.saturated * 20 : 0);
        const bc = b.count + (role === "accent" ? b.saturated * 20 : 0);
        return bc - ac;
      });

  // background: prefer what the captures really show, then declared surface tokens.
  // Resampled captures shift flat colors slightly, so a nearby declared token wins.
  const closeColor = (a, b) =>
    Math.max(
      ...[0, 2, 4].map((i) =>
        Math.abs(parseInt(a.slice(1 + i, 3 + i), 16) - parseInt(b.slice(1 + i, 3 + i), 16))
      )
    );
  const dominant = sampled.overall[0] ?? null;
  const bgTokens = list
    .filter((c) => roleMatches(c.keys, "background"))
    .sort((a, b) => b.count - a.count);
  const bgFromSource = bgTokens[0] ?? null;
  const bgNearDominant =
    dominant &&
    [...bgTokens].sort(
      (a, b) =>
        closeColor(a.hex, dominant.hex) - closeColor(b.hex, dominant.hex) ||
        b.count - a.count
    )[0];
  const nearDominant =
    dominant &&
    bgNearDominant &&
    closeColor(bgNearDominant.hex, dominant.hex) <= 28
      ? bgNearDominant
      : null;
  let background;
  let backgroundReason;
  if (dominant && dominant.share >= 0.2 && nearDominant) {
    background = nearDominant.hex;
    backgroundReason = `source key "${[...nearDominant.keys].join(", ")}" (matches capture dominant ${dominant.hex})`;
    paletteSource.push(`${nearDominant.sources[0]} ${background}`);
  } else if (dominant && dominant.share >= 0.2) {
    background = dominant.hex;
    backgroundReason = `capture dominant (${Math.round(dominant.share * 100)}% of sampled pixels)`;
    for (const capture of sampled.captures.slice(0, 2))
      if (capture.dominant?.[0]?.hex === background)
        paletteSource.push(`${capture.file} (dominant ${background})`);
  } else if (bgFromSource) {
    background = bgFromSource.hex;
    backgroundReason = `source key "${[...bgFromSource.keys].join(", ")}"`;
    paletteSource.push(`${bgFromSource.sources[0]} ${background}`);
  } else if (dominant) {
    background = dominant.hex;
    backgroundReason = `capture dominant (${Math.round(dominant.share * 100)}%)`;
  } else {
    background = "#11243B";
    backgroundReason = "fallback (no captures or source colors found)";
    notes.push("No captures or color declarations were found; background is a neutral fallback.");
  }
  const theme = luminance(background) > 0.4 ? "light" : "dark";

  // ink: declared text token with real contrast, else the most contrasting frequent color
  let inkCandidate = byRole("ink").find((c) => contrast(c.hex, background) >= 4.5) ?? null;
  const inkFromRole = Boolean(inkCandidate);
  if (!inkCandidate)
    inkCandidate =
      list
        .filter((c) => contrast(c.hex, background) >= 4.5)
        .sort((a, b) => b.count - a.count)[0] ?? null;
  let ink;
  let inkReason;
  if (inkCandidate) {
    ink = inkCandidate.hex;
    inkReason = inkFromRole
      ? `source key "${[...inkCandidate.keys].join(", ")}"`
      : "most frequent color with 4.5:1 contrast";
    paletteSource.push(`${inkCandidate.sources[0]} ${ink}`);
  } else {
    ink = theme === "light" ? "#111111" : "#F7F5EF";
    if (contrast(ink, background) < 4.5) ink = theme === "light" ? "#000000" : "#FFFFFF";
    inkReason = "derived for contrast (no declared text color found)";
  }
  const inkAdjusted = adjustToContrast(ink, background, 4.5);
  if (inkAdjusted.adjusted) {
    notes.push(`ink ${ink} lifted to ${inkAdjusted.hex} to reach 4.5:1 on ${background}.`);
    ink = inkAdjusted.hex;
  }

  // muted: declared secondary with contrast, else a tint of ink toward the background
  let mutedCandidate =
    byRole("muted").find((c) => contrast(c.hex, background) >= 4.5) ?? null;
  let muted;
  let mutedReason;
  if (mutedCandidate) {
    muted = mutedCandidate.hex;
    mutedReason = `source key "${[...mutedCandidate.keys].join(", ")}"`;
    paletteSource.push(`${mutedCandidate.sources[0]} ${muted}`);
  } else {
    muted = background;
    for (let t = 0.55; t <= 1; t += 0.05) {
      const candidate = mix(background, ink, t);
      if (contrast(candidate, background) >= 4.5) {
        muted = candidate;
        break;
      }
    }
    mutedReason = "derived by mixing ink into background until 4.5:1";
  }

  // accent: declared brand/action color, adjusted along its own hue if text contrast is low
  const accentSource =
    byRole("accent").find((c) => c.saturated >= 0.18 && c.hex !== background) ?? null;
  let accent;
  let accentReason;
  let accentOriginal = null;
  if (accentSource) {
    accent = accentSource.hex;
    accentReason = `source key "${[...accentSource.keys].join(", ")}"`;
    paletteSource.push(`${accentSource.sources[0]} ${accent}`);
  } else {
    const vivid = list
      .filter((c) => c.saturated >= 0.25 && contrast(c.hex, background) >= 1.5)
      .sort((a, b) => b.saturated - a.saturated || b.count - a.count)[0];
    if (vivid) {
      accent = vivid.hex;
      accentReason = "most saturated source color";
      paletteSource.push(`${vivid.sources[0]} ${accent}`);
    } else {
      accent = mix(background, ink, 0.5);
      accentReason = "derived from ink/background (no chromatic color found)";
    }
  }
  const accentFixed = adjustToContrast(accent, background, 3);
  if (accentFixed.adjusted) {
    accentOriginal = accent;
    notes.push(
      `accent ${accent} adjusted to ${accentFixed.hex} to reach 3:1 for large headline text on ${background}; keep ${accent} for decorative fills if desired.`
    );
    accent = accentFixed.hex;
  }

  const colors = { background, ink, muted, accent };
  const ratios = {
    background: 1,
    ink: Number(contrast(ink, background).toFixed(2)),
    muted: Number(contrast(muted, background).toFixed(2)),
    accent: Number(contrast(accent, background).toFixed(2)),
  };
  const template = theme === "light" ? "minimal" : "classic";
  const design = {
    template,
    theme,
    background: theme === "light" ? "plain" : "rings",
    device: theme === "light" ? "bare" : "frame",
  };
  if (!list.length) notes.push("No color declarations were found in the scanned source files.");
  if (!captureFiles.length)
    notes.push("No captures were sampled; pass --captures <directory-or-file> with real app screenshots.");
  if (paletteSource.length === 0) paletteSource.push(`${path.basename(project)} theme scan (no concrete source; review manually)`);

  const report = {
    project,
    scanned: { files: scanned, colors: list.length },
    captures: sampled.captures,
    note: sampled.note,
    candidates: list.slice(0, 16).map((c) => ({
      hex: c.hex,
      count: c.count,
      keys: [...c.keys],
      sources: c.sources,
      saturation: Number(c.saturated.toFixed(2)),
    })),
    suggested: {
      design,
      brand: { colors, paletteSource: [...new Set(paletteSource)].slice(0, 6) },
      contrast: ratios,
      required: { ink: 4.5, muted: 4.5, accent: 3 },
      reasons: {
        background: backgroundReason,
        ink: inkReason,
        muted: mutedReason,
        accent: accentReason,
        ...(accentOriginal ? { accentOriginal } : {}),
      },
    },
    notes,
  };
  return report;
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length || args[0] === "--help" || args[0] === "-h") {
    console.log(
      "Usage: node palette.cjs <project-dir> [--captures <file-or-dir>]... [--tools <dir>] [--out <file>] [--json]"
    );
    return;
  }
  const projectDir = args.shift();
  const captures = [];
  let toolsDir = null;
  let outFile = null;
  let json = false;
  while (args.length) {
    const flag = args.shift();
    if (flag === "--json") json = true;
    else if (flag === "--captures" || flag === "--tools" || flag === "--out") {
      const value = args.shift();
      if (!value || value.startsWith("--")) throw new Error(`Missing value for ${flag}`);
      if (flag === "--captures") captures.push(value);
      else if (flag === "--tools") toolsDir = value;
      else outFile = value;
    } else throw new Error(`Unknown option: ${flag}`);
  }
  let sharp = null;
  if (toolsDir) {
    try {
      const paths = [path.resolve(toolsDir)];
      sharp = require(require.resolve("sharp", { paths }));
    } catch {
      sharp = null;
    }
  }
  const report = await suggest(sharp, projectDir, captures, toolsDir);
  if (outFile) await fs.writeFile(path.resolve(outFile), JSON.stringify(report, null, 2) + "\n");
  if (json) return console.log(JSON.stringify(report, null, 2));
  console.log(`Screenloom palette scan: ${report.project}`);
  console.log(
    `Scanned ${report.scanned.files} files, found ${report.scanned.colors} distinct colors, sampled ${report.captures.length} capture(s).`
  );
  for (const capture of report.captures.slice(0, 4)) {
    if (capture.error) console.log(`  capture ${capture.file}: ${capture.error}`);
    else console.log(`  capture ${capture.file}: ${capture.dominant.slice(0, 3).map((d) => `${d.hex} ${Math.round(d.share * 100)}%`).join(", ")}`);
  }
  console.log("Suggested palette:");
  for (const role of ["background", "ink", "muted", "accent"]) {
    const ratio = report.suggested.contrast[role];
    console.log(
      `  ${role.padEnd(10)} ${report.suggested.brand.colors[role]}  contrast ${ratio}:1  (${report.suggested.reasons[role]})`
    );
  }
  console.log("Paste into your config:");
  console.log(
    JSON.stringify(
      {
        brand: {
          colors: report.suggested.brand.colors,
          paletteSource: report.suggested.brand.paletteSource,
        },
        design: report.suggested.design,
      },
      null,
      2
    )
  );
  for (const note of report.notes) console.log(`Note: ${note}`);
}
module.exports = { suggest, contrast, luminance, saturation };
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
