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

## Won't fix (for now)

| # | Issue | Why |
|---|-------|-----|
| 14 | `uid()` has no collision check. | About 36^7 ids for one user's data; `validate()` would flag a duplicate. |
| 17 | Mac build is unsigned and Intel-only. | Signing needs an Apple Developer account; arm64 isn't needed on this Mac. First launch: right-click, Open. |
