// Render test: loads index.html and preview.html in jsdom, checks both views render with no errors and the controls work.
// Run: NODE_PATH=<dir with jsdom> node tests/render.test.cjs
const fs=require('fs'), path=require('path'); const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.join(__dirname,'..'); let fails=0; const ok=(c,m)=>{ console.log((c?'PASS ':'FAIL ')+m); if(!c) fails++; };
function load(file,hash,{pristine=false}={}){
  let html=fs.readFileSync(path.join(root,file),'utf8');
  if(!/<html/i.test(html)) html='<!doctype html><html><head></head><body>'+html+'</body></html>';
  html=html.replace(/<link[^>]+fonts\.googleapis[^>]*>/g,'');
  if(pristine) html=html.replace('// ---------- Boot ----------', "LEAGUES[0].playoffs.series.forEach(s=>s.games.forEach(g=>delete g.played));\n// ---------- Boot ----------");
  const errors=[]; const vc=new VirtualConsole(); vc.on('jsdomError',e=>errors.push(String(e&&e.message||e))); vc.on('error',e=>errors.push(String(e)));
  const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://example.test/'+(hash||''),virtualConsole:vc,pretendToBeVisual:true,
    beforeParse(w){ w.scrollTo=()=>{}; }});
  return {dom,w:dom.window,d:dom.window.document,errors};
}
const click=(w,el)=>el?.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const change=(w,el,v)=>{ el.value=v; el.dispatchEvent(new w.Event('change',{bubbles:true})); };

// 1. Full site, playoffs view by default
let {w,d,errors}=load('index.html','',{pristine:true});
ok(errors.length===0,'index loads with no script errors '+errors.slice(0,2).join(' | '));
ok(d.querySelector('h1').textContent==='Who lifts MLS Cup?','playoff headline: '+d.querySelector('h1').textContent);
ok(d.querySelectorAll('.cuprow').length===18,'Cup odds list has 18 clubs');
ok(d.querySelectorAll('.scard').length===2*(1+4+2+1),'bracket has 16 series cards');
ok(d.querySelectorAll('.bgrid').length===2,'two conference brackets');
const gms=d.querySelectorAll('.gm'); ok(gms.length===20,'20 pickable games before kickoff (2 Wild Card + 18 Round One), got '+gms.length);
ok(!d.querySelector('.snap.bad'),'final table passes its data check');
ok(d.querySelectorAll('table.fin tbody tr').length===30,'final table lists 30 clubs');
ok(/Nashville SC/.test(d.querySelector('.standfirst').textContent)&&/77 points/.test(d.querySelector('.standfirst').textContent),'standfirst names the Shield winner and 77 points');
// pick ORL to win the East Wild Card: Round One NSH series becomes pickable
const btn=d.querySelector('.gm .toggles button[data-gid="wcE-g1"][data-club="ORL"]'); ok(!!btn,'ORL Wild Card pick button exists'); click(w,btn);
ok(d.querySelector('.gm .toggles button[data-gid="wcE-g1"][data-club="ORL"]').getAttribute('aria-pressed')==='true','ORL pick is pressed');
ok(d.querySelectorAll('.gm').length===23,'NSH v ORL games open after the pick (23 rows), got '+d.querySelectorAll('.gm').length);
ok([...d.querySelectorAll('.cuprow')].find(r=>r.dataset.club==='CIN').classList.contains('gone'),'CIN shows as out after the pick');
ok(/Clear picks \(1\)/.test(d.querySelector('#clearPicks').textContent),'clear button counts 1 pick');
ok(/pick=wcE-g1\.ORL/.test(w.location.hash),'share hash carries the pick: '+w.location.hash);
// switch the Wild Card pick to CIN: picks for NSH v ORL games drop
click(w,d.querySelector('.gm .toggles button[data-gid="r1E1-g1"][data-club="NSH"]'));
ok(/\(2\)/.test(d.querySelector('#clearPicks').textContent),'two picks');
click(w,d.querySelector('.gm .toggles button[data-gid="wcE-g1"][data-club="CIN"]'));
ok(/\(2\)/.test(d.querySelector('#clearPicks').textContent),'NSH pick survives when the Wild Card winner changes (NSH still hosts)');
// focus change via Cup list
click(w,[...d.querySelectorAll('.cuprow')].find(r=>r.dataset.club==='VAN'));
ok(d.querySelector('#poFocusSel').value==='VAN','tapping a Cup row follows that club');
change(w,d.querySelector('#gmOrder'),'lev'); ok(/Ranked by how much/.test(d.querySelector('.fxgroup h3').textContent),'order by swing works');
click(w,d.querySelector('#clearPicks')); ok(d.querySelectorAll('.gm').length===20,'clear picks restores 20 games');
// switch to Decision Day view
click(w,d.querySelector('#tab-dd'));
ok(d.querySelector('h1').textContent==='Replay the race for the nine','Decision Day view renders');
ok(d.querySelectorAll('.fx').length===15,'15 Decision Day fixtures');
click(w,d.querySelector('#realBtn'));
ok(/The real Decision Day/.test(d.querySelector('#snap').textContent),'real scores load and the banner says so');
const pills=[...d.querySelectorAll('tr.team')].reduce((o,tr)=>{ o[tr.dataset.team]=tr.querySelector('.pill').textContent; return o; },{});
ok(pills.LA==='Out'&&pills.MIN==='Out'&&pills.POR!=='Out'&&pills.SEA!=='Out','real scores: LA and MIN out, POR and SEA in');
ok(/v=dd/.test(w.location.hash),'hash switches to the replay');
ok(errors.length===0,'no script errors after interaction '+errors.slice(0,2).join(' | '));

