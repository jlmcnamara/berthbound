# Berthbound

MLS Cup 2026 playoff odds: odds for every club from 20,000 simulated playoffs, a live bracket, pickable Wild Card and Round One results, and share links that reopen your scenario. A Decision Day replay is the second view.

Live site: https://jlmcnamara.github.io/berthbound/

The data date is shown at the top of the page, with the last playoff game loaded. The site is an installable web app: on a phone, open it in Chrome and choose Install app (Safari: Share, Add to Home Screen).

## Layout
- `index.html`: the whole site, one self-contained file served by GitHub Pages from `main`.
- `manifest.webmanifest`, `sw.js` and the PNG icons: the installable app files, built from `source/src/pwa/`.
- `source/src/`: editable source (`engine.js` data and season model, `playoff-engine.js` bracket model, `app.js` rendering and share links, `head.html`, `body.html`, `foot.html`).
- `source/build.py`: assembles the source. Run `python3 source/build.py`, then copy everything in `source/dist/` to the repo root (`cp source/dist/* .`).
- `source/tests/`: `node source/tests/engine.test.mjs` (engine), `render.test.cjs` (needs jsdom). `python3 source/data/check_dd.py` checks the Decision Day data.
- `source/results/`: the results updater (pilot). It reads final playoff scores from one public feed, checks them against the bracket and proposes a pull request, with no model calls. See `source/results/README.md`; tests: `node source/tests/results.test.mjs`.

## Updating after playoff games
In `source/src/engine.js`, under `playoffs.series`, set each played game's `played:{hg,ag,pk}` (90-minute score for the Wild Card and Round One, score after extra time from the semifinals on; `pk` is the club id that won a shootout). Update `playoffs.asOf`, rebuild, rerun the tests and copy `source/dist/*` to the repo root.

Berthbound is an independent fan project, not affiliated with Major League Soccer or any club. Odds are model estimates, not betting advice.

## Build and verification

Run `python source/build.py` with Node.js and Python 3.10+ available. The build writes `source/dist/`, including `cup-odds.png`. Copy all generated files from that directory to the repository root when preparing a Pages release (including the dotfile). Python and Node use only standard libraries for the build. The social image shows the default, no-picks title odds; it is not specific to a hash scenario. The odds history replays the published results at each round checkpoint with the same default settings. It does not use scenario picks.

Run `node source/tests/engine.test.mjs`, `python source/data/check_dd.py`, `node source/tests/presentation.test.cjs`, and `node source/tests/render.test.cjs` after building. The render suite requires `jsdom` on Node's module path; it is not a runtime dependency.
