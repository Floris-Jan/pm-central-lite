# PM-Central Lite

Electron app (index.html + main.js + preload.js). Single-user, local. Data = one JSON blob in SQLite
(`pmcl.db` in the OS app-data folder, `pm-central-lite/`). Do not touch the db directly; use `cli.js`.

## Operating the data
1. `node cli.js get > /tmp/state.json`  (always read first, the user may have edited in the app)
2. Edit the JSON (small script or by hand).
3. `node cli.js set < /tmp/state.json`  (the running app reloads automatically)

## State shape
`{systems:[{id,name,nodes:[Node],baselines:[{rev,date,note,nodes:[Node]}]}], panes, tab}` — leave `panes`/`tab` alone.
Node = `{id, p, t, name, note?}`: `p` = parent id (`''` = system root), `t` = `'w'` WBS element or `'d'` deliverable.
- Array order = sibling order. Codes (1, 1.1, ...) and levels are derived, never stored.
- Rules: WBS max 6 levels deep; deliverables (`t:'d'`, always L7) can hang off any WBS node or the root and have no children; WBS nodes can't be children of deliverables.
- ids: unique 7-char alphanumeric strings.
- Snap a baseline: push `{rev: baselines.length+1, date: new Date().toISOString(), note, nodes: deep copy of nodes}` onto `baselines`. Nothing is locked; diffs are computed by id.

## Backlog
Software tasks live in `BACKLOG.md` (checkbox list). Add/tick items there when asked; keep entries one line.

## Layout
- `index.html` UI (vanilla JS, no framework) · `logic.js` pure rules (levels, cycles, diff, validate; shared by app, cli, tests)
- `main.js` Electron main (SQLite via `node:sqlite`, backup, outside-edit watcher) · `preload.js` · `cli.js` · `backup.js` · `test.js`
- Run `npm test` after changing `logic.js`. Node lives in `~/.local/node/bin` (on PATH via `~/.zprofile`).
- Data: `~/Library/Application Support/pm-central-lite/pmcl.db`; backups in `backups/` beside it.
- Electron has no `prompt()`; use `ask()`. Keep it simple: one file UI, no new dependencies without asking.

## Docs
`ERROR_LOG.md` (known issues, fixed/won't-fix) · `FUTURE_IMPROVEMENTS.md` · `BACKLOG.md` (next tasks).

## Run
`npm start` (dev) · `npm run dist:mac` / `npm run dist:win` (installers; Windows builds need a Windows machine).

## Feature workflow (every new feature, in order)
1. Start a git branch for the feature.
2. Build the feature.
3. Test it (`npm test`, plus a run in the app).
4. Launch the code in a separate window for the user to confirm.
5. Ask the user to confirm the work is in a safe space (backed up). Do not continue until they do.
6. Migrate the database (`pmcl.db`, via `cli.js`).
7. Close the current app.
8. Build a new app the user can open with one click (`npm run dist:mac`).
9. Merge the branch.
10. Post a concise summary of the work done, and recommend 3 new features to build.
