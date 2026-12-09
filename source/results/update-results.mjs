#!/usr/bin/env node
// Berthbound results updater (command line). Fetches final MLS Cup playoff scores from one public feed,
// checks them against the bracket in engine.js, and reports what is new or corrected.
// By default it is a dry run and writes nothing. No model calls, no dependencies beyond Node 18+.
//
//   node source/results/update-results.mjs                      dry run against the live feed
//   node source/results/update-results.mjs --write              also write source/src/engine.js when something changed
//   node source/results/update-results.mjs --source-file f.json read the feed from a file instead of the network
//   --engine <path>  --report <json path>  --summary <md path>  --pr-body <md path>
//   --scheduled      only look during the match windows in config.json, and stop once the cup is decided
//   --now <ISO time> pretend it is this time (for testing the windows)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SourceError, loadEngine, normalizeAsa, decide, applyToText, inWindow, describe } from './results-core.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const has = f => args.includes(f);
const val = f => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null; };
const cfg = JSON.parse(fs.readFileSync(val('--config') || path.join(here, 'config.json'), 'utf8'));
const enginePath = val('--engine') || path.join(here, '..', 'src', 'engine.js');
const playoffEnginePath = path.join(here, '..', 'src', 'playoff-engine.js');
const write = has('--write');
const now = val('--now') ? Date.parse(val('--now')) : Date.now();

async function fetchFeed() {
  const file = val('--source-file');
  if (file) { try { return { raw: JSON.parse(fs.readFileSync(file, 'utf8')), note: 'read from file ' + path.basename(file) }; } catch (e) { throw new SourceError('could not read the feed file: ' + e.message); } }
  let last = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(cfg.source.url, { headers: { 'user-agent': cfg.source.userAgent, accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return { raw: JSON.parse(await res.text()), note: 'fetched ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' };
    } catch (e) { last = e; if (attempt < 3) await new Promise(r => setTimeout(r, attempt * 8000)); }
  }
  throw new SourceError('the feed could not be read after 3 tries: ' + (last && last.message));
}

function emit(outcome, outcomeText, result, engine, sourceNote, extra = {}) {
  const empty = { changes: [], flags: [], effects: [], counts: null, flagFingerprint: '' };
  const r = result || empty;
  const d = describe(r, engine ? engine.names : {}, cfg, { outcomeText, sourceNote: sourceNote || 'not read' });
  const report = { outcome, outcomeText, dryRun: !write, changed: r.changes.length > 0, title: d.title, changes: r.changes, effects: r.effects, flags: r.flags, flagFingerprint: r.flagFingerprint, counts: r.counts,
    asOf: result && r.changes.length ? result.P2.asOf : null, resultsThrough: result && r.changes.length ? result.P2.resultsThrough : null, source: { name: cfg.source.name, url: cfg.source.url, license: cfg.source.license, note: sourceNote || null }, ...extra };
  if (val('--report')) fs.writeFileSync(val('--report'), JSON.stringify(report, null, 2) + '\n');
  if (val('--summary')) fs.writeFileSync(val('--summary'), d.markdown);
  if (val('--pr-body')) fs.writeFileSync(val('--pr-body'), d.markdown + '\nOpened by the results updater. It never merges on its own: check the scores, then merge to publish.\n');
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, d.markdown + (write ? '' : '\nDry run: nothing was written.\n'));
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'outcome=' + outcome + '\nchanged=' + report.changed + '\nflags=' + r.flags.length + '\ntitle=' + d.title.replace(/[\r\n]/g, ' ') + '\n');
  for (const f of r.flags) console.log((process.env.GITHUB_ACTIONS ? '::warning title=Results updater::' : 'FLAG ') + f.code + ': ' + f.message);
  console.log(d.markdown);
  console.log('outcome: ' + outcome + (write ? '' : ' (dry run, nothing written)'));
  return report;
}

async function main() {
  const engineText = fs.readFileSync(enginePath, 'utf8'); const playoffEngineText = fs.readFileSync(playoffEnginePath, 'utf8');
  const engine = loadEngine(engineText, playoffEngineText, cfg.league);
  let window = null;
  if (has('--scheduled')) {
    window = inWindow(cfg, now);
    if (!window && engine.X.playoffState(engine.F, engine.P, {}).champion) return emit('season-complete', 'The cup is decided and the correction window is closed.', null, engine);
    if (!window) return emit('outside-window', 'Outside the match windows. The feed was not read.', null, engine);
  }
  let feed, games;
  try { feed = await fetchFeed(); games = normalizeAsa(feed.raw, cfg); }
  catch (e) {
    if (!(e instanceof SourceError)) throw e;
    const flags = [{ code: 'source-failed', sid: null, gid: null, message: e.message + '. The last good data was kept.' }];
    return emit('source-failed', 'The source failed, so the last good data was kept.', { changes: [], flags, effects: [], counts: null, flagFingerprint: 'source-failed' }, engine, feed ? feed.note : 'not read');
  }
  const result = decide(engine, games, { window, now });
  if (!result.changes.length) return emit(result.flags.length ? 'flagged' : 'unchanged', result.flags.length ? 'No results were changed. ' + result.flags.length + ' item(s) need a look.' : 'No change. Every final in the feed is already on file.', result, engine, feed.note);
  const edit = applyToText(engineText, playoffEngineText, cfg, engine, result.P2);
  if (write) fs.writeFileSync(enginePath, edit.text);
  const nNew = result.changes.filter(c => c.kind === 'new').length, nFix = result.changes.length - nNew;
  return emit('updated', [nNew ? nNew + ' new final' + (nNew > 1 ? 's' : '') : '', nFix ? nFix + ' corrected result' + (nFix > 1 ? 's' : '') : ''].filter(Boolean).join(' and ') + (result.flags.length ? ', plus ' + result.flags.length + ' item(s) that need a look' : '') + '.', result, engine, feed.note, { changedLines: edit.changedLines });
}

main().catch(e => { console.error((process.env.GITHUB_ACTIONS ? '::error title=Results updater::' : 'ERROR ') + (e && e.stack || e)); console.error('Nothing was written.'); process.exit(2); });
