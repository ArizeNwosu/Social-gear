const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const work=require('../case-studies.js');

const root=path.resolve(__dirname,'..');
const html=fs.readFileSync(path.join(root,'case-studies.html'),'utf8');
const expectedSlugs=[
  'ai-receptionist','autofbo','redteam-ai','stop-at-two','promosignal','tripsheet-ai',
  'sms2post','formwhisperer','sitestander','snark-engine','mindprint',
  'instagram-tracker','manufacturing-radar','zoning-radar','inbox-pulse',
  'privatas','pii-stripper','redactchat','postlock','postwallet',
  'splitflask-configurator','pulseglp','sendsafe','elderguard','contract-scanner','brand44','email-autopilot','callmate'
];
const needs=new Set(['growth-sales','operations','creator-social','privacy-trust','decision-intelligence','ecommerce']);
const systems=new Set(['ai-agents','workflow-automation','voice-messaging','data-research','interactive-commerce','websites-conversion']);

function attribute(markup,name){
  return markup.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1]||'';
}

function count(markup,pattern){
  return [...markup.matchAll(pattern)].length;
}

function cardsFrom(markup){
  return [...markup.matchAll(/<article\b(?=[^>]*\bclass="[^"]*\bwork-card\b)[^>]*>[\s\S]*?<\/article>/g)].map(match=>({
    markup:match[0],
    opening:match[0].slice(0,match[0].indexOf('>')+1)
  }));
}

test('case studies renders the exact audited project collection',()=>{
  const slugs=cardsFrom(html).map(card=>attribute(card.opening,'data-project'));
  assert.equal(slugs.length,28);
  assert.equal(new Set(slugs).size,28);
  assert.deepEqual(slugs,expectedSlugs);
});

test('featured work is one filterable collection rather than duplicated cards',()=>{
  const slugs=cardsFrom(html).map(card=>attribute(card.opening,'data-project'));
  assert.deepEqual(slugs.slice(0,5),['ai-receptionist','autofbo','redteam-ai','stop-at-two','promosignal']);
  for(const slug of slugs.slice(0,5))assert.equal(slugs.filter(value=>value===slug).length,1,slug);
});

test('every project has evidence-safe narrative anatomy',()=>{
  const cards=cardsFrom(html);
  const allowedOutcomes=new Set(['reported','capability','designed','verified']);
  for(const card of cards){
    const slug=attribute(card.opening,'data-project');
    assert.equal(count(card.markup,/<h2\b/g),1,`${slug}: heading`);
    for(const className of ['work-target','work-problem','work-intervention','work-outcome']){
      assert.equal(count(card.markup,new RegExp(`class="[^"]*\\b${className}\\b[^"]*"`,'g')),1,`${slug}: ${className}`);
    }
    assert.ok(allowedOutcomes.has(attribute(card.opening,'data-outcome-kind')),`${slug}: outcome kind`);
  }
  const stopAtTwo=cards.find(card=>attribute(card.opening,'data-project')==='stop-at-two');
  assert.equal(attribute(stopAtTwo?.opening||'','data-outcome-kind'),'reported');
  assert.doesNotMatch(stopAtTwo?.markup||'',/\d+(?:\.\d+)?%/);
});

test('existing case studies retain their detail links',()=>{
  for(const href of [
    'case-studies/manufacturing-radar.html',
    'case-studies/zoning-radar.html',
    'case-studies/inbox-pulse.html'
  ])assert.match(html,new RegExp(`href="${href.replaceAll('.','\\.')}"`),href);
});

test('work atlas metadata describes the complete portfolio',()=>{
  assert.match(html,/<title>Selected work · Social Gear AI<\/title>/);
  assert.match(html,/<meta name="description" content="[^"]*28[^"]*">/);
  assert.match(html,/<meta property="og:description" content="[^"]*28[^"]*">/);
  assert.match(html,/<meta name="twitter:description" content="[^"]*28[^"]*">/);
  assert.match(html,/"@type":\s*"CollectionPage"/);
  assert.match(html,/"numberOfItems":\s*28/);
  assert.equal(count(html,/<h1\b/g),1);
});

test('all filter tokens come from the approved vocabularies',()=>{
  for(const card of cardsFrom(html)){
    const slug=attribute(card.opening,'data-project');
    const categoryTokens=attribute(card.opening,'data-category').split(/\s+/).filter(Boolean);
    const systemTokens=attribute(card.opening,'data-system').split(/\s+/).filter(Boolean);
    assert.ok(categoryTokens.length>0,`${slug}: category tokens`);
    assert.ok(systemTokens.length>0,`${slug}: system tokens`);
    for(const token of categoryTokens)assert.ok(needs.has(token),`${slug}: invalid category ${token}`);
    for(const token of systemTokens)assert.ok(systems.has(token),`${slug}: invalid system ${token}`);
  }
});

