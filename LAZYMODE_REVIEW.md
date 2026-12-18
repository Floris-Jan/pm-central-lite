# Lazymode review: PM-Central Lite

Scope: whole repo at `feature/browser-file` (base `cca6b39`, v0.8.0). Review only: no code changed, test suite not run.
Lens: over-engineering. What to delete, simplify, or replace with stdlib/native. Ranked most valuable first.
Items marked **ask** change behaviour or the UI, so they need your yes before anyone touches them.

Line numbers are from the current files.

---

## 1. Two unused-by-the-app write paths in `store.js` (cut)

- `store.js:175` `save()` and `store.js:215` `writeAll()` do a full delete-and-insert. `writeChanged()` (`store.js:226`) does the same job row by row.
- Production code only calls `saveIf()`. `save()` is called only from tests (`test.js`, `test-cli.js`, `test-mcp.js`) and `test-known-bugs.js:26`. `writeAll()` is called only by `save()` and `migrateV1` (`store.js:147`).
- The comment at `store.js:225` says the two writes must agree. Keeping both means keeping two write paths in step.

**Cut:** delete `writeAll`. Have `migrateV1` and `save` call `writeChanged`. On an empty table it inserts everything, so the result is the same. Keep `save` as a one-line test helper: `saveIf(db, () => true, () => S)`.
**Saves:** about 15 lines and one path to test.

## 2. The same write guard is written three times (simplify)

- `cli.js:22-30` (`set`): fingerprint check, keepChanges, stampChanged, pendingOf, backup, saveIf.
- `mcp-tools.js:34-60` (`write`): fingerprint check, retry loop, validate, stampChanged, pendingOf, backup, saveIf.
- `main.js:37-39` (`save`): compare base, saveIf. The page does the stamping in this path.

The first two are almost the same. Only the mutation differs. A bug fix in one (for example, the validate step) has to be copied to the other.

**Replace:** one `commitGuarded(file, base, mutate)` in `logic.js` or `store.js`. Both `cli.js set` and `mcp-tools.js write` call it. `main.js` keeps its own short version.

## 3. Migrations for schemas 1–3 are dead weight (**ask**, then cut)

- `store.js:109` `migrateV2`, `:126` `migrateV3`, `:143` `migrateV1`, and the `DDL3` block (`store.js` ~line 40). Also the `v2_*` and `v3_*` tables they leave behind, and the `MIGRATABLE` list (`store.js:57`).
- They run only for databases older than schema 4. Your live folder is on 0.8.0, and CLAUDE.md says the data is schema 5.

**Lazy:** if live and all backups are schema 4 or newer, delete these migrations and `MIGRATABLE` drops to `['4','5']`. An older db then gets `Unknown database schema N` and nothing is written. That is a clear refusal, not corruption.
**Ask first:** do you have any schema 1–3 db anywhere (old backups, another machine)? If yes, keep them.
**Saves:** about 70 lines.

## 4. Schema-5 DDL is made by string-replacing the schema-4 DDL (simplify)

- `store.js:29-30`: `DDL5 = DDL.replace('ms text, primary key(system_id, id));', ...)`. If the text of `DDL` changes, or whitespace moves, the replace matches nothing. It fails silently and the `props` column goes missing.

