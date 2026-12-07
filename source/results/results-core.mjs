// Berthbound results updater: the pure logic. No network, no file writes, no model calls.
// Reads the bracket from engine.js, reads a results feed, and works out which final scores are
// new or corrected. Anything it cannot place with certainty is left alone and flagged.
import vm from 'node:vm';
import crypto from 'node:crypto';

export class SourceError extends Error {}

const HOUR = 3600e3;
const clone = o => JSON.parse(JSON.stringify(o));
const isInt = v => Number.isInteger(v);
// Order-insensitive JSON, used to compare data across the edit.
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.fromEntries(Object.keys(x).sort().map(key => [key, x[key]])) : x);

// ---------- Load the site's own data and bracket rules ----------
export function loadEngine(engineText, playoffEngineText, leagueId) {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(engineText + '\n' + playoffEngineText + '\n;globalThis.__x={LEAGUES,validateFinal,playoffState,gameHosts,ROUND_LABEL};', ctx, { timeout: 10000 });
  const X = ctx.__x;
  const L = X.LEAGUES.find(l => l.id === leagueId);
  if (!L || !L.playoffs) throw new Error('league ' + leagueId + ' with a playoffs block was not found in engine.js');
  const { errs, F } = X.validateFinal(L);
  if (errs.length) throw new Error('engine.js fails its own final-table check: ' + [...errs].join('; '));
  return { X, L, F, leagues: clone(X.LEAGUES), P: clone(L.playoffs), names: Object.fromEntries(L.teams.map(t => [t.id, t.name])) };
}

// ---------- Source adapter: American Soccer Analysis games feed ----------
function parseUtc(s) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?: UTC|Z)$/.exec(typeof s === 'string' ? s : '');
  if (!m) return null;
  const t = Date.parse(m[1] + 'T' + m[2] + 'Z');
  return Number.isNaN(t) ? null : t;
}
const iso = ms => new Date(ms).toISOString().replace('.000Z', 'Z');

// A feed that is not shaped like the feed is rejected whole (SourceError): the caller keeps the last good data.
// A single game that cannot be used (unknown club, bad score) is kept with a problem note and flagged later.
export function normalizeAsa(raw, cfg) {
  if (!Array.isArray(raw)) throw new SourceError('the feed is not a list of games');
  if (raw.length > 400) throw new SourceError('the feed lists ' + raw.length + ' games, far more than a playoff bracket holds');
  const seen = new Set(); const games = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) throw new SourceError('a feed entry is not a game record');
    for (const k of ['game_id', 'date_time_utc', 'home_team_id', 'away_team_id', 'status'])
      if (typeof r[k] !== 'string' || !r[k]) throw new SourceError('a feed entry has no usable ' + k);
    if (seen.has(r.game_id)) throw new SourceError('the feed lists game ' + r.game_id + ' twice');
    seen.add(r.game_id);
    const kickoff = parseUtc(r.date_time_utc);
    if (kickoff === null) throw new SourceError('game ' + r.game_id + ' has an unreadable kickoff time');
    if (r.season_name != null && String(r.season_name) !== cfg.season) throw new SourceError('the feed has a game from season ' + r.season_name + ', expected ' + cfg.season);
    const g = {
      srcId: r.game_id, kickoff, kickoffIso: iso(kickoff),
      home: cfg.teams[r.home_team_id] || null, away: cfg.teams[r.away_team_id] || null,
      knockout: r.knockout_game === true,
      status: r.status, final: r.status === 'FullTime',
      hg: r.home_score, ag: r.away_score,
      pens: r.penalties == null ? null : r.penalties, hp: r.home_penalties == null ? null : r.home_penalties, ap: r.away_penalties == null ? null : r.away_penalties,
      updated: parseUtc(r.last_updated_utc), problem: null
    };
    if (!g.home || !g.away) g.problem = 'a club id in the feed is not in the team map (' + (g.home ? '' : r.home_team_id + ' ') + (g.away ? '' : r.away_team_id) + ')';
    else if (g.home === g.away) g.problem = 'home and away are the same club';
    else if (g.final && !(isInt(g.hg) && isInt(g.ag) && g.hg >= 0 && g.ag >= 0 && g.hg <= 30 && g.ag <= 30)) g.problem = 'the final score is not two whole numbers';
    games.push(g);
  }
  return games;
}

