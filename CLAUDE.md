# PM-Central Lite

Electron app (index.html + main.js + preload.js). Single-user, local. Data = normalized SQLite tables (schema 5)
in `pmcl.db` (OS app-data folder, `pm-central-lite/`). `store.js` maps them to the state object below. Do not touch the db directly; use `cli.js`.

## Folders and data (keep code and live data apart)
- **Code / dev folder:** `PM-Central-lite/` (this folder). Feature branches, tests, dev runs. `npm start` uses the **dev** data copy.
- **Live folder:** `PM-Central-live/` (sibling folder). A detached checkout of `main`. The only folder that runs `cli.js` against **live** data. Never switch its branch, commit there, or run `npm start` there.
- **Live data:** `~/Library/Application Support/pm-central-lite/pmcl.db`. Changed only by the installed app and `cli.js` run from the live folder.
- **Dev data:** `~/Library/Application Support/pm-central-lite-dev/pmcl.db`. Made once, as a copy of live, on the first dev run. Dev never writes to live. Refresh it by deleting the dev folder and running `npm start` again.
- `PMCL_DATA=<folder>` overrides either path (the app and `cli.js` both honour it).

## Shipping rule (read first)
Shipping = merge to `main`, tag, update the live folder, migrate live data, install the app. **Never ship unless the user has said "ship" (or "go ahead and ship") in a message sent after the dev build was ready.** "Looks good", a test pass, or a previous ship approval do not count. If the user is still testing or changing things, keep working on the branch and do not merge or install. A ship closes the installed app, so tell the user before starting one.

## Operating the data
1. From the live folder: `cd ../PM-Central-live && node cli.js get > <scratchpad>/state.json` (always read first; the user may have edited in the app).
2. Edit the JSON (small script or by hand).
3. `node cli.js set < <scratchpad>/state.json` (validates first; the running app reloads automatically).
Do not run `cli.js` from the code folder against live data. Its code can be on a different schema.

## State shape
`{milestones:[{id,name,description?,goal?}], systems:[{id,name,nodes:[Node],baselines:[{rev,date,note,nodes:[Node]}]}], panes, tab}` — leave `panes`/`tab` alone.
Milestones are global (Milestones tab). One WBS per system; all deliverables are in it. A deliverable has one milestone: `ms: milestoneId` (omit when none). Milestone ids must exist in `milestones`.
Node = `{id, p, t, name, note?, ms?, ...extra}`: `p` = parent id (`''` = system root), `t` = `'w'` WBS element or `'d'` deliverable. Deliverables may also carry `manager`, `preparer`, `reviewer`, `approver`, `evmStart`, `evmFinish`, `plannedStart`, `plannedFinish` (`YYYY-MM-DD`) and `status` (Not started, In progress, Complete, On hold); omit when empty.
- Array order = sibling order. Codes (1, 1.1, ...) and levels are derived, never stored.
- Rules: WBS max 6 levels deep; deliverables (`t:'d'`, always L7) can hang off any WBS node or the root and have no children; WBS nodes can't be children of deliverables.
- ids: unique 7-char alphanumeric strings.
- Snap a baseline: push `{rev: baselines.length+1, date: new Date().toISOString(), note, nodes: deep copy of nodes}` onto `baselines`. Nothing is locked; diffs are computed by id.

## Backlog
Software tasks live in `BACKLOG.md` (checkbox list). Add/tick items there when asked; keep entries one line.

## Layout
- `index.html` UI (vanilla JS, no framework) · `logic.js` pure rules (levels, cycles, diff, validate; shared by app, cli, tests)
- `main.js` Electron main (backup, outside-edit watcher) · `preload.js` · `cli.js` · `store.js` (tables <-> state object, migration; node:sqlite) · `backup.js` · `test.js`
- Run `npm test` after changing `logic.js` or `store.js`. Node lives in `~/.local/node/bin` (on PATH via `~/.zprofile`).
- Data: see "Folders and data" above; backups in `backups/` beside each db.
- Electron has no `prompt()`; use `ask()`. Keep it simple: one file UI, no new dependencies without asking.

## Docs
`ERROR_LOG.md` (known issues, fixed/won't-fix) · `FUTURE_IMPROVEMENTS.md` · `BACKLOG.md` (next tasks).

## Run
`npm start` (dev, dev data) · `npm run dist:mac` / `npm run dist:win` (installers; Windows builds need a Windows machine) · `npm run install:mac` (build, copy to `/Applications`, add to Dock).

## Feature workflow (every feature, in order)
0. Refresh dev data only if the user asks. Read `BACKLOG.md` and `ERROR_LOG.md`.
1. Start a branch `feature/<name>` from `main` (or from the branch it builds on, and say so).
2. Build the feature. Any change to `logic.js` or `store.js` gets a case in `test.js`. Schema changes bump `SCHEMA` in `store.js` and add a migration with a backup.
3. Test: `npm test`, plus a dev run (`npm start`, dev data).
4. Launch the dev window and ask the user to confirm. Stop and wait. Do not merge.
5. Iterate on the branch for as long as the user keeps asking for changes. Each round needs a new confirmation.
6. Ship only after the user says "ship" (see the shipping rule). Then, in this order:
   a. Tell the user the ship is starting. Close the installed app.
   b. Back up live data: `cp` the live `pmcl.db` to the scratchpad.
   c. Merge the branch into `main`. Bump `version` in `package.json`. Tag `vX.Y.Z`.
   d. Update the live folder: `cd ../PM-Central-live && git checkout --detach main`.
   e. If the schema changed: run `node cli.js get` from the live folder. This runs the migration, which backs up first. Check the schema and node count.
   f. Install: `npm run install:mac` (from the code folder). Open the app and check the version and data.
7. Docs: tick the item in `BACKLOG.md`, add any bugs to `ERROR_LOG.md`, update `CLAUDE.md` if the data shape changed.
8. Summary, in this format:
    - **Changed:** what was built or fixed
    - **Tests:** `npm test` result and what was checked in the app
    - **Git:** branch, merge commit, tag
    - **Next:** 3 recommended features