test('case study visuals define the six shared motion primitives',()=>{
  const css=fs.readFileSync(path.join(root,'case-studies.css'),'utf8');
  for(const primitive of ['v-queue','v-signal','v-classify','v-redact','v-configure','v-graph']){
    assert.match(css,new RegExp(`\\.${primitive}\\b`),primitive);
  }
  assert.match(css,/\.is-motion-active\b/);
  assert.match(css,/\.is-motion-complete\b/);
  for(const slug of expectedSlugs){
    assert.match(css,new RegExp(`\\[data-vignette=["']${slug}["']\\]`),slug);
  }
  assert.match(css,/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test('tokenize matches exact data tokens rather than substrings',()=>{
  assert.deepEqual(work.tokenize(' growth-sales   operations '),['growth-sales','operations']);
  assert.equal(work.tokenize('growth-sales').includes('sales'),false);
});

test('matchesProject uses OR membership within a card and AND across filter groups',()=>{
  const project={categories:['creator-social','growth-sales'],systems:['data-research']};
  assert.equal(work.matchesProject(project,{need:'creator-social',system:'data-research'}),true);
  assert.equal(work.matchesProject(project,{need:'operations',system:'data-research'}),false);
  assert.equal(work.matchesProject(project,{need:'growth-sales',system:'ai-agents'}),false);
  assert.equal(work.matchesProject(project,{need:'all',system:'data-research'}),true);
});

test('readFilterState preserves a valid group and normalizes an invalid group to all',()=>{
  assert.deepEqual(work.readFilterState('?need=operations&system=not-real'),{need:'operations',system:'all'});
  assert.deepEqual(work.readFilterState('?need=not-real&system=ai-agents'),{need:'all',system:'ai-agents'});
});

test('writeFilterSearch omits all-valued groups and uses stable need then system ordering',()=>{
  assert.equal(work.writeFilterSearch({need:'operations',system:'ai-agents'}),'?need=operations&system=ai-agents');
  assert.equal(work.writeFilterSearch({need:'all',system:'data-research'}),'?system=data-research');
  assert.equal(work.writeFilterSearch({need:'all',system:'all'}),'');
});

test('an impossible valid combination returns zero matches for the empty state',()=>{
  const projects=cardsFrom(html).map(card=>({
    categories:attribute(card.opening,'data-category').split(/\s+/),
    systems:attribute(card.opening,'data-system').split(/\s+/)
  }));
  assert.equal(projects.filter(project=>work.matchesProject(project,{need:'privacy-trust',system:'interactive-commerce'})).length,0);
});

test('every narrative case study page is linked from its card and every card link resolves',()=>{
  const stories=JSON.parse(fs.readFileSync(path.join(root,'case-studies','stories.json'),'utf8'));
  assert.ok(stories.length>=12);
  const cards=cardsFrom(html);
  for(const story of stories){
    const card=cards.find(c=>attribute(c.opening,'data-project')===story.card);
    assert.ok(card,`${story.slug}: card exists`);
    assert.match(card.markup,new RegExp(`href="case-studies/${story.slug}\\.html"`),`${story.slug}: card links to page`);
    assert.ok(fs.existsSync(path.join(root,'case-studies',`${story.slug}.html`)),`${story.slug}: page generated`);
  }
});

test('case study pages never present unbuilt features as done',()=>{
  const read=slug=>{const page=fs.readFileSync(path.join(root,'case-studies',`${slug}.html`),'utf8');return page.slice(page.indexOf('<main'),page.indexOf('</main>'));};
  assert.doesNotMatch(cardsFrom(html).find(c=>attribute(c.opening,'data-project')==='promosignal').markup,/email verified|verified buyer/i);
  assert.match(read('sendsafe'),/SMTP verification is not part of the current version/);
  assert.match(read('sms2post'),/AI caption help is planned and not yet built/);
  assert.match(read('elderguard'),/on-device AI detection is planned/);
  for(const story of JSON.parse(fs.readFileSync(path.join(root,'case-studies','stories.json'),'utf8'))){
    assert.ok(['verified','reported','capability','designed'].includes(story.outcome_kind),story.slug);
    assert.doesNotMatch(read(story.slug),/\d+(?:\.\d+)?%/,`${story.slug}: no percentage claims`);
  }
});

test('every case study says what it saves in time and money',()=>{
  for(const story of JSON.parse(fs.readFileSync(path.join(root,'case-studies','stories.json'),'utf8'))){
    assert.ok(story.savings?.time?.length>40&&story.savings?.money?.length>40,`${story.slug}: savings written`);
    const page=fs.readFileSync(path.join(root,'case-studies',`${story.slug}.html`),'utf8');
    assert.match(page,/<h2 id="cs-saves">What it saves<\/h2>/,`${story.slug}: savings section rendered`);
  }
});

test('savings estimates are labeled as estimates with their assumptions, never as client results',()=>{
  for(const story of JSON.parse(fs.readFileSync(path.join(root,'case-studies','stories.json'),'utf8'))){
    const page=fs.readFileSync(path.join(root,'case-studies',`${story.slug}.html`),'utf8');
    assert.doesNotMatch(page,/client feedback/i,`${story.slug}: no unsupported client-feedback claim`);
    if(!story.estimate)continue;
    assert.match(page,/class="cs-estimate-tag">Estimate</,`${story.slug}: estimate tag`);
    assert.match(page,/<b>Assumes:<\/b>/,`${story.slug}: assumption shown`);
  }
});
