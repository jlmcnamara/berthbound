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
  const rows=F.teams.map((t,i)=>({id:t.id,name:t.name,p:res.champ[i]/res.S}))
    .filter(r=>st.alive.has(r.id)).sort((a,b)=>b.p-a.p).slice(0,5)
    .map(r=>({...r,label:st.champion===r.id?'100%':pct(r.p)}));
  ({rows,asOf:P.asOf,sims:res.S});
`);
process.stdout.write(JSON.stringify(data));
