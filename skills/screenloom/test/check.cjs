// Test the installed skill using its own dependencies and distributable inputs.
// Run: npm test (from the skill folder). Uses temp dirs and removes them.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const api = require('../lib/index.cjs');
const { renderConfig, validateConfig, exportFastlane, initConfig } = api;
const { suggest, contrast } = require('../scripts/palette.cjs');
const legacy = require('../scripts/render.cjs');
const cli = path.join(root, 'scripts', 'screenloom.cjs');
const run = promisify(execFile);
const sharp = require('sharp');
const hash = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const examplesDir = path.join(root, 'examples');

function absolutize(config, baseDir) {
  const abs = (p) => (path.isAbsolute(p) ? p : path.resolve(baseDir, p));
  if (config.brand?.logo && !/^[a-z]+:\/\//i.test(config.brand.logo)) config.brand.logo = abs(config.brand.logo);
  if (Array.isArray(config.fonts?.files)) config.fonts.files = config.fonts.files.map(abs);
  if (config.featureGraphic?.capture) config.featureGraphic.capture = abs(config.featureGraphic.capture);
  for (const slide of config.slides ?? []) {
    if (slide.logo) slide.logo = abs(slide.logo);
    for (const entry of Object.values(slide.locales ?? {}))
      if (entry.capture) entry.capture = abs(entry.capture);
  }
  return config;
}
async function listAll(dir, prefix = '') {
  const found = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) found.push(...(await listAll(path.join(dir, entry.name), rel)));
    else found.push(rel);
  }
  return found.sort();
}
async function checkImage(file, record, locale) {
  const bytes = await fs.readFile(file);
  const m = await sharp(bytes).metadata();
  assert(m.width === 1080 && m.height === 1920 && m.channels === 3 && !m.hasAlpha && m.format === 'png');
  assert.equal(hash(bytes), record.sha256);
  assert.equal(record.direction, locale === 'ar' ? 'rtl' : 'ltr');
  assert.equal(record.uiLocale, 'en');
  assert(Math.abs(record.screenBox.width / record.screenBox.height - record.crop.width / record.crop.height) < 1e-4);
  for (const c of record.contrast) {
    assert(c.ratio >= c.required, `${record.file} ${c.label}: ${c.ratio} < ${c.required}`);
    assert(Math.abs(contrast(c.fg, c.bg) - c.ratio) < 0.011);
  }
}

