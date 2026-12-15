# Error Log

Found by code review. Severity: High = loses data or breaks a feature, Med = wrong behavior, Low = rough edge.

## Fixed

| # | Sev | Issue | Fix |
|---|-----|-------|-----|
| 1 | High | `prompt()` unsupported in Electron ("+ System", "Rename" failed). | `ask()` helper using a `<dialog>`. Tested in the app. |
| 2 | Med | Outside edit re-rendered the page while typing, wiping the field. | Reload skips the re-render while an input has focus. |
| 3 | Low | Unused `KEY` constant. | Removed. |
| 4 | High | No backup; a bad save/`set` could wipe everything. | Daily backup on app start and a backup before every `cli.js set`, in `<data folder>/backups` (newest 30 kept). Tested. |
| 5 | Med | Last write wins between app and outside edits. | Poll cut to 300 ms, and the app now refuses to overwrite data changed on disk since it last looked (it refreshes and asks you to redo the edit). The poll almost always wins first, so the refuse path was not hit in testing; the reload path was. |
| 6 | Med | Orphaned/invalid nodes vanished silently. | `validate()` in `logic.js`: `cli.js set` rejects bad data and writes nothing (tested); the app warns on load. |
| 7 | Med | Backspace/Delete deleted instantly. | Keyboard delete now always asks, naming the item. |
| 8 | Med | Reordering wasn't reported in baseline diffs. | Added a ⇅ reordered entry (unit-tested). |
| 9 | Med | Delete confirm didn't say what goes. | Confirm lists the names (first 5 + count). |
| 10 | Low | Click ending a rename was lost. | An open rename is committed on mouse-down, so the click still selects. |
| 11 | Low | Esc on a just-added node kept "New element". | Esc cancels the add (tested). |
| 12 | Low | View jumped on every action. | Scrolls only when the selection changes. |
| 13 | Low | No drag-to-top-level in the tree. | Dropping on empty space in the tree/diagram makes it top-level. Not hand-tested (drag events). |
| 15 | Low | Save accepted any string. | Main process checks it is JSON with a `systems` array. |
| 16 | Low | Experimental `node:sqlite` could change on upgrade. | Electron and electron-builder versions are now pinned (no `^`). |
| 18 | Low | No automated tests. | `npm test` runs `test.js` (level rules, cycles, diff, validation). Passing. |
| 19 | Low | Stray files, no `.gitignore`. | Removed stray files; added `.gitignore`. |
| 21 | High | Fresh database: the first save was rejected as an outside change, and every later edit was lost. | Save adopts the stored form the main process returns, so the base matches disk from the first save. `aa5263a` on fix/review-bugs (same change as `a233a87` on fix/first-run-save, and `021fdb5` on feature/last-updated and the branches built on it). Checked by reading. Not shipped. Still reproduces on main (fresh db, second save rejected): `test-known-bugs.js` #21. |
| 22 | Med | Two saves in flight: a second commit sent before the first reply could be rejected as an outside change. | One save in flight; a save requested meanwhile runs after it from the latest state (`4d63bcd`, fix/review-bugs). Checked by reading the queue; not timed in Electron. Not shipped. |
| 23 | Med | `cli.js set` overwrote edits the app saved after the `get`. | `get` adds a `_base` fingerprint; `set` refuses a file without it or with a stale one (`7b0fe63`, fix/review-bugs). `npm test` on fix/review-bugs covers the fresh, stale and no-base cases and passes (run on a scratch copy). The check and the write are not in one transaction: see #38. Not shipped. |
| 26 | Low | Undo: after an outside change or reload, the first commit was not pushed to the undo stack and could not be undone. | Reset keeps the current state as the comparison point (`8fdfc90`, feature/last-updated, not shipped). Still reproduces on main (first change after an outside reload is not undoable): `test-known-bugs.js` #26. |
| 29 | Low | Keyboard selection could land on a deliverable the Show filter hides. | ArrowRight uses only visible children, and a hidden new item is not selected (`9471a60`, fix/review-bugs). Changing the Show filter is still open: #40. Not shipped. |
| 34 | Low | CLAUDE.md out of date (said one JSON blob; missing ms, milestones, props). | Rewritten for schema 5 storage, props, milestones, `_base`, `PMCL_ALLOW_MIGRATE` and the ship steps (`bcb3a61` on docs/consistency-review). Not shipped. |
| 35 | Med | `main.js` used `dialog.showErrorBox` without importing `dialog`, so the #24 startup message threw. | `dialog` imported (`b20e993`, fix/review-bugs, not shipped). |

## Open

