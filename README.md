# Berthbound

MLS Cup 2026 playoff odds: odds for every club from 20,000 simulated playoffs, a live bracket, pickable Wild Card and Round One results, and share links that reopen your scenario. A Decision Day replay is the second view.

Live site: https://jlmcnamara.github.io/berthbound/

The data date is shown at the top of the page. The current data is the final regular-season table and the playoff bracket as of Nov 14, 2026, before any playoff game.

## Layout
- `index.html`: the whole site, one self-contained file served by GitHub Pages from `main`.
- `source/src/`: editable source (`engine.js` data and season model, `playoff-engine.js` bracket model, `app.js` rendering and share links, `head.html`, `body.html`, `foot.html`).
- `source/build.py`: assembles the source. Run `python3 source/build.py`, then copy `source/dist/index.html` to `index.html`.
- `source/tests/`: `node source/tests/engine.test.mjs` (engine), `render.test.cjs` (needs jsdom). `python3 source/data/check_dd.py` checks the Decision Day data.

## Updating after playoff games
In `source/src/engine.js`, under `playoffs.series`, set each played game's `played:{hg,ag,pk}` (90-minute score for the Wild Card and Round One, score after extra time from the semifinals on; `pk` is the club id that won a shootout). Update `playoffs.asOf`, rebuild, rerun the tests and copy the new build to `index.html`.

Berthbound is an independent fan project, not affiliated with Major League Soccer or any club. Odds are model estimates, not betting advice.
