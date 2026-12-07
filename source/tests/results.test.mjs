// Results updater tests. Run: node source/tests/results.test.mjs
// No network. The bracket is a pinned copy of engine.js with results through Round One Game 2, and the feed is
// a saved copy of the American Soccer Analysis playoff feed from Dec 3, 2026, so these stay valid as real results load.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { SourceError, loadEngine, normalizeAsa, decide, applyToText, validateBracket, inWindow, playedFrom } from '../results/results-core.mjs';

const at = rel => fileURLToPath(new URL(rel, import.meta.url));
const engineText = fs.readFileSync(at('./fixtures/results/engine.r1g2.js'), 'utf8');
const playoffText = fs.readFileSync(at('../src/playoff-engine.js'), 'utf8');
const cfg = JSON.parse(fs.readFileSync(at('../results/config.json'), 'utf8'));
const feed = JSON.parse(fs.readFileSync(at('./fixtures/results/asa-playoffs.2026-12-03.json'), 'utf8'));
const SRC = Object.fromEntries(Object.entries(cfg.teams).map(([k, v]) => [v, k]));
const onFile = feed.filter(g => g.date_time_utc < '2026-12-01');          // the 18 games already in the pinned bracket
const row = (home, away, hs, as, when, extra = {}) => ({ game_id: 't-' + home + '-' + away + '-' + when.slice(5, 10), date_time_utc: when, home_score: hs, away_score: as,
  home_team_id: SRC[home], away_team_id: SRC[away], season_name: '2026', matchday: 39, knockout_game: true, status: 'FullTime', last_updated_utc: when.replace(/ \d\d:/, ' 23:'), ...extra });
const G3 = '2026-12-03 00:00:00 UTC';
const is = (home, day) => g => g.home_team_id === SRC[home] && g.date_time_utc.startsWith(day);   // pick one feed game by host and date
function run(text, rows) {
  const e = loadEngine(text, playoffText, cfg.league); const r = decide(e, normalizeAsa(rows, cfg));
  const out = r.changes.length ? applyToText(text, playoffText, cfg, e, r.P2).text : text;
  const st = (() => { const a = loadEngine(out, playoffText, cfg.league); return a.X.playoffState(a.F, a.P, {}); })();
  return { r, text: out, st, codes: r.flags.map(f => f.code) };
}
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };

t('baseline: the 18 results on file match the feed, so nothing changes', () => {
  const { r, text } = run(engineText, onFile);
  assert.equal(r.changes.length, 0); assert.deepEqual(r.flags, []); assert.equal(text, engineText); assert.equal(r.counts.matched, 18);
});

t('normal final: a new Game 3 is recorded host first and the winner advances', () => {
  const { r, text, st } = run(engineText, [...onFile, row('NE', 'PHI', 2, 1, G3)]);
  assert.equal(r.changes.length, 1); const c = r.changes[0];
  assert.deepEqual([c.gid, c.kind, c.home, c.away, c.before, c.after], ['r1E3-g3', 'new', 'NE', 'PHI', null, { hg: 2, ag: 1, pk: null }]);
  assert.deepEqual(r.flags, []); assert.equal(st.series.r1E3.winner, 'NE'); assert.ok(st.elim.has('PHI'));
  assert.ok(text.includes("{id:'r1E3',conf:'East',round:'r1',type:'bo3',a:'NE',b:'PHI',games:[{date:'2026-11-21T19:00:00Z',played:{hg:2,ag:0}},{date:'2026-11-28T21:30:00Z',played:{hg:1,ag:0}},{date:'2026-12-03T00:00:00Z',played:{hg:2,ag:1}}]}"));
  assert.equal(r.P2.resultsThrough, 'Round One Game 3, Wed Dec 2'); assert.equal(r.P2.asOf, '2026-12-03T23:00:00Z');
  assert.equal(st.series.r1W3.winner, null); assert.equal(st.series.csE2.a, 'NE');
});

t('shootout: a level game with a valid shootout records pk and that club advances', () => {
  const { r, text, st } = run(engineText, [...onFile, row('STL', 'LAFC', 1, 1, G3, { penalties: true, home_penalties: 3, away_penalties: 4 })]);
  assert.equal(r.changes.length, 1); assert.deepEqual(r.changes[0].after, { hg: 1, ag: 1, pk: 'LAFC' }); assert.deepEqual(r.changes[0].shootout, { home: 3, away: 4 });
  assert.ok(text.includes("{date:'2026-12-03T00:00:00Z',played:{hg:1,ag:1,pk:'LAFC'}}")); assert.equal(st.series.r1W3.winner, 'LAFC'); assert.deepEqual(r.flags, []);
});

