// Resolve the two native rendering dependencies from the skill, --tools or cwd.
const path = require("node:path");
const { ScreenloomError } = require("./util.cjs");

const SKILL_ROOT = path.resolve(__dirname, "..");
const searchPaths = (toolDirectory) =>
  [toolDirectory && path.resolve(toolDirectory), process.cwd(), SKILL_ROOT].filter(Boolean);

function load(name, toolDirectory) {
  const search = searchPaths(toolDirectory);
  try {
    return require(require.resolve(name, { paths: search }));
  } catch (error) {
    throw new ScreenloomError(
      `Cannot load ${name} from ${search.join(", ")} (${error.message}). Install the pinned packages (npm ci) or pass --tools pointing to a directory with node_modules.`,
      "E_DEPS"
    );
  }
}
function packages(toolDirectory) {
  const sharp = load("sharp", toolDirectory);
  const { Resvg } = load("@resvg/resvg-js", toolDirectory);
  return { sharp, Resvg };
}
/** sharp only, or null: the palette scan can run without capture sampling. */
function optionalSharp(toolDirectory) {
  try {
    return load("sharp", toolDirectory);
  } catch {
    return null;
  }
}
module.exports = { SKILL_ROOT, packages, optionalSharp, searchPaths };