// ---------- One game: turn the feed row into the site's played:{hg,ag,pk} ----------
// The site stores the host's goals first. Wild Card and Round One: the 90-minute score. Later rounds: the score after extra time.
// A level score needs a shootout winner in every round. No winner, no update.
export function playedFrom(g) {
  if (g.hg !== g.ag) {
    if ((g.pens !== null && g.pens !== false) || g.hp !== null || g.ap !== null)
      return { code: 'shootout-on-decided-game', message: 'the feed shows a shootout on a game that was not level (' + g.hg + '-' + g.ag + ')' };
    return { played: { hg: g.hg, ag: g.ag } };
  }
  if (g.pens !== true) {
    if (g.hp !== null || g.ap !== null) return { code: 'shootout-winner-invalid', message: 'level at ' + g.hg + '-' + g.ag + ' with shootout numbers but no shootout marked in the feed' };
    return { code: 'shootout-winner-missing', message: 'level at ' + g.hg + '-' + g.ag + ' and the feed has no shootout result yet' };
  }
  if (!(isInt(g.hp) && isInt(g.ap) && g.hp >= 0 && g.ap >= 0 && g.hp <= 40 && g.ap <= 40))
    return { code: 'shootout-winner-invalid', message: 'level at ' + g.hg + '-' + g.ag + ' and the shootout score is missing or not whole numbers' };
  if (g.hp === g.ap) return { code: 'shootout-winner-invalid', message: 'level at ' + g.hg + '-' + g.ag + ' and the shootout score is level too (' + g.hp + '-' + g.ap + ')' };
  return { played: { hg: g.hg, ag: g.ag, pk: g.hp > g.ap ? g.home : g.away }, shootout: { home: g.hp, away: g.ap } };
}
const normPlayed = p => ({ hg: p.hg, ag: p.ag, pk: p.pk || null });
const samePlayed = (x, y) => x.hg === y.hg && x.ag === y.ag && (x.pk || null) === (y.pk || null);

// ---------- Bracket sanity on any data we are about to propose ----------
export function validateBracket(X, F, P) {
  const errs = []; const st = X.playoffState(F, P, {});
  for (const sr of P.series) {
    const s = st.series[sr.id]; const need = sr.type === 'bo3' ? 2 : 1; let wa = 0, wb = 0, gap = false;
    (sr.games || []).forEach((gm, i) => {
      const gid = sr.id + '-g' + (i + 1);
      if (!gm || !gm.played) { gap = true; return; }
      const r = gm.played;
      if (!s.a || !s.b) { errs.push(gid + ' has a result but its two clubs are not decided'); return; }
      if (gap) errs.push(gid + ' has a result but an earlier game of the series does not');
      if (wa >= need || wb >= need) errs.push(gid + ' has a result after the series was already decided');
      if (!(isInt(r.hg) && isInt(r.ag) && r.hg >= 0 && r.ag >= 0)) { errs.push(gid + ' has a score that is not two whole numbers'); return; }
      const [home, away] = X.gameHosts(F, P, sr, s.a, s.b, i);
      if (r.hg === r.ag && r.pk !== home && r.pk !== away) errs.push(gid + ' is level with no valid shootout winner');
      if (r.hg !== r.ag && r.pk) errs.push(gid + ' has a shootout winner but was not level');
      const adv = r.hg > r.ag ? home : r.ag > r.hg ? away : r.pk;
      if (adv === s.a) wa++; else wb++;
    });
  }
  return errs;
}