t('missing winner: a level game with no shootout result changes nothing and is flagged', () => {
  const { r, text } = run(engineText, [...onFile, row('STL', 'LAFC', 1, 1, G3)]);
  assert.equal(r.changes.length, 0); assert.equal(text, engineText); assert.deepEqual(r.flags.map(f => [f.code, f.gid]), [['shootout-winner-missing', 'r1W3-g3']]);
});

t('invalid winner: level shootout, missing numbers, odd numbers and unmarked numbers are all refused', () => {
  const bad = [{ penalties: true, home_penalties: 4, away_penalties: 4 }, { penalties: true }, { penalties: true, home_penalties: 4.5, away_penalties: 3 },
    { penalties: true, home_penalties: -1, away_penalties: 3 }, { penalties: true, home_penalties: '5', away_penalties: 3 }, { home_penalties: 5, away_penalties: 3 }, { penalties: 'yes', home_penalties: 5, away_penalties: 3 }];
  for (const extra of bad) { const { r, text } = run(engineText, [...onFile, row('STL', 'LAFC', 1, 1, G3, extra)]);
    assert.equal(r.changes.length, 0, JSON.stringify(extra)); assert.equal(text, engineText); assert.deepEqual(r.flags.map(f => f.code), ['shootout-winner-invalid'], JSON.stringify(extra)); }
  const odd = run(engineText, [...onFile, row('STL', 'LAFC', 2, 1, G3, { penalties: true, home_penalties: 5, away_penalties: 3 })]);
  assert.equal(odd.r.changes.length, 0); assert.deepEqual(odd.codes, ['shootout-on-decided-game']);
});

t('a flagged game does not hold back a clean game in another series', () => {
  const { r, st } = run(engineText, [...onFile, row('STL', 'LAFC', 1, 1, G3), row('NE', 'PHI', 2, 1, G3)]);
  assert.deepEqual(r.changes.map(c => c.gid), ['r1E3-g3']); assert.deepEqual(r.flags.map(f => f.code), ['shootout-winner-missing']);
  assert.equal(st.series.r1W3.winner, null); assert.equal(st.series.r1E3.winner, 'NE');
});

t('later rounds: level after extra time with no shootout winner is flagged too', () => {
  const after = run(engineText, feed).text;
  const { r, text } = run(after, [...feed, row('NE', 'CLB', 1, 1, '2026-12-06 00:30:00 UTC')]);
  assert.equal(r.changes.length, 0); assert.equal(text, after); assert.deepEqual(r.flags.map(f => [f.code, f.gid]), [['shootout-winner-missing', 'csE2-g1']]);
});

t('corrected result: a revised score on file is proposed as a correction with before and after', () => {
  const revised = onFile.map(g => is('SJ', '2026-11-25')(g) ? { ...g, home_score: 3 } : g);
  assert.notDeepEqual(revised, onFile);
  const { r, st, text } = run(engineText, revised);
  assert.equal(r.changes.length, 1); const c = r.changes[0];
  assert.deepEqual([c.gid, c.kind, c.before, c.after], ['r1W4-g1', 'corrected', { hg: 2, ag: 1, pk: null }, { hg: 3, ag: 1, pk: null }]);
  assert.ok(text.includes("{date:'2026-11-25T03:00:00Z',played:{hg:3,ag:1}}")); assert.equal(st.series.r1W4.winner, null); assert.deepEqual(r.flags, []);
});

t('corrected result: a fix that would change who advanced, with later games on file, is refused', () => {
  const cs = row('NE', 'CLB', 2, 0, '2026-12-06 00:30:00 UTC');
  const after = run(engineText, [...feed, cs]).text;
  const flipped = [...feed.map(g => is('NE', '2026-12-03')(g) ? { ...g, home_score: 1, away_score: 2 } : g), cs];
  assert.notDeepEqual(flipped, [...feed, cs]);
  const { r, text } = run(after, flipped);
  assert.equal(r.changes.length, 0); assert.equal(text, after); assert.ok(r.flags.some(f => f.code === 'proposal-refused'));
});

