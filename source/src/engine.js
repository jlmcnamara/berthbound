// ENGINE-START
// ---------- League registry ----------
// Every league is data: a format block (how the table works), a model block (how a match is simulated),
// a standings snapshot and the remaining fixtures. Adding a league means adding one object with status 'live'.
const LEAGUES = [
{
  id:'mls-2026', name:'MLS 2026', sport:'Soccer', status:'live',
  asOf:'Standings after Sunday, Nov 1, 2026',
  snapshot:{
    standingsThrough:'Sunday, Nov 1, 2026',
    gamesPerTeam:34,
    checkedAt:'2026-11-04T19:45:00Z',
    checkedAgainst:'MLSsoccer.com Decision Day previews, Nov 3 to 4 (West points for the six clubs in the race)',
    firstKickoff:'2026-11-07T21:00:00Z',
    note:'Every club has one match left, all on Decision Day. No games are played between this snapshot and Saturday.'
  },
  kicker:'MLS · Decision Day 2026 · What-if',
  headline:'Replay the race for the nine',
  standfirst:'Decision Day was played Saturday, November 7. This is the table as it stood before kickoff: fifteen matches left, the East’s nine settled and playing for seeding, six West clubs chasing the last three spots. Set any result to replay the finish or try your own what-if, or load the real scores and watch the odds settle.',
  format:{
    points:{H:[3,0],D:[1,1],A:[0,3]}, draws:true,
    groups:[{id:'East',name:'Eastern Conference'},{id:'West',name:'Western Conference'}],
    qualify:9,
    tiers:[
      {key:'top9',label:'Playoffs',short:'In',seedMax:9,desc:'finish in the top nine'},
      {key:'top7',label:'Skip wild card',short:'Top 7',seedMax:7,desc:'finish in the top seven and skip the single-game Wild Card'},
      {key:'top4',label:'Host round one',short:'Top 4',seedMax:4,desc:'finish in the top four and host Games 1 and 3 of the best-of-three Round One'},
      {key:'top1',label:'No. 1 seed',short:'No. 1',seedMax:1,desc:'finish first in the conference'}
    ],
    tiebreak:['pts','w','gd','gf'],
    cutlines:[9,7],
    overall:{label:"Supporters' Shield",desc:'best record in the league'},
    rulesNote:'Top nine per conference qualify. Seeds 8 and 9 play a single Wild Card game hosted by the 8 seed. Seeds 1 to 7 go straight to the best-of-three Round One; seeds 1 to 4 host Games 1 and 3. Ties broken by points, wins, goal difference, goals scored, then a coin toss.'
  },
  model:{type:'poisson',homeEdge:10,shrink:0.85},
  teams:[
    {id:'NSH',name:'Nashville SC',group:'East',gp:33,w:22,d:8,l:3,gf:69,ga:25},
    {id:'NE',name:'New England Revolution',group:'East',gp:33,w:18,d:4,l:11,gf:55,ga:46},
    {id:'MIA',name:'Inter Miami CF',group:'East',gp:33,w:16,d:11,l:6,gf:77,ga:56},
    {id:'CHI',name:'Chicago Fire FC',group:'East',gp:33,w:16,d:7,l:10,gf:61,ga:50},
    {id:'CLT',name:'Charlotte FC',group:'East',gp:33,w:15,d:8,l:10,gf:63,ga:48},
    {id:'PHI',name:'Philadelphia Union',group:'East',gp:33,w:13,d:8,l:12,gf:62,ga:51},
    {id:'CIN',name:'FC Cincinnati',group:'East',gp:33,w:12,d:10,l:11,gf:67,ga:73},
    {id:'CLB',name:'Columbus Crew',group:'East',gp:33,w:13,d:5,l:15,gf:55,ga:49},
    {id:'ORL',name:'Orlando City SC',group:'East',gp:33,w:12,d:7,l:14,gf:62,ga:78},
    {id:'RBNY',name:'New York Red Bulls',group:'East',gp:33,w:11,d:6,l:16,gf:45,ga:62},
    {id:'NYC',name:'New York City FC',group:'East',gp:33,w:9,d:12,l:12,gf:48,ga:45},
    {id:'TOR',name:'Toronto FC',group:'East',gp:33,w:9,d:12,l:12,gf:51,ga:63},
    {id:'DC',name:'D.C. United',group:'East',gp:33,w:7,d:12,l:14,gf:39,ga:60},
    {id:'ATL',name:'Atlanta United',group:'East',gp:33,w:9,d:6,l:18,gf:43,ga:57},
    {id:'MTL',name:'CF Montréal',group:'East',gp:33,w:6,d:8,l:19,gf:37,ga:67},
    {id:'VAN',name:'Vancouver Whitecaps FC',group:'West',gp:33,w:18,d:7,l:8,gf:72,ga:34},
    {id:'DAL',name:'FC Dallas',group:'West',gp:33,w:15,d:10,l:8,gf:59,ga:50},
    {id:'SJ',name:'San Jose Earthquakes',group:'West',gp:33,w:14,d:10,l:9,gf:56,ga:48},
    {id:'STL',name:'St. Louis City SC',group:'West',gp:33,w:14,d:9,l:10,gf:58,ga:48},
    {id:'HOU',name:'Houston Dynamo FC',group:'West',gp:33,w:14,d:9,l:10,gf:43,ga:42},
    {id:'LAFC',name:'LAFC',group:'West',gp:33,w:12,d:11,l:10,gf:51,ga:38},
    {id:'LA',name:'LA Galaxy',group:'West',gp:33,w:11,d:11,l:11,gf:49,ga:55},
    {id:'COL',name:'Colorado Rapids',group:'West',gp:33,w:12,d:7,l:14,gf:46,ga:47},
    {id:'SEA',name:'Seattle Sounders FC',group:'West',gp:33,w:11,d:10,l:12,gf:42,ga:45},
    {id:'RSL',name:'Real Salt Lake',group:'West',gp:33,w:12,d:6,l:15,gf:51,ga:51},
    {id:'POR',name:'Portland Timbers',group:'West',gp:33,w:12,d:7,l:14,gf:60,ga:61},
    {id:'SD',name:'San Diego FC',group:'West',gp:33,w:9,d:11,l:13,gf:57,ga:62},
    {id:'MIN',name:'Minnesota United FC',group:'West',gp:33,w:10,d:11,l:12,gf:53,ga:57},
    {id:'ATX',name:'Austin FC',group:'West',gp:33,w:8,d:10,l:15,gf:42,ga:63},
    {id:'SKC',name:'Sporting Kansas City',group:'West',gp:33,w:6,d:5,l:22,gf:39,ga:81}
  ],
  fixtureGroups:[
    {id:'ddE',label:'Decision Day, Saturday, Nov 7',note:'Eastern Conference hosts, 4 pm ET'},
    {id:'ddW',label:'Decision Day, Saturday, Nov 7',note:'Western Conference hosts, 7 pm ET'}
  ],
  fixtures:[
    {id:'f07',grp:'ddE',home:'MTL',away:'VAN'},
    {id:'f08',grp:'ddE',home:'CHI',away:'CLB'},
    {id:'f09',grp:'ddE',home:'CIN',away:'NSH'},
    {id:'f10',grp:'ddE',home:'ORL',away:'NE'},
    {id:'f11',grp:'ddE',home:'PHI',away:'TOR'},
    {id:'f12',grp:'ddE',home:'MIA',away:'CLT'},
    {id:'f13',grp:'ddE',home:'DC',away:'NYC'},
    {id:'f14',grp:'ddE',home:'RBNY',away:'ATL'},
    {id:'f15',grp:'ddW',home:'HOU',away:'STL'},
    {id:'f16',grp:'ddW',home:'MIN',away:'SJ'},
    {id:'f17',grp:'ddW',home:'RSL',away:'LA'},
    {id:'f18',grp:'ddW',home:'ATX',away:'POR'},
    {id:'f19',grp:'ddW',home:'DAL',away:'COL'},
    {id:'f20',grp:'ddW',home:'SD',away:'SKC'},
    {id:'f21',grp:'ddW',home:'SEA',away:'LAFC'}
  ],
  // Real Decision Day scores (home goals first). Checked Nov 14, 2026 against theScore event pages, MLS on Yahoo, AP, Goal, SI and club sites.
  realResults:{f07:'A:0-2',f08:'A:3-4',f09:'A:0-2',f10:'H:1-0',f11:'H:4-1',f12:'D:3-3',f13:'A:0-1',f14:'H:3-0',
               f15:'A:0-1',f16:'H:3-1',f17:'H:2-1',f18:'A:0-2',f19:'H:3-1',f20:'A:0-1',f21:'H:2-1'},
  // Official final table (34 games), from Fox Sports, StatsCrew and TheMLSPulse, which agree on every number.
  // The page rebuilds the final table from the snapshot plus realResults and refuses to show playoff odds unless the two match.
  officialFinal:{
    NSH:[23,8,3,71,25],MIA:[16,12,6,80,59],NE:[18,4,12,55,47],CHI:[16,7,11,64,54],CLT:[15,9,10,66,51],PHI:[14,8,12,66,52],CLB:[14,5,15,59,52],
    ORL:[13,7,14,63,78],CIN:[12,10,12,67,75],RBNY:[12,6,16,48,62],NYC:[10,12,12,49,45],TOR:[9,12,13,52,67],ATL:[9,6,19,43,60],DC:[7,12,15,39,61],MTL:[6,8,20,37,69],
    VAN:[19,7,8,74,34],DAL:[16,10,8,62,51],STL:[15,9,10,59,48],SJ:[14,10,10,57,51],HOU:[14,9,11,43,43],LAFC:[12,11,11,52,40],POR:[13,7,14,62,61],
    SEA:[12,10,12,44,46],RSL:[13,6,15,53,52],MIN:[11,11,12,56,58],LA:[11,11,12,50,57],COL:[12,7,15,47,50],SD:[9,11,14,57,63],ATX:[8,10,16,42,65],SKC:[7,5,22,40,81]
  }, // [w,d,l,gf,ga]
  playoffs:{
    asOf:'2026-12-19T04:23:56Z',
    resultsThrough:'MLS Cup, Fri Dec 18',
    firstKickoff:'2026-11-20T00:30:00Z',
    checkedAgainst:'MLSsoccer.com field, format and Round One schedule announcements (Nov 8), matched by SI and theScore',
    seeds:{East:['NSH','MIA','NE','CHI','CLT','PHI','CLB','ORL','CIN'],West:['VAN','DAL','STL','SJ','HOU','LAFC','POR','SEA','RSL']},
    shield:'NSH',
    rules:{wc:'pens',r1:'pens',cs:'et',cf:'et',cup:'et'},
    roundDates:{wc:'Thu, Nov 19',r1:'Nov 21 to Dec 2',cs:'Dec 5 to 6',cf:'Dec 11 to 12',cup:'Fri, Dec 18'},
    // Series in dependency order. a = higher seed when fixed; from = the series whose winners fill a and b.
    series:[
      {id:'wcE',conf:'East',round:'wc',type:'single',a:'ORL',b:'CIN',games:[{date:'2026-11-20T00:30:00Z',played:{hg:1,ag:3}}]},
      {id:'wcW',conf:'West',round:'wc',type:'single',a:'SEA',b:'RSL',games:[{date:'2026-11-20T03:00:00Z',played:{hg:1,ag:1,pk:'RSL'}}]},
      {id:'r1E1',conf:'East',round:'r1',type:'bo3',a:'NSH',b:null,from:[null,'wcE'],games:[{date:'2026-11-22T21:00:00Z',played:{hg:0,ag:1}},{date:'2026-11-28T23:30:00Z',played:{hg:1,ag:0}},{day:'Wed, Dec 2'}]},
      {id:'r1E4',conf:'East',round:'r1',type:'bo3',a:'CHI',b:'CLT',games:[{date:'2026-11-22T23:30:00Z',played:{hg:1,ag:2}},{date:'2026-11-28T17:30:00Z',played:{hg:2,ag:1}},{day:'Wed, Dec 2'}]},
      {id:'r1E3',conf:'East',round:'r1',type:'bo3',a:'NE',b:'PHI',games:[{date:'2026-11-21T19:00:00Z',played:{hg:2,ag:0}},{date:'2026-11-28T21:30:00Z',played:{hg:1,ag:0}},{date:'2026-12-03T00:00:00Z',played:{hg:2,ag:1}}]},
      {id:'r1E2',conf:'East',round:'r1',type:'bo3',a:'MIA',b:'CLB',games:[{date:'2026-11-21T23:00:00Z',played:{hg:0,ag:3}},{date:'2026-11-28T01:00:00Z',played:{hg:1,ag:0}},{day:'Wed, Dec 2'}]},
      {id:'r1W1',conf:'West',round:'r1',type:'bo3',a:'VAN',b:null,from:[null,'wcW'],games:[{date:'2026-11-23T01:30:00Z',played:{hg:2,ag:0}},{date:'2026-11-28T03:00:00Z',played:{hg:0,ag:1}},{day:'Wed, Dec 2'}]},
      {id:'r1W4',conf:'West',round:'r1',type:'bo3',a:'SJ',b:'HOU',games:[{date:'2026-11-25T03:00:00Z',played:{hg:2,ag:1}},{date:'2026-11-28T19:30:00Z',played:{hg:3,ag:2}},{date:'2026-12-03T03:00:00Z',played:{hg:3,ag:1}}]},
      {id:'r1W3',conf:'West',round:'r1',type:'bo3',a:'STL',b:'LAFC',games:[{date:'2026-11-24T01:00:00Z',played:{hg:3,ag:2}},{date:'2026-11-29T01:30:00Z',played:{hg:4,ag:1}},{date:'2026-12-03T01:30:00Z',played:{hg:1,ag:0}}]},
      {id:'r1W2',conf:'West',round:'r1',type:'bo3',a:'DAL',b:'POR',games:[{date:'2026-11-21T21:00:00Z',played:{hg:3,ag:0}},{date:'2026-11-29T03:30:00Z',played:{hg:2,ag:2,pk:'DAL'}},{day:'Wed, Dec 2'}]},
      {id:'csE1',conf:'East',round:'cs',type:'single',a:null,b:null,from:['r1E1','r1E4'],games:[{date:'2026-12-06T17:00:00Z',played:{hg:3,ag:1}}]},
      {id:'csE2',conf:'East',round:'cs',type:'single',a:null,b:null,from:['r1E3','r1E2'],games:[{date:'2026-12-06T00:30:00Z',played:{hg:2,ag:1}}]},
      {id:'csW1',conf:'West',round:'cs',type:'single',a:null,b:null,from:['r1W1','r1W4'],games:[{date:'2026-12-06T23:30:00Z',played:{hg:4,ag:2}}]},
      {id:'csW2',conf:'West',round:'cs',type:'single',a:null,b:null,from:['r1W3','r1W2'],games:[{date:'2026-12-06T20:45:00Z',played:{hg:0,ag:2}}]},
      {id:'cfE',conf:'East',round:'cf',type:'single',a:null,b:null,from:['csE1','csE2'],games:[{date:'2026-12-12T23:30:00Z',played:{hg:2,ag:0}}]},
      {id:'cfW',conf:'West',round:'cf',type:'single',a:null,b:null,from:['csW1','csW2'],games:[{date:'2026-12-13T02:00:00Z',played:{hg:2,ag:0}}]},
      {id:'cup',conf:'MLS',round:'cup',type:'single',a:null,b:null,from:['cfE','cfW'],games:[{date:'2026-12-19T02:00:00Z',played:{hg:1,ag:0}}]}
    ]
  },
  sources:'Standings after Sunday, Nov 1 games: Fox Sports standings (Nov 2, 05:18 UTC), reconciled line by line against Sunday’s results (Vancouver 5-1 Seattle, Atlanta 3-1 Toronto, Nashville 3-2 Red Bulls, New England 1-2 Miami, LAFC 1-3 Minnesota, Portland 3-1 Houston) and the Oct 31 results. Fixtures: ESPN schedule and Soccer America’s full-season schedule; Decision Day windows per MLS (East hosts 4 pm ET, West hosts 7 pm ET). Real Decision Day scores: theScore, MLS on Yahoo, AP, Goal, SI and club sites, checked Nov 14. Playoff format: MLS. Model: Poisson goals from each club’s goals for and against per game, shrunk 15% toward the league average, with a 10% home edge. Tiebreakers in the model: points, wins, goal difference, goals scored, then a coin toss; MLS also uses disciplinary points and home/away splits before the coin toss.',
  playoffSources:'Final table: Fox Sports, StatsCrew and TheMLSPulse (all three agree), and it matches the November 1 table plus the fifteen Decision Day scores exactly. Seeds, format and schedule: MLSsoccer.com field, format and Round One announcements, matched by SI and theScore; dates and times subject to change. Model: each club’s goals for and against per game over all 34 matches, shrunk 15% toward the league average, 10% home edge for the host. Playoff results through Round One Game 2 (Nov 19 to 28): MLSsoccer.com recaps and roundups, the AP playoff glance, club recaps (FC Cincinnati, LAFC, Chicago Fire), theScore, CBS, Field Level Media and Yahoo, at least two agreeing for every score, checked Dec 1. Wild Card and Round One games level after 90 minutes go straight to a shootout, scored here as a coin toss; later rounds add 30 minutes of extra time first. Later results: American Soccer Analysis API (americansocceranalysis.com, data licensed CC BY-SA 4.0), loaded by the results updater in this repo and reviewed before publishing.'
},
// ---------- Planned leagues: format specs ready, data not loaded yet ----------
{ id:'nfl-2026', name:'NFL 2026', sport:'Football', status:'planned', engine:'binary',
  spec:{season:'17 games, Sep to Jan', qualify:'7 per conference: 4 division winners plus 3 wild cards', bye:'No. 1 seed only', model:'Win probability from point-differential ratings; regular-season games can end in a tie after one 10-minute overtime, so ties count as half a win', note:'Needs division-winner logic, ties in the standings, and the NFL tiebreaker chain (head-to-head, division record, common games).'} },
{ id:'nba-2026-27', name:'NBA 2026-27', sport:'Basketball', status:'planned', engine:'binary',
  spec:{season:'82 games, Oct to Apr', qualify:'Top 6 per conference direct; 7 to 10 play the Play-In', bye:'None', model:'Win probability from net rating and home court; no draws', note:'Play-In is a mini bracket: 7v8 winner takes seed 7, loser plays the 9v10 winner for seed 8.'} },
{ id:'nhl-2026-27', name:'NHL 2026-27', sport:'Hockey', status:'planned', engine:'poisson-overtime',
  spec:{season:'82 games, Oct to Apr', qualify:'Top 3 per division plus 2 wild cards per conference', bye:'None', model:'Poisson goals; tied games resolved in overtime or shootout, loser keeps 1 point', note:'Points per game: 2 for a win, 1 for an overtime or shootout loss. Tiebreak on regulation wins first.'} },
{ id:'mlb-2027', name:'MLB 2027', sport:'Baseball', status:'planned', engine:'binary',
  spec:{season:'162 games, Mar to Sep', qualify:'6 per league: 3 division winners plus 3 wild cards', bye:'Top 2 division winners', model:'Win probability from run differential (Pythagorean) and home field', note:'2026 season is in the books; loads for 2027.'} },
{ id:'nwsl-2026', name:'NWSL 2026', sport:'Soccer', status:'planned', engine:'poisson',
  spec:{season:'Single table, 16 clubs', qualify:'Top 8 to the playoffs', bye:'None', model:'Same Poisson engine as MLS', note:'Single table, so one group instead of two conferences.'} },
{ id:'epl-2026-27', name:'Premier League 2026-27', sport:'Soccer', status:'planned', engine:'poisson',
  spec:{season:'38 games, Aug to May', qualify:'Top 4 or 5 to the Champions League; bottom 3 relegated', bye:'n/a', model:'Same Poisson engine as MLS', note:'Tiers become Champions League, Europe, relegation instead of playoff seeds.'} },
{ id:'bundesliga-2026-27', name:'Bundesliga 2026-27', sport:'Soccer', status:'planned', engine:'poisson',
  spec:{season:'34 games, Aug to May', qualify:'Top 4 to the Champions League; 16th to the relegation playoff; 17th and 18th relegated', bye:'n/a', model:'Same Poisson engine as MLS', note:'Tiebreak on goal difference before wins, unlike MLS.'} },
{ id:'ligamx-2027-clausura', name:'Liga MX Clausura 2027', sport:'Soccer', status:'planned', engine:'poisson',
  spec:{season:'17 games, Jan to May', qualify:'Top 6 direct to the Liguilla; 7 to 10 play the Play-In', bye:'n/a', model:'Same Poisson engine as MLS', note:'Short season, so ratings lean harder on the prior season.'} },
{ id:'cfb-2026', name:'College Football Playoff 2026', sport:'Football', status:'planned', engine:'rankings',
  spec:{season:'12 games plus conference title games', qualify:'12-team bracket by committee ranking', bye:'Top 4 seeds', model:'Different engine: ranking projection, not a standings table', note:'Pairs with the Karte electoral-map look.'} }
];