// ---------- Decide: which results are new, which are corrected, which need a person ----------
export function decide({ X, F, P, names }, games, { window = null, now = Date.now() } = {}) {
  const P2 = clone(P); const changes = new Map(); const flags = new Map(); const used = new Set(); const blocked = new Set();
  const label = (sr, i) => X.ROUND_LABEL[sr.round] + (sr.type === 'bo3' ? ' Game ' + (i + 1) : '');
  const flag = (code, sr, i, message, extra) => flags.set(code + '|' + (sr ? sr.id : '') + '|' + (i ?? '') + '|' + (extra && extra.srcId || ''), { code, sid: sr ? sr.id : null, gid: sr && i != null ? sr.id + '-g' + (i + 1) : null, message, ...extra });
  const from = Date.parse(P.firstKickoff) - 24 * HOUR;
  const inScope = games.filter(g => g.knockout && g.kickoff >= from);
  const finals = inScope.filter(g => g.final);
  for (const g of finals.filter(g => g.problem)) flag('unusable-source-game', null, null, 'feed game ' + g.srcId + ' (' + g.kickoffIso + ') cannot be used: ' + g.problem, { srcId: g.srcId });
  const usable = finals.filter(g => !g.problem);
  const st0 = X.playoffState(F, P, {});

  const seriesById = Object.fromEntries(P2.series.map(sr => [sr.id, sr]));
  for (let pass = 0; pass < 8; pass++) {
    let st = X.playoffState(F, P2, {}); let progressed = false;
    for (const sr of P2.series) {
      if (blocked.has(sr.id)) continue;
      const s = st.series[sr.id]; if (!s.a || !s.b) continue;
      const pair = usable.filter(g => (g.home === s.a && g.away === s.b) || (g.home === s.b && g.away === s.a)).sort((x, y) => x.kickoff - y.kickoff);
      const slots = sr.type === 'bo3' ? 3 : 1; const need = sr.type === 'bo3' ? 2 : 1;
      const onFile = (sr.games || []).filter(gm => gm && gm.played).length;
      const stop = (code, i, message, extra) => { flag(code, sr, i, message, extra); blocked.add(sr.id); };
      if (pair.length < onFile) { stop('source-missing-games', null, s.a + ' v ' + s.b + ': ' + onFile + ' result(s) on file but the feed has ' + pair.length + '. Nothing in this series was touched.'); continue; }
      if (pair.length > slots) { stop('too-many-source-games', null, s.a + ' v ' + s.b + ': the feed has ' + pair.length + ' games for a series of ' + slots + '. Nothing in this series was touched.'); continue; }
      let feederEnd = -Infinity;
      for (const fid of sr.from || []) {
        const fsr = fid && seriesById[fid];
        for (const gm of (fsr && fsr.games) || []) {
          const t = gm && gm.played && gm.date ? Date.parse(gm.date) : NaN;
          if (Number.isFinite(t) && t > feederEnd) feederEnd = t;
        }
      }
      let wa = 0, wb = 0, prev = feederEnd, failed = false;
      const stagedGames = [], stagedChanges = [], stagedUsed = [];
      for (let i = 0; i < pair.length; i++) {
        const g = pair[i]; const gid = sr.id + '-g' + (i + 1); const slot = sr.games[i];
        const where = label(sr, i) + ', ' + g.home + ' v ' + g.away + ' (' + g.kickoffIso + ')';
        if (!slot) { stop('no-slot', i, where + ': engine.js has no slot for this game'); failed = true; break; }
        if (wa >= need || wb >= need) { stop('game-after-series-decided', i, where + ': the series was already decided by the earlier games'); failed = true; break; }
        const [home, away] = X.gameHosts(F, P2, sr, s.a, s.b, i);
        if (g.home !== home) { stop('host-mismatch', i, where + ': the feed has ' + g.home + ' at home but the bracket expects ' + home + ' to host this game'); failed = true; break; }
        if (slot.date && Math.abs(Date.parse(slot.date) - g.kickoff) > 36 * HOUR) { stop('date-mismatch', i, where + ': kickoff is more than 36 hours from the ' + slot.date + ' on file'); failed = true; break; }
        if (g.kickoff <= prev) { stop('date-mismatch', i, where + ': kickoff is not after ' + (i === 0 ? 'the feeder series finished' : 'the previous game of the series')); failed = true; break; }
        prev = g.kickoff;
        const res = playedFrom(g);
        if (res.code) { stop(res.code, i, where + ': ' + res.message + '. The bracket was left unchanged for this series.', { srcId: g.srcId }); failed = true; break; }
        const cur = slot.played ? normPlayed(slot.played) : null; const next = normPlayed(res.played);
        if (!cur || !samePlayed(cur, next)) {
          const first = changes.get(gid);
          stagedChanges.push([gid, { gid, sid: sr.id, round: sr.round, label: label(sr, i), kind: first ? first.kind : cur ? 'corrected' : 'new', home, away,
            before: first ? first.before : cur, after: next, shootout: res.shootout || null, kickoff: g.kickoffIso, srcId: g.srcId, sourceUpdated: g.updated ? iso(g.updated) : null }]);
          const rebuilt = { ...slot }; delete rebuilt.day; delete rebuilt.played;
          if (!rebuilt.date) rebuilt.date = g.kickoffIso;
          rebuilt.played = res.played; stagedGames.push([i, rebuilt]);
        }
        stagedUsed.push(g.srcId);
        const adv = next.hg > next.ag ? home : next.ag > next.hg ? away : next.pk;
        if (adv === s.a) wa++; else wb++;
      }
      if (!failed) {
        for (const [gid, ch] of stagedChanges) changes.set(gid, ch);
        for (const [i, rebuilt] of stagedGames) sr.games[i] = rebuilt;
        for (const srcId of stagedUsed) used.add(srcId);
        if (stagedGames.length) { progressed = true; st = X.playoffState(F, P2, {}); }
      }
    }
    if (!progressed) break;
  }

  // Finals the feed has that could not be placed anywhere in the bracket.
  const stEnd = X.playoffState(F, P2, {});
  const blockedPairs = [...blocked].map(sid => stEnd.series[sid]).filter(Boolean);
  for (const g of usable) {
    if (used.has(g.srcId)) continue;
    if (blockedPairs.some(s => (g.home === s.a && g.away === s.b) || (g.home === s.b && g.away === s.a))) continue;
    flag('unmatched-source-game', null, null, 'feed game ' + g.home + ' v ' + g.away + ' (' + g.kickoffIso + ') does not fit any decided matchup in the bracket', { srcId: g.srcId });
  }

  // A correction may not change who advanced out of a series when later games are already on file.
  let refused = null;
  if (changes.size) {
    for (const sr of P.series) {
      if (!(sr.games || []).some(gm => gm && gm.played)) continue;
      const b = st0.series[sr.id], a = stEnd.series[sr.id];
      if (b.a !== a.a || b.b !== a.b) { refused = 'a correction would change who plays in ' + sr.id + ', which already has results on file'; break; }
    }
    if (!refused) {
      const byId = Object.fromEntries(P2.series.map(sr => [sr.id, sr]));
      for (const c of changes.values()) {
        const sr = byId[c.sid], a = stEnd.series[c.sid], gi = Number(c.gid.slice(c.sid.length + 2)) - 1;
        if (!sr || !a || !a.a || !a.b) { refused = 'proposed change ' + c.gid + ' no longer has a decided matchup'; break; }
        const [h, aw] = X.gameHosts(F, P2, sr, a.a, a.b, gi);
        if (h !== c.home || aw !== c.away) { refused = 'proposed change ' + c.gid + ' (' + c.home + ' v ' + c.away + ') does not match the final bracket (' + h + ' v ' + aw + ')'; break; }
      }
    }
    if (!refused) { const errs = validateBracket(X, F, P2); if (errs.length) refused = 'the proposed bracket does not hold together: ' + errs.join('; '); }
  }
  if (refused) {
    flag('proposal-refused', null, null, 'No results were changed: ' + refused + '.');
    return finish({ X, F, P, names }, P, [], flags, games, inScope, used);
  }
  // Missing is different from unchanged. Once a single-elimination match is overdue,
  // keep the last good bracket and flag the missing validated final, without inventing a score.
  if (window) for (const sr of P2.series) {
    if (sr.round !== window.round || sr.type !== 'single' || blocked.has(sr.id)) continue;
    const slot = sr.games?.[0];
    if (!slot || slot.played) continue;
    const due = slot.date
      ? Date.parse(slot.date) + 6 * HOUR
      : Date.parse(window.to + 'T05:00:00Z') + 30 * HOUR;
    if (now >= due) flag('final-not-confirmed', sr, 0,
      label(sr, 0) + ' (' + sr.id + '): no validated final after the feed grace period. The last good bracket was kept.');
  }
  return finish({ X, F, P, names }, P2, [...changes.values()], flags, games, inScope, used);
}

