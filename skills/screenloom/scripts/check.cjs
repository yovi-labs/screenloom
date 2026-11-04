// Test the installed skill using its own dependencies and distributable inputs.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {renderConfig}=require('./render.cjs');
const sharp=require('sharp');
const root=path.resolve(__dirname,'..');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
 const skill=await fs.readFile(path.join(root,'SKILL.md'),'utf8');
 assert(/^---\r?\nname: screenloom\r?\ndescription: [^\r\n]+\r?\n---/.test(skill));
 for(const m of skill.matchAll(/\]\(([^)]+)\)/g))if(!m[1].includes('://'))await fs.access(path.resolve(root,m[1]));
 const agent=await fs.readFile(path.join(root,'agents/openai.yaml'),'utf8');assert(agent.includes('$screenloom'));
 const config=JSON.parse(await fs.readFile(path.join(root,'examples/all-locales.json'),'utf8'));
 config.brand.logo=path.resolve(root,'examples',config.brand.logo);
 config.fonts.files=config.fonts.files.map(p=>path.resolve(root,'examples',p));
 for(const slide of config.slides)for(const entry of Object.values(slide.locales))entry.capture=path.resolve(root,'examples',entry.capture);
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'screenloom-test-'));
 let passed=0;
 try{
  const configPath=path.join(temp,'config.json'),output=path.join(temp,'output');
  await fs.writeFile(configPath,JSON.stringify(config));
  await renderConfig({configPath,outDirectory:output,toolDirectory:root});
  const manifest=JSON.parse(await fs.readFile(path.join(output,'manifest.json'),'utf8'));
  for(const[locale,records]of Object.entries(manifest.languages)){
   assert.deepEqual(records.map(r=>r.slide),['write','saved']);
   for(const r of records){const bytes=await fs.readFile(path.join(output,r.file)),m=await sharp(bytes).metadata();assert(m.width===1080&&m.height===1920&&m.channels===3&&!m.hasAlpha&&m.format==='png');assert.equal(hash(bytes),r.sha256);assert.equal(hash(await fs.readFile(path.resolve(temp,r.source))),r.sourceSha256);assert.equal(r.uiLocale,'en');assert.equal(r.direction,locale==='ar'?'rtl':'ltr');assert(Math.abs(r.screenBox.width/r.screenBox.height-r.crop.width/r.crop.height)<1e-10);passed++;}
   await fs.access(path.join(output,`preview-${locale}.png`));
  }
  assert.equal(passed,6);
  let n=0;
  async function rejected(label,change,pattern){const c=structuredClone(config);change(c);const cp=path.join(temp,`invalid-${++n}.json`),out=path.join(temp,`invalid-${n}`);await fs.writeFile(cp,JSON.stringify(c));await assert.rejects(()=>renderConfig({configPath:cp,outDirectory:out,toolDirectory:root}),pattern);await assert.rejects(()=>fs.access(out),{code:'ENOENT'});console.log(`PASS: ${label}`);}
  await rejected('missing translation',c=>delete c.slides[0].locales.fr,/missing|translation|locale/i);
  await rejected('invalid crop',c=>c.slides[0].crop={left:389,top:0,width:20,height:10},/Crop outside/);
  await rejected('text overflow',c=>c.slides[0].locales.en.title=['W'.repeat(500)],/too long/);
  await rejected('language disclosure',c=>delete c.locales.fr.appLanguageNotice,/language|notice/i);
  await rejected('duplicate slide IDs',c=>c.slides[1].id='write',/unique/);
  await rejected('unsafe locale',c=>c.locales['../escape']=c.locales.en,/locale/i);
  await rejected('landscape',c=>c.canvas={width:1920,height:1080},/portrait/);
  await assert.rejects(()=>renderConfig({configPath,outDirectory:output,toolDirectory:root}),/nonempty/);
  const protectedFile=path.join(output,'preview-en.png'),before=hash(await fs.readFile(protectedFile));const c=structuredClone(config);c.brand.logo=protectedFile;const cp=path.join(temp,'protected.json');await fs.writeFile(cp,JSON.stringify(c));await assert.rejects(()=>renderConfig({configPath:cp,outDirectory:output,toolDirectory:root,overwrite:true}),/source asset/);assert.equal(hash(await fs.readFile(protectedFile)),before);
  console.log('PASS: skill metadata/resources, 6 RGB PNGs, ordering, proportions, hashes, previews and overwrite safeguards');
 }finally{
  const resolved=path.resolve(temp),parent=path.resolve(os.tmpdir());
  assert(path.dirname(resolved)===parent&&path.basename(resolved).startsWith('screenloom-test-'));
  await fs.rm(resolved,{recursive:true,force:true});
 }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