// ---------- Simulation engine ----------
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
// Common random numbers: every (season, match) pair gets its own stream, so setting one result
// leaves every other match's simulated scoreline unchanged and comparisons show the effect, not noise.
function h32(x){ x|=0; x=Math.imul(x^(x>>>16),0x7feb352d); x=Math.imul(x^(x>>>15),0x846ca68b); return (x^(x>>>16))>>>0; }
function subRng(seed,s,j){ return mulberry32(h32(seed^h32(Math.imul(s,0x9E3779B1)+j*7919+1))); }
// A forced result is 'H', 'D' or 'A', optionally with an exact score: 'H:2-1' (home goals first).
function parseForced(v){ if(!v) return null; const m=/^([HDA])(?::(\d{1,2})-(\d{1,2}))?$/.exec(v); if(!m) return null; const o={o:m[1],hg:null,ag:null}; if(m[2]!==undefined){ o.hg=+m[2]; o.ag=+m[3]; const ok=m[1]==='H'?o.hg>o.ag:m[1]==='D'?o.hg===o.ag:o.ag>o.hg; if(!ok) return null; } return o; }
function poisson(lambda,rnd){ const L=Math.exp(-lambda); let k=0,p=1; do{ k++; p*=rnd(); }while(p>L); return k-1; }
function poisTable(l,K){ const t=new Float64Array(K+1); let p=Math.exp(-l); t[0]=p; for(let k=1;k<=K;k++){ p*=l/k; t[k]=p; } return t; }
function outcomeProbs(lh,la){ const K=12,ph=poisTable(lh,K),pa=poisTable(la,K); let H=0,D=0,A=0; for(let i=0;i<=K;i++)for(let j=0;j<=K;j++){ const p=ph[i]*pa[j]; if(i>j)H+=p; else if(i===j)D+=p; else A+=p; } const s=H+D+A; return [H/s,D/s,A/s]; }

