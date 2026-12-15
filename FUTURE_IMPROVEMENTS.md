# Future Improvements

Ordered roughly by value for a one-person tool. Items already in `BACKLOG.md` are marked (backlog).

## Safety (do first)
- ~~Auto-backup~~ done (see ERROR_LOG #4).
- **Undo / redo** for edits (backlog). A simple in-memory stack of state snapshots is enough.
- ~~Validation on load and `set`~~ done (see ERROR_LOG #6).
- Soft-delete (confirm is done); add a "restore" from the last baseline.

## Claude integration
- **MCP server** exposing tools like `add_element`, `move`, `rename`, `snap_baseline`, `list_systems` so Claude doesn't edit raw JSON (backlog).
- Embedded terminal pane running Claude Code inside the window (backlog, future).
- In-app chat panel using the Claude API; needs an API key and is billed per token (backlog, future).
- Make `cli.js` do operations (`cli.js add ...`) so common edits need no JSON handling.

## Scope features
- Export/import a system as JSON, CSV or Excel (backlog); copy a system as a template.
- Diagram zoom/pan, fit-to-screen, and print/PDF export of the tree and diagram (backlog for zoom).
- Compare two baselines (not only against the previous one), and compare the two side-by-side systems.
- Show reordering in baseline diffs; per-element history (#8).
- Optional fields on elements (owner, status, description, notes on WBS elements, not just deliverables).
- Search/filter box and a "leaf WBS with no deliverables" check.
- Drag to the top level via empty space; multi-select move/delete.
- Show deliverable counts and roll-ups on parent elements.

## Data model
- ~~Move from one JSON blob to real tables~~ done: schema 2 (systems, nodes, baselines, baseline_nodes; see `store.js`). Still open: a save rewrites all rows; writing only what changed needs a later change. Needed before baselines get large.
- Store baselines as diffs rather than full copies.
- Per-system files, or a project picker, if you ever want to share or archive one system.

## Desktop app and distribution
- Windows installer: `npm run dist:win` built on a Windows machine or GitHub Actions; check `node:sqlite` works in that build.
- Apple Silicon (arm64) and universal Mac builds; code signing and notarization to remove the first-launch warning.
- Real app icon (current one is a generated placeholder), About/menu entries, remembered window size and position.
- Auto-update (electron-updater) if it's ever distributed beyond your machine.
- Pin Electron and Node versions; add `.gitignore` and put the project in git.

## Quality
- A few automated tests for `info()`, `ok()` (level rules), `diff()` and the reparent logic; these are the parts with real logic.
- Move the single `index.html` into separate JS/CSS files once it passes about 600 lines.
- Keyboard accessibility and ARIA roles for tree rows and diagram nodes.
