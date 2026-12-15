# PM-Central Lite

Electron app (index.html + main.js + preload.js). Single-user, local. Data = normalized SQLite tables (schema 4)
in `pmcl.db` (OS app-data folder, `pm-central-lite/`). `store.js` maps them to the state object below. Do not touch the db directly; use `cli.js`.
Two data sets, kept apart so code work and live work never overlap:
- **Live** = `pm-central-lite/` (the installed app and `cli.js`). Only the live app and `cli.js` change it.
- **Dev** = `pm-central-lite-dev/` (`npm start`). Made once, as a copy of live, on the first dev run. Dev never writes to live. To refresh dev from live, delete the dev folder and run `npm start` again.
- `PMCL_DATA=<folder>` overrides either (the app and `cli.js` both honour it).
Working in the live app while developing: code changes go on a branch and ship only when the user agrees (ship = merge, tag, install, which closes the live app), so tell the live user before shipping.

## Operating the data
1. `node cli.js get > /tmp/state.json`  (always read first, the user may have edited in the app)
2. Edit the JSON (small script or by hand).
3. `node cli.js set < /tmp/state.json`  (the running app reloads automatically)

## State shape
`{milestones:[{id,name}], systems:[{id,name,nodes:[Node],baselines:[{rev,date,note,nodes:[Node]}]}], panes, tab}` — leave `panes`/`tab` alone.
Milestones are global (Milestones tab). One WBS per system; all deliverables are in it. A deliverable carries its milestones as `ms: [milestoneId, ...]` (omit when none). Milestone ids must exist in `milestones`.
Node = `{id, p, t, name, note?, ms?}`: `p` = parent id (`''` = system root), `t` = `'w'` WBS element or `'d'` deliverable.
- Array order = sibling order. Codes (1, 1.1, ...) and levels are derived, never stored.
- Rules: WBS max 6 levels deep; deliverables (`t:'d'`, always L7) can hang off any WBS node or the root and have no children; WBS nodes can't be children of deliverables.
- ids: unique 7-char alphanumeric strings.
- Snap a baseline: push `{rev: baselines.length+1, date: new Date().toISOString(), note, nodes: deep copy of nodes}` onto `baselines`. Nothing is locked; diffs are computed by id.

## Backlog
Software tasks live in `BACKLOG.md` (checkbox list). Add/tick items there when asked; keep entries one line.

## Layout
- `index.html` UI (vanilla JS, no framework) · `logic.js` pure rules (levels, cycles, diff, validate; shared by app, cli, tests)
- `main.js` Electron main (backup, outside-edit watcher) · `preload.js` · `cli.js` · `store.js` (tables <-> state object, migration; node:sqlite) · `backup.js` · `test.js`
- Run `npm test` after changing `logic.js`. Node lives in `~/.local/node/bin` (on PATH via `~/.zprofile`).
- Data: `~/Library/Application Support/pm-central-lite/pmcl.db`; backups in `backups/` beside it.
- Electron has no `prompt()`; use `ask()`. Keep it simple: one file UI, no new dependencies without asking.

## Docs
`ERROR_LOG.md` (known issues, fixed/won't-fix) · `FUTURE_IMPROVEMENTS.md` · `BACKLOG.md` (next tasks).

## Run
`npm start` (dev) · `npm run dist:mac` / `npm run dist:win` (installers; Windows builds need a Windows machine).

## Feature workflow (every new feature, in order)
0. Read `BACKLOG.md`, `ERROR_LOG.md`, and the current data (`node cli.js get > <scratchpad>/state.json`).
1. Start a branch `feature/<name>` from `main`.
2. Build the feature. Any change to `logic.js` gets a case in `test.js`.
3. Test: `npm test`, plus a run in the app.
4. Launch the code in a separate window for the user to confirm.
5. Safe-space gate: show the user the newest file in `backups/` and the scratchpad copy from step 0. Wait for a yes before going on. If not confirmed, stop: do not merge, leave the branch.
6. Migrate: take a backup, then `node cli.js set` (validation runs). There is no schema migration; the data is one JSON blob.
7. Close the current app.
8. Merge the branch into `main`. Bump `version` in `package.json` and tag the merge (`vX.Y.Z`).
9. Build and install the one-click app: `npm run install:mac` (copies to `/Applications` and adds it to the Dock).
10. Docs: tick the item in `BACKLOG.md`, add any bugs found to `ERROR_LOG.md`, and update `CLAUDE.md` if the data shape changed.
11. Summary, in this format:
    - **Changed:** what was built or fixed
    - **Tests:** `npm test` result and what was checked in the app
    - **Git:** branch, merge commit, tag
    - **Next:** 3 recommended features
