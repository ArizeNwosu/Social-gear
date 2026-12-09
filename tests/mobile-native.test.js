const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'..');

function htmlFiles(dir=root){
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{
    if(entry.name==='.git'||entry.name==='.worktrees'||entry.name==='node_modules')return [];
    const target=path.join(dir,entry.name);
    // A client's own site, staged for review under proposals/<client>/draft (or a draft-<variant> beside it), is not a Social Gear page:
    // it carries its own mobile layer and must not load ours or show our partner badges.
    if(entry.isDirectory()&&/^draft(-[a-z0-9-]+)?$/.test(entry.name)&&path.basename(path.dirname(dir))==='proposals')return [];
    return entry.isDirectory()?htmlFiles(target):entry.name.endsWith('.html')?[target]:[];
  });
}

test('every HTML page opts into the mobile viewport and safe areas',()=>{
  const failures=[];
  for(const file of htmlFiles()){
    const html=fs.readFileSync(file,'utf8');
    if(!/viewport-fit=cover/.test(html)||!/interactive-widget=resizes-content/.test(html))failures.push(path.relative(root,file));
    assert.match(html,/name="theme-color" media="\(prefers-color-scheme: light\)"/,file);
    assert.match(html,/name="theme-color" media="\(prefers-color-scheme: dark\)"/,file);
    assert.doesNotMatch(html,/user-scalable\s*=\s*no|maximum-scale\s*=\s*1/i,file);
  }
  assert.deepEqual(failures,[]);
});

test('every HTML page loads the shared mobile platform layer',()=>{
  const failures=htmlFiles().filter(file=>{
    const match=fs.readFileSync(file,'utf8').match(/<link rel="stylesheet" href="([^"]*mobile\.css)">/);
    return !match||!fs.existsSync(path.resolve(path.dirname(file),match[1]));
  }).map(file=>path.relative(root,file));
  assert.deepEqual(failures,[]);
});

test('mobile layer keeps zoom, touch, hover, and safe-area behavior native',()=>{
  const css=fs.readFileSync(path.join(root,'mobile.css'),'utf8');
  assert.match(css,/-webkit-tap-highlight-color:\s*transparent/);
  assert.match(css,/@media \(pointer: coarse\)[\s\S]*font-size:\s*16px/);
  assert.match(css,/touch-action:\s*manipulation/);
  assert.match(css,/@media \(hover: none\), \(pointer: coarse\)/);
  assert.match(css,/env\(safe-area-inset-bottom/);
  assert.match(css,/100dvh/);
});

test('work atlas keeps filters cards and motion native on small screens',()=>{
  const css=fs.readFileSync(path.join(root,'case-studies.css'),'utf8');
  assert.match(css,/@media\s*\(max-width:\s*768px\)[\s\S]*?\.work-collection\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(css,/\.work-filters[\s\S]*?button[^}]*min-height:\s*44px/);
  assert.match(css,/body:has\(\.work-browser\)[^}]*overflow-x:\s*clip/);
  assert.match(css,/@media\s*\(max-width:\s*768px\)[\s\S]*?\.filter-row\s*\{[^}]*overflow-x:\s*auto/);
  assert.match(css,/@media\s*\(hover:\s*none\),\s*\(pointer:\s*coarse\)[\s\S]*?transition:\s*none/);
  assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?animation:\s*none\s*!important[\s\S]*?opacity:\s*1/);
});

test('every page footer presents both partner badges together',()=>{
  const failures=[];
  for(const file of htmlFiles()){
    const html=fs.readFileSync(file,'utf8');
    if(!/<footer\b/.test(html))continue;
    if(!/class="footer-partners"/.test(html)||!/openai-badge\.svg/.test(html)||!/microsoft-partner\.png/.test(html)){
      failures.push(path.relative(root,file));
    }
  }
  assert.deepEqual(failures,[]);
  assert.ok(fs.existsSync(path.join(root,'microsoft-partner.png')));
});

test('homepage hero presents Microsoft beside OpenAI',()=>{
  const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.match(html,/class="hero-partners[^"]*"[\s\S]*openai-badge\.svg[\s\S]*microsoft-partner\.png/);
});
