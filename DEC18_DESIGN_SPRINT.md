# Dec 18 design sprint

(Formerly "Phase 2 plan". Not the same as BACKLOG.md "Priority 2: planning".)

**Status:** browser package built on `feature/browser-file` (commits c7f0483, 308f568). Not merged. Not manually tested yet. Merge needs the user to say "merge"; ship needs "ship".

**Decided**
- Mac keeps everything: Electron app, cli.js, MCP, SQLite.
- Microsoft version = `index.html` + `logic.js` only, built by `npm run dist:browser`. Fails if the page uses Node or CLI/MCP code.
- Browser storage is plain JSON for now. sql.js is deferred.
- Import replaces the data by default. A backup is written before the import, and the preview shows what will be lost (counts of systems, elements, deliverables, baselines).
- Windows asks for the backup folder on every run for now (browsers drop folder access between sessions). Optimize later.
- Migrations: `schemaVersion` in every file, the same number as `SCHEMA` in `store.js` (6). Additive changes need no migration. Renames and restructures get a numbered migration with a test.
- The migration runner and file validation live in `logic.js`, because the browser build has no `store.js`. Electron import uses the same code.
- A file with a higher `schemaVersion` than the build is refused, with a message naming both versions.
- Large data: the starting target is 5,000 items. Measure first, and build lazy rendering only if it is slow at that size.
- Export scope: the whole project (all systems, milestones, baselines), not one system.
- Browser support: Chrome only (File System Access API). No fallback for Firefox or Safari. Edge is not tested.
- Test migrations on a dev copy first. Live changes need "ship".

**Recommended, confirm before building** (Mac and Windows round trip)
- The JSON file is the interchange format. No `cli.js` route and no merging.
- One master at a time. To move work from Windows to Mac: export on Windows, import in the Mac app (replace, with backup and preview).
- The file carries `exportedAt`. On import, if the target has a change or baseline newer than that, the preview warns that it will be overwritten (built; no fingerprint, it uses the change timestamps already stored; edits made before a project's first baseline are not seen).
- The Mac app gets Export/Import JSON as the same feature (BACKLOG item 7), not a second one.

**Still open**
- Backup retention (how many copies to keep).
- When `feature/browser-file` is merged.

**Progress (branch feature/schema-version, built on feature/browser-file, not merged)**
- Step 2 done (`0c5cf97`): `readFile`/`writeFile`, migration runner, newer files refused, tests.
- Step 3 built: Export JSON and Import JSON buttons (Electron and browser), preview with counts, backup before replace (Electron: db copy in `backups/`; browser: asks for a folder), tests for the helpers. Not tried in a window.
- Step 4: the browser file already checks the disk text against the page's base on every save and polls every 2s, so a second tab's edit is caught and the page resyncs. Not tried with two tabs.
- Step 5: logic measured at 5,610 items with a baseline copy: validate 19 ms, diff 50 ms, save stringify 2 ms. Page rendering at that size is not measured (needs a browser).

**Order of work**
1. Manual test of the browser package (Mac, then Windows).
2. `schemaVersion`, file validation and the migration runner in `logic.js`, with tests.
3. Export and import (replace, with backup, preview and the changed-since-export warning). Needs step 2.
4. Concurrent-edit check for the browser file.
5. Measure with 5,000 items. Lazy rendering only if needed.
6. Docs update (CLAUDE.md, BACKLOG.md) as each piece ships. Also fix CLAUDE.md line 3 (says schema 5; the data is schema 6).
