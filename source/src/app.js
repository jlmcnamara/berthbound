// ---------- App state and rendering ----------
// Two views over one league: 'po' (MLS Cup Playoffs odds from the final table) and 'dd' (Decision Day replay).
const PREVIEW=/*PREVIEW*/false;
const state={leagueId:'mls-2026',view:'po',focus:'LA',poFocus:'LAFC',...CUP_DEFAULTS,
  forced:{},picks:{},fxOrder:'date',gmOrder:'date',res:null,poRes:null,poSt:null,poConv:{}};
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// Zero simulated successes is not elimination, so the simulation alone never prints 0% or 100%;
// only exact arithmetic or the real bracket can (see sure() and poPct()).
function sure(p,status){ if(status==='in') return '100%'; if(status==='out') return '0%'; return pct(p); }
// Resolved once from the viewer's browser. Date-only fixture notes have no invented kickoff.
const VIEWER_ZONE=Intl.DateTimeFormat().resolvedOptions().timeZone;
function fmtLocal(iso,opts){
  const date=new Date(iso);
  return Number.isFinite(+date)?date.toLocaleString('en-US',{...opts,timeZone:VIEWER_ZONE}):iso;
}
function fmtWhen(iso){ return fmtLocal(iso,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}); }
function fmtDay(iso){ return fmtLocal(iso,{weekday:'short',month:'short',day:'numeric'}); }
function fmtDate(iso){ return fmtLocal(iso,{weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}); }
function pctAt(p){ return Math.round(p*1000)/10; }
const SHORT={NSH:'Nashville',NE:'New England',MIA:'Miami',CHI:'Chicago',CLT:'Charlotte',PHI:'Philadelphia',CIN:'Cincinnati',CLB:'Columbus',ORL:'Orlando',RBNY:'Red Bulls',NYC:'NYCFC',TOR:'Toronto',DC:'D.C. United',ATL:'Atlanta',MTL:'Montréal',
  VAN:'Vancouver',DAL:'Dallas',SJ:'San Jose',STL:'St. Louis',HOU:'Houston',LAFC:'LAFC',LA:'LA Galaxy',COL:'Colorado',SEA:'Seattle',RSL:'Real Salt Lake',POR:'Portland',SD:'San Diego',MIN:'Minnesota',ATX:'Austin',SKC:'Sporting KC'};
const short=id=>SHORT[id]||id;
function league(){ return LEAGUES.find(l=>l.id===state.leagueId); }