t('real feed from Dec 3: exactly the three Game 3 finals, then an unchanged second run', () => {
  const first = run(engineText, feed);
  assert.deepEqual(first.r.changes.map(c => [c.gid, c.home, c.after.hg, c.after.ag, c.away, c.kind]).sort(),
    [['r1E3-g3', 'NE', 2, 1, 'PHI', 'new'], ['r1W3-g3', 'STL', 1, 0, 'LAFC', 'new'], ['r1W4-g3', 'SJ', 3, 1, 'HOU', 'new']]);
  assert.deepEqual(first.r.flags, []); assert.equal(first.r.P2.asOf, '2026-12-03T05:50:39Z'); assert.equal(first.r.P2.resultsThrough, 'Round One Game 3, Wed Dec 2');
  assert.deepEqual(['csE1', 'csE2', 'csW1', 'csW2'].map(s => [first.st.series[s].a, first.st.series[s].b]), [['CIN', 'CLT'], ['NE', 'CLB'], ['VAN', 'SJ'], ['STL', 'DAL']]);
  assert.equal(first.text.split(cfg.sourcesSentence.trim()).length, 2, 'source credit added once');
  const second = run(first.text, feed);
  assert.equal(second.r.changes.length, 0); assert.deepEqual(second.r.flags, []); assert.equal(second.text, first.text);
  const third = run(first.text, [...feed, row('NE', 'CLB', 2, 0, '2026-12-06 00:30:00 UTC')]);
  assert.equal(third.text.split(cfg.sourcesSentence.trim()).length, 2, 'source credit not repeated');
});

t('two rounds in one run: Game 3 finals and a semifinal shootout land together', () => {
  const { r, st } = run(engineText, [...feed, row('NE', 'CLB', 1, 1, '2026-12-06 00:30:00 UTC', { penalties: true, home_penalties: 5, away_penalties: 4 })]);
  assert.equal(r.changes.length, 4); assert.equal(st.series.csE2.winner, 'NE'); assert.equal(st.series.cfE.b, 'NE'); assert.equal(r.P2.resultsThrough, 'Conference Semifinals, Sat Dec 5'); assert.deepEqual(r.flags, []);
});

t('source fails: a feed that is not shaped like the feed is rejected whole', () => {
  const bad = [null, {}, 'oops', [null], [{}], [{ ...feed[0], game_id: 7 }], [{ ...feed[0], date_time_utc: 'tomorrow' }], [feed[0], feed[0]], [{ ...feed[0], season_name: '2025' }], Array.from({ length: 401 }, (_, i) => ({ ...feed[0], game_id: 'x' + i }))];
  for (const b of bad) assert.throws(() => normalizeAsa(b, cfg), SourceError);
});

t('source is short: fewer games than on file leaves that series alone and flags it', () => {
  const short = onFile.filter(g => !is('NE', '2026-11-21')(g));
  const { r, text } = run(engineText, short);
  assert.equal(r.changes.length, 0); assert.equal(text, engineText); assert.deepEqual(r.flags.map(f => [f.code, f.sid]), [['source-missing-games', 'r1E3']]);
  const shifted = run(engineText, [...short, row('NE', 'PHI', 2, 1, G3)]);   // Game 1 missing, Game 3 present: the games no longer line up with the slots
  assert.equal(shifted.r.changes.length, 0); assert.equal(shifted.text, engineText); assert.deepEqual(shifted.codes, ['host-mismatch']);
  const empty = run(engineText, []); assert.equal(empty.r.changes.length, 0); assert.equal(empty.r.flags.filter(f => f.code === 'source-missing-games').length, 10);
});

