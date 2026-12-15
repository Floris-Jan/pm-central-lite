# Future Improvements

Ordered roughly by value for a one-person tool. Items already in `BACKLOG.md` are marked (backlog). Struck-through items are done; the note says where and whether shipped.

## Safety (do first)
- ~~Auto-backup~~ done (see ERROR_LOG #4).
- ~~Undo / redo~~ done in v0.3.0: in-memory, 100 steps, not kept across restarts.
- ~~Validation on load and `set`~~ done (see ERROR_LOG #6).
- Soft-delete (confirm is done); add a "restore" from the last baseline.

## Claude integration
- **MCP server** exposing tools like `add_element`, `move`, `rename`, `snap_baseline`, `list_systems` so Claude doesn't edit raw JSON (backlog).
- Embedded terminal pane running Claude Code inside the window (backlog, future).
- In-app chat panel using the Claude API; needs an API key and is billed per token (backlog, future).
- Make `cli.js` do operations (`cli.js add ...`) so common edits need no JSON handling.

## Scope features
- Export/import: ~~CSV of the Deliverables tab~~ done on feature/csv-export (backlog Done, not shipped). Still open: JSON export/import of the state (backlog), Excel (backlog, reporting), and a system as JSON or a template.
- Diagram zoom/pan, fit-to-screen, and print/PDF export of the tree and diagram (zoom is in backlog; the rest is not).
- Compare two baselines (not only against the previous one), and compare the two side-by-side systems.
- ~~Show reordering in baseline diffs~~ done (ERROR_LOG #8). Per-element history still open.
- Optional fields on elements: deliverable fields done in v0.5.0 (`props`, schema 5). The WBS element card (CAM, notes) is on feature/wbs-card-and-deliverable-views, not shipped. Other fields on WBS elements still open.
- Search/filter box: the Deliverables search box is on feature/deliverables-sheet, not shipped. The "leaf WBS with no deliverables" check is still open.
- ~~Drag to the top level via empty space~~ done (ERROR_LOG #13). Multi-select move/delete still open.
- Show deliverable counts and roll-ups on parent elements.

## Data model
- ~~Move from one JSON blob to real tables~~ done: schema 2, now schema 5 (see `store.js` and CLAUDE.md). Still open: a save rewrites all rows (backlog: save only changed rows; ERROR_LOG #31). Needed before baselines get large.
- Store baselines as diffs rather than full copies (backlog, Priority 1).
- Per-system files, or a project picker, if you ever want to share or archive one system.

## Desktop app and distribution
- Windows installer: `npm run dist:win` built on a Windows machine or GitHub Actions; check `node:sqlite` works in that build.
- Apple Silicon (arm64) and universal Mac builds; code signing and notarization to remove the first-launch warning (signing and arm64 are won't-fix for now, ERROR_LOG #17).
- Real app icon (current one is a generated placeholder), About/menu entries, remembered window size and position.
- Auto-update (electron-updater) if it's ever distributed beyond your machine.
- ~~Pin Electron and Node versions~~ done (ERROR_LOG #16). ~~Add `.gitignore` and put the project in git~~ done (ERROR_LOG #19).

## Quality
- ~~A few automated tests~~ partly done (ERROR_LOG #18): `npm test` covers level rules (`info()`, `ok()`), cycles, `diff()` and `validate()`. The move/reparent logic in `index.html` is not covered, and it is not in `logic.js`.
- Move the single `index.html` into separate JS/CSS files once it passes about 600 lines (about 580 lines on main now).
- Keyboard accessibility and ARIA roles for tree rows and diagram nodes.
