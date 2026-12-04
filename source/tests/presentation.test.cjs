const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),cp=require('node:child_process');
const root=path.join(__dirname,'..');
const text=f=>fs.readFileSync(path.join(root,f),'utf8');
const p=JSON.parse(cp.execFileSync(process.execPath,[path.join(root,'share-data.cjs')],{encoding:'utf8'}));
const js=['engine.js','playoff-engine.js','cup-presentation.js'].map(f=>text('src/'+f)).join('\n');
const v=vm.runInNewContext(js+`;({L:LEAGUES[0],validateFinal,simulatePlayoffs,CUP_DEFAULTS,pct});`);
const F=v.validateFinal(v.L).F;
const masks={
  'Before Wild Card':()=>false,
  'After Wild Card':s=>s.round==='wc',
  'After Round One Game 1':(s,i)=>s.round==='wc'||(s.round==='r1'&&i===0),
  'After Round One Game 2':(s,i)=>s.round==='wc'||(s.round==='r1'&&i<2),
  'Latest results':()=>true
};
for(const stage of p.checkpoints){
  const masked=JSON.parse(JSON.stringify(F));
  for(const s of masked.playoffs.series) s.games.forEach((g,i)=>{if(!masks[stage.label](s,i))delete g.played;});
  const r=v.simulatePlayoffs(masked,v.CUP_DEFAULTS);
  assert.deepEqual(stage.odds,Object.fromEntries(F.teams.map((t,i)=>[t.id,r.champ[i]/r.S])));
  assert(Math.abs(Object.values(stage.odds).reduce((a,b)=>a+b,0)-1)<1e-12);
}
assert.equal(p.checkpoints[0].label,'Before Wild Card');
const live=v.simulatePlayoffs(F,v.CUP_DEFAULTS);
assert.deepEqual(p.checkpoints.at(-1).odds,Object.fromEntries(F.teams.map((t,i)=>[t.id,live.champ[i]/live.S])));
const html=text('dist/index.html'), png=fs.readFileSync(path.join(root,'dist','cup-odds.png'));
assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
assert(html.includes('https://jlmcnamara.github.io/berthbound/cup-odds.png'));
for(const row of p.rows){
  const i=F.teams.findIndex(t=>t.id===row.id);
  assert.equal(row.p,live.champ[i]/live.S);
  assert.equal(row.label,row.p===1?'100%':v.pct(row.p));
  assert(html.includes((row.name+' '+row.label).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;')));
}
console.log(p.checkpoints.length+' history checkpoints match recomputation; current title odds and 1200 x 630 social card metadata match.');