// ---------- Share links and view routing ----------
// Plain names route views everywhere: #playoffs, #decision-day.
// The full site also carries scenarios: #v=po&club=NSH&pick=wcE-g1.ORL  and  #v=dd&club=LA&set=f17.H.2-1 (old links without v= open the replay).
function readHash(){
  const L=league(); if(!L||L.status!=='live') return false; const h=(location.hash||'').replace(/^#/,'');
  if(h==='playoffs'){ const ch=state.view!=='po'; state.view='po'; return ch; }
  if(h==='decision-day'){ const ch=state.view!=='dd'; state.view='dd'; return ch; }
  if(!h||h.indexOf('=')<0) return false;
  const q=new URLSearchParams(h); let changed=false; const v=q.get('v')||(q.get('set')?'dd':null);
  if(v==='po'||v==='dd'){ state.view=v; changed=true; }
  const club=q.get('club');
  if(state.view==='dd'){
    if(club&&L.teams.some(t=>t.id===club)){ state.focus=club; changed=true; }
    const set=q.get('set'); if(set){ const fx=new Set(L.fixtures.map(f=>f.id)); const forced={};
      for(const part of set.split(',')){ const [id,o,sc]=part.split('.'); const val=o+(sc?':'+sc:''); if(fx.has(id)&&parseForced(val)) forced[id]=val; }
      state.forced=forced; changed=true; }
  } else {
    const seeded=L.playoffs.seeds.East.concat(L.playoffs.seeds.West);
    if(club&&seeded.includes(club)){ state.poFocus=club; changed=true; }
    const pick=q.get('pick'); if(pick!==null){ const picks={}; for(const part of pick.split(',')){ const [gid,c]=part.split('.'); if(gid&&c&&seeded.includes(c)) picks[gid]=c; } state.picks=picks; changed=true; }
  }
  return changed;
}
function hashFor(){
  if(PREVIEW) return state.view==='dd'?'#decision-day':'#playoffs';
  if(state.view==='dd'){ const parts=Object.entries(state.forced).map(([id,v])=>{ const [o,sc]=v.split(':'); return id+'.'+o+(sc?'.'+sc:''); });
    return '#v=dd&club='+encodeURIComponent(state.focus)+(parts.length?'&set='+parts.join(','):''); }
  const parts=Object.entries(state.picks).map(([g,c])=>g+'.'+c);
  return '#v=po&club='+encodeURIComponent(state.poFocus)+(parts.length?'&pick='+parts.join(','):'');
}
function writeHash(){ try{ if(location.hash!==hashFor()) history.replaceState(null,'',hashFor()); }catch(e){} }
function bindShare(L,text){
  const sb=$('#shareBtn'); if(!sb) return; sb.addEventListener('click',async()=>{ writeHash(); const url=location.href; const msg=$('#shareMsg');
    try{ if(navigator.share){ await navigator.share({title:'Berthbound',text,url}); return; } await navigator.clipboard.writeText(url); if(msg) msg.textContent='Link copied.'; }
    catch(e){ if(e&&e.name==='AbortError') return; if(msg) msg.textContent='Copy this link: '+url; } });
}

// ---------- Shared chrome ----------
function renderNav(){
  const live=LEAGUES.filter(l=>l.status==='live'); $('#leagueNav').hidden=live.length<2;
  $('#leagueNav').innerHTML=live.map(l=>`<button type="button" data-league="${l.id}" aria-pressed="${l.id===state.leagueId}" class="${l.status}">${esc(l.name)}</button>`).join('');
}
function renderViews(L){
  const box=$('#views'); if(!box) return; const has=!!L.playoffs;
  box.hidden=!has; if(!has) return;
  const tabs=[['po','Cup Playoffs'],['dd','Decision Day replay']];
  box.innerHTML=tabs.map(([k,lbl])=>`<button type="button" role="tab" id="tab-${k}" aria-selected="${state.view===k}" aria-controls="app" tabindex="${state.view===k?0:-1}" data-view="${k}">${esc(lbl)}</button>`).join('');
  const selectView=k=>{ if(state.view===k) return; state.view=k; ensureRun(); render(); $('#tab-'+k).focus({preventScroll:true}); window.scrollTo&&window.scrollTo({top:0}); };
  $('#app').setAttribute('aria-labelledby','tab-'+state.view);
  box.querySelectorAll('button').forEach(b=>{
    b.addEventListener('click',()=>selectView(b.dataset.view));
    b.addEventListener('keydown',e=>{ const k=({ArrowLeft:b.dataset.view==='po'?'dd':'po',ArrowRight:b.dataset.view==='po'?'dd':'po',Home:'po',End:'dd'})[e.key]; if(k){ e.preventDefault(); selectView(k); } });
  });
}
const REG_HOME_REF={'mls-2026':{games:510,hg:940,ag:717,label:'2026 regular season'}};
function homeEdgeRef(L){
  if(state.view==='po'&&L&&L.playoffs){
    let games=0,hg=0,ag=0;
    for(const sr of L.playoffs.series) for(const gm of sr.games||[]) if(gm&&gm.played){ games++; hg+=gm.played.hg; ag+=gm.played.ag; }
    if(games>0&&hg+ag>0){ const p=(((hg-ag)/(hg+ag))*100).toFixed(1); return `Playoffs so far: ${p}% (${hg}-${ag} host goals, ${games} ${games===1?'game':'games'})`; }
  }
  const r=L&&REG_HOME_REF[L.id];
  if(!r||!(r.hg+r.ag)) return '';
  const p=(((r.hg-r.ag)/(r.hg+r.ag))*100).toFixed(1);
  return `${r.label}: ${p}% (${r.hg}-${r.ag} host goals, ${r.games} games)`;
}
function controlsCommon(L){
  const ref=homeEdgeRef(L);
  return `<div class="ctl"><label for="modelSel">Match model</label><select id="modelSel"><option value="ratings" ${state.model==='ratings'?'selected':''}>Strength from goals for and against</option><option value="even" ${state.model==='even'?'selected':''}>Every club equal (home edge only)</option></select></div>
    <div class="ctl"><label for="edgeRng">Home edge <span class="num" id="edgeVal">${state.homeEdge}%</span></label><div class="row"><input type="range" id="edgeRng" min="0" max="30" step="1" value="${state.homeEdge}"></div>${ref?`<div class="ref" id="edgeRef">${esc(ref)}</div>`:''}</div>
    <div class="ctl"><label for="simsSel">Simulations</label><select id="simsSel">${[5000,20000,50000].map(v=>`<option value="${v}" ${v===state.sims?'selected':''}>${v.toLocaleString('en-US')}</option>`).join('')}</select></div>`;
}
function bindCommon(){
  $('#modelSel').addEventListener('change',e=>{ state.model=e.target.value; rerunAll(); render(); });
  $('#edgeRng').addEventListener('input',e=>{ $('#edgeVal').textContent=e.target.value+'%'; });
  $('#edgeRng').addEventListener('change',e=>{ state.homeEdge=+e.target.value; rerunAll(); render(); });
  $('#simsSel').addEventListener('change',e=>{ state.sims=+e.target.value; rerunAll(); render(); });
  $('#rerunBtn').addEventListener('click',()=>{ state.seed=(state.seed*31+7)%2147483647; rerunAll(); render(); });
}
function shareBtn(){ return PREVIEW?'':`<button type="button" id="shareBtn">Share this scenario</button>`; }

// ---------- Runs ----------
function run(){ const L=league(); if(L.status!=='live') return; L._errs=validateSnapshot(L); if(L._errs.length){ state.res=null; return; } state.res=simulate(L,{model:state.model,homeEdge:state.homeEdge,sims:state.sims,seed:state.seed,forced:state.forced}); }
function fin(L){ if(!L._fin) L._fin=validateFinal(L); return L._fin; }
// Picks are stored as the club that advances from a game; the engine wants H or A for that game's host.
// Hosts depend on earlier picks (who won the Wild Card decides Round One), so resolve in passes until stable.
function resolvePicks(F,P){
  let conv={}, st=null;
  for(let it=0;it<10;it++){
    st=playoffState(F,P,conv); const next={};
    for(const sr of P.series){ for(const e of st.series[sr.id].log){ const c=state.picks[e.gid]; if(!c||!e.home||e.played) continue; if(c===e.home) next[e.gid]='H'; else if(c===e.away) next[e.gid]='A'; } }
    if(JSON.stringify(next)===JSON.stringify(conv)) break; conv=next;
  }
  st=playoffState(F,P,conv);
  for(const k of Object.keys(state.picks)) if(!(k in conv)) delete state.picks[k];
  return {conv,st};
}
function runPO(){
  const L=league(); if(!L.playoffs){ state.poRes=null; return; } const {errs,F}=fin(L); if(errs.length){ state.poRes=null; return; }
  const {conv,st}=resolvePicks(F,L.playoffs); state.poConv=conv; state.poSt=st;
  state.poRes=simulatePlayoffs(F,{model:state.model,homeEdge:state.homeEdge,sims:state.sims,seed:state.seed,forced:conv});
}
function ensureRun(){ if(state.view==='dd'){ if(!state.res) run(); } else if(!state.poRes) runPO(); }
function rerunAll(){ state.res=null; state.poRes=null; ensureRun(); }

function render(){
  const L=league(); renderNav(); renderViews(L);
  if(L.status!=='live'){ $('#asof').textContent='Format spec ready, data not loaded'; $('#app').innerHTML=renderPlanned(L); return; }
  if(state.view==='dd'||!L.playoffs) renderDD(L); else renderPO(L);
}

// ===================== Playoffs view =====================
function seedLabel(P,id){ const s=seedOf(P,id); return s?s.conf[0]+s.seed:''; }
function gameInfo(P,sid,g){ const sr=P.series.find(x=>x.id===sid); const gm=sr&&sr.games&&sr.games[g]; return gm||{}; }
function gameWhen(gm,full){ return gm.date?(full?fmtWhen(gm.date):fmtDay(gm.date)):(gm.day||''); }
function poLev(res,si,fi){ const ns=res.slots.length; const c=[0,0],k=[0,0]; for(let s=0;s<res.S;s++){ const o=res.slotOutcome[s*ns+si]; if(o<0) continue; c[o]++; if(res.champOf[s]===fi) k[o]++; } return {p:[c[0]?k[0]/c[0]:null,c[1]?k[1]/c[1]:null],played:c[0]+c[1]}; }
function roundOf(st,P,id){ // deepest round the club has a confirmed place in
  let best=null; for(const sr of P.series){ const s=st.series[sr.id]; if(s.a===id||s.b===id) best=sr.round; } return best; }
function poPct(p,id,round,st,P){
  if(st.elim.has(id)) return '0%';
  if(round==='champ'){ if(st.champion===id) return '100%'; return pct(p); }
  const placed=roundOf(st,P,id); if(placed&&ROUNDS.indexOf(placed)>=ROUNDS.indexOf(round)) return '100%';
  return pct(p);
}
function poHeadline(L,F,P,res,st){
  const idx=Object.fromEntries(F.teams.map((t,i)=>[t.id,i]));
  if(st.champion) return {h:`${short(st.champion)} win MLS Cup`,top:[]};
  const top=P.seeds.East.concat(P.seeds.West).filter(id=>!st.elim.has(id)).map(id=>({id,p:res.champ[idx[id]]/res.S})).sort((a,b)=>b.p-a.p);
  const [a,b]=top; let h;
  if(a.p>=0.3&&a.p+b.p>=0.5) h=`${short(a.id)} and ${short(b.id)}, then the field`;
  else if(a.p>=0.3) h=`${short(a.id)}, then the field`;
  else h=`${short(a.id)} lead an open field`;
  return {h,top};
}
function poStage(P,st){
  const played=P.series.some(sr=>(sr.games||[]).some(g=>g.played));
  if(st.champion) return 'Final';
  if(!played) return 'Before the Wild Card';
  for(const r of ROUNDS){ const live=P.series.filter(sr=>sr.round===r).some(sr=>!st.series[sr.id].winner); if(live) return ROUND_LABEL[r]+' under way'; }
  return 'Under way';
}
function renderPOSnap(L,F,P,errs){
  const box=$('#snap');
  if(errs.length){ box.innerHTML=`<div class="snap bad"><b>Odds paused: the final table failed its data check.</b> <span>${esc(errs[0])}${errs.length>1?` (and ${errs.length-1} more)`:''}</span></div>`; return; }
  const anyPlayed=P.series.some(sr=>(sr.games||[]).some(g=>g.played));
  const started=Date.now()>=Date.parse(P.firstKickoff);
  if(started&&!anyPlayed){ box.innerHTML=`<div class="snap warn"><b>Odds as of ${esc(fmtDate(P.asOf))}, before any playoff game. Playoff results are not loaded yet.</b> <span>The Wild Card kicked off ${esc(fmtWhen(P.firstKickoff))}. These odds are from before the first game; set results below to bring the bracket up to date, or check back once the scores are in.</span></div>`; return; }
  box.innerHTML=`<div class="snap"><b>Odds as of ${esc(fmtDate(P.asOf))}.</b> <span>${anyPlayed?'Results loaded through '+esc(P.resultsThrough||'the latest game')+'.':'The bracket is set and no playoff games have been played.'}</span> <span>First kickoff ${esc(fmtWhen(P.firstKickoff))}.</span></div>`;
}
function renderPO(L){
  const {errs,F}=fin(L); const P=L.playoffs;
  $('#asof').textContent='Data as of '+fmtDate(P.asOf);
  renderPOSnap(L,F,P,errs);
  if(errs.length||!state.poRes){ $('#app').innerHTML=`<p class="method">Odds will return once the final table passes its data check.</p>`; return; }
  const res=state.poRes, st=state.poSt; const idx=Object.fromEntries(F.teams.map((t,i)=>[t.id,i]));
  const seeded=P.seeds.East.concat(P.seeds.West); if(!seeded.includes(state.poFocus)) state.poFocus=P.seeds.West[0];
  const fid=state.poFocus, fi=idx[fid], ft=F.teams[fi];
  const {top}=poHeadline(L,F,P,res,st);
  const sh=P.shield, shT=F.teams[idx[sh]], W=L.format.points.H[0];
  const shPts=shT.w*W+shT.d;
  const nPicks=Object.keys(state.picks).length;
  const lead=top.length?`${short(top[0].id)} win MLS Cup in ${pct(top[0].p)} of ${res.S.toLocaleString('en-US')} simulated playoffs${top[1]?`, ${short(top[1].id)} in ${pct(top[1].p)}`:''}.`:'';
  const standfirst=`The regular season is done. ${shT.name} won the Supporters’ Shield with ${shPts} points, a league record, and the eighteen-club bracket is set. ${lead} ${nPicks?`That includes the ${nPicks} result${nPicks>1?'s':''} you picked.`:'Pick who advances from any Wild Card or Round One game and the whole bracket recomputes.'}`;
  const tiles=[['r1','Round One',P.roundDates.r1],['cs','Conf. semifinal',P.roundDates.cs],['cf','Conf. final',P.roundDates.cf],['cup','MLS Cup final',P.roundDates.cup],['champ','Lifts the Cup','Wins the final']];
  const tileVal=k=>{ const p=k==='champ'?res.champ[fi]/res.S:res.reach[k][fi]/res.S; return {p,txt:poPct(p,fid,k,st,P)}; };
  let html=`<section class="hero pohero" aria-labelledby="cupRaceTitle">
    ${renderCupOdds(L,F,P,res,st,idx)}
    <div class="story">${renderNextPick(F,P,res,st,fid)}
    <div><div class="pick"><label for="poFocusSel">Follow</label><select id="poFocusSel">${['East','West'].map(c=>`<optgroup label="${c}ern Conference">${P.seeds[c].map((id,k)=>`<option value="${id}" ${id===fid?'selected':''}>${k+1}. ${esc(F.teams[idx[id]].name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div class="tiles">${tiles.map(([k,lbl,sub],i)=>{ const v=tileVal(k); return `<div class="tile ${i===4?'red':''}"><div class="lbl">${esc(lbl)}</div><div class="val num">${v.txt}</div><div class="sub">${esc(sub||(st.elim.has(fid)?'Eliminated':'Dec 18'))}</div></div>`; }).join('')}</div></div>
      ${renderCupOdds(L,F,P,res,st,idx,true)}
      <p class="standfirst">${esc(standfirst)}</p>
    </div></section>`;
  html+=`<div class="controls">${controlsCommon(L)}<div class="actions">${shareBtn()}<button type="button" id="rerunBtn">Reshuffle</button><button type="button" id="clearPicks" class="btn-primary" ${nPicks?'':'disabled'}>Clear picks${nPicks?` (${nPicks})`:''}</button></div></div>`;
  html+=`<section><div class="sechead"><h2>The bracket</h2><div class="sub">Each card shows who wins that matchup, from ${res.S.toLocaleString('en-US')} simulated playoffs. <span id="shareMsg" class="msg" aria-live="polite"></span></div></div>
    <div class="bracket">${['East','West'].map(c=>renderBracketConf(L,F,P,res,st,c,fid)).join('')}</div>${renderCupCard(L,F,P,res,st,fid)}</section>`;
  html+=`<section><div class="sechead"><h2>Pick the next games</h2><div class="ctl"><label for="gmOrder">Order</label><select id="gmOrder"><option value="date" ${state.gmOrder==='date'?'selected':''}>By date</option><option value="lev" ${state.gmOrder==='lev'?'selected':''}>By swing for ${esc(short(fid))}</option></select></div></div>
    ${renderGames(L,F,P,res,st,idx,fid)}</section>`;
  html+=`<section><div class="sechead"><h2>Final regular-season table</h2><div class="sub">34 games each · click a playoff club to follow it</div></div><div class="confs">${L.format.groups.map(g=>renderFinalConf(L,F,P,g,fid)).join('')}</div>
    <div class="legend">Solid line: playoff cut (top 9). Dashed line: Wild Card cut (top 7). Ties broken by points, wins, goal difference, then goals scored.</div></section>`;
  html+=`<p class="method"><b>How the playoff odds are made.</b> Every game left is simulated from the final regular-season table: a club’s attack is its goals scored per game relative to the league, its defense its goals allowed per game, both shrunk 15% toward average, and the host gets the home edge above. The Wild Card and Round One follow MLS rules, so a draw after 90 minutes goes straight to a penalty shootout; from the conference semifinals on, a draw gets 30 minutes of extra time first. The model treats a shootout as a coin flip. The higher seed hosts (Games 1 and 3 in the best-of-three Round One), and MLS Cup goes to the finalist with the better regular-season record. A club’s odds are the share of simulated playoffs in which it gets that far. A pick fixes who advances from that game in every simulated playoff, and every other game reuses the same random draws, so what moves comes from your pick, not reshuffled luck. Simulation noise: a figure near 50% can move about ${(196*Math.sqrt(0.25/res.S)).toFixed(1)} points on a reshuffle; the model itself is a bigger source of error than that.</p>
    <p class="source">${esc(L.playoffSources)}</p>`;
  $('#app').innerHTML=html; bindPO(L);
}
function historyDelta(id){
  const opening=CUP_HISTORY.find(x=>x.label==='After Wild Card');
  const latest=CUP_HISTORY.at(-1);
  if(!opening||opening===latest) return '';
  const points=(latest.odds[id]-opening.odds[id])*100;
  if(Math.abs(points)<.05) return '<span class="delta" aria-label="No change since before Round One">0.0</span>';
  const txt=(points>0?'+':'')+points.toFixed(1);
  return `<span class="delta ${points>0?'up':'down'}" aria-label="${points>0?'Up':'Down'} ${Math.abs(points).toFixed(1)} percentage points since before Round One">${txt}</span>`;
}
function renderHistory(id){
  if(CUP_HISTORY.length<2) return '';
  return `<details class="race-history"><summary>${esc(short(id))} odds history</summary><p>Published results only, using the default model. Scenario picks do not change these figures.</p><dl>${CUP_HISTORY.map(x=>`<div><dt>${esc(x.label)}${x.date?' ('+esc(fmtDay(x.date))+')':''}</dt><dd>${esc(x.champion===id?'100%':x.out.includes(id)?'Out':pct(x.odds[id]))}</dd></div>`).join('')}</dl></details>`;
}
function renderCupOdds(L,F,P,res,st,idx,details=false){
  const rows=P.seeds.East.concat(P.seeds.West).map(id=>({id,p:res.champ[idx[id]]/res.S,out:st.elim.has(id)})).sort((a,b)=>(a.out-b.out)||(b.p-a.p));
  const featured=rows.slice(0,5);
  if(!featured.some(r=>r.id===state.poFocus)) featured.push(rows.find(r=>r.id===state.poFocus));
  const others=rows.filter(r=>!featured.includes(r));
  const row=r=>`<button type="button" class="cuprow ${r.out?'gone':''}" data-club="${r.id}" aria-current="${r.id===state.poFocus}">
    <span class="sd" title="${seedOf(P,r.id).conf} seed ${seedOf(P,r.id).seed}">${seedLabel(P,r.id)}</span><span class="nm">${esc(short(r.id))}</span>
    <span class="bar" aria-hidden="true"><i class="${seedOf(P,r.id).conf==='East'?'e':''}" style="--w:${(r.p*100).toFixed(3)}%"></i></span>
    <span class="pv num">${r.out?'Out':poPct(r.p,r.id,'champ',st,P)}</span>${historyDelta(r.id)}</button>`;
  if(details) return `<div class="race-extras"><details class="race-more"><summary>All other clubs (${others.length})</summary>${others.map(row).join('')}</details>${renderHistory(state.poFocus)}</div>`;
  return `<div class="cupodds" aria-label="MLS Cup odds by club"><div class="kicker">${esc(poStage(P,st))} &middot; ${Object.keys(state.picks).length?'Your scenario':'Latest results'}</div>
    <h1 id="cupRaceTitle">Who lifts MLS Cup?</h1>
    <div class="race-scale" aria-hidden="true"><span>0%</span><span>50%</span><span>100%</span></div>
    <div class="race-rows">${featured.map(row).join('')}</div>
    <div class="cupnote">Title odds. Select a club to follow its path. ${CUP_HISTORY.length>2?'Signed changes are points since before Round One.':''}</div></div>`;
}
function renderNextPick(F,P,res,st,fid){
  const games=gameRows(F,P,st);
  const mine=games.find(g=>[g.home,g.away].includes(fid)&&(!st.series[g.sid].winner||Boolean(state.picks[g.gid])));
  const pick=mine||games.find(g=>!st.series[g.sid].winner)||games[0];
  const status=st.champion===fid?'Won MLS Cup':st.elim.has(fid)?'Eliminated':null;
  if(!pick) return `<div class="next-pick"><h2>${esc(short(fid))} path</h2><p>${status||'Next opponent not yet known.'} No games available to pick.</p></div>`;
  const other=pick.home===fid?pick.away:pick.home;
  const winner=st.series[pick.sid].winner;
  const advance=mine?(winner?(winner===fid?'Through':'Out'):pct((res.occ[pick.sid]?.[fid]||0)/res.S)):'';
  return `<div class="next-pick"><div class="next-label">${esc(short(fid))} path</div>
    <h2>${mine?`vs. ${esc(short(other))}`:status||'Next opponent TBD'}</h2>
    <p>${mine?'':esc(short(pick.home)+' vs. '+short(pick.away))+' &middot; '}${esc(gameWhen(pick.gm,true)||'Date TBD')}${pick.gm.date?'':' (time TBD)'}${mine?` &middot; <b>${advance}${winner?'':' to advance'}</b>`:''}</p>
    <div class="next-buttons" role="group" aria-label="Pick who wins ${esc(short(pick.home))} vs. ${esc(short(pick.away))}">
      ${[pick.home,pick.away].map(id=>`<button type="button" data-gid="${pick.gid}" data-club="${id}" aria-pressed="${state.picks[pick.gid]===id}">${esc(short(id))} wins</button>`).join('')}
    </div></div>`;
}
function sideRow(P,id,p,cls,sub,txt){ return `<div class="side ${cls}"><span class="sd num">${esc(seedLabel(P,id))}</span><span class="nm">${esc(short(id))}${sub?`<small>${esc(sub)}</small>`:''}</span><span class="pv num" style="--p:${pctAt(Math.min(1,p))}%">${txt||pct(p)}</span></div>`; }
function seriesCard(L,F,P,res,st,sr,fid,pos){
  const s=st.series[sr.id], occ=res.occ[sr.id]||{}, S=res.S;
  const first=(sr.games||[])[0]||{};
  const when=sr.type==='bo3'?'Best of 3 · from '+gameWhen(first,false):gameWhen(first,false);
  const anyPick=s.log.some(e=>e.forced);
  const score=sr.type==='bo3'&&(s.wa||s.wb)?`${s.wa}-${s.wb}`:'';
  let rows;
  if(s.a&&s.b){
    const hi=higher(F,P,s.a,s.b), lo=hi===s.a?s.b:s.a;
    rows=[hi,lo].map(id=>{ const won=s.winner===id, lost=s.winner&&!won; const p=s.winner?(won?1:0):(occ[id]||0)/S;
      const wins=id===s.a?s.wa:s.wb; const sub=sr.type==='bo3'&&(s.wa||s.wb)?`${wins} win${wins===1?'':'s'}`:(id===hi&&!s.winner?'hosts':'');
      return sideRow(P,id,p,[id===fid?'focus':'',lost?'lost':''].join(' '),sub,s.winner?(won?'Through':'Out'):null); }).join('');
  } else {
    const cand=Object.entries(occ).sort((a,b)=>b[1]-a[1]); const shown=cand.slice(0,3);
    rows=shown.map(([id,c])=>sideRow(P,id,c/S,['tbd',id===fid?'focus':''].join(' '),'')).join('');
    if(cand.length>3) rows+=`<div class="meta" style="margin:4px 0 0">+${cand.length-3} more could win it</div>`;
  }
  const head=s.a&&s.b?'Who advances':'Likeliest winners';
  return `<div class="scard ${s.winner?'done':''}" style="${pos}"><div class="meta"><span>${esc(when)}</span><span>${esc(score?'Series '+score:anyPick?'Your pick':head)}</span></div>${rows}</div>`;
}
function renderBracketConf(L,F,P,res,st,c,fid){
  const l=c[0]; const S=id=>P.series.find(x=>x.id===id);
  const D=P.roundDates;
  const heads=[['Wild Card',D.wc],['Round One','Best of 3 · '+D.r1],['Conf. Semifinals',D.cs],['Conf. Final',D.cf]];
  let g=heads.map(([t,d],i)=>`<div class="bhead" style="grid-column:${i+1};grid-row:1">${esc(t)}<small>${esc(d)}</small></div>`).join('');
  g+=seriesCard(L,F,P,res,st,S('wc'+l),fid,'grid-column:1;grid-row:2');
  ['1','4','3','2'].forEach((k,i)=>{ g+=seriesCard(L,F,P,res,st,S('r1'+l+k),fid,`grid-column:2;grid-row:${i+2}`); });
  g+=seriesCard(L,F,P,res,st,S('cs'+l+'1'),fid,'grid-column:3;grid-row:2 / span 2');
  g+=seriesCard(L,F,P,res,st,S('cs'+l+'2'),fid,'grid-column:3;grid-row:4 / span 2');
  g+=seriesCard(L,F,P,res,st,S('cf'+l),fid,'grid-column:4;grid-row:2 / span 4');
  return `<div class="bconf"><h3>${c}ern Conference<span>${esc(short(P.seeds[c][0]))} is the No. 1 seed</span></h3><div class="bscroll" tabindex="0" role="region" aria-label="${c}ern Conference bracket, scroll for later rounds"><div class="bgrid">${g}</div></div></div>`;
}
function renderCupCard(L,F,P,res,st,fid){
  const S=res.S; const fin=sid=>{ const s=st.series[sid]; if(s.winner) return [[s.winner,S]]; return Object.entries(res.occ[sid]||{}).sort((a,b)=>b[1]-a[1]).slice(0,3); };
  const list=(sid,cls)=>`<div class="fin ${cls}"><b>${sid==='cfE'?'From the East':'From the West'}</b>${fin(sid).map(([id,c])=>sideRow(P,id,c/S,id===fid?'focus':'','',null)).join('')}</div>`;
  const cup=st.series.cup;
  const mid=cup.winner?`${esc(short(cup.winner))} win MLS Cup`:`MLS Cup<small>${esc(P.roundDates.cup)} · the finalist with the better record hosts</small>`;
  return `<div class="cupcard">${list('cfE','')}<div class="mid">${mid}</div>${list('cfW','r')}</div>`;
}
function gameRows(F,P,st){ // every game you can still pick, plus the ones you picked
  const out=[];
  for(const sr of P.series){ for(const e of st.series[sr.id].log){ if(!(e.open||e.forced)||e.played) continue; out.push({gid:e.gid,sid:sr.id,round:sr.round,g:e.g,home:e.home,away:e.away,gm:gameInfo(P,sr.id,e.g),bo3:sr.type==='bo3'}); } }
  const t=r=>{ if(r.gm.date) return Date.parse(r.gm.date); const m=/([A-Z][a-z]{2}) (\d+)/.exec(r.gm.day||P.roundDates[r.round]||''); return (m?Date.parse(m[1]+' '+m[2]+', 2026 12:00 UTC'):9e15)+r.g*1e6; };
  return out.sort((a,b)=>t(a)-t(b));
}
function renderGames(L,F,P,res,st,idx,fid){
  const rows=gameRows(F,P,st); const fi=idx[fid];
  if(!rows.length) return `<p class="method">No games left to pick.</p>`;
  const lab={wc:'Wild Card',r1:'Round One',cs:'Conference Semifinal',cf:'Conference Final',cup:'MLS Cup'};
  const row=r=>{ const si=res.slots.findIndex(x=>x.id===r.gid); const gp=res.gamePlayed[si]||0; const gw=res.gameWin[si]||{};
    const ph=gp?(gw[r.home]||0)/gp:0, pa=gp?(gw[r.away]||0)/gp:0; const lv=poLev(res,si,fi); const pick=state.picks[r.gid];
    const title=lab[r.round]+(r.bo3?`, Game ${r.g+1}${r.g===2?' (if needed)':''}`:'');
    const verb=r.bo3?'wins':'advances';
    const lev=pick?`Your pick: ${esc(short(pick))} ${verb}`:st.elim.has(fid)?`${esc(short(fid))} are out`:
      `${esc(short(fid))} Cup odds: <b>${pct(lv.p[0])}</b> if ${esc(r.home)} ${verb} · <b>${pct(lv.p[1])}</b> if ${esc(r.away)} ${verb}`;
    const played=r.g===2&&!pick?` · played in ${pct(gp/res.S)} of runs`:'';
    return `<div class="gm ${pick?'forced':''}"><div class="match">${esc(r.home)} v ${esc(r.away)}<small>${esc(title)} · ${esc(gameWhen(r.gm,true))}</small></div>
      <div><div class="toggles" role="group" aria-label="Who ${verb} ${esc(r.home)} v ${esc(r.away)}">${[r.home,r.away].map(id=>`<button type="button" data-gid="${r.gid}" data-club="${id}" aria-pressed="${pick===id}" title="${esc(short(id))} ${verb}">${esc(id)}</button>`).join('')}</div>
      <div class="odds num">${pick?'Set by you':`Odds: ${esc(r.home)} ${Math.round(ph*100)}% · ${esc(r.away)} ${Math.round(pa*100)}%${played}`}</div></div>
      <div class="lev num">${lev}</div></div>`; };
  if(state.gmOrder==='lev'){
    const sw=r=>{ if(state.picks[r.gid]) return -1; const si=res.slots.findIndex(x=>x.id===r.gid); const l=poLev(res,si,fi); return (l.p[0]===null||l.p[1]===null)?0:Math.abs(l.p[0]-l.p[1])*(l.played/res.S); };
    return `<div class="fxgroup"><h3>Ranked by how much each game moves ${esc(short(fid))}<span>weighted by the chance the game is played</span></h3>${rows.slice().sort((a,b)=>sw(b)-sw(a)).map(row).join('')}</div>`;
  }
  const key=r=>r.round==='r1'?(r.g===0?'r1a':'r1b'):r.round;
  const groups=[['wc','Wild Card',P.roundDates.wc+' · single game, a draw goes straight to penalties'],['r1a','Round One, Game 1','Best of 3 · a draw goes straight to penalties'],['r1b','Round One, Games 2 and 3','Game 3 only if the series is tied 1-1'],['cs','Conference Semifinals',P.roundDates.cs+' · extra time, then penalties'],['cf','Conference Finals',P.roundDates.cf],['cup','MLS Cup',P.roundDates.cup]];
  return groups.map(([k,t,n])=>{ const rs=rows.filter(r=>key(r)===k); if(!rs.length) return '';
    const body=`<div class="fxgroup"><h3>${esc(t)}<span>${esc(n)}</span></h3>${rs.map(row).join('')}</div>`;
    if(k==='r1b'&&!rs.some(r=>state.picks[r.gid])) return `<details class="more"><summary>${esc(t)} (${rs.length} more)</summary>${body}</details>`;
    return body; }).join('');
}
function renderFinalConf(L,F,P,g,fid){
  const W=L.format.points.H[0];
  const ord=F.teams.filter(t=>t.group===g.id).map(t=>({t,pts:t.w*W+t.d,gd:t.gf-t.ga})).sort((a,b)=>(b.pts-a.pts)||(b.t.w-a.t.w)||(b.gd-a.gd)||(b.t.gf-a.t.gf));
  return `<div class="conf"><h3>${esc(g.name)}<span>Top ${L.format.qualify} qualified</span></h3><div class="tablewrap"><table class="fin">
  <thead><tr><th>#</th><th class="l">Club</th><th>Pts</th><th>W-D-L</th><th>GD</th><th>GF</th><th class="l">Playoffs</th></tr></thead>
  <tbody>${ord.map((r,k)=>{ const rank=k+1; const seeded=rank<=L.format.qualify;
    const tag=rank<=7?`<span class="fintag seed">No. ${rank} seed</span>`:seeded?`<span class="fintag wc">Wild Card</span>`:`<span class="fintag">Out</span>`;
    const cls=[r.t.id===fid?'focus':'',rank===9?'cut':'',rank===7?'cut7':'',seeded?'team':''].filter(Boolean).join(' ');
    return `<tr class="${cls}" ${seeded?`data-club="${r.t.id}" tabindex="0"`:''}><td class="num">${rank}</td><td class="l club" title="${esc(r.t.name)}">${esc(r.t.name)}</td><td class="num"><b>${r.pts}</b></td><td class="num">${r.t.w}-${r.t.d}-${r.t.l}</td><td class="num">${r.gd>0?'+':''}${r.gd}</td><td class="num">${r.t.gf}</td><td class="l">${tag}${r.t.id===P.shield?'<span class="fintag shield">Shield</span>':''}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}
function poScenarioText(L){ const {F}=fin(L); const idx=Object.fromEntries(F.teams.map((t,i)=>[t.id,i])); const p=state.poRes?state.poRes.champ[idx[state.poFocus]]/state.poRes.S:null; const n=Object.keys(state.picks).length;
  return F.teams[idx[state.poFocus]].name+' MLS Cup odds: '+pct(p)+(n?' with '+n+' pick'+(n>1?'s':''):'')+' on Berthbound'; }
function animateRace(before){
  if(!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return;
  for(const bar of document.querySelectorAll('.cuprow .bar i')){
    const from=before[bar.closest('.cuprow').dataset.club], to=bar.style.getPropertyValue('--w');
    if(from&&from!==to) bar.animate([{width:from},{width:to}],{duration:260,easing:'ease-out'});
  }
}
function bindPO(L){
  bindCommon();
  const setFocus=(id,origin)=>{ state.poFocus=id; render(); const next=origin==='row'?[...document.querySelectorAll('.cuprow')].find(b=>b.dataset.club===id):$('#poFocusSel'); next?.focus({preventScroll:true}); };
  $('#poFocusSel').addEventListener('change',e=>setFocus(e.target.value));
  document.querySelectorAll('.cuprow').forEach(b=>b.addEventListener('click',()=>setFocus(b.dataset.club,'row')));
  document.querySelectorAll('tr[data-club]').forEach(tr=>{ const go=()=>setFocus(tr.dataset.club); tr.addEventListener('click',go); tr.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } }); });
  $('#gmOrder').addEventListener('change',e=>{ state.gmOrder=e.target.value; render(); });
  $('#clearPicks').addEventListener('click',()=>{ state.picks={}; runPO(); render(); });
  document.querySelectorAll('button[data-gid][data-club]').forEach(b=>b.addEventListener('click',()=>{ const g=b.dataset.gid,c=b.dataset.club; const group=b.closest('.next-buttons')?'.next-buttons':'.gm'; const widths=Object.fromEntries([...document.querySelectorAll('.cuprow .bar i')].map(el=>[el.closest('.cuprow').dataset.club,el.style.getPropertyValue('--w')])); if(state.picks[g]===c) delete state.picks[g]; else state.picks[g]=c; runPO(); render(); animateRace(widths); const replacement=[...document.querySelectorAll(group+' button[data-gid]')].find(x=>x.dataset.gid===g&&x.dataset.club===c); (replacement||$('.next-buttons button')||$('#poFocusSel')).focus({preventScroll:true}); }));
  bindShare(L,poScenarioText(L));
}

// ===================== Decision Day replay view =====================
function scenarioText(L){
  const idx=Object.fromEntries(L.teams.map((t,i)=>[t.id,i])); const t=L.teams[idx[state.focus]];
  const p=state.res?state.res.tierCount[0][idx[state.focus]]/state.res.S:null; const st=statuses(L,state.forced).teams[state.focus];
  const n=Object.keys(state.forced).length;
  return t.name+' playoff odds: '+sure(p,st.status)+(n?' with '+n+' result'+(n>1?'s':'')+' set':'')+' on Berthbound';
}
function isReal(L){ const r=L.realResults||{}; const k=Object.keys(r); return k.length&&k.length===Object.keys(state.forced).length&&k.every(id=>state.forced[id]===r[id]); }
function renderSnap(L){
  const box=$('#snap'); if(!box) return; const sn=L.snapshot; if(!sn){ box.innerHTML=''; return; }
  const errs=L._errs||[];
  if(errs.length){ box.innerHTML=`<div class="snap bad"><b>Odds paused: the standings snapshot failed its data check.</b> <span>${esc(errs[0])}${errs.length>1?` (and ${errs.length-1} more)`:''}</span></div>`; return; }
  const started=Date.now()>=Date.parse(sn.firstKickoff);
  box.innerHTML=isReal(L)
    ? `<div class="snap"><b>The real Decision Day.</b> <span>All fifteen final scores are loaded, so this is the table as the season actually ended. Change any result to see what might have been.</span></div>`
    : started
    ? `<div class="snap warn"><b>Decision Day replay.</b> <span>The regular season ended on Decision Day, ${esc(fmtWhen(sn.firstKickoff))}. These are the odds as they stood before kickoff; load the real scores or set your own.</span> <span>Standings through ${esc(sn.standingsThrough)}, checked ${esc(fmtWhen(sn.checkedAt))}.</span></div>`
    : `<div class="snap"><b>Final pregame standings, through ${esc(sn.standingsThrough)}.</b> <span>${esc(sn.note)}</span> <span>Last checked ${esc(fmtWhen(sn.checkedAt))}.</span> <span>First kickoff ${esc(fmtWhen(sn.firstKickoff))}.</span></div>`;
}
function renderDD(L){
  $('#asof').textContent=L.asOf;
  renderSnap(L);
  if(!state.res){ $('#app').innerHTML=`<p class="method">Odds will return once the standings pass their data check.</p>`; return; }
  const res=state.res; const st=statuses(L,state.forced); const idx=Object.fromEntries(L.teams.map((t,i)=>[t.id,i]));
  const fi=idx[state.focus]; const focusTeam=L.teams[fi];
  const tiers=L.format.tiers;
  const tp=k=>res.tierCount[k][fi]/res.S;
  const lev=leverage(L,res,fi);
  const real=isReal(L), nf=Object.keys(state.forced).length;
  let html=`<div class="hero"><div><div class="kicker">${esc(L.kicker)}</div><h1>${esc(L.headline)}</h1><p class="standfirst">${esc(L.standfirst)}</p></div>
  <div class="tiles">
    ${tiers.map((t,k)=>`<div class="tile ${k===0&&tp(0)<0.5?'red':''}"><div class="lbl">${esc(focusTeam.id)} · ${esc(t.label)}</div><div class="val num">${k===0?sure(tp(k),st.teams[focusTeam.id].status):pct(tp(k))}</div><div class="sub">${esc(t.desc)}</div></div>`).join('')}
  </div></div>`;
  html+=`<div class="controls">
    <div class="ctl"><label for="focusSel">Focus club</label><select id="focusSel">${L.format.groups.map(g=>`<optgroup label="${esc(g.name)}">${L.teams.filter(t=>t.group===g.id).map(t=>`<option value="${t.id}" ${t.id===state.focus?'selected':''}>${esc(t.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    ${controlsCommon(L)}
    <div class="actions">${shareBtn()}<button type="button" id="rerunBtn">Reshuffle</button><button type="button" id="realBtn" ${real?'disabled':''}>${real?'Real scores loaded':'Load the real scores'}</button><button type="button" id="resetBtn" class="btn-primary" ${nf?'':'disabled'}>Clear results${nf?` (${nf})`:''}</button></div>
  </div>`;
  html+=`<section><div class="sechead"><h2>Odds for all ${L.teams.length} clubs</h2><div class="sub">${res.S.toLocaleString('en-US')} simulated seasons · click a row to make it the focus club</div></div>
  <div class="confs">${L.format.groups.map(g=>renderConf(L,g,res,st,idx)).join('')}</div>
  <div class="legend">Solid line: playoff cut (top 9). Dashed line: Wild Card cut (top 7). Seeds 8 and 9 play the Wild Card game; seeds 1 to 7 go straight to Round One. <span id="shareMsg" class="msg" aria-live="polite"></span></div>
  <p class="noise">Simulation noise: at ${res.S.toLocaleString('en-US')} seasons a figure near 50% can move by about ${(196*Math.sqrt(0.25/res.S)).toFixed(1)} points either way on a reshuffle. The model itself is a bigger source of error than that. &lt;0.1% means no simulated season got there, not that it is impossible; only the In and Out labels are certain.</p>
  <div class="legend">${st.shieldLocked?`<b>${esc(L.teams[idx[st.shieldLocked]].name)}</b> has locked up the ${esc(L.format.overall.label)}.`:''}</div></section>`;
  html+=`<section><div class="sechead"><h2>${esc(focusTeam.name)}: what the last matches decide</h2><div class="sub">Left: where they finish. Right: how each result changes their playoff odds.</div></div>
  <div class="split"><div>${renderSeedChart(L,res,fi,focusTeam)}</div><div>${renderLeverageChart(L,res,lev,focusTeam)}</div></div></section>`;
  html+=`<section><div class="sechead"><h2>Decision Day fixtures (${L.fixtures.length})</h2><div class="ctl"><label for="fxOrder">Order</label><select id="fxOrder"><option value="date" ${state.fxOrder==='date'?'selected':''}>By kickoff window</option><option value="lev" ${state.fxOrder==='lev'?'selected':''}>By leverage for ${esc(focusTeam.id)}</option></select></div></div>
  ${renderFixtures(L,res,lev,focusTeam,idx)}</section>`;
  html+=`<p class="method"><b>How the odds are made.</b> Each remaining match is simulated from expected goals: a club’s attack is its goals scored per game relative to the league, its defense its goals allowed per game, both shrunk 15% toward average; the home side gets the home edge above. Goals are drawn from a Poisson distribution, points are added to the table, each conference is ranked by points, wins, goal difference and goals scored (coin toss after that), and the share of seasons in which a club lands in each seed is its probability. A forced result keeps a realistic scoreline that matches the result you chose, unless you pick an exact score, which matters because goal difference and goals scored break ties. Every simulated season reuses the same random draws for each match, so when you set one result the change you see comes from that result, not from reshuffled luck elsewhere. The tiebreakers after goals scored (disciplinary points, then away and home goal splits) are not modeled; a coin toss stands in for them. In and Out labels come from exact arithmetic, not the simulation, and count the results you set as played: In means at most eight rivals can still finish ahead even if the club loses out; Out means nine rivals are ahead even if it wins out.</p>
  <p class="source">${esc(L.sources)}</p>`;
  $('#app').innerHTML=html; bindDD(L);
}
function renderConf(L,g,res,st,idx){
  const tiers=L.format.tiers; const W=L.format.points.H[0];
  const teams=L.teams.filter(t=>t.group===g.id).map(t=>{ const i=idx[t.id]; return {t,i,pts:t.w*W+t.d,gd:t.gf-t.ga,s:st.teams[t.id],p:tiers.map((_,k)=>res.tierCount[k][i]/res.S)}; });
  teams.sort((a,b)=>(b.pts-a.pts)||(b.t.w-a.t.w)||(b.gd-a.gd)||(b.t.gf-a.t.gf));
  const cut=L.format.cutlines||[];
  return `<div class="conf"><h3>${esc(g.name)}<span>Top ${L.format.qualify} qualify</span></h3><div class="tablewrap"><table>
  <thead><tr><th>#</th><th class="l">Club</th><th>GP</th><th>Pts</th><th>W-D-L</th><th>GD</th><th>Left</th>${tiers.map(t=>`<th>${esc(t.short)}</th>`).join('')}<th class="l">Status</th></tr></thead>
  <tbody>${teams.map((r,k)=>{ const rank=k+1; const cls=[r.t.id===state.focus?'focus':'',cut[0]===rank?'cut':'',cut[1]===rank?'cut7':''].filter(Boolean).join(' ');
    const pill=r.s.status==='in'?`<span class="pill in">${r.s.top1?'No. 1 locked':'In'}</span>`:r.s.status==='out'?`<span class="pill out">Out</span>`:`<span class="pill">Alive</span>`;
    return `<tr class="team ${cls}" data-team="${r.t.id}" tabindex="0"><td class="num">${rank}</td><td class="l club" title="${esc(r.t.name)}">${esc(r.t.name)}</td><td class="num">${r.t.gp}</td><td class="num"><b>${r.pts}</b></td><td class="num">${r.t.w}-${r.t.d}-${r.t.l}</td><td class="num">${r.gd>0?'+':''}${r.gd}</td><td class="num">${r.s.left}</td>
    ${r.p.map((p,k)=>`<td class="pct num ${k===0&&r.s.status==='out'?'out':''} ${p<0.0005?'zero':''}" style="--p:${pctAt(p)}%">${k===0?sure(p,r.s.status):pct(p)}</td>`).join('')}
    <td class="l">${pill}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}
function renderSeedChart(L,res,fi,team){
  const q=L.format.qualify; const vals=[]; for(let k=1;k<=q;k++) vals.push({lbl:String(k),p:res.seedCount[fi*(res.gsize+1)+k]/res.S,bad:false});
  let out=0; for(let k=q+1;k<=res.gsize;k++) out+=res.seedCount[fi*(res.gsize+1)+k]; vals.push({lbl:'Out',p:out/res.S,bad:true});
  const Wd=560,H=220,m={l:36,r:12,t:16,b:30},iw=Wd-m.l-m.r,ih=H-m.t-m.b; const max=Math.max(0.05,...vals.map(v=>v.p)); const ymax=Math.min(1,Math.ceil(max*10)/10);
  const bw=iw/vals.length; let svg=`<svg viewBox="0 0 ${Wd} ${H}" width="100%" role="img" aria-label="Seed odds for ${esc(team.name)}">`;
  const ticks=[0,ymax/2,ymax]; ticks.forEach(tk=>{ const y=m.t+ih-(tk/ymax)*ih; svg+=`<line x1="${m.l}" x2="${Wd-m.r}" y1="${y}" y2="${y}" stroke="${tk===0?'var(--fg)':'var(--rule)'}" stroke-width="1"/><text x="${m.l-6}" y="${y-3}" text-anchor="end" font-size="12" fill="var(--muted)">${Math.round(tk*100)}%</text>`; });
  vals.forEach((v,i)=>{ const h=(v.p/ymax)*ih,x=m.l+i*bw+bw*0.15,y=m.t+ih-h; svg+=`<rect x="${x}" y="${y}" width="${bw*0.7}" height="${Math.max(0,h)}" fill="${v.bad?'var(--red)':'var(--navy)'}"/>`;
    if(v.p>0.004) svg+=`<text class="halo" x="${x+bw*0.35}" y="${y-5}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--fg)">${pct(v.p)}</text>`;
    svg+=`<text x="${x+bw*0.35}" y="${H-10}" text-anchor="middle" font-size="12" fill="var(--muted)">${v.lbl}</text>`; });
  svg+=`</svg>`;
  return `<div class="chartbox"><div class="ct">Where ${esc(team.id)} finish</div><div class="cs">Share of simulated seasons ending in each conference seed; red is outside the top ${q}</div>${svg}</div>`;
}
function renderLeverageChart(L,res,lev,team){
  const idx=Object.fromEntries(L.teams.map((t,i)=>[t.id,i]));
  const base=res.tierCount[0][idx[team.id]]/res.S;
  const open=lev.filter(r=>!state.forced[L.fixtures[r.f].id]&&r.swing>0.03).sort((a,b)=>b.swing-a.swing).slice(0,8);
  const set=lev.filter(r=>state.forced[L.fixtures[r.f].id]);
  const rows=[...open.map(r=>({r,set:false})),...set.map(r=>({r,set:true}))];
  if(!rows.length) return `<div class="chartbox"><div class="ct">What moves ${esc(team.id)}</div><div class="cs">No open match changes their playoff odds by more than a rounding error.</div></div>`;
  const Wd=560,rh=44,m={l:118,r:14,t:26,b:8},H=m.t+rows.length*rh+m.b,iw=Wd-m.l-m.r;
  const x=p=>m.l+p*iw; const clampx=v=>Math.max(m.l+22,Math.min(Wd-m.r-22,v));
  let svg=`<svg viewBox="0 0 ${Wd} ${H}" width="100%" role="img" aria-label="Leverage of each match on ${esc(team.name)}">`;
  [0,0.25,0.5,0.75,1].forEach(tk=>{ svg+=`<line x1="${x(tk)}" x2="${x(tk)}" y1="${m.t-6}" y2="${H-m.b}" stroke="var(--rule)" stroke-width="1"/><text x="${x(tk)}" y="${m.t-10}" text-anchor="middle" font-size="11" fill="var(--muted)">${tk*100}%</text>`; });
  svg+=`<line x1="${x(base)}" x2="${x(base)}" y1="${m.t-6}" y2="${H-m.b}" stroke="var(--red)" stroke-width="1.5" stroke-dasharray="3 3"/>`;
  rows.forEach((o,k)=>{ const r=o.r; const fx=L.fixtures[r.f]; const y=m.t+k*rh+rh/2;
    svg+=`<text x="${m.l-8}" y="${y+4}" text-anchor="end" font-size="12" font-weight="600" fill="${o.set?'var(--muted)':'var(--fg)'}">${esc(fx.home)} v ${esc(fx.away)}</text>`;
    if(o.set){
      const fc=parseForced(state.forced[fx.id]); const fo=fc.o; const who=(fo==='D'?'Draw':(fo==='H'?fx.home:fx.away)+' win')+(fc.hg!==null?' '+Math.max(fc.hg,fc.ag)+'-'+Math.min(fc.hg,fc.ag):''); const cx=x(base); const right=base<0.55;
      svg+=`<rect x="${cx-4.5}" y="${y-4.5}" width="9" height="9" fill="var(--muted)"/>`;
      svg+=`<text class="halo" x="${right?cx+10:cx-10}" y="${y+3}" text-anchor="${right?'start':'end'}" font-size="10" fill="var(--muted)">${esc(who)}, set</text>`;
      return;
    }
    const vals=r.p.filter(v=>v!==null);
    svg+=`<line x1="${x(Math.min(...vals))}" x2="${x(Math.max(...vals))}" y1="${y}" y2="${y}" stroke="var(--navy)" stroke-width="2"/>`;
    const labels=[fx.home,'Draw',fx.away]; const pos=r.p.map((p,i)=>({p,i})).filter(q=>q.p!==null).sort((a,b)=>a.p-b.p); const last=pos.length-1;
    pos.forEach((q,j)=>{ const cx=x(q.p); svg+=`<circle cx="${cx}" cy="${y}" r="5" fill="${q.i===1?'var(--bg)':'var(--navy)'}" stroke="var(--navy)" stroke-width="2"/>`;
      let tx=cx,ty=y+3,anchor='middle';
      if(last>0&&j===0){ if(cx>m.l+56){ anchor='end'; tx=cx-9; } else { ty=y-12; tx=clampx(cx); } }
      else if(last>0&&j===last){ if(cx<Wd-m.r-56){ anchor='start'; tx=cx+9; } else { ty=y-12; tx=clampx(cx); } }
      else if(last>1){ ty=y+19; tx=clampx(cx); }
      svg+=`<text class="halo" x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="10" fill="var(--body)">${esc(labels[q.i])} ${Math.round(q.p*100)}%</text>`; });
  });
  svg+=`</svg>`;
  return `<div class="chartbox"><div class="ct">What moves ${esc(team.id)}</div><div class="cs">${esc(team.id)} playoff odds if the match ends in a home win, draw or away win; dashed red line is the current ${pct(base)}. Top ${open.length} open matches by swing${set.length?`, then the ${set.length} you set, pinned to the current line`:''}.</div>${svg}</div>`;
}
function renderFixtures(L,res,lev,team,idx){
  const byF=Object.fromEntries(lev.map(r=>[r.f,r]));
  const list=L.fixtures.map((f,i)=>({f,i,l:byF[i]}));
  const name=id=>L.teams[idx[id]].name;
  const SC={H:['1-0','2-0','2-1','3-0','3-1','3-2','4-0','4-1','4-2','4-3'],D:['0-0','1-1','2-2','3-3'],A:['0-1','0-2','1-2','0-3','1-3','2-3','0-4','1-4','2-4','3-4']};
  const real=L.realResults||{};
  const row=o=>{ const f=o.f,p=res.probs[o.i],fc=parseForced(state.forced[f.id]),forced=fc?fc.o:null,score=fc&&fc.hg!==null?fc.hg+'-'+fc.ag:'',winScore=fc&&fc.hg!==null?Math.max(fc.hg,fc.ag)+'-'+Math.min(fc.hg,fc.ag):''; const l=o.l; const lv=l.p;
    const rr=parseForced(real[f.id]); const isR=rr&&state.forced[f.id]===real[f.id];
    const opts=SC[forced]?SC[forced].slice():[]; if(score&&!opts.includes(score)) opts.push(score);
    return `<div class="fx ${forced?'forced':''}" data-fx="${f.id}">
      <div class="match">${esc(f.home)} v ${esc(f.away)}<small>${esc(name(f.home))} host ${esc(name(f.away))}${rr?` · final ${esc(f.home)} ${rr.hg}-${rr.ag} ${esc(f.away)}`:''}</small></div>
      <div><div class="toggles" role="group" aria-label="Force result">${[['H',f.home],['D','Draw'],['A',f.away]].map(([k,lbl])=>`<button type="button" data-fx="${f.id}" data-out="${k}" aria-pressed="${forced===k}" title="${k==='D'?'Draw':lbl+' win'}">${esc(lbl)}</button>`).join('')}</div>
      ${forced?`<select class="scoresel" data-fx="${f.id}" aria-label="Exact score for ${esc(f.home)} v ${esc(f.away)}"><option value="">Any score</option>${opts.map(v=>`<option value="${v}" ${v===score?'selected':''}>${esc(f.home)} ${v} ${esc(f.away)}</option>`).join('')}</select>`:''}
      <div class="odds num">Pregame odds: ${esc(f.home)} ${Math.round(p[0]*100)}% · draw ${Math.round(p[1]*100)}% · ${esc(f.away)} ${Math.round(p[2]*100)}%</div></div>
      <div class="lev num">${forced?`${isR?'Real result':'Forced'}: ${forced==='D'?'draw':(forced==='H'?f.home:f.away)+' win'}${winScore?' '+winScore:''}`:`${esc(team.id)} in: <b>${pct(lv[0])}</b> / <b>${pct(lv[1])}</b> / <b>${pct(lv[2])}</b><br>swing ${pct(l.swing)}`}</div>
    </div>`; };
  if(state.fxOrder==='lev'){
    const sorted=list.slice().sort((a,b)=>b.l.swing-a.l.swing);
    return `<div class="fxgroup"><h4>Ranked by swing in ${esc(team.id)} playoff odds<span>forced matches have no swing</span></h4>${sorted.map(row).join('')}</div>`;
  }
  return L.fixtureGroups.map(g=>`<div class="fxgroup"><h4>${esc(g.label)}<span>${esc(g.note)}</span></h4>${list.filter(o=>o.f.grp===g.id).map(row).join('')}</div>`).join('');
}
function renderRoadmap(){
  const planned=LEAGUES.filter(l=>l.status==='planned');
  return `<section><div class="sechead"><h2>Next up</h2><div class="sub">${planned.length} leagues specced; each needs a standings snapshot and its remaining fixtures to go live</div></div>
  <div class="roadmap">${planned.map(l=>`<div class="rcard"><h4>${esc(l.name)}</h4><div class="meta">${esc(l.sport)} · engine <b>${esc(l.engine)}</b></div><p>${esc(l.spec.qualify)}</p><dl><dt>Season</dt><dd>${esc(l.spec.season)}</dd><dt>Bye</dt><dd>${esc(l.spec.bye)}</dd><dt>Model</dt><dd>${esc(l.spec.model)}</dd><dt>Note</dt><dd>${esc(l.spec.note)}</dd></dl></div>`).join('')}</div></section>`;
}
function renderPlanned(L){
  return `<div class="planned-note"><h3>${esc(L.name)} is specced, not loaded</h3><p>Engine: <code>${esc(L.engine)}</code>. ${esc(L.spec.qualify)}. ${esc(L.spec.note)}</p></div>${renderRoadmap()}`;
}
function bindDD(L){
  bindCommon();
  $('#focusSel').addEventListener('change',e=>{ state.focus=e.target.value; render(); });
  $('#resetBtn').addEventListener('click',()=>{ state.forced={}; run(); render(); });
  $('#realBtn').addEventListener('click',()=>{ state.forced={...(L.realResults||{})}; run(); render(); });
  $('#fxOrder').addEventListener('change',e=>{ state.fxOrder=e.target.value; render(); });
  document.querySelectorAll('tr.team').forEach(tr=>{ const go=()=>{ state.focus=tr.dataset.team; render(); }; tr.addEventListener('click',go); tr.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); go(); } }); });
  document.querySelectorAll('.fx .toggles button').forEach(b=>b.addEventListener('click',()=>{ const id=b.dataset.fx,o=b.dataset.out; const cur=parseForced(state.forced[id]); if(cur&&cur.o===o) delete state.forced[id]; else state.forced[id]=o; run(); render(); }));
  document.querySelectorAll('.scoresel').forEach(sel=>sel.addEventListener('change',()=>{ const id=sel.dataset.fx; const cur=parseForced(state.forced[id]); if(!cur) return; state.forced[id]=cur.o+(sel.value?':'+sel.value:''); run(); render(); }));
  bindShare(L,scenarioText(L));
}

// ---------- Boot ----------
try{ const saved=JSON.parse(localStorage.getItem('cutline-state')||'null'); if(saved){ if(saved.focus) state.focus=saved.focus; if(saved.poFocus) state.poFocus=saved.poFocus; } }catch(e){}
readHash();
const _render=render; render=function(){ _render(); writeHash(); try{ localStorage.setItem('cutline-state',JSON.stringify({focus:state.focus,poFocus:state.poFocus})); }catch(e){} };
window.addEventListener('hashchange',()=>{ if(location.hash!==hashFor()&&readHash()){ rerunAll(); render(); } });
ensureRun(); render();