function finish({ X, F, P, names }, P2, changes, flags, games, inScope, used) {
  const st0 = X.playoffState(F, P, {}); const st1 = X.playoffState(F, P2, {});
  const effects = [];
  for (const sr of P2.series) {
    const b = st0.series[sr.id], a = st1.series[sr.id];
    if (a.winner && a.winner !== b.winner) { const loser = a.winner === a.a ? a.b : a.a; effects.push({ sid: sr.id, winner: a.winner, loser, text: names[a.winner] + ' advance, ' + names[loser] + ' are out' + (b.winner ? ' (this reverses the result on file)' : '') }); }
    else if (b.winner && !a.winner) { effects.push({ sid: sr.id, winner: null, loser: null, text: names[b.winner] + ' no longer clinch ' + sr.id + ' (this reverses the result on file)' }); }
  }
  if (st1.champion && st1.champion !== st0.champion) effects.push({ sid: 'cup', winner: st1.champion, text: names[st1.champion] + ' win MLS Cup' });
  if (changes.length) {
    // Data date: the latest time the source touched any game now on file, never earlier than the date already shown.
    const stamps = games.filter(g => used.has(g.srcId)).map(g => g.updated || g.kickoff + 3 * HOUR);
    P2.asOf = iso(Math.max(Date.parse(P.asOf) || 0, ...stamps));
    let last = null;
    for (const sr of P2.series) (sr.games || []).forEach((gm, i) => { if (gm && gm.played && gm.date && (!last || Date.parse(gm.date) > last.t)) last = { t: Date.parse(gm.date), sr, i }; });
    if (last) {
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' }).formatToParts(new Date(last.t)).map(p => [p.type, p.value]));
      P2.resultsThrough = X.ROUND_LABEL[last.sr.round] + (last.sr.type === 'bo3' ? ' Game ' + (last.i + 1) : '') + ', ' + parts.weekday + ' ' + parts.month + ' ' + parts.day;
    }
  }
  const flagList = [...flags.values()];
  return {
    P2, changes, flags: flagList, effects, champion: st1.champion || null,
    flagFingerprint: flagList.length ? crypto.createHash('sha256').update(flagList.map(f => f.code + '|' + (f.gid || f.sid || f.srcId || '') + '|' + f.message).sort().join('\n')).digest('hex').slice(0, 16) : '',
    counts: { feedGames: games.length, playoffGames: inScope.length, finals: inScope.filter(g => g.final).length, matched: used.size }
  };
}