| # | Sev | Issue | Status |
|---|-----|-------|--------|
| 20 | Med | Dev launch with `PMCL_DATA` set to a copy migrated the real db (14:17:29, before the migration was confirmed). Cause not found: the env var reached the Electron process, and that run's backups went to the copy. Real db restored from the pre-migration backup, then migrated on purpose via `cli.js`. | Partly fixed: `cli.js` will not migrate live data unless `PMCL_ALLOW_MIGRATE=1` (`3776a51`, fix/review-bugs, not shipped). Root cause not reproduced. The app itself still migrates on open (#36). |
| 24 | Med | Startup refusal or error gave no window and no message. | Fixed on fix/review-bugs (`9471a60`, with #35 fixed in `b20e993`); not shipped, and not yet tried in Electron. |
| 25 | Med | Card Esc after a previous Save may save: the card never resets `returnValue` before `showModal()` (index.html:353-354), and the close handler calls `saveCard()` whenever it is "save" (index.html:356). `ask()` resets it (index.html:372). | Suspected: open a card, Save, reopen it, type, press Esc, and check whether the typed text was saved. Reproduced by `test-known-bugs.js` (#25). |
| 27 | Low | Startup runs `commit()` even when `validate()` reports problems, so the bad data is written back, while the alert says "nothing was changed" (index.html:558-561). Confirmed by reading. | Open. Reproduced by `test-known-bugs.js` (#27). |
| 28 | Low | `S.tab` is never defaulted, so a state without `tab` (cli.js set does not check it) makes `paneHTML` throw at index.html:314 and the page does not render. Confirmed by reading; not run. | Open. Reproduced by `test-known-bugs.js` (#28). |
| 30 | Low | `validate()` ignores baselines and milestone references (logic.js:46-66). A bad baseline node type and a dangling `ms` both pass (checked on a copy), so cli.js set accepts them. | Open. Reproduced by `test-known-bugs.js` (#30). |
| 31 | Low | Every commit saved the whole database, including selection-only moves. | Partly fixed: selection and view changes no longer save (`499ac0b`, feature/last-updated, not shipped). Still open: save only changed rows (backlog). |
| 32 | Low | Unknown schema number: `open()` takes a 'migrate' backup on every launch before throwing (store.js:48, 53). Backup retention counts all kinds together (backup.js:10), so repeated opens or `set` runs can prune older daily backups. Confirmed by reading. | Open. Reproduced by `test-known-bugs.js` (#32). |
| 33 | Low | Summary panel: deliverables whose milestone id no longer exists are counted in the heading but appear in no group (index.html:202-205). Only reachable through outside edits. Confirmed by reading. | Open. Reproduced by `test-known-bugs.js` (#33). |
| 36 | Med | The live-migration guard has holes: the app migrates older databases on open with no flag, and `PMCL_DATA` pointed at the live folder still migrates through `cli.js`. | Open: needs a decision (backlog). The CLI guard on fix/review-bugs covers only `cli.js` without `PMCL_DATA`. Reproduced by `test-known-bugs.js` (#36). |
| 37 | Low | A database that was never saved gives `"_base": null` from `cli.js get`, and `set` then rejects every file with "has no _base". Verified on a scratch empty folder. | Open: a new db has no `schema` row, so `revision()` returns null. Give an empty state a fingerprint, or say that the app must save once first. |
| 38 | Low | `cli.js set` checks `_base` and then calls `store.save`, with no transaction around both (cli.js, fix/review-bugs lines 14-17). An app save that lands between the check and the write is overwritten. Confirmed by reading. | Open: do the check and the write in one `BEGIN IMMEDIATE` transaction. |
| 39 | Low | An outside-edit reload can be overtaken by an in-flight save reply. The reply sets `synced` to the saved value after the reload set it to the disk value, so the next save is rejected as an outside change. Suspected by reading index.html (`doSave`, `onReload`); not run. | Open: give each reload and reply a counter, and ignore a reply older than the last reload. |
| 40 | Med | Changing the Show filter (index.html:446) does not clear a selected node that the filter now hides (index.html:311 clears only a node that no longer exists). The toolbar Delete (index.html:393) calls `remove()` without `always`, so a hidden leaf is deleted with no confirm (remove confirms only when more than one node goes, index.html:151). Confirmed by reading; not run. | Open: clear the selection when the filter changes, and make the Delete action ignore hidden nodes. Reproduced by `test-known-bugs.js` (#40). |
| 41 | Low | Schema-5 fields are not validated: `validate()` does not check the deliverable fields (`status` values, `YYYY-MM-DD` dates) or the `props` keys, so `cli.js set` accepts a bad status or date. Confirmed by reading logic.js and test.js. | Open: add the checks to `validate()` with test cases, or say in CLAUDE.md that the app does not check them. Reproduced by `test-known-bugs.js` (#41). |
| 42 | Low | A refused schema-1 migration creates the new tables (store.js:103, `db.exec(DDL5)`) before it checks the blob (store.js:105), so the file changes while the error says "database unchanged". Reproduced by `test-known-bugs.js` (#42): only `state` should remain. | Open: check the blob first, or run the whole migration in one transaction. |
| 43 | Low | `validate()` throws "s.nodes is not iterable" for a system with no `nodes` array (logic.js:49), instead of returning a problem. `cli.js set` then crashes with a stack trace; nothing is written (validate runs before the backup). Reproduced by `test-known-bugs.js` (#43). | Open: check `Array.isArray(s.nodes)` and `Array.isArray(s.baselines)` in `validate()`. |

## Won't fix (for now)

| # | Issue | Why |
|---|-------|-----|
| 14 | `uid()` has no collision check. | About 36^7 ids for one user's data; `validate()` would flag a duplicate. |
| 17 | Mac build is unsigned and Intel-only. | Signing needs an Apple Developer account; arm64 isn't needed on this Mac. First launch: right-click, Open. |
