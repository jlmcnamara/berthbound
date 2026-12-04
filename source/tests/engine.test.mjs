// Berthbound engine tests. Run: node tests/engine.test.mjs  (from berthbound-site/)
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const src=fs.readFileSync(new URL('../src/engine.js',import.meta.url),'utf8')+'\n'+fs.readFileSync(new URL('../src/playoff-engine.js',import.meta.url),'utf8')+'\n;globalThis.__x={LEAGUES,simulate,statuses,validateSnapshot,finalLeague,validateFinal,simulatePlayoffs,playoffState,gameSlots,higher,parseForced};';
const ctx={}; vm.createContext(ctx); vm.runInContext(src,ctx); const X=ctx.__x; const L=X.LEAGUES[0];
let n=0; const t=(name,fn)=>{ fn(); n++; console.log('ok',name); };
t('pre-Decision Day snapshot passes its data check',()=>assert.deepEqual([...X.validateSnapshot(L)],[]));
t('snapshot plus real Decision Day scores equals the official final table and seeds',()=>{ const v=X.validateFinal(L); assert.deepEqual([...v.errs],[]); });
t('Nashville 77 points, Supporters Shield',()=>{ const F=X.finalLeague(L); const nsh=F.teams.find(t=>t.id==='NSH'); assert.equal(nsh.w*3+nsh.d,77); const best=F.teams.reduce((a,b)=>(b.w*3+b.d)>(a.w*3+a.d)?b:a); assert.equal(best.id,'NSH'); });
t('real results replayed in the what-if: every club In/Out exactly as seeded',()=>{ const st=X.statuses(L,L.realResults).teams; for(const c of ['East','West']) L.playoffs.seeds[c].forEach(id=>assert.equal(st[id].status,'in',id)); assert.equal(st.LA.status,'out'); assert.equal(st.MIN.status,'out'); });
const F=X.finalLeague(L); const opts={model:'ratings',homeEdge:10,sims:20000,seed:20261114,forced:{}};
// Bracket-structure tests run on the bracket with no games played, so they stay valid as real results are loaded.
const F0={...F,playoffs:{...F.playoffs,series:F.playoffs.series.map(sr=>({...sr,games:(sr.games||[]).map(({played,...g})=>g)}))}};
const R=X.simulatePlayoffs(F0,opts); const idx=Object.fromEntries(F.teams.map((t,i)=>[t.id,i]));
t('title odds sum to 1 and only the 18 playoff clubs can win',()=>{ let s=0; F.teams.forEach((tm,i)=>{ s+=R.champ[i]; if(!L.playoffs.seeds.East.concat(L.playoffs.seeds.West).includes(tm.id)) assert.equal(R.champ[i],0); }); assert.equal(s,R.S); });
t('each round has the right number of clubs per season',()=>{ const want={wc:4,r1:16,cs:8,cf:4,cup:2}; for(const [r,k] of Object.entries(want)){ const tot=[...R.reach[r]].reduce((a,b)=>a+b,0); assert.equal(tot,k*R.S,r); } });
t('seeds 1 to 7 are in Round One every season; 8 and 9 are not certain',()=>{ ['NSH','CLB','VAN','POR'].forEach(id=>assert.equal(R.reach.r1[idx[id]],R.S)); assert.ok(R.reach.r1[idx.ORL]<R.S&&R.reach.r1[idx.ORL]>0); });
t('forcing a game sticks and moves only that game',()=>{ const R2=X.simulatePlayoffs(F0,{...opts,forced:{'wcW-g1':'A'}}); assert.equal(R2.reach.r1[idx.RSL],R2.S); assert.equal(R2.reach.r1[idx.SEA],0); const g=X.gameSlots(F0.playoffs).findIndex(s=>s.id==='r1E3-g1'); assert.deepEqual({...R2.gameWin[g]},{...R.gameWin[g]}); });
t('bracket state: no games played, 4 Wild Card or Round One openers fully known plus G2/G3',()=>{ const st=X.playoffState(F0,F0.playoffs,{}); assert.equal(st.alive.size,18); assert.equal(st.champion,null); assert.ok(st.open.some(o=>o.gid==='wcE-g1')); assert.ok(!st.open.some(o=>o.gid==='r1E1-g1')); });
t('Round One hosts: higher seed hosts G1 and G3',()=>{ const st=X.playoffState(F0,F0.playoffs,{}); const g=st.series.r1W3.log; assert.equal(g[0].home,'STL'); assert.equal(g[1].home,'LAFC'); assert.equal(g[2].home,'STL'); });
t('MLS Cup host is the better regular-season record',()=>{ assert.equal(X.higher(F,F.playoffs,'VAN','NSH'),'NSH'); assert.equal(X.higher(F,F.playoffs,'DAL','NE'),'NE'); /* both 58 points, NE has more wins */ });
t('deterministic for a fixed seed',()=>{ const R3=X.simulatePlayoffs(F0,opts); assert.deepEqual([...R3.champ],[...R.champ]); });
// Real results loaded in the data: decided series stick, tied series still open.
const RL=X.simulatePlayoffs(F,opts); const SL=X.playoffState(F,F.playoffs,{});
t('loaded results: Wild Card winners CIN and RSL in Round One every season',()=>{ ['CIN','RSL'].forEach(id=>assert.equal(RL.reach.r1[idx[id]],RL.S,id)); ['ORL','SEA'].forEach(id=>assert.equal(RL.reach.r1[idx[id]],0,id)); });
t('loaded results: CIN, CLB, CLT, VAN and DAL won their series 2-0',()=>{ for(const [sid,w] of [['r1E1','CIN'],['r1E2','CLB'],['r1E4','CLT'],['r1W1','VAN'],['r1W2','DAL']]){ assert.equal(SL.series[sid].winner,w,sid); assert.equal(RL.reach.cs[idx[w]],RL.S,w); } ['NSH','MIA','CHI','RSL','POR'].forEach(id=>assert.equal(RL.reach.cs[idx[id]],0,id)); });
// Holds for whatever results are loaded, so it does not break each time a new final is added. The pinned Game 3 check lives in results.test.mjs.
t('loaded results: every series is decided exactly when a club has the wins, and an undecided series still has an open game',()=>{ for(const sr of F.playoffs.series){ const s=SL.series[sr.id]; const need=sr.type==='bo3'?2:1; assert.equal(!!s.winner,s.wa>=need||s.wb>=need,sr.id); const open=SL.open.some(o=>o.sid===sr.id); if(s.winner) assert.ok(!open,sr.id); else if(s.a&&s.b) assert.ok(open,sr.id); } });
const top=F.teams.map((tm,i)=>[tm.id,RL.champ[i]/RL.S]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
console.log('title odds:',top.map(([k,v])=>k+' '+(v*100).toFixed(1)).join(', '));
console.log(n+' tests passed');
