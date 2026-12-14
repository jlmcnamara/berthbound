# Results updater

Keeps the MLS Cup playoff scores in `source/src/engine.js` current without AI. It handles final results only, not live scores or odds. It is a plain Node script with no dependencies and no model calls. It never pushes to `main` and never merges.

## What a run does

1. Reads the bracket from `engine.js` using the site's own rules in `playoff-engine.js` (who hosts, who advances).
2. Fetches the playoff games from the American Soccer Analysis API (one request, up to 3 tries).
3. Checks the feed, then places each final in the bracket by its two clubs, its host and its date.
4. Compares with what is on file:
   - **New** final: proposed.
   - **Corrected** final (the source revised a score that is on file): proposed, with before and after.
   - **Same**: nothing happens. A second run with no news changes nothing and says nothing.
5. Edits only the affected lines of `engine.js`, reloads the edited file and confirms it equals the decided data exactly. If not, nothing is written.
6. In GitHub Actions: rebuilds the site, runs the engine tests on the proposed data, and opens or updates one pull request from the `results/auto` branch.

## When it leaves the bracket alone

| Situation | What happens |
|---|---|
| Game level and the shootout winner is missing or invalid | That series is left unchanged and flagged. Other series still update. |
| Source cannot be read, or the feed is not shaped like the feed | Last good data is kept. Flagged as `source-failed`. |
| Feed has fewer games than are on file, the wrong host, a date more than 36 hours off, or an extra game | That series is left unchanged and flagged. |
| A correction would change who advanced and later games are already on file | Nothing is changed. Flagged for a person. |
| A final that fits no decided matchup | Ignored and flagged. |
| An expected single-elimination final is late | In the scheduled window, flag it after six hours from a confirmed kickoff or six hours past the last fixture day if the time isn't known. Continue polling and clear the flag once a validated result arrives. |

Flags show in the run summary. On a real (not dry) run they also open one issue, "Results updater needs a look", which updates only when the flags change and closes itself when they clear.

Scores are stored host first. Wild Card and Round One use the 90-minute score; later rounds use the score after extra time. `pk` is the club that won the shootout.

## Run it

```
node source/tests/results.test.mjs                 # tests, no network
node source/results/update-results.mjs             # dry run against the live feed, writes nothing
node source/results/update-results.mjs --write     # also edits source/src/engine.js when something changed
```

In GitHub: Actions, "Results update", Run workflow. `dry_run` is on by default and opens nothing. Turn it off to let the run open a pull request.

## Scheduled operation

GitHub Actions wakes every two hours in December at minute 23 UTC. The job reads the feed only inside the dated windows in `config.json` (11 am Eastern on the first match day through 36 hours after the end of the last match day). This also allows Cup corrections after the champion is recorded. Pull request builds use saved test data and never call the live feed. Only the default branch can propose a live update. If it advances during a run, the old run backs off rather than overwriting a fresh proposal; the next scheduled run uses the new base.

For a changed match day, update `config.json` and the verified fixture in `source/src/engine.js`; no second list of match dates in the cron. For a new season or fixtures outside December, review both the calendar-month cadence and the season data. The [MLS conference finals announcement](https://www.mlssoccer.com/news/mls-announces-schedule-for-audi-2026-mls-cup-playoffs-conference-finals) puts both 2026 conference finals on Dec 12 at 6:30 and 9:00 pm ET. The feeder supplies final scores, not authoritative advance scheduling or live odds.

Use the GitHub Actions run and linked PR or issue as the receipt. A green dry run does not prove a scheduled proposal was sent, and a PR does not mean that Pages deployed. Keep one active live results writer. This workflow does not control any previous Claude schedule. Never bypass the owner merge gate to recover a delayed run.

## Pull request checks without the approval click

GitHub holds the checks on a pull request that a workflow creates or updates with `GITHUB_TOKEN` until someone with write access clicks "Approve workflows to run" ([changelog, June 11, 2026](https://github.blog/changelog/2026-06-11-bot-created-pull-requests-can-run-workflows-if-approved/); [Triggering a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)). No repository setting turns this off. The documented fix is to create and update the pull request with a GitHub App installation token or a personal access token.

`RESULTS_APP_CLIENT_ID` is the switch. When that repository variable is set, this workflow mints a short-lived installation token for this repository only, with Contents write and Pull requests write, and uses that same token to force-push `results/auto` and to create or edit the pull request. The "needs a look" issue still uses `GITHUB_TOKEN`: the app is not granted Issues, and issue events do not start these checks. If the variable is set, the secret `RESULTS_APP_PRIVATE_KEY` must be set too. A missing or rejected key fails the publish job instead of falling back to `GITHUB_TOKEN`. If the variable is absent, the secret is ignored and the job behaves exactly as before.

One-time setup:

1. Create a GitHub App with only Contents (read and write) and Pull requests (read and write). Leave the webhook off.
2. Install the app on `jlmcnamara/berthbound` only.
3. Add the app's client ID as the repository variable `RESULTS_APP_CLIENT_ID`.
4. Add the app's private key as the repository secret `RESULTS_APP_PRIVATE_KEY` (the whole PEM, including the BEGIN and END lines).

Merging stays with the owner. This workflow never merges, with or without the app.

## Source

American Soccer Analysis API, `https://app.americansocceranalysis.com/api/v1/mls/games?season_name=2026&stage_name=Playoffs`. Public, no key. Its API description says the data is licensed under CC BY-SA 4.0, so the updater adds a credit to the sources line the page already shows. Finals usually appear two to three hours after the whistle. It is a single source: the pull request review is the second check.

`config.json` holds the feed address, the map from the feed's club ids to Berthbound's ids, and the match windows. `tests/fixtures/results/` holds a saved copy of the feed from Dec 3, 2026 (same license) and a pinned copy of the bracket through Round One Game 2.
