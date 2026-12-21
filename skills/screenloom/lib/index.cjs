// Public programmatic API. The CLI (scripts/screenloom.cjs) is a thin layer
// over these functions; agents and build scripts can require them directly.
const { renderConfig } = require("./render.cjs");
const { loadPlan } = require("./config.cjs");
const { suggest } = require("./palette.cjs");
const { exportFastlane, parseLocaleMap } = require("./export.cjs");
const { initConfig } = require("./scaffold.cjs");
const { doctor } = require("./doctor.cjs");
const { checkGlyphs } = require("./fonts.cjs");
const { TARGETS, FEATURE_GRAPHIC } = require("./presets.cjs");
const { ScreenloomError } = require("./util.cjs");
const { contrast } = require("./color.cjs");

/** Validate a config fully (layout, contrast, glyphs) without writing files. */
const validateConfig = (options) => renderConfig({ ...options, dryRun: true });

module.exports = {
  renderConfig,
  validateConfig,
  loadPlan,
  suggestPalette: suggest,
  exportFastlane,
  parseLocaleMap,
  initConfig,
  doctor,
  checkGlyphs,
  contrast,
  TARGETS,
  FEATURE_GRAPHIC,
  ScreenloomError,
};