// ---------- Apply the decision to the engine.js text, then prove the edit did exactly what was decided ----------
function skipString(t, i) { const q = t[i]; i++; while (i < t.length) { if (t[i] === '\\') { i += 2; continue; } if (t[i] === q) return i + 1; i++; } throw new Error('unterminated string in engine.js'); }
function matchClose(t, open) {
  const pairs = { '{': '}', '[': ']', '(': ')' }; const stack = []; let i = open;
  while (i < t.length) {
    const c = t[i];
    if (c === "'" || c === '"' || c === '`') { i = skipString(t, i); continue; }
    if (c === '/' && t[i + 1] === '/') { const n = t.indexOf('\n', i); i = n < 0 ? t.length : n; continue; }
    if (c === '/' && t[i + 1] === '*') { const n = t.indexOf('*/', i + 2); if (n < 0) throw new Error('unterminated comment in engine.js'); i = n + 2; continue; }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === '}' || c === ']' || c === ')') { if (stack.pop() !== c) throw new Error('unbalanced brackets in engine.js'); if (!stack.length) return i; }
    i++;
  }
  throw new Error('bracket never closes in engine.js');
}
function only(t, needle, from, to, what) {
  const i = t.indexOf(needle, from);
  if (i < 0 || i >= to) throw new Error(what + ' not found in engine.js');
  const j = t.indexOf(needle, i + needle.length);
  if (j >= 0 && j < to) throw new Error(what + ' appears more than once in engine.js');
  return i;
}
const jsStr = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n') + "'";
function render(v) {
  if (v === null) return 'null';
  if (typeof v === 'string') return jsStr(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return '[' + v.map(render).join(',') + ']';
  return '{' + Object.entries(v).map(([k, x]) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : jsStr(k)) + ':' + render(x)).join(',') + '}';
}
function setStringField(t, key, value, from, to) {
  const re = new RegExp('(?:^|[^A-Za-z0-9_$])' + key + ':\\s*([\'"])', 'g');
  const slice = t.slice(from, to);
  let found = null, m;
  while ((m = re.exec(slice))) {
    if (found !== null) throw new Error(key + ' appears more than once in engine.js');
    found = from + m.index + m[0].length - 1;
  }
  if (found === null) throw new Error(key + ' not found in engine.js');
  const end = skipString(t, found);
  return t.slice(0, found) + jsStr(value) + t.slice(end);
}