**Replace:** write the two `create table` statements out in full, as literals. It is about 8 lines, and it is only used by the old migrations (see #3). If #3 is cut, `DDL5` can go too.

## 5. The pane model (**ask**)

- `index.html` keeps `S.panes` as an array. Almost every event does `S.panes[+pe.dataset.pane]` and `closest('[data-pane]')`. The `fp`, `_seen`, `colw` and `hideD` fields are per pane. `split` (`index.html:544`) exists only to add a second pane.
- Side by side is the reason the whole UI is indexed by pane.

**Lazy:** if Side by side is not used, keep one pane object (`S.pane`). The `closest('[data-pane]')` lookups go away, and so does the `pe` argument to `run()`. Expect a large but mechanical diff in `index.html`.
**Ask:** do you use Side by side?

## 6. View options that may be rarely used (**ask**)

Each one is a self-contained block in `index.html`:

| Feature | Where | Cost |
|---|---|---|
| One root for all systems | `index.html:288-289`, `p.shared` | a separate branch in `treeHTML` |
| Stack all systems (diagram bands) | `:327-335`, `p.stack`, `p.bands` | band wrapper, `band` action |
| Summary side panel | `:274-285`, `p.nosum` | about 12 lines plus a layout change |
| Cards by level 2 (Deliverables) | `:440-452` | `listHTML`, `keyOf`, `dcard` |

**Lazy:** keep the ones you use. Delete the rest and their buttons. Each deletion is a few lines.

## 7. Two column lists for the same deliverable fields (simplify)

- `index.html:376-378` (`exportCsv`): header names and the value for each field.
- `index.html:394` (`SHEET_W`) and `:401` (`cols`, the sheet headers), and the field keys written out again in `sheetHTML`.
- They have already drifted in small ways (the sheet adds a parent column and a row number; the CSV header is spelled out again).

**Replace:** one `COLUMNS = [{key, label, get, width, type}]` in `index.html`. The sheet and CSV both map over it. About 20 lines saved, and no way for CSV and sheet to disagree.

## 8. The status list is written three times (simplify)

- `index.html:370` `STATUS_LIST`, `index.html:500` `STATUSES`, `logic.js:80` `DELIV_STATUSES`.

**Replace:** export one list from `logic.js`. The page already loads `logic.js` before its own script, so `STATUS_LIST` can read it from there.

## 9. `placeErr` in `mcp-tools.js` re-derives the rules (simplify)

- `logic.js` `ok()` returns true or false. `mcp-tools.js:78-84` (`placeErr`) runs `ok()` again and then works out the reason by walking the tree itself. It copies the cycle check and the level check.

**Replace:** make `logic.js` `why(nodes, n, np)` return the reason text or `null`, and write `ok = (...) => !why(...)`. `placeErr` goes away. The page can show the same message.

## 10. `cli.js set` computes the pending log twice (simplify)

- `logic.js` `keepChanges` (`logic.js:133-141`) runs `pendingOf` for every system without a `changes` list. Then `cli.js:27` recomputes `s.changes = pendingOf(s, now)` for every system anyway.
- The `pendingOf` in `keepChanges` is only there to carry the `at` timestamps forward. `changesOf` already does that when given the old list as `prev`.

**Replace:** in `keepChanges`, use `s.changes ??= ps.changes ?? []`. Drop the `pendingOf` call there. `cli.js:27` then does the one real computation, with the stored list as `prev`. Timestamps are kept as before. The `keepChanges` test at `test.js:403-414` should still pass; run it to confirm.

## 11. Probably dead: pre-Electron db import (cut, confirm)

- `main.js:19`: `old = path.join(__dirname, 'pmcl.db')`, copied into place when no db exists. `pmcl.db` is gitignored and is not in the packaged `files` list (`package.json` build), so a packaged app never finds it.
- The comment says it was a one-time import. It has run already on every machine that has the app.

**Cut:** delete the two lines and the `old` variable, once you confirm no machine still needs the pre-Electron file.

## 12. `test-known-bugs.js` tests a copy and never fails (simplify)

- `mainLike()` (`test-known-bugs.js:18-30`) is a copy of the `save` handler from `main.js`. The test checks the copy, so a change to `main.js` will not be caught.
- The script prints `BUG` lines but never sets a failing exit code, and it is not in `npm test`. A regression reports nothing.
- It is 135 lines, and its checks overlap the main test files.

**Lazy:** move each still-useful check into `test.js` or `test-page.js` as a normal `assert`, and delete the harness and `mainLike`. The one check that needs the `main.js` copy (#21, the save handshake) can use `saveIf` directly, as `test.js:441-454` already does.

## 13. `ask()` reads the dialog as a global (nit)

- `index.html:536`: `dlg.returnValue`, `dlg.onclose`, `dlg.showModal()`. `dlg` is not declared anywhere. It works only because the browser exposes `id="dlg"` as a window property.

**Replace:** `const dlg = $('#dlg')` next to the other `$` lookups. The same goes for `#card` at `index.html:496`, which is already a `const`.

## 14. The data-folder path is computed in three places (simplify)

- `cli.js:4-7`, `mcp-tools.js:11-12` and `main.js:7-9` each work out the `pm-central-lite` folder (darwin / win32 / fallback).

**Replace:** one `dataFile()` in `store.js`. Export it, and have `cli.js` and `mcp-tools.js` call it. Small, but these three can drift (the `LIVE_FILE` guard depends on them agreeing).

## 15. The next plan adds more than it needs (**ask**, before building)

From `DEC18_DESIGN_SPRINT.md`:

- A migration runner and file validation in `logic.js`, plus a `schemaVersion` on every JSON file.
- A "changed since export" fingerprint warning on import.
- Backup retention.
- Lazy rendering, if 5,000 items is slow.

**Lazy version:**

- The JSON file is the state object. Import runs the same `validate()` already in `logic.js`. Unknown or newer `schemaVersion` gets one refusal line. No runner. Add a migration only when a second schema exists.
- Leave out the fingerprint warning until someone loses data. The import preview with counts already shows what will be replaced.
- Keep the backup-before-import (it is one `backup()` call). Keep the default 30 backups.
- Measure first, as the plan says.

---

## Keep as is (already lean, do not touch)

- `mcp-server.js`: hand-written JSON-RPC over stdio, no SDK. This is what CLAUDE.md asks for ("no dependency").
- `test-page.js` and `test-lib.js`: run `index.html` in a `vm` with a stub DOM. No jsdom needed.
- `package.json`: the only dev dependencies are Electron and electron-builder. There are no runtime dependencies.
- `backup.js` (11 lines) and `build-browser.js` (16 lines). The build guard enforces the browser-package rule.
- `logic.js` `diff`, `changesOf`, `pendingOf`, `stampChanged`, `toCsv`: each rule is written once and tested.
- `mcp-tools.js` `ctx.beforeCommit`: a test seam in the write path. It is one line and worth keeping.
- The `fileApi` block in `index.html:110-129`: the browser mode is a requested feature, and it is small.
- `main.js` polling with `fs.watchFile`: the listener fires only when the file changes, so the full reload is not run on every tick.

## Suggested order

1. #1, #4, #10, #13, #14: small, safe, no behaviour change. One commit.
2. #2 and #9: shared write guard and `why()`. Run `npm test` after each.
3. #7 and #8: one column list, one status list.
4. #11 and #12: delete the dead import; move the known-bug checks into the normal tests.
5. Your answers on #3, #5, #6 and #15 decide the rest.

Nothing above is run or applied yet. Tell me which items to do, and I will make each change on its own branch with `npm test`.