t('wrong host, wrong date, extra game, unknown club and regular-season lookalikes change nothing', () => {
  const cases = [[row('PHI', 'NE', 1, 2, G3), 'host-mismatch'], [row('CIN', 'NSH', 1, 0, G3), 'game-after-series-decided'], [{ ...row('NE', 'PHI', 2, 1, G3), home_team_id: 'nobody' }, 'unusable-source-game'],
    [row('NE', 'VAN', 2, 1, G3), 'unmatched-source-game'], [row('NE', 'PHI', 2.5, 1, G3), 'unusable-source-game']];
  for (const [extra, code] of cases) { const { r, text } = run(engineText, [...onFile, extra]); assert.equal(r.changes.length, 0, code); assert.equal(text, engineText); assert.deepEqual(r.flags.map(f => f.code), [code]); }
  const moved = run(engineText, onFile.map(g => is('NE', '2026-11-21')(g) ? { ...g, date_time_utc: '2026-11-24 19:00:00 UTC' } : g));
  assert.equal(moved.r.changes.length, 0); assert.deepEqual(moved.codes, ['date-mismatch']);
  for (const quiet of [row('NE', 'PHI', 2, 1, G3, { knockout_game: false }), row('NE', 'PHI', 2, 1, '2026-08-01 23:30:00 UTC'), row('NE', 'PHI', null, null, G3, { status: 'PreMatch' }), row('NE', 'PHI', 1, 0, G3, { status: 'Abandoned' })]) {
    const { r, text } = run(engineText, [...onFile, quiet]); assert.equal(r.changes.length, 0); assert.deepEqual(r.flags, []); assert.equal(text, engineText); }
});

t('bracket check and single-game rule hold on their own', () => {
  const e = loadEngine(engineText, playoffText, cfg.league); assert.deepEqual(validateBracket(e.X, e.F, e.P), []);
  const broken = JSON.parse(JSON.stringify(e.P)); delete broken.series[1].games[0].played.pk;
  assert.ok(validateBracket(e.X, e.F, broken).some(m => m.includes('wcW-g1') && m.includes('no valid shootout winner')));
  assert.deepEqual(playedFrom({ hg: 2, ag: 2, pens: true, hp: 5, ap: 3, home: 'POR', away: 'DAL' }).played, { hg: 2, ag: 2, pk: 'POR' });
});

t('scheduled runs only look during match windows', () => {
  const w = s => inWindow(cfg, Date.parse(s));
  assert.equal(w('2026-12-04T20:00:00Z'), null); assert.equal(w('2026-12-05T15:00:00Z'), null); assert.equal(w('2026-12-05T17:00:00Z').round, 'cs');
  assert.equal(w('2026-12-08T16:00:00Z').round, 'cs'); assert.equal(w('2026-12-08T18:00:00Z'), null); assert.equal(w('2026-12-12T03:00:00Z'), null); assert.equal(w('2026-12-12T16:23:00Z').round, 'cf'); assert.equal(w('2026-12-14T16:23:00Z').round, 'cf'); assert.equal(w('2026-12-14T18:23:00Z'), null); assert.equal(w('2026-12-19T06:00:00Z').round, 'cup'); assert.equal(w('2026-12-21T00:00:00Z'), null);
});

t('conference finals: a late feed is flagged once per missing match, then clears without a duplicate result', () => {
  const load = t => loadEngine(t, playoffText, cfg.league);
  const window = cfg.windows.find(w => w.round === 'cf');
  const east = row('NE', 'CLT', 1, 0, '2026-12-12 23:30:00 UTC');
  const west = row('VAN', 'STL', 2, 1, '2026-12-13 02:00:00 UTC');
  const semis = [
    row('CLT', 'CIN', 3, 1, '2026-12-06 17:00:00 UTC'),
    row('NE', 'CLB', 2, 1, '2026-12-06 00:30:00 UTC'),
    row('VAN', 'SJ', 4, 2, '2026-12-06 23:30:00 UTC'),
    row('DAL', 'STL', 0, 2, '2026-12-06 20:45:00 UTC'),
  ];
  const applied = run(engineText, [...feed, ...semis]).text;
  const text = applied.replace("from:['csE1','csE2'],games:[{day:'Dec 11 or 12'}]", "from:['csE1','csE2'],games:[{date:'2026-12-12T23:30:00Z'}]")
    .replace("from:['csW1','csW2'],games:[{day:'Dec 11 or 12'}]", "from:['csW1','csW2'],games:[{date:'2026-12-13T02:00:00Z'}]");
  const e = load(text);
  assert.equal(e.P.series.find(sr => sr.id === 'cfW').games[0].date, '2026-12-13T02:00:00Z');
  const atTime = (base, time, extras) => decide(base, normalizeAsa([...feed, ...semis, ...extras], cfg), { window, now: Date.parse(time) });
  const early = atTime(e, '2026-12-13T04:00:00Z', []);
  assert.deepEqual(early.flags, []);
  const late = atTime(e, '2026-12-13T10:00:00Z', [east]);
  assert.deepEqual(late.flags.map(f => [f.code, f.gid]), [['final-not-confirmed', 'cfW-g1']]);
  assert.equal(late.changes[0].gid, 'cfE-g1');
  assert.equal(late.P2.series.find(sr => sr.id === 'cfW').games[0].played, undefined);
  assert.equal(atTime(e, '2026-12-13T12:00:00Z', [east]).flagFingerprint, late.flagFingerprint);
  const recovered = atTime(e, '2026-12-13T12:00:00Z', [east, west]);
  assert.deepEqual(recovered.flags, []);
  assert.deepEqual(recovered.changes.map(c => c.gid), ['cfE-g1', 'cfW-g1']);
  const rebuilt = applyToText(text, playoffText, cfg, e, recovered.P2).text;
  const again = atTime(load(rebuilt), '2026-12-13T14:00:00Z', [east, west]);
  assert.deepEqual(again.changes, []);
  assert.deepEqual(again.flags, []);
});