function buildRatings(L,opts){
  const teams=L.teams,n=teams.length; let gf=0,gp=0; for(const t of teams){ gf+=t.gf; gp+=t.gp; }
  const avg=gf/gp; const k=opts.model==='even'?0:(L.model.shrink??0.85);
  const att=new Float64Array(n),def=new Float64Array(n);
  teams.forEach((t,i)=>{ att[i]=1+k*((t.gf/t.gp)/avg-1); def[i]=1+k*((t.ga/t.gp)/avg-1); });
  const e=opts.homeEdge/100; return {avg,att,def,h:1+e,a:1-e};
}
function fixtureLambdas(L,opts){
  const R=buildRatings(L,opts); const idx=Object.fromEntries(L.teams.map((t,i)=>[t.id,i]));
  return L.fixtures.map(f=>{ const hi=idx[f.home],ai=idx[f.away]; return {hi,ai,lh:R.avg*R.att[hi]*R.def[ai]*R.h,la:R.avg*R.att[ai]*R.def[hi]*R.a}; });
}
function simulate(L,opts){
  const teams=L.teams,n=teams.length,F=L.fixtures,nf=F.length,fmt=L.format;
  const lam=fixtureLambdas(L,opts);
  const forced=F.map(f=>parseForced(opts.forced[f.id]));
  const groups=fmt.groups.map(g=>teams.map((t,i)=>t.group===g.id?i:-1).filter(i=>i>=0));
  const gsize=Math.max(...groups.map(g=>g.length));
  const S=opts.sims, seed=opts.seed;
  const basePts=new Int32Array(n),baseW=new Int32Array(n),baseGD=new Int32Array(n),baseGF=new Int32Array(n);
  teams.forEach((t,i)=>{ basePts[i]=t.w*fmt.points.H[0]+t.d*fmt.points.D[0]; baseW[i]=t.w; baseGD[i]=t.gf-t.ga; baseGF[i]=t.gf; });
  const pts=new Int32Array(n),w=new Int32Array(n),gd=new Int32Array(n),gf=new Int32Array(n),key=new Float64Array(n);
  const tiers=fmt.tiers; const tierCount=tiers.map(()=>new Int32Array(n));
  const seedCount=new Int32Array(n*(gsize+1)); const overall=new Int32Array(n);
  const outcomes=new Uint8Array(S*nf); const made=new Uint8Array(S*n);
  const cmp=(x,y)=>(pts[y]-pts[x])||(w[y]-w[x])||(gd[y]-gd[x])||(gf[y]-gf[x])||(key[y]-key[x]);
  const orders=groups.map(g=>g.slice());
  const OUT=['H','D','A'];
  for(let s=0;s<S;s++){
    pts.set(basePts); w.set(baseW); gd.set(baseGD); gf.set(baseGF);
    const kr=subRng(seed,s,100000); for(let i=0;i<n;i++) key[i]=kr();
    const so=s*nf;
    for(let f=0;f<nf;f++){
      const m=lam[f]; let hg,ag,tries=0; const fc=forced[f]; const fo=fc?fc.o:null; const rnd=subRng(seed,s,f);
      if(fc&&fc.hg!==null){ hg=fc.hg; ag=fc.ag; }
      else{
        do{ hg=poisson(m.lh,rnd); ag=poisson(m.la,rnd); tries++; }while(fo&&OUT[hg>ag?0:hg===ag?1:2]!==fo&&tries<40);
        if(fo){ if(fo==='H'&&hg<=ag) hg=ag+1; else if(fo==='D'&&hg!==ag) ag=hg; else if(fo==='A'&&ag<=hg) ag=hg+1; }
      }
      const o=hg>ag?0:hg===ag?1:2; outcomes[so+f]=o;
      const pp=fmt.points[OUT[o]]; pts[m.hi]+=pp[0]; pts[m.ai]+=pp[1];
      if(o===0) w[m.hi]++; else if(o===2) w[m.ai]++;
      gd[m.hi]+=hg-ag; gd[m.ai]+=ag-hg; gf[m.hi]+=hg; gf[m.ai]+=ag;
    }
    const mo=s*n;
    for(let g=0;g<groups.length;g++){
      const ord=orders[g]; ord.sort(cmp);
      for(let r=0;r<ord.length;r++){
        const t=ord[r],seed=r+1; seedCount[t*(gsize+1)+seed]++;
        for(let k=0;k<tiers.length;k++) if(seed<=tiers[k].seedMax) tierCount[k][t]++;
        if(seed<=fmt.qualify) made[mo+t]=1;
      }
    }
    let best=0; for(let i=1;i<n;i++) if(cmp(i,best)<0) best=i; overall[best]++;
  }
  return {S,n,nf,gsize,tierCount,seedCount,overall,outcomes,made,lam,
    probs:lam.map(m=>outcomeProbs(m.lh,m.la))};
}
// Deterministic status: 'in' when at most (qualify-1) rivals can still finish ahead even if the team loses out;
// 'out' when at least (qualify) rivals are ahead even if the team wins out; else 'alive'. Also flags a locked No. 1 seed.
function statuses(L,forced){
  // Results you set count as played, so In and Out follow your scenario.
  const fmt=L.format, left={}, addP={}, addW={}; L.teams.forEach(t=>{left[t.id]=0; addP[t.id]=0; addW[t.id]=0;});
  L.fixtures.forEach(f=>{ const fc=parseForced(forced&&forced[f.id]);
    if(!fc){ left[f.home]++; left[f.away]++; return; }
    const pp=fmt.points[fc.o]; addP[f.home]+=pp[0]; addP[f.away]+=pp[1]; if(fc.o==='H') addW[f.home]++; else if(fc.o==='A') addW[f.away]++; });
  const W=fmt.points.H[0]; const info=L.teams.map(t=>{ const pts=t.w*W+t.d+addP[t.id], w=t.w+addW[t.id]; return {id:t.id,group:t.group,pts,w,left:left[t.id],maxPts:pts+W*left[t.id],maxW:w+left[t.id]}; });
  const res={};
  for(const t of info){
    const rivals=info.filter(u=>u.group===t.group&&u.id!==t.id);
    const canFinishAhead=rivals.filter(u=>u.maxPts>t.pts||(u.maxPts===t.pts&&u.maxW>=t.w)).length;
    const certainlyAhead=rivals.filter(u=>u.pts>t.maxPts||(u.pts===t.maxPts&&u.w>t.maxW)).length;
    res[t.id]={status:certainlyAhead>=fmt.qualify?'out':canFinishAhead<=fmt.qualify-1?'in':'alive',top1:canFinishAhead===0,left:t.left,maxPts:t.maxPts,pts:t.pts};
  }
  // overall best record locked?
  const bestPts=Math.max(...info.map(t=>t.pts)); const leaders=info.filter(t=>t.pts===bestPts);
  let shield=null; if(leaders.length===1){ const t=leaders[0]; const others=info.filter(u=>u.id!==t.id); if(others.every(u=>u.maxPts<t.pts||(u.maxPts===t.pts&&u.maxW<t.w))) shield=t.id; }
  return {teams:res,shieldLocked:shield};
}
function leverage(L,res,focusIdx){
  const out=[]; const n=res.n,nf=res.nf,S=res.S;
  for(let f=0;f<nf;f++){
    const cnt=[0,0,0],mk=[0,0,0];
    for(let s=0;s<S;s++){ const o=res.outcomes[s*nf+f]; cnt[o]++; if(res.made[s*n+focusIdx]) mk[o]++; }
    const p=cnt.map((c,i)=>c?mk[i]/c:null); const vals=p.filter(v=>v!==null);
    out.push({f,p,cnt,swing:vals.length>1?Math.max(...vals)-Math.min(...vals):0});
  }
  return out;
}
// Snapshot check: the page refuses to show odds from a table that does not add up.
function validateSnapshot(L){
  const errs=[]; const ids=new Set(L.teams.map(t=>t.id)); const G=L.snapshot&&L.snapshot.gamesPerTeam;
  const left={}; L.teams.forEach(t=>left[t.id]=0);
  for(const f of L.fixtures){ if(!ids.has(f.home)||!ids.has(f.away)) errs.push('Fixture '+f.id+' names an unknown club'); else { left[f.home]++; left[f.away]++; } }
  let W=0,Lo=0,D=0,GF=0,GA=0;
  for(const t of L.teams){
    if(t.w+t.d+t.l!==t.gp) errs.push(t.name+': wins, draws and losses do not add up to games played');
    if(G&&t.gp+left[t.id]!==G) errs.push(t.name+': games played plus matches left is not '+G);
    W+=t.w; Lo+=t.l; D+=t.d; GF+=t.gf; GA+=t.ga;
  }
  if(W!==Lo) errs.push('League wins ('+W+') do not equal league losses ('+Lo+')');
  if(D%2) errs.push('League draws are odd');
  if(GF!==GA) errs.push('League goals for ('+GF+') do not equal goals against ('+GA+')');
  return errs;
}
// ---------- Final table: snapshot plus the real Decision Day scores ----------
// Returns a league-shaped object with the 34-game table, used by the playoff view and its rating model.
function finalLeague(L){
  const T=Object.fromEntries(L.teams.map(t=>[t.id,{...t}]));
  for(const f of L.fixtures){ const r=parseForced(L.realResults&&L.realResults[f.id]); if(!r||r.hg===null) continue;
    const h=T[f.home],a=T[f.away]; h.gp++; a.gp++; h.gf+=r.hg; h.ga+=r.ag; a.gf+=r.ag; a.ga+=r.hg;
    if(r.o==='H'){ h.w++; a.l++; } else if(r.o==='A'){ a.w++; h.l++; } else { h.d++; a.d++; } }
  return {...L, teams:L.teams.map(t=>T[t.id]), fixtures:[], snapshot:{...L.snapshot,gamesPerTeam:L.snapshot.gamesPerTeam}};
}
// Final-table check: every club must match the official table, every club must have played every game,
// and the playoff seeds must be the top nine of each conference by points, wins, goal difference, goals scored.
function validateFinal(L){
  const F=finalLeague(L); const errs=validateSnapshot(F); const G=L.snapshot.gamesPerTeam;
  for(const t of F.teams){ const o=L.officialFinal&&L.officialFinal[t.id];
    if(!o){ errs.push(t.name+': missing from the official final table'); continue; }
    const mine=[t.w,t.d,t.l,t.gf,t.ga]; if(mine.join()!==o.join()) errs.push(t.name+': computed '+mine.join('-')+' but the official table says '+o.join('-'));
    if(t.gp!==G) errs.push(t.name+': '+t.gp+' games played, expected '+G); }
  const P=L.playoffs; const W=L.format.points.H[0];
  if(P) for(const g of L.format.groups){ const ord=F.teams.filter(t=>t.group===g.id).sort((a,b)=>((b.w*W+b.d)-(a.w*W+a.d))||(b.w-a.w)||((b.gf-b.ga)-(a.gf-a.ga))||(b.gf-a.gf));
    const top=ord.slice(0,L.format.qualify).map(t=>t.id); if(top.join()!==P.seeds[g.id].join()) errs.push(g.name+' seeds do not match the final table'); }
  return {errs,F};
}
// ENGINE-END
