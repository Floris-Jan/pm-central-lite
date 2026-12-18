# Phase 2 development plan

**Status:** browser package built on `feature/browser-file` (commits c7f0483, 308f568). Not merged. Not manually tested yet.

**Decided**
- Mac keeps everything: Electron app, cli.js, MCP, SQLite.
- Microsoft version = `index.html` + `logic.js` only, built by `npm run dist:browser`. Fails if the page uses Node or CLI/MCP code.
- Browser storage is plain JSON for now. sql.js is deferred.
- Import replaces the data by default. Windows asks for a backup folder on first run.
- Migrations: `schemaVersion` in every file. Additive changes need no migration. Renames and restructures get a numbered migration with a test.
- Test migrations on a dev copy first. Live changes need "ship".

**Still open** (see questions in chat)
- Export scope, import preview, and round-trip direction.
- Backup folder and retention.
- Browser support list.
- Large-data rendering (100,000 items) and when it's built.
- When feature/browser-file is merged.

**Order of work**
1. Manual test of the browser package (Mac, then Windows).
2. Export and import (replace, with backup and preview).
3. schemaVersion and the migration runner, with tests.
4. Lazy rendering for large data.
5. Docs update (CLAUDE.md, BACKLOG.md) as each piece ships.