t('command line: dry run writes nothing, --write writes once, a second run is unchanged, a broken feed keeps the last good data', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'berthbound-results-')); const eng = path.join(dir, 'engine.js'); fs.writeFileSync(eng, engineText);
  const cli = at('../results/update-results.mjs'); const src = at('./fixtures/results/asa-playoffs.2026-12-03.json'); const rep = path.join(dir, 'report.json');
  const go = (...a) => { execFileSync(process.execPath, [cli, '--engine', eng, '--report', rep, ...a], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '', GITHUB_ACTIONS: '' } }); return JSON.parse(fs.readFileSync(rep, 'utf8')); };
  let r = go('--source-file', src); assert.deepEqual([r.outcome, r.dryRun, r.changed, r.changes.length], ['updated', true, true, 3]); assert.equal(fs.readFileSync(eng, 'utf8'), engineText);
  r = go('--source-file', src, '--write'); assert.equal(r.outcome, 'updated'); const written = fs.readFileSync(eng, 'utf8'); assert.notEqual(written, engineText); assert.equal(r.changedLines, 6);   // three series lines, data date, results-through label, source credit
  r = go('--source-file', src, '--write'); assert.deepEqual([r.outcome, r.changed, r.flags.length], ['unchanged', false, 0]); assert.equal(fs.readFileSync(eng, 'utf8'), written);
  const junk = path.join(dir, 'junk.json'); fs.writeFileSync(junk, '<html>502 Bad Gateway</html>');
  r = go('--source-file', junk, '--write'); assert.deepEqual([r.outcome, r.changed, r.flags[0].code], ['source-failed', false, 'source-failed']); assert.equal(fs.readFileSync(eng, 'utf8'), written);
  r = go('--source-file', path.join(dir, 'missing.json'), '--write'); assert.equal(r.outcome, 'source-failed'); assert.equal(fs.readFileSync(eng, 'utf8'), written);
  r = go('--source-file', src, '--scheduled', '--now', '2026-12-04T20:00:00Z'); assert.equal(r.outcome, 'outside-window');
  r = go('--source-file', src, '--scheduled', '--now', '2026-12-06T04:00:00Z'); assert.equal(r.outcome, 'unchanged');
  fs.rmSync(dir, { recursive: true, force: true });
});

t('a flagged best-of-three series leaves earlier games in that series unchanged and does not block other series', () => {
  const revisedG1 = onFile.map(g => is('NE', '2026-11-21')(g) ? { ...g, home_score: 3 } : g);
  const bad = run(engineText, [...revisedG1, row('NE', 'PHI', 1, 1, G3)]);
  assert.equal(bad.r.changes.length, 0); assert.equal(bad.text, engineText); assert.deepEqual(bad.codes, ['shootout-winner-missing']);
  const afterR1 = run(engineText, feed).text;
  const badG2 = feed.map(g => is('PHI', '2026-11-28')(g) ? { ...g, home_score: 0, away_score: 1 } : g);
  const cleanSemi = row('VAN', 'SJ', 3, 1, '2026-12-06 03:00:00 UTC');
  const mixed = run(afterR1, [...badG2, cleanSemi]);
  assert.deepEqual(mixed.r.changes.map(c => c.gid), ['csW1-g1']);
  assert.deepEqual(mixed.codes, ['game-after-series-decided']);
  assert.equal(mixed.st.series.csW1.winner, 'VAN');
});

