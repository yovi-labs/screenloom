// `screenloom doctor`: check the local runtime without writing anything.
const fs = require("node:fs/promises");
const path = require("node:path");
const { SKILL_ROOT, searchPaths } = require("./deps.cjs");
const { readFont } = require("./fonts.cjs");
const { version } = require("../package.json");

async function doctor({ toolDirectory } = {}) {
  const checks = [];
  const add = (name, ok, detail) => checks.push({ name, ok, detail });
  const major = Number(process.versions.node.split(".")[0]);
  add("node", major >= 22, `Node.js ${process.versions.node} (needs 22 or newer)`);
  for (const name of ["sharp", "@resvg/resvg-js"]) {
    try {
      const entry = require.resolve(name, { paths: searchPaths(toolDirectory) });
      const mod = require(entry);
      let pkgVersion = "?";
      try {
        let dir = path.dirname(entry);
        while (dir !== path.dirname(dir)) {
          const pkg = JSON.parse(await fs.readFile(path.join(dir, "package.json"), "utf8").catch(() => "{}"));
          if (pkg.name === name) {
            pkgVersion = pkg.version;
            break;
          }
          dir = path.dirname(dir);
        }
      } catch {
        // version is informational
      }
      if (name === "sharp") await mod({ create: { width: 2, height: 2, channels: 3, background: "#000000" } }).png().toBuffer();
      else new mod.Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>').render();
      add(name, true, `${pkgVersion} loads and renders`);
    } catch (error) {
      add(name, false, `${error.message.split("\n")[0]} — run npm ci in ${SKILL_ROOT} or pass --tools`);
    }
  }
  for (const font of ["NotoSans.ttf", "NotoSans-Bold.ttf", "NotoNaskhArabic.ttf", "NotoNaskhArabic-Bold.ttf"]) {
    try {
      const [face] = await readFont(path.join(SKILL_ROOT, "examples", "fonts", font));
      add(`font ${font}`, face.codepoints.size > 0, `${[...face.families].join(", ")} ${face.weight} (${face.codepoints.size} glyphs)`);
    } catch (error) {
      add(`font ${font}`, false, error.message);
    }
  }
  return { version, skillRoot: SKILL_ROOT, ok: checks.every((c) => c.ok), checks };
}

module.exports = { doctor };
