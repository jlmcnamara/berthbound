// Run the browser's unchanged simulation on the published results, with no custom picks.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sources=['engine.js','playoff-engine.js','cup-presentation.js']
  .map(f=>fs.readFileSync(path.join(__dirname,'src',f),'utf8')).join('\n');
const data=vm.runInNewContext(sources+`
  const L=LEAGUES.find(l=>l.id==='mls-2026');
  const {errs,F}=validateFinal(L);
  if(errs.length) throw new Error(errs.join('; '));
  const P=L.playoffs, st=playoffState(F,P,{}), res=simulatePlayoffs(F,CUP_DEFAULTS);
  const byId=Object.fromEntries(F.teams.map((t,i)=>[t.id,{id:t.id,name:t.name,p:res.champ[i]/res.S}]));
  const rows=P.seeds.East.concat(P.seeds.West).filter(id=>st.alive.has(id)).map(id=>byId[id]).sort((a,b)=>b.p-a.p).slice(0,5)
    .map(r=>({...r,label:st.champion===r.id?'100%':pct(r.p)}));
  const timeline=[
    ['Before Wild Card',()=>false],
    ['After Wild Card',s=>s.round==='wc'],
    ['After Round One Game 1',(s,i)=>s.round==='wc'||s.round==='r1'&&i===0],
    ['After Round One Game 2',(s,i)=>s.round==='wc'||s.round==='r1'&&i<=1]
  ];
  const loaded=P.series.flatMap(s=>s.games.map((g,i)=>({s,g,i}))).filter(x=>x.g.played);
  if(loaded.some(({s,i})=>!timeline[3][1](s,i))) timeline.push(['Latest results',()=>true]);
  const checkpoints=timeline.map(([label,keep],n)=>{
    const games=loaded.filter(({s,i})=>keep(s,i));
    if(n>0&&!games.some(({s,i})=>!timeline[n-1][1](s,i))) return null;
    const playoff={...P,series:P.series.map(s=>({...s,games:s.games.map((g,i)=>keep(s,i)?g:{...g,played:null})}))};
    const run=simulatePlayoffs({...F,playoffs:playoff},CUP_DEFAULTS);
    const exact=playoffState(F,playoff,{});
    const date=games.map(({g})=>g.date).filter(Boolean).sort().at(-1)||null;
    return {label,date,out:[...exact.elim],champion:exact.champion,odds:Object.fromEntries(F.teams.map((t,i)=>[t.id,run.champ[i]/run.S]))};
  }).filter(Boolean);
  ({rows,asOf:P.asOf,sims:res.S,checkpoints});
`);
process.stdout.write(JSON.stringify(data));