t('a winner-flipping correction does not record a stale next-round game under the new club', () => {
  const afterR1 = run(engineText, feed).text;
  const flipped = feed.map(g => is('NE', '2026-12-03')(g) ? { ...g, home_score: 1, away_score: 2 } : g);
  const staleSemi = row('NE', 'CLB', 2, 0, '2026-12-06 00:30:00 UTC');
  const res = run(afterR1, [...flipped, staleSemi]);
  assert.deepEqual(res.r.changes.map(c => c.gid), ['r1E3-g3']);
  assert.deepEqual(res.codes, ['unmatched-source-game']);
  assert.equal(res.st.series.csE2.a, 'PHI');
  assert.equal(res.st.series.csE2.b, 'CLB');
  assert.equal(res.st.series.csE2.winner, null);
});

t('multiple unmatched or unusable games are all flagged instead of overwriting each other', () => {
  const u1 = row('NE', 'VAN', 2, 1, G3, { game_id: 'unmatched-1' });
  const u2 = row('MIA', 'POR', 1, 0, '2026-12-03 01:00:00 UTC', { game_id: 'unmatched-2' });
  const resU = run(engineText, [...onFile, u1, u2]);
  assert.deepEqual(resU.r.flags.map(f => [f.code, f.srcId]), [['unmatched-source-game', 'unmatched-1'], ['unmatched-source-game', 'unmatched-2']]);
  const b1 = { ...row('NE', 'PHI', 2, 1, G3, { game_id: 'bad-1' }), home_team_id: 'nobody1' };
  const b2 = { ...row('STL', 'LAFC', 1, 0, G3, { game_id: 'bad-2' }), away_team_id: 'nobody2' };
  const resB = run(engineText, [...onFile, b1, b2]);
  assert.deepEqual(resB.r.flags.map(f => [f.code, f.srcId]), [['unusable-source-game', 'bad-1'], ['unusable-source-game', 'bad-2']]);
});

t('later-round games dated before their feeder series finished are flagged and left unchanged', () => {
  const afterR1 = run(engineText, feed).text;
  const earlySemi = row('CLT', 'CIN', 2, 0, '2026-11-20 00:30:00 UTC');
  const res = run(afterR1, [...feed, earlySemi]);
  assert.equal(res.r.changes.length, 0);
  assert.equal(res.text, afterR1);
  assert.deepEqual(res.r.flags.map(f => [f.code, f.gid]), [['date-mismatch', 'csE1-g1']]);
});

t('applyToText scopes edits to the target league and handles double-quoted fields', () => {
  const twoLeagues = engineText.replace("note:'Pairs with the Karte electoral-map look.'}", "note:'Pairs with the Karte electoral-map look.'}, playoffSources:'other league'");
  const r1 = run(twoLeagues, feed);
  assert.equal(r1.r.changes.length, 3);
  assert.ok(r1.text.includes("playoffSources:'other league'"));
  assert.equal(r1.text.split(cfg.sourcesSentence.trim()).length, 2);
  const dblQuote = engineText.replace("asOf:'2026-11-29T18:00:00Z'", 'asOf: "2026-11-29T18:00:00Z"');
  const r2 = run(dblQuote, feed);
  assert.equal(r2.r.changes.length, 3);
  assert.equal(r2.r.P2.asOf, '2026-12-03T05:50:39Z');
});

t('non-boolean penalties flag on a decided game is flagged as shootout-on-decided-game', () => {
  const odd = run(engineText, [...onFile, row('STL', 'LAFC', 2, 1, G3, { penalties: 'yes' })]);
  assert.equal(odd.r.changes.length, 0);
  assert.equal(odd.text, engineText);
  assert.deepEqual(odd.codes, ['shootout-on-decided-game']);
});

t('a correction that reverts a decided series back to undecided is reported in bracket effects', () => {
  const revertDal = onFile.map(g => is('POR', '2026-11-29')(g) ? { ...g, home_penalties: 5, away_penalties: 3 } : g);
  const res = run(engineText, revertDal);
  assert.deepEqual(res.r.changes.map(c => [c.gid, c.kind]), [['r1W2-g2', 'corrected']]);
  assert.equal(res.st.series.r1W2.winner, null);
  assert.equal(res.r.effects.length, 1);
  assert.ok(res.r.effects[0].text.includes('FC Dallas no longer clinch r1W2'));
});

console.log(n + ' tests passed');
