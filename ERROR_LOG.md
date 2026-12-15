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

## Open

| # | Sev | Issue | Status |
|---|-----|-------|--------|
| 20 | Med | Dev launch with `PMCL_DATA` set to a copy migrated the real db (14:17:29, before the migration was confirmed). Cause not found: the env var reached the Electron process, and that run's backups went to the copy. Real db restored from the pre-migration backup, then migrated on purpose via `cli.js`. | Open: reproduce with a `PMCL_DATA` launch on a schema-1 copy and check the real path. |
| 21 | High | Fresh database: the first-run state lists `systems` first, but `store.load` returns `systems` last, so the string check in main.js:22 fails on the second save. Every other edit is then rejected as "changed outside the app" and lost (index.html:97-100, 554-561). Reproduced on a scratch db with store.js and the save handler. | Open |
| 22 | Med | Two saves in flight: `save()` reads `synced` as the base before the IPC reply, so a second commit sent before the first reply is rejected as an outside change (index.html:96-99, main.js:23). Arrow keys call `commit()` (index.html:501), so fast key repeat can trigger it. Reproduced at the handler level on a copy; not timed in Electron. | Open |
| 23 | Med | `cli.js set` has no base check, so it overwrites edits the app saved after the `get` (cli.js:9-13). This is the CLAUDE.md workflow, so UI edits can be dropped silently. The set backup in `backups/` keeps the pre-set state, so it is recoverable. Confirmed by reading. | Open |
| 24 | Med | Startup refusal or error gives no window and no message: `store.open` throws inside the `whenReady` callback with no try/catch (main.js:9-15; refusals at store.js:53, 90, 106). Confirmed by reading. | Open |
| 25 | Med | Card Esc after a previous Save may save: the card never resets `returnValue` before `showModal()` (index.html:353-354), and the close handler calls `saveCard()` whenever it is "save" (index.html:356). `ask()` resets it (index.html:372). | Suspected: open a card, Save, reopen it, type, press Esc, and check whether the typed text was saved. |
| 26 | Low | Undo: `resetHist()` sets `hist.last` to null, so the first commit after an outside change or reload is not pushed to the undo stack and cannot be undone (index.html:106, 108-112, 562). Confirmed by reading. | Open |
| 27 | Low | Startup runs `commit()` even when `validate()` reports problems, so the bad data is written back, while the alert says "nothing was changed" (index.html:558-561). Confirmed by reading. | Open |
| 28 | Low | `S.tab` is never defaulted, so a state without `tab` (cli.js set does not check it) makes `paneHTML` throw at index.html:314 and the page does not render. Confirmed by reading; not run. | Open |
| 29 | Low | Keyboard: ArrowRight selects `I.kids[...][0]` without applying the Show filter (index.html:495), and `add()` selects a new deliverable that the current filter hides (index.html:139), so the selection can point at a node that is not drawn. Confirmed by reading. | Open |
| 30 | Low | `validate()` ignores baselines and milestone references (logic.js:46-66). A bad baseline node type and a dangling `ms` both pass (checked on a copy), so cli.js set accepts them. | Open |
| 31 | Low | Every commit, including selection-only moves, saves the whole database (index.html:501 calls commit; main.js:22 and 24 each run a full load; the 300 ms watcher at main.js:30 also runs a full load). Costly on larger data. Confirmed by reading. | Open |
| 32 | Low | Unknown schema number: `open()` takes a 'migrate' backup on every launch before throwing (store.js:48, 53). Backup retention counts all kinds together (backup.js:10), so repeated opens or `set` runs can prune older daily backups. Confirmed by reading. | Open |
| 33 | Low | Summary panel: deliverables whose milestone id no longer exists are counted in the heading but appear in no group (index.html:202-205). Only reachable through outside edits. Confirmed by reading. | Open |
| 34 | Low | CLAUDE.md is out of date: it says data is one JSON blob (store.js uses tables, schema 5), and its Node and State shape sections omit `ms`, `milestones` and the props fields (CLAUDE.md:4 and State shape). Confirmed by reading. | Open |

## Won't fix (for now)

| # | Issue | Why |
|---|-------|-----|
| 14 | `uid()` has no collision check. | About 36^7 ids for one user's data; `validate()` would flag a duplicate. |
| 17 | Mac build is unsigned and Intel-only. | Signing needs an Apple Developer account; arm64 isn't needed on this Mac. First launch: right-click, Open. |