async function main() {
  const skill = await fs.readFile(path.join(root, 'SKILL.md'), 'utf8');
  const front = skill.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert(front && /^name: screenloom$/m.test(front[1]));
  const description = front[1].match(/^description: (.+)$/m)[1];
  assert(description.length <= 1024, 'description must stay within 1024 characters');
  assert(skill.split('\n').length < 500, 'keep SKILL.md under 500 lines');
  for (const m of skill.matchAll(/\]\(([^)]+)\)/g))
    if (!m[1].includes('://')) await fs.access(path.resolve(root, m[1]));
  const agent = await fs.readFile(path.join(root, 'agents/openai.yaml'), 'utf8');
  assert(agent.includes('$screenloom'));
  for (const ref of ['references/app-palette.md', 'references/cli.md', 'references/store-targets.md', 'references/render-config.md', 'schema/screenloom.schema.json'])
    assert(skill.includes(ref), `SKILL.md links ${ref}`);
  const schema = JSON.parse(await fs.readFile(path.join(root, 'schema/screenloom.schema.json'), 'utf8'));
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.deepEqual(schema.properties.targets.items.oneOf[0].enum, Object.keys(api.TARGETS));
  assert.deepEqual(schema.$defs.design.properties.template.enum, ['classic', 'spotlight', 'split', 'minimal']);
  for (const doc of ['references/render-config.md', 'references/cli.md', 'references/store-targets.md'])
    for (const m of (await fs.readFile(path.join(root, doc), 'utf8')).matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g))
      if (!m[1].includes('://')) await fs.access(path.resolve(root, path.dirname(doc), m[1]));
  assert.equal(legacy.renderConfig, renderConfig);
  const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
  assert(/^\d+\.\d+\.\d+$/.test(pkg.version));
  const pluginManifest = path.join(root, '..', '..', '.claude-plugin', 'plugin.json');
  if (await fs.access(pluginManifest).then(() => true, () => false))
    assert.equal(JSON.parse(await fs.readFile(pluginManifest, 'utf8')).version, pkg.version, 'plugin.json version matches package.json');
  console.log('PASS: skill metadata, links, schema/preset parity, agents/openai.yaml and reference docs');

  const baseConfig = JSON.parse(await fs.readFile(path.join(examplesDir, 'all-locales.json'), 'utf8'));
  const variantsConfig = JSON.parse(await fs.readFile(path.join(examplesDir, 'variants-en.json'), 'utf8'));
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'screenloom-test-'));
  let passed = 0;
  try {
    // Palette scan from source + captures
    const demoApp = path.join(temp, 'demo-app');
    await fs.mkdir(path.join(demoApp, 'captures'), { recursive: true });
    await fs.copyFile(path.join(examplesDir, 'demo.html'), path.join(demoApp, 'demo.html'));
    for (const name of ['write.png', 'saved.png'])
      await fs.copyFile(path.join(examplesDir, 'captures', name), path.join(demoApp, 'captures', name));
    const report = await suggest(sharp, demoApp, [path.join(demoApp, 'captures')]);
    assert.deepEqual(report.suggested.brand.colors, {
      background: '#F6F8F2',
      ink: '#11243B',
      muted: report.suggested.brand.colors.muted,
      accent: '#087D66',
    });
    assert(contrast(report.suggested.brand.colors.muted, '#F6F8F2') >= 4.5);
    assert(contrast(report.suggested.brand.colors.accent, '#F6F8F2') >= 3);
    assert.equal(report.suggested.design.template, 'minimal');
    assert.equal(report.suggested.design.theme, 'light');
    console.log('PASS: palette scan extracts app colors from source and captures');

    // Base all-locales render
    const basePath = path.join(temp, 'all.json');
    const output = path.join(temp, 'out');
    await fs.writeFile(basePath, JSON.stringify(absolutize(structuredClone(baseConfig), examplesDir)));
    const result = await renderConfig({ configPath: basePath, outDirectory: output, toolDirectory: root });
    assert.deepEqual(result, {
      output, locales: ['en', 'fr', 'ar'], targets: ['canvas'], screenshots: 6, featureGraphics: 0, warnings: [], pruned: 0,
    });
    const manifestBytes = await fs.readFile(path.join(output, 'manifest.json'));
    const manifest = JSON.parse(manifestBytes);
    assert.deepEqual(manifest.paletteSource, baseConfig.brand.paletteSource);
    assert.deepEqual(manifest.dimensions, [1080, 1920]);
    for (const [locale, records] of Object.entries(manifest.languages)) {
      assert.deepEqual(records.map((r) => r.slide), ['write', 'saved']);
      for (const r of records) {
        await checkImage(path.join(output, r.file), r, locale);
        assert.deepEqual(r.design, {
          template: 'classic', theme: 'dark', background: 'rings', device: 'frame', align: 'start', notice: 'pill',
        });
        assert.deepEqual(r.palette, baseConfig.brand.colors);
        assert.equal(hash(await fs.readFile(path.resolve(temp, r.source))), r.sourceSha256);
        if (locale === 'en') assert(!r.contrast.some((c) => c.label === 'notice'));
        else assert(r.contrast.find((c) => c.label === 'notice')?.ratio >= 3);
        passed++;
      }
      const preview = await sharp(path.join(output, `preview-${locale}.png`)).metadata();
      assert.equal(preview.width, 36 + 2 * 324);
      assert.equal(preview.height, 60 + Math.round((300 * 1920) / 1080));
    }
    assert.equal(passed, 6);
    assert.equal((await listAll(output)).length, 10);
    console.log('PASS: 6 RGB 1080×1920 PNGs, ordering, hashes, crops, design, palette, contrast and previews');

    // Variants render
    const variantsPath = path.join(temp, 'variants.json');
    const variantsOut = path.join(temp, 'variants-out');
    await fs.writeFile(variantsPath, JSON.stringify(absolutize(structuredClone(variantsConfig), examplesDir)));
    const varResult = await renderConfig({ configPath: variantsPath, outDirectory: variantsOut, toolDirectory: root });
    assert.equal(varResult.screenshots, 4);
    const varManifest = JSON.parse(await fs.readFile(path.join(variantsOut, 'manifest.json'), 'utf8'));
    const varRecords = varManifest.languages.en;
    assert.deepEqual(varRecords.map((r) => r.design.template), ['classic', 'spotlight', 'split', 'minimal']);
    assert.deepEqual(varRecords.map((r) => r.design.theme), ['dark', 'dark', 'dark', 'light']);
    assert.deepEqual(varRecords.map((r) => r.design.background), ['rings', 'glow', 'grid', 'plain']);
    assert.deepEqual(varRecords.map((r) => r.design.device), ['frame', 'frame', 'frame', 'bare']);
    assert.deepEqual(varRecords[3].palette, variantsConfig.slides[3].colors);
    for (const r of varRecords) await checkImage(path.join(variantsOut, r.file), r, 'en');
    assert.equal((await sharp(path.join(variantsOut, 'preview-en.png')).metadata()).width, 36 + 4 * 324);
    console.log('PASS: variants example renders classic/spotlight/split/minimal with dark/light themes and app palette');

    // Rejections without leftover output
    let n = 0;
    async function rejected(label, change, pattern) {
      const c = absolutize(structuredClone(baseConfig), examplesDir);
      change(c);
      const cp = path.join(temp, `invalid-${++n}.json`);
      await fs.writeFile(cp, JSON.stringify(c));
      const out = path.join(temp, `invalid-${n}`);
      await assert.rejects(() => renderConfig({ configPath: cp, outDirectory: out, toolDirectory: root }), pattern);
      await assert.rejects(() => fs.access(out), { code: 'ENOENT' });
      console.log(`PASS: ${label} rejected without leaving outputs`);
    }
    await rejected('missing translation', (c) => delete c.slides[0].locales.fr, /Missing fr copy/);
    await rejected('invalid crop', (c) => (c.slides[0].locales.en.crop = { left: 389, top: 0, width: 20, height: 10 }), /Crop outside/);
    await rejected('text overflow', (c) => (c.slides[0].locales.en.title = ['W'.repeat(500)]), /too long/);
    await rejected('language disclosure', (c) => delete c.locales.fr.appLanguageNotice, /disclose/);
    await rejected('duplicate slide IDs', (c) => (c.slides[1].id = 'write'), /unique/);
    await rejected('unsafe locale', (c) => (c.locales['../escape'] = c.locales.en), /Unsafe locale ID/);
    await rejected('landscape', (c) => (c.canvas = { width: 1920, height: 1080 }), /portrait/);
    await rejected('missing palette role', (c) => delete c.brand.colors.accent, /accent is required/);
    await rejected('low-contrast accent', (c) => (c.brand.colors.accent = '#162A44'), /Contrast too low/);
    await rejected('unknown design option', (c) => (c.design = { template: 'classic', sparkle: true }), /unknown design option/);
    await assert.rejects(() => renderConfig({ configPath: basePath, outDirectory: output, toolDirectory: root }), /nonempty/);
    assert.equal(hash(await fs.readFile(path.join(output, 'manifest.json'))), hash(manifestBytes));
    console.log('PASS: existing nonempty output rejected without overwrite; manifest untouched');

    // Hardlinked output target cannot replace a source fixture
    const single = absolutize(structuredClone(baseConfig), examplesDir);
    single.locales = { en: single.locales.en };
    single.slides = [single.slides[0]];
    single.slides[0].locales = { en: structuredClone(single.slides[0].locales.en) };
    const hlOut = path.join(temp, 'hardlink-out');
    await fs.mkdir(path.join(hlOut, 'en'), { recursive: true });
    const fixture = path.join(temp, 'fixture.png');
    await fs.copyFile(path.join(examplesDir, 'captures/write.png'), fixture);
    const before = hash(await fs.readFile(fixture));
    await fs.link(fixture, path.join(hlOut, 'en', 'en-01-write.png'));
    const hl = structuredClone(single);
    hl.slides[0].locales.en.capture = fixture;
    const hlPath = path.join(temp, 'hardlink.json');
    await fs.writeFile(hlPath, JSON.stringify(hl));
    await assert.rejects(
      () => renderConfig({ configPath: hlPath, outDirectory: hlOut, toolDirectory: root, overwrite: true }),
      /source asset linked/
    );
    assert.equal(hash(await fs.readFile(fixture)), before);
    assert.deepEqual((await fs.readdir(hlOut)).sort(), ['en']);
    console.log('PASS: hardlinked output target rejected before overwrite; source fixture intact and staging cleaned');

    // Stale exports block, then prune cleanly
    const staleOut = path.join(temp, 'stale-out');
    await renderConfig({ configPath: basePath, outDirectory: staleOut, toolDirectory: root });
    await fs.writeFile(path.join(staleOut, 'notes.txt'), 'keep me');
    const staleBefore = hash(await fs.readFile(path.join(staleOut, 'manifest.json')));
    const onePath = path.join(temp, 'one-slide.json');
    const one = absolutize(structuredClone(baseConfig), examplesDir);
    one.slides = [one.slides[0]];
    await fs.writeFile(onePath, JSON.stringify(one));
    await assert.rejects(
      () => renderConfig({ configPath: onePath, outDirectory: staleOut, toolDirectory: root, overwrite: true }),
      /stale export/
    );
    assert.equal(hash(await fs.readFile(path.join(staleOut, 'manifest.json'))), staleBefore);
    await fs.access(path.join(staleOut, 'en', 'en-02-saved.png'));
    const pruned = await renderConfig({
      configPath: onePath, outDirectory: staleOut, toolDirectory: root, overwrite: true, prune: true,
    });
    assert.equal(pruned.pruned, 3);
    assert.deepEqual(await listAll(staleOut), [
      'ar/ar-01-write.png', 'en/en-01-write.png', 'fr/fr-01-write.png',
      'manifest.json', 'notes.txt', 'preview-ar.png', 'preview-en.png', 'preview-fr.png',
    ]);
    assert.equal(await fs.readFile(path.join(staleOut, 'notes.txt'), 'utf8'), 'keep me');
    const prunedManifest = JSON.parse(await fs.readFile(path.join(staleOut, 'manifest.json'), 'utf8'));
    for (const records of Object.values(prunedManifest.languages)) assert.equal(records.length, 1);
    console.log('PASS: stale exports block without --prune, then --overwrite --prune removes only stale exports');

    // Lock blocks a concurrent render
    const lockOut = path.join(temp, 'locked-out');
    await fs.mkdir(lockOut, { recursive: true });
    const lockBody = '{"pid":4242}';
    await fs.writeFile(path.join(lockOut, '.screenloom.lock'), lockBody);
    await assert.rejects(
      () => renderConfig({ configPath: onePath, outDirectory: lockOut, toolDirectory: root }),
      /locked by another render.*4242/
    );
    assert.equal(await fs.readFile(path.join(lockOut, '.screenloom.lock'), 'utf8'), lockBody);
    console.log('PASS: concurrent render blocked by .screenloom.lock with holder details');

    // Abandoned staging directory is cleaned up
    const stageOut = path.join(temp, 'staging-out');
    const leftover = path.join(stageOut, '.screenloom-tmp-abandoned');
    await fs.mkdir(leftover, { recursive: true });
    await fs.writeFile(path.join(leftover, 'partial.png'), 'junk');
    const staged = await renderConfig({ configPath: onePath, outDirectory: stageOut, toolDirectory: root });
    assert.equal(staged.screenshots, 3);
    assert(!(await fs.readdir(stageOut)).some((name) => name.startsWith('.screenloom')));
    console.log('PASS: abandoned staging folder removed and no lock left behind');

    // ----- v2: store targets + feature graphic -----
    const storesConfig = JSON.parse(await fs.readFile(path.join(examplesDir, 'stores.json'), 'utf8'));
    const storesPath = path.join(temp, 'stores.json');
    await fs.writeFile(storesPath, JSON.stringify(absolutize(structuredClone(storesConfig), examplesDir)));
    const storesOut = path.join(temp, 'stores-out');
    const stores = await renderConfig({ configPath: storesPath, outDirectory: storesOut, toolDirectory: root });
    assert.deepEqual(stores.targets, ['play-phone', 'ios-6.9', 'ipad-13']);
    assert.equal(stores.screenshots, 18);
    assert.equal(stores.featureGraphics, 3);
    const storesManifest = JSON.parse(await fs.readFile(path.join(storesOut, 'manifest.json'), 'utf8'));
    assert.equal(storesManifest.schemaVersion, 2);
    assert.equal(storesManifest.languages, undefined);
    const expectedDims = { 'play-phone': [1080, 1920], 'ios-6.9': [1320, 2868], 'ipad-13': [2064, 2752] };
    for (const [id, t] of Object.entries(storesManifest.targets)) {
      assert.deepEqual(t.dimensions, expectedDims[id]);
      for (const records of Object.values(t.languages))
        for (const r of records) {
          assert(r.file.startsWith(`${id}/`));
          const bytes = await fs.readFile(path.join(storesOut, r.file));
          const m = await sharp(bytes).metadata();
          assert.deepEqual([m.width, m.height, m.channels, m.hasAlpha], [...t.dimensions, 3, false]);
          assert.equal(hash(bytes), r.sha256);
          assert(Math.abs(r.screenBox.width / r.screenBox.height - r.crop.width / r.crop.height) < 1e-4);
          for (const c of r.contrast) assert(c.ratio >= c.required);
        }
      await fs.access(path.join(storesOut, id, 'preview-en.png'));
    }
    for (const [locale, fg] of Object.entries(storesManifest.featureGraphic)) {
      const bytes = await fs.readFile(path.join(storesOut, fg.file));
      const m = await sharp(bytes).metadata();
      assert.deepEqual([m.width, m.height, m.channels, m.hasAlpha], [1024, 500, 3, false]);
      assert.equal(hash(bytes), fg.sha256);
      assert.equal(fg.contrast.some((c) => c.label === 'notice'), locale !== 'en');
    }
    console.log('PASS: store targets (Play phone, iPhone 6.9", iPad 13") and 1024×500 feature graphics, RGB, hashed');

    // The play-phone target renders the same pixels as the v1 flat 1080×1920 canvas.
    const flatManifest = JSON.parse(manifestBytes);
    for (const r of storesManifest.targets['play-phone'].languages.en) {
      const flat = flatManifest.languages.en.find((x) => x.slide === r.slide);
      assert.equal(r.sha256, flat.sha256);
    }
    console.log('PASS: play-phone target is pixel-identical to the classic 1080×1920 canvas');

    // Custom target and --target override; canvas + targets together is rejected
    const custom = await validateConfig({
      configPath: storesPath, toolDirectory: root, targets: [{ id: 'tall', width: 1200, height: 2600 }],
    });
    assert.deepEqual(custom.targets, ['tall']);
    assert(custom.files.includes('tall/en/en-01-write.png'));
    await rejected('canvas with targets', (c) => (c.targets = ['play-phone']), /either canvas or targets/);
    await rejected('unknown target', (c) => { delete c.canvas; c.targets = ['ios-9']; }, /Unknown target/);
    await rejected('unknown root key', (c) => (c.sparkle = true), /Unknown config key/);
    await rejected('placeholder copy', (c) => (c.slides[0].locales.en.title = ['TODO: headline']), /placeholder/);
    await rejected('missing glyph', (c) => (c.slides[0].locales.en.subtitle = ['Notes 保存']), /Missing glyphs[\s\S]*U\+4FDD/);
    await rejected('font family not supplied', (c) => (c.locales.en.fontFamily = 'Comic Neue'), /not in fonts\.files/);
    await rejected('feature graphic without tagline', (c) => {
      c.featureGraphic = { locales: { en: {}, fr: { tagline: ['x'] }, ar: { tagline: ['x'] } } };
    }, /featureGraphic\/en tagline/);

    // Dry run writes nothing
    const dryOut = path.join(temp, 'dry-out');
    const dry = await validateConfig({ configPath: basePath, outDirectory: dryOut, toolDirectory: root });
    assert.equal(dry.dryRun, true);
    assert.equal(dry.files.length, 6);
    await assert.rejects(() => fs.access(dryOut), { code: 'ENOENT' });
    console.log('PASS: validate (dry run) checks every card and writes nothing');

    // Per-line fonts: Latin-only lines in a script locale use the base family
    const glyphPlan = await api.checkGlyphs(await api.loadPlan(basePath));
    assert.deepEqual(Object.keys(glyphPlan.pickFamily), ['ar']);
    assert.equal(glyphPlan.pickFamily.ar(baseConfig.brand.name), 'Noto Sans');
    assert.equal(glyphPlan.pickFamily.ar('01 / 02'), 'Noto Sans');
    assert.equal(glyphPlan.pickFamily.ar('جرّب Screenloom'), 'Noto Naskh Arabic');
    const serifPath = path.join(temp, 'serif-fr.json');
    const serifConfig = absolutize(structuredClone(baseConfig), examplesDir);
    serifConfig.locales.fr.fontFamily = 'Noto Naskh Arabic'; // a deliberate Latin-capable choice
    await fs.writeFile(serifPath, JSON.stringify(serifConfig));
    assert.equal((await api.checkGlyphs(await api.loadPlan(serifPath))).pickFamily.fr, undefined);
    console.log('PASS: script locales set Latin-only lines in the base font; Latin locale font choices are kept');

    // fastlane export: verified copies, no silent overwrite, tamper detection
    const fl = path.join(temp, 'fastlane');
    const exported = await exportFastlane({ from: storesOut, dest: fl, localeMap: api.parseLocaleMap(['en=en-US']) });
    assert.equal(exported.files.length, 21);
    assert(exported.files.includes('metadata/android/en-US/images/phoneScreenshots/01_en-US.png'));
    assert(exported.files.includes('metadata/android/ar/images/featureGraphic.png'));
    assert(exported.files.includes('screenshots/en-US/02_ipad-13_saved.png'));
    assert.equal(
      hash(await fs.readFile(path.join(fl, 'screenshots/fr/01_ios-6.9_write.png'))),
      storesManifest.targets['ios-6.9'].languages.fr[0].sha256
    );
    await assert.rejects(() => exportFastlane({ from: storesOut, dest: fl }), /exists; pass --overwrite/);
    await fs.appendFile(path.join(storesOut, 'ipad-13/en/en-01-write.png'), 'x');
    await assert.rejects(
      () => exportFastlane({ from: storesOut, dest: path.join(temp, 'fl2'), dryRun: true }),
      /does not match its manifest hash/
    );
    console.log('PASS: fastlane export copies verified files, refuses overwrite and detects tampering');

    // init scaffolds a config that refuses to render until the TODO copy is replaced
    const initCfg = path.join(temp, 'init', 'screenloom.json');
    const init = await initConfig({ project: demoApp, captures: path.join(demoApp, 'captures'), out: initCfg, locales: ['en'], name: 'Demo' });
    assert.equal(init.slides, 2);
    await assert.rejects(() => validateConfig({ configPath: initCfg, toolDirectory: root }), /placeholder/);
    const scaffold = JSON.parse(await fs.readFile(initCfg, 'utf8'));
    assert.deepEqual(scaffold.brand.colors.background, '#F6F8F2');
    scaffold.sourceVersion = 'Demo 1.0';
    scaffold.captureNotes = 'Typed and saved a note.';
    scaffold.locales.en.footer = 'Real capture';
    for (const s of scaffold.slides)
      Object.assign(s.locales.en, { kicker: 'NOTES', title: ['Write it.', 'Keep it.'], subtitle: ['Saved on this device.'] });
    await fs.writeFile(initCfg, JSON.stringify(scaffold));
    assert.equal((await validateConfig({ configPath: initCfg, toolDirectory: root })).screenshots, 2);
    await assert.rejects(() => initConfig({ project: demoApp, captures: path.join(demoApp, 'captures'), out: initCfg }), /exists/);
    console.log('PASS: init scaffolds palette + slides, blocks TODO copy, renders once copy is real');

    // CLI contract: usage errors exit 2, failures exit 1 with error[CODE]
    const exitOf = (args) =>
      run(process.execPath, [cli, ...args]).then(() => 0, (e) => ({ code: e.code, stderr: e.stderr }));
    const usageErr = await exitOf(['render', basePath]);
    assert.equal(usageErr.code, 2);
    assert.match(usageErr.stderr, /error\[E_USAGE\]: --out is required/);
    const outputErr = await exitOf(['render', basePath, '--out', output]);
    assert.equal(outputErr.code, 1);
    assert.match(outputErr.stderr, /error\[E_OUTPUT\]/);
    const doctorRun = await run(process.execPath, [cli, 'doctor', '--json']);
    assert.equal(JSON.parse(doctorRun.stdout).ok, true);
    console.log('PASS: CLI exit codes and error codes; doctor reports a healthy runtime');
    console.log('All Screenloom skill checks passed.');
  } finally {
    const resolved = path.resolve(temp);
    const parent = path.resolve(os.tmpdir());
    assert(path.dirname(resolved) === parent && path.basename(resolved).startsWith('screenloom-test-'));
    await fs.rm(resolved, { recursive: true, force: true });
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