export function applyToText(engineText, playoffEngineText, cfg, before, P2) {
  let t = engineText;
  const leagueAt = only(t, "id:'" + cfg.league + "'", 0, t.length, 'league ' + cfg.league);
  const leagueOpen = t.lastIndexOf('{', leagueAt);
  if (leagueOpen < 0) throw new Error('league block for ' + cfg.league + ' not found in engine.js');
  const leagueBounds = () => [leagueOpen, matchClose(t, leagueOpen)];
  const block = () => {
    const [lo, lc] = leagueBounds();
    const pKey = only(t, 'playoffs:{', lo, lc, 'playoffs block');
    const open = t.indexOf('{', pKey);
    return [open, matchClose(t, open)];
  };
  block();
  // 1. game slots
  before.P.series.forEach((sr, k) => {
    const next = P2.series[k]; if (next.id !== sr.id) throw new Error('series order changed');
    (next.games || []).forEach((gm, i) => {
      if (canon(gm) === canon(sr.games[i])) return;
      const [bo, bc] = block();
      const sAt = only(t, "{id:'" + sr.id + "',", bo, bc, 'series ' + sr.id); const sEnd = matchClose(t, sAt);
      const gAt = only(t, 'games:[', sAt, sEnd, 'games list of ' + sr.id) + 'games:'.length; const gEnd = matchClose(t, gAt);
      const spans = []; let p = gAt + 1;
      while (p < gEnd) { if (t[p] === '{') { const e = matchClose(t, p); spans.push([p, e + 1]); p = e + 1; } else if (/[\s,]/.test(t[p])) p++; else throw new Error('unexpected text in the games list of ' + sr.id); }
      if (!spans[i]) throw new Error('game slot ' + (i + 1) + ' of ' + sr.id + ' not found');
      t = t.slice(0, spans[i][0]) + render(gm) + t.slice(spans[i][1]);
    });
  });
  // 2. data date and label
  for (const key of ['asOf', 'resultsThrough']) if (P2[key] !== before.P[key]) { const [bo, bc] = block(); t = setStringField(t, key, P2[key], bo, bc); }
  // 3. credit the source once, in the line the page already shows
  const expected = clone(before.leagues); const li = expected.findIndex(l => l.id === cfg.league);
  expected[li].playoffs = P2;
  const src = expected[li].playoffSources;
  if (typeof src === 'string' && cfg.sourcesSentence && !src.includes(cfg.sourcesSentence.trim())) {
    expected[li].playoffSources = src + cfg.sourcesSentence;
    const [lo, lc] = leagueBounds(); t = setStringField(t, 'playoffSources', expected[li].playoffSources, lo, lc);
  }
  // 4. proof: the edited file must load, pass its own checks, and equal the decided data exactly
  const after = loadEngine(t, playoffEngineText, cfg.league);
  if (canon(after.leagues) !== canon(expected)) throw new Error('the edited engine.js does not match the decided data; nothing was written');
  const changedLines = (() => { const a = engineText.split('\n'), b = t.split('\n'); if (a.length !== b.length) return -1; let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; })();
  if (changedLines < 0) throw new Error('the edit changed the number of lines in engine.js; nothing was written');
  return { text: t, changedLines };
}

