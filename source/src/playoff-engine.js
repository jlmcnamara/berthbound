// PLAYOFF-ENGINE-START
// ---------- Playoff bracket engine ----------
// Data shape (P = league.playoffs):
//   seeds: {East:[id x9 in seed order], West:[...]}
//   series: [{id, conf, round:'wc'|'r1'|'cs'|'cf'|'cup', type:'single'|'bo3', a, b, from:[sid,sid], games:[{id, date, played:{hg,ag,pk}|null}]}]
//     a/b are fixed clubs (a = higher seed) or null when they come from earlier series ('from').
//     Game hosts are derived: bo3 = higher seed hosts G1 and G3; single = higher seed hosts (cup: more regular-season points).
//     played.pk is the club id that won a shootout, when the game was level after the final whistle.
//   rules: {wc:'pens', r1:'pens', cs:'et', cf:'et', cup:'et'}  'pens' = straight to a shootout, 'et' = 30 minutes extra time first.
const ROUNDS=['wc','r1','cs','cf','cup'];
const ROUND_LABEL={wc:'Wild Card',r1:'Round One',cs:'Conference Semifinals',cf:'Conference Finals',cup:'MLS Cup'};
function playoffRatings(L,opts){ const R=buildRatings(L,opts); const idx=Object.fromEntries(L.teams.map((t,i)=>[t.id,i])); return {R,idx}; }
function seedOf(P,id){ for(const c of Object.keys(P.seeds)){ const k=P.seeds[c].indexOf(id); if(k>=0) return {conf:c,seed:k+1}; } return null; }
// Higher seed: lower seed number in the same conference; across conferences (MLS Cup) more regular-season points, then wins, GD, GF.
function higher(L,P,x,y){
  const sx=seedOf(P,x),sy=seedOf(P,y);
  if(sx&&sy&&sx.conf===sy.conf) return sx.seed<sy.seed?x:y;
  const T=Object.fromEntries(L.teams.map(t=>[t.id,t])); const W=L.format.points.H[0];
  const k=t=>[t.w*W+t.d,t.w,t.gf-t.ga,t.gf]; const a=k(T[x]),b=k(T[y]);
  for(let i=0;i<4;i++){ if(a[i]!==b[i]) return a[i]>b[i]?x:y; } return x;
}
// A forced playoff game: 'H' or 'A' (who advances from that game), optionally with an exact 90-minute score 'H:2-1'.
function parseForcedPO(v){ if(!v) return null; const m=/^([HA])(?::(\d{1,2})-(\d{1,2}))?$/.exec(v); if(!m) return null; return {o:m[1],hg:m[2]!==undefined?+m[2]:null,ag:m[3]!==undefined?+m[3]:null}; }
function gameHosts(L,P,s,a,b,gi){ const hi=higher(L,P,a,b),lo=hi===a?b:a; if(s.type==='bo3') return gi===1?[lo,hi]:[hi,lo]; return [hi,lo]; }
// Every game slot gets a stable index so common random numbers line up across scenarios.
function gameSlots(P){ const out=[]; P.series.forEach(s=>{ const n=s.type==='bo3'?3:1; for(let g=0;g<n;g++) out.push({sid:s.id,g,id:s.id+'-g'+(g+1)}); }); return out; }
function simulatePlayoffs(L,opts){
  const P=L.playoffs; const {R,idx}=playoffRatings(L,opts); const n=L.teams.length; const S=opts.sims, seed=opts.seed;
  const slots=gameSlots(P); const ns=slots.length; const slotIdx=Object.fromEntries(slots.map((s,i)=>[s.id,i]));
  const sById=Object.fromEntries(P.series.map(s=>[s.id,s])); const nser=P.series.length;
  const reach={}; ROUNDS.forEach(r=>reach[r]=new Int32Array(n)); const champ=new Int32Array(n);
  const occN=new Int32Array(nser*n);                 // series k won by club i: occN[k*n+i]
  const gameWinN=new Int32Array(ns*n), gamePlayed=new Int32Array(ns);
  const champOf=new Int16Array(S); const slotOutcome=new Int8Array(S*ns).fill(-1); // 0 host advances, 1 visitor advances
  const forced=opts.forced||{};
  // Pre-resolve each series' fixed clubs, feeders, rules, real and forced results once.
  const plan=P.series.map((sr,k)=>({k,sr,a:sr.a?idx[sr.a]:-1,b:sr.b?idx[sr.b]:-1,
    fa:sr.from&&sr.from[0]?P.series.findIndex(x=>x.id===sr.from[0]):-1, fb:sr.from&&sr.from[1]?P.series.findIndex(x=>x.id===sr.from[1]):-1,
    et:P.rules[sr.round]==='et', bo3:sr.type==='bo3', round:sr.round,
    g:[0,1,2].slice(0,sr.type==='bo3'?3:1).map(g=>{ const gid=sr.id+'-g'+(g+1); const real=sr.games&&sr.games[g]&&sr.games[g].played; return {si:slotIdx[gid],real,fc:parseForcedPO(forced[gid])}; })}));
  const ids=L.teams.map(t=>t.id);
  // host order per pair is fixed by seeding, so cache it
  const hostCache=new Map();
  const hosts=(a,b,sr,g)=>{ const key=a*64+b+(g===1?4096:0)+(sr.type==='bo3'?8192:0); let h=hostCache.get(key); if(!h){ const [x,y]=gameHosts(L,P,sr,ids[a],ids[b],g); h=[idx[x],idx[y]]; hostCache.set(key,h); } return h; };
  const win=new Int16Array(nser);
  for(let s=0;s<S;s++){
    for(const p of plan){
      const a=p.a>=0?p.a:win[p.fa], b=p.b>=0?p.b:win[p.fb];
      reach[p.round][a]++; reach[p.round][b]++;
      let wa=0,wb=0; const need=p.bo3?2:1;
      for(let g=0;g<p.g.length&&wa<need&&wb<need;g++){
        const G=p.g[g], si=G.si; const h=hosts(a,b,p.sr,g); const home=h[0],away=h[1]; let adv;
        if(G.real){ const r=G.real; adv=r.hg>r.ag?home:r.ag>r.hg?away:idx[r.pk]; }
        else if(G.fc){ adv=G.fc.o==='H'?home:away; }
        else{
          const rnd=subRng(seed,s,5000+si);
          const lh=R.avg*R.att[home]*R.def[away]*R.h, la=R.avg*R.att[away]*R.def[home]*R.a;
          let hg=poisson(lh,rnd), ag=poisson(la,rnd);
          if(hg===ag&&p.et){ hg+=poisson(lh/3,rnd); ag+=poisson(la/3,rnd); }
          adv=hg>ag?home:ag>hg?away:(rnd()<0.5?home:away);
        }
        if(adv===a) wa++; else wb++;
        gamePlayed[si]++; gameWinN[si*n+adv]++; slotOutcome[s*ns+si]=adv===home?0:1;
      }
      const w=wa>wb?a:b; win[p.k]=w; occN[p.k*n+w]++;
      if(p.round==='cup'){ champ[w]++; champOf[s]=w; }
    }
  }
  // Friendly views keyed by club id for the page
  const occ={}; P.series.forEach((sr,k)=>{ occ[sr.id]={}; for(let i=0;i<n;i++) if(occN[k*n+i]) occ[sr.id][ids[i]]=occN[k*n+i]; });
  const gameWin=slots.map((_,si)=>{ const o={}; for(let i=0;i<n;i++) if(gameWinN[si*n+i]) o[ids[i]]=gameWinN[si*n+i]; return o; });
  return {S,n,slots,reach,champ,occ,gameWin,gamePlayed,champOf,slotOutcome,sById};
}
// Exact bracket state from games already played: who is through, who is out, and what each open game looks like.
function playoffState(L,P,forced){
  const out={}, through={}, alive=new Set(), elim=new Set(); forced=forced||{};
  P.seeds.East.concat(P.seeds.West).forEach(id=>alive.add(id));
  const open=[];
  for(const sr of P.series){
    const a=sr.a??through[sr.from[0]]??null, b=sr.b??through[sr.from[1]]??null;
    let wa=0,wb=0; const need=sr.type==='bo3'?2:1; const games=sr.type==='bo3'?3:1; const log=[];
    for(let g=0;g<games;g++){
      const gm=sr.games&&sr.games[g]; const gid=sr.id+'-g'+(g+1);
      if(wa>=need||wb>=need) break;
      if(!a||!b){ log.push({gid,g,pending:true,date:gm&&gm.date}); continue; }
      const [home,away]=gameHosts(L,P,sr,a,b,g);
      if(gm&&gm.played){ const r=gm.played; const adv=r.hg>r.ag?home:r.ag>r.hg?away:r.pk; if(adv===a) wa++; else wb++; log.push({gid,g,home,away,played:r,adv,date:gm.date}); continue; }
      const fc=parseForcedPO(forced[gid]);
      if(fc){ const adv=fc.o==='H'?home:away; if(adv===a) wa++; else wb++; log.push({gid,g,home,away,forced:fc,adv,date:gm&&gm.date}); continue; }
      log.push({gid,g,home,away,open:true,date:gm&&gm.date}); open.push({gid,sid:sr.id,round:sr.round,g,home,away,date:gm&&gm.date,ifNeeded:sr.type==='bo3'&&g===2});
    }
    let w=null; if(a&&b&&(wa>=need||wb>=need)){ w=wa>wb?a:b; const l=w===a?b:a; through[sr.id]=w; elim.add(l); alive.delete(l); }
    out[sr.id]={a,b,wa,wb,winner:w,log};
  }
  return {series:out,open,alive,elim,champion:through.cup||null};
}
// PLAYOFF-ENGINE-END
