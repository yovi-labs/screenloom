// Test the installed skill using its own dependencies and distributable inputs.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const { renderConfig } = require('./render.cjs');
const { suggest, contrast } = require('./palette.cjs');
const sharp = require('sharp');
const hash = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');
const examplesDir = path.join(root, 'examples');

function absolutize(config, baseDir) {
  const abs = (p) => (path.isAbsolute(p) ? p : path.resolve(baseDir, p));
  if (config.brand?.logo && !/^[a-z]+:\/\//i.test(config.brand.logo)) config.brand.logo = abs(config.brand.logo);
  if (Array.isArray(config.fonts?.files)) config.fonts.files = config.fonts.files.map(abs);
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
  assert(/^---\r?\nname: screenloom\r?\ndescription: [^\r\n]+\r?\n---/.test(skill));
  for (const m of skill.matchAll(/\]\(([^)]+)\)/g))
    if (!m[1].includes('://')) await fs.access(path.resolve(root, m[1]));
  const agent = await fs.readFile(path.join(root, 'agents/openai.yaml'), 'utf8');
  assert(agent.includes('$screenloom'));
  assert(skill.includes('scripts/palette.cjs') && skill.includes('references/app-palette.md'));
  const renderConfigDoc = await fs.readFile(path.join(root, 'references/render-config.md'), 'utf8');
  assert(renderConfigDoc.includes('For a standalone skill') && !renderConfigDoc.includes('For the Screenloom plugin'));
  const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
  assert(/^\d+\.\d+\.\d+$/.test(pkg.version));
  console.log('PASS: skill metadata, links, agents/openai.yaml and standalone run docs');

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
    assert.deepEqual(result, { output, locales: ['en', 'fr', 'ar'], screenshots: 6, pruned: 0 });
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