// ---------- Scheduled runs only look during match windows ----------
// A window opens at 11 am Eastern on its first match day and closes 36 hours after the end of its last match day,
// which leaves room for late kickoffs, the source's posting delay and next-day corrections.
export function inWindow(cfg, nowMs) {
  for (const w of cfg.windows || []) {
    const open = Date.parse(w.from + 'T16:00:00Z'); const close = Date.parse(w.to + 'T05:00:00Z') + (24 + 36) * HOUR;
    if (nowMs >= open && nowMs <= close) return w;
  }
  return null;
}

// ---------- Words: run summary, pull request title and body ----------
const scoreLine = (c, names) => names[c.home] + ' ' + c.after.hg + ', ' + names[c.away] + ' ' + c.after.ag + (c.after.pk ? ' (' + names[c.after.pk] + ' won the shootout' + (c.shootout ? ' ' + Math.max(c.shootout.home, c.shootout.away) + '-' + Math.min(c.shootout.home, c.shootout.away) : '') + ')' : '');
const fmtPlayed = p => p ? p.hg + '-' + p.ag + (p.pk ? ' (' + p.pk + ' on penalties)' : '') : 'none';
export function describe(result, names, cfg, meta) {
  const { changes, flags, effects } = result; const lines = [];
  const title = changes.length
    ? (changes.some(c => c.kind === 'corrected') && !changes.some(c => c.kind === 'new') ? 'Results correction: ' : 'Results: ') + changes.map(c => c.home + ' ' + c.after.hg + '-' + c.after.ag + ' ' + c.away + (c.after.pk ? ' (' + c.after.pk + ' pens)' : '')).join(', ')
    : '';
  lines.push('## Berthbound results update', '');
  lines.push('**Outcome:** ' + meta.outcomeText, '');
  if (changes.length) {
    lines.push('| Game | Result (host first) | Change |', '|---|---|---|');
    for (const c of changes) lines.push('| ' + c.label + ' (' + c.gid + ') | ' + scoreLine(c, names) + ' | ' + (c.kind === 'new' ? 'new' : 'corrected, was ' + fmtPlayed(c.before)) + ' |');
    lines.push('');
    if (effects.length) { lines.push('**Bracket:**'); for (const e of effects) lines.push('- ' + e.text); lines.push(''); }
    lines.push('Data date becomes ' + result.P2.asOf + ', results through ' + result.P2.resultsThrough + '.', '');
  }
  if (flags.length) { lines.push('**Needs a look (left unchanged):**'); for (const f of flags) lines.push('- `' + f.code + '` ' + f.message); lines.push(''); }
  lines.push('Source: ' + cfg.source.name + ' (' + cfg.source.license + '), ' + meta.sourceNote + '. Feed games: ' + (result.counts ? result.counts.finals + ' playoff finals, ' + result.counts.matched + ' matched to the bracket' : 'none read') + '.');
  return { title, markdown: lines.join('\n') + '\n' };
}