// Live data, without a fixture rewrite.
({w,d,errors}=load('index.html','#v=po&club=LAFC'));
ok(errors.length===0,'current data renders with no script errors');
ok(d.querySelectorAll('.race-rows .cuprow').length>=5,'first view has at least five ranked clubs');
ok(d.querySelector('.race-rows [data-club="LAFC"][aria-current="true"]'),'followed club is visible in the ranked view');
ok(d.querySelector('.race-history')?.textContent.includes('Before Wild Card'),'archive includes the opening checkpoint');
const quick=d.querySelector('.next-buttons [data-gid]');
if(quick){
  const gid=quick.dataset.gid, club=quick.dataset.club;
  click(w,quick);
  ok(w.location.hash.includes('pick='+gid+'.'+club),'quick pick keeps the existing hash syntax');
  ({w,d,errors}=load('index.html',w.location.hash));
  ok(d.querySelector('button[data-gid="'+gid+'"][data-club="'+club+'"][aria-pressed=true]'),'quick pick restores from a shared URL');
}
ok(/^Playoffs so far: -?\d+\.\d% \(\d+-\d+ host goals, \d+ games?\)$/.test(d.querySelector('#edgeRef')?.textContent||''),'playoffs view shows live playoffs-so-far home edge reference');

// 2. Old share link opens the replay
({w,d,errors}=load('index.html','#club=LA&set=f17.H.2-1'));
ok(d.querySelector('#tab-dd').getAttribute('aria-selected')==='true'&&/\(1\)/.test(d.querySelector('#resetBtn').textContent),'old share link opens the replay with its result');
ok(d.querySelector('#edgeRef')?.textContent==='2026 regular season: 13.5% (940-717 host goals, 510 games)','regular-season view shows 2026 regular-season home edge reference');

// 3. Artifact preview build
({w,d,errors}=load('preview.html'));
ok(errors.length===0,'preview loads with no script errors '+errors.slice(0,2).join(' | '));
ok(!d.querySelector('#shareBtn'),'preview has no share button');
ok(!d.querySelector('.sitefoot nav'),'preview has no site links');
ok(w.location.hash==='#playoffs','preview uses a plain #playoffs hash');
click(w,d.querySelector('#tab-dd')); ok(w.location.hash==='#decision-day','preview replay uses #decision-day');
({w,d,errors}=load('preview.html','#decision-day')); ok(d.querySelector('#tab-dd').getAttribute('aria-selected')==='true','preview opens straight to #decision-day');
console.log(fails?fails+' FAILED':'ALL PASS'); process.exit(fails?1:0);
