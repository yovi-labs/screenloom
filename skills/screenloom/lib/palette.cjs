// Learn an app's palette from its source and real captures, then suggest
// the four screenshot roles with contrast-checked values and provenance.
const fs = require("node:fs/promises");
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

const color = require("./color.cjs");
const { optionalSharp } = require("./deps.cjs");

const { HEX, clamp, hexToRgb, luminance, contrast, saturation } = color;
// The palette report uses uppercase hex, matching most design-token files.
const rgbToHex = (rgb) => color.rgbToHex(rgb).toUpperCase();
const mix = (a, b, t) => color.mix(a, b, t).toUpperCase();
// The name a color is assigned to: `primary: "#…"`, `primary = Color(0x…`, `let primary: Color = Color(hex: "…`.
const ASSIGNED =
  /([A-Za-z_$][\w-]*)["']?\s*(?::\s*[\w.<>?]+\s*=|[:=])\s*(?:(?:const|new)\s+)?["']?(?:[\w.]+\(\s*(?:\w+:\s*)?)?["']?\s*$/;
// Screenloom configs and manifests hold card colors, not the app's.
const OWN_JSON = /"generator":\s*"screenloom@|"\$schema":\s*"[^"]*screenloom\.schema\.json"/;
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
  const record = (hex, index) => {
    const before = line.slice(Math.max(0, index - 200), index);
    let key = "";
    const cssVar = before.match(/--([A-Za-z][\w-]*)\s*:[^;]*$/);
    if (cssVar) key = cssVar[1];
    else {
      // Android XML names the element: <color name="primary">#…
      const named = before.match(/\bname="([\w.]+)"[^<>]*>\s*$/) ?? before.match(ASSIGNED);
      if (named) key = named[1];
    }
    addColor(map, hex.toUpperCase(), {
      key,
      source: `${rel}:${lineNo}${key ? ` (${key})` : ""}`,
    });
  };
  // Flutter / Android / Swift integer colors: 0xAARRGGBB
  if ([".dart", ".kt", ".kts", ".java", ".swift", ".xml"].includes(ext)) {
    for (const m of line.matchAll(/0x([0-9a-fA-F]{8})\b/g)) {
      const raw = m[1];
      if (raw.slice(0, 2).toUpperCase() === "FF") record(`#${raw.slice(2)}`, m.index);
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
    record(hex, m.index);
  }
  // rgb()/rgba()
  for (const m of line.matchAll(/rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})(?:[\s,/]+([\d.]+))?/gi)) {
    if (m[4] !== undefined && Number(m[4]) < 0.5) continue;
    const rgb = [m[1], m[2], m[3]].map((v) => clamp(Number(v), 0, 255));
    record(rgbToHex(rgb), m.index);
  }
  const visible = (alpha) => alpha === undefined || parseFloat(alpha) / (alpha.endsWith("%") ? 100 : 1) >= 0.5;
  // hsl()/hsla() and bare shadcn-style channels: --primary: 262 83% 58%
  for (const m of line.matchAll(/(?:\bhsla?\(\s*|--[\w-]+:\s*)(-?[\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%(?:[\s,/]+([\d.]+%?))?/dgi))
    if (visible(m[4])) record(rgbToHex(color.hslToRgb(Number(m[1]), m[2] / 100, m[3] / 100)), m.indices[1][0]);
  for (const m of line.matchAll(/\boklch\(\s*([\d.]+)(%?)\s+([\d.]+)(%?)\s+(-?[\d.]+)(?:deg)?(?:\s*\/\s*([\d.]+%?))?/dgi))
    if (visible(m[6])) record(rgbToHex(color.oklchToRgb(m[1] / (m[2] ? 100 : 1), m[3] * (m[4] ? 0.004 : 1), Number(m[5]))), m.indices[1][0]);
  if (ext === ".swift") {
    // Color(hex: "6750A4") and UIColor(hex: 0x6750A4)
    for (const m of line.matchAll(/\bhex\w*:\s*(?:"|0x)([0-9a-fA-F]{6})\b/g)) record(`#${m[1]}`, m.index);
    // Color(red: 0.4, green: 0.31, blue: 0.64), or channels written as 103/255
    for (const m of line.matchAll(/\bred:\s*([\d.]+)(\s*\/\s*255(?:\.0)?)?,\s*green:\s*([\d.]+)[^,]*,\s*blue:\s*([\d.]+)[^,)]*(?:,\s*(?:opacity|alpha):\s*([\d.]+))?/g))
      if (visible(m[5])) record(rgbToHex([m[1], m[3], m[4]].map((v) => v * (m[2] ? 1 : 255))), line.lastIndexOf("(", m.index) + 1);
  }
}

async function sampleCaptures(sharp, files, root) {
  if (!sharp) return { note: "sharp is unavailable; capture sampling was skipped", captures: [], overall: [] };
  const captures = [];
  const totals = new Map();
  const exact = new Map(); // unblended pixels: small buttons keep their true color
  for (const file of files.slice(0, MAX_CAPTURES)) {
    try {
      const { data, info } = await sharp(file)
        .rotate()
        .resize(64, 64, { fit: "inside" })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const channels = info.channels || 3;
      const raw = await sharp(file).rotate().resize(240, 240, { fit: "inside", kernel: "nearest" }).removeAlpha().raw().toBuffer();
      for (let i = 0; i + 3 <= raw.length; i += 3) {
        const hex = rgbToHex([raw[i], raw[i + 1], raw[i + 2]]);
        exact.set(hex, (exact.get(hex) ?? 0) + 1);
      }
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
  return { captures, overall, exact, note: null };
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
    if (ext === ".json" && OWN_JSON.test(text)) continue;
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
  const sharpModule = sharp ?? optionalSharp(toolsDir);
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

  // accent: declared brand/action color, kept exactly as the app has it
  // A declared accent that the captures really show beats one that is only in the source.
  const exact = [...(sampled.exact ?? [])];
  const pixels = exact.reduce((sum, [, n]) => sum + n, 0);
  const shown = (hex) => exact.reduce((sum, [seen, n]) => sum + (closeColor(seen, hex) <= 6 ? n : 0), 0) >= pixels * 0.0005;
  const firstShown = (colors) => (pixels ? colors.find((c) => shown(c.hex)) : undefined);
  const declared = byRole("accent").filter((c) => c.saturated >= 0.18 && c.hex !== background);
  const accentSource = firstShown(declared) ?? declared[0] ?? null;
  let accent;
  let accentReason;
  let accentText = null;
  if (accentSource) {
    accent = accentSource.hex;
    accentReason = `source key "${[...accentSource.keys].join(", ")}"`;
    paletteSource.push(`${accentSource.sources[0]} ${accent}`);
  } else {
    const vivids = list
      .filter((c) => c.saturated >= 0.25 && contrast(c.hex, background) >= 1.5)
      .sort((a, b) => b.saturated - a.saturated || b.count - a.count);
    const onScreen = exact
      .filter(([hex, n]) => n >= pixels * 0.0005 && saturation(hex) >= 0.25 && closeColor(hex, background) > 40)
      .sort((a, b) => b[1] - a[1])[0];
    const vivid = firstShown(vivids) ?? (onScreen ? null : vivids[0]);
    if (onScreen && !vivid) {
      accent = onScreen[0];
      accentReason = "most common vivid color in the captures (no accent declared in source)";
      paletteSource.push(`captures (vivid ${accent})`);
    } else if (vivid) {
      accent = vivid.hex;
      accentReason = "most saturated source color";
      paletteSource.push(`${vivid.sources[0]} ${accent}`);
    } else {
      accent = mix(background, ink, 0.5);
      accentReason = "derived from ink/background (no chromatic color found)";
    }
  }
  // The suggested cards use the accent as a field, so keep the app's exact color. Only the
  // framed templates print text in it. Those also draw a glow on dark backgrounds.
  const behind = theme === "dark" ? mix(background, accent, 0.1) : background;
  const accentFixed = adjustToContrast(accent, behind, 3);
  if (accentFixed.adjusted) {
    accentText = accentFixed.hex;
    notes.push(`accent ${accent} is below 3:1 as text on ${background}; if you use classic, spotlight, split or minimal, set accent to ${accentFixed.hex}.`);
  }
  const mutedFixed = adjustToContrast(muted, behind, 4.5);
  if (mutedFixed.adjusted) {
    notes.push(`muted ${muted} adjusted to ${mutedFixed.hex} to keep 4.5:1 over the background glow.`);
    muted = mutedFixed.hex;
  }

  const colors = { background, ink, muted, accent };
  const ratios = {
    background: 1,
    ink: Number(contrast(ink, background).toFixed(2)),
    muted: Number(contrast(muted, background).toFixed(2)),
    accent: Number(contrast(accent, background).toFixed(2)),
  };
  const design = { template: "hero", tone: "tint" };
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
        ...(accentText ? { accentText } : {}),
      },
    },
    notes,
  };
  return report;
}
module.exports = { suggest, contrast, luminance, saturation, hexToRgb };
