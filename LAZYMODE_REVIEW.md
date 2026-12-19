# Lazymode review: PM-Central Lite

**Original review:** `feature/browser-file` (base `cca6b39`, v0.8.0).
**Re-checked:** 2026-12-18 against `main` at `161ecf1` (schema-version and browser-file merged, not yet shipped). Live folder is at `cca6b39` (v0.8.0).
**Baseline:** `npm test` passes on `main` (test.js, test-cli.js, test-page.js, test-mcp.js; exit 0). `test-known-bugs.js` is not in `npm test`.

Lens: over-engineering. Items marked **ask** change behaviour or the UI, so they need your yes before anyone touches them.

---

## Status of each item

| # | Status on `main` | Note |
|---|---|---|
| 1 | Still valid | `writeChanged` already gives the same result as `writeAll` (test.js:482-511). `writeAll` is called only by `save` and `migrateV1` (store.js:147). |
| 2 | Still valid, one caveat | `cli.js` validates before the transaction; `mcp-tools.js` validates inside it. The shared helper must validate inside the guard. |
| 3 | Still valid, lower stakes | **Corrected:** schema 2 first shipped in v0.2.0 and schema 3 in v0.3.0. Live code (v0.8.0) is schema 6, so "CLAUDE.md says schema 5" is out of date. The cut only affects a db that was never migrated past schema 3, such as an old backup. The legacy blob path (`schema null` + `state` table, store.js:60) goes too, and needs its own refusal message. |
| 4 | **Corrected** | `DDL6` (`DDL5` + changes) is the DDL for a brand-new database (store.js:59), not only the migrations. So `DDL5` cannot simply go. Write one literal DDL for new databases instead. The current `replace()` calls do match today (store.js:29-30), so the risk is future edits only. |
| 5 | Still valid, **ask** | `split` is at index.html:553. |
| 6 | Still valid, **ask** | **Added:** "Hide deliverables" (`p.hideD`, index.html:209, 564). It is not in the original table. |
| 7 | Still valid | `exportCsv` :380, `SHEET_W` :401, sheet `cols` :408. |
| 8 | Still valid | `STATUS_LIST` :377, `STATUSES` :507, `DELIV_STATUSES` logic.js:80. |
| 9 | Still valid | `placeErr` mcp-tools.js:78, called at :147 and :183. |
| 10 | Still valid, **corrected** | `keepChanges` sets `s.changes` only when it is missing, and `cli.js:27` always overwrites it. `pendingOf(sys)` reads `sys.changes` as `prev` (logic.js:77), so `s.changes ??= ps.changes ?? []` gives the same result. |
| 11 | Still valid | `main.js:19` still reads `pmcl.db` from `__dirname`. `package.json` `files` does not include it. |
| 12 | Still valid | `mainLike` is at test-known-bugs.js:18-30. The script is not in `npm test`, and it never sets a failing exit code. |
| 13 | Still valid | `dlg` is never declared. It is used at index.html:543. `#card` is already `const card` (:503), so the original reference is stale. |
| 14 | **Corrected** | Only `cli.js:4-7` and `mcp-tools.js:11-12` compute the path. `main.js` uses Electron's `app.getPath('appData')` (main.js:7-8). That is two copies, not three. |
| 15 | **Mostly built** | Built on `main`: `readFile`/`writeFile`, `FILE_SCHEMA` = 6, `countsOf` preview, `lastChangeAt` "changed since export" warning (logic.js, index.html:777-779). The migration runner (`MIGRATIONS = {}`) has zero migrations. Still open: backup retention, lazy rendering (measure first). |

## Keep as is (still lean)

- `mcp-server.js` (hand-written JSON-RPC, no SDK), `test-page.js` and `test-lib.js` (vm + stub DOM), `package.json` (no runtime dependencies).
- `backup.js`, `build-browser.js`, `logic.js` `diff` / `changesOf` / `pendingOf` / `stampChanged` / `toCsv`.
- `mcp-tools.js` `ctx.beforeCommit` (test seam).
- The `fileApi` block (index.html:110-134): browser mode is a requested feature.
- `main.js` `fs.watchFile` polling.

## New notes

- **N1.** `store.js:2-10` lists the schema history. It must change with #3.
- **N2.** CLAUDE.md "Storage" and "Older dbs migrate on open" text must change with #3 (CLAUDE.md feature workflow step 7).
- **N3.** The live db's schema is not confirmed in this review. Check it (read-only, from the live folder) before any schema-related branch: `cd ../PM-Central-live && node cli.js get` must print the data, and the refusal message names the schema if it is older.

---

## Development plan

Each phase is a branch from `main` (`feature/<name>`, per CLAUDE.md). Each branch runs `npm test`, then a dev run (`npm start`, dev data), then waits for your confirmation. No merge without "merge", no ship without "ship". Dev data is not refreshed unless you ask.

### Status (2026-12-18, implemented; nothing merged or shipped)

Branches are stacked in this order, each on the one before. `npm test` passes on every one (test.js, test-cli.js, test-page.js, test-mcp.js).

| Phase | Branch | Commit | Items done |
|---|---|---|---|
| docs | docs/lazymode-review | 1b4bdaf | this review |
| 1 | feature/lazy-cleanup-1 | e541f1d | #1, #10, #13, #14 (one commit, not four: the items share files) |
| 2 | feature/lazy-guard-2 | 58d26ea | #9 (`logic.why`), #2 (`store.commitGuarded`, `GuardError`) |
| 3 | feature/lazy-tests-3 | 24b57ac | #12: harness removed; #21 and #26 moved to test-page.js; save rule now `store.saveFromPage` |
| 4 | feature/lazy-migrations-4 | 6ea0a4d | #3 (schemas 1-3 and the blob refused, not migrated), #4 (one literal DDL), N1, N2 |
| 5 | feature/lazy-ui-5 | c66e68b | #7 (`COLUMNS`), #8 (`DELIV_STATUSES`); CSV byte-identical and sheet identical before and after |
| 6 | feature/lazy-tests-baseline-6 | 99cef7b | BACKLOG "Other" 13: baseline control tests |

Not done, with reasons (all in BACKLOG "Needs your input"):
- #11 (`main.js:19`): waits for your yes. No such file exists on this machine.
- #15 (A5): deferred by you.
- #5 and #6: dropped (you kept Side by side and all view options).
- ERROR_LOG #20 and #24: need a check in the app; no code change.

Deviations from the plan:
- `cli.js set` now runs the base check before validation (the message for a stale base shows first). Before, validation ran first. Both messages are unchanged.
- `store.saveFromPage` was added (not in the plan) so the #21 test runs the real save rule and `main.js` no longer carries a copy.

### Decisions (answered 2026-12-18)

- **A1 (#3): no old databases.** Cut schema 1–3 migrations and the legacy blob path. Unblocked.
- **A2 (#5): keep Side by side.** The pane model stays. #5 is dropped from the plan.
- **A3 (#6): keep all view options for now.** #6 is dropped from the plan. Revisit later.
- **A4 (#11): checked on this machine.** No pre-Electron `pmcl.db` exists: not in the repo folder (where `main.js:19` looks), not in the live or dev folders. The only copies are app data and ship backups. The file was never in git (gitignored). Recommendation: cut `main.js:19`. Other machines (for example a Windows PC) cannot be checked from here; the line is restorable from git if one turns up. **Needs your yes.**
- **A5 (#15): deferred.** Keep the migration runner as is; revisit when a second file schema exists.

### Phase 0: check before work (no branch)

- Confirm N3 (live db schema).
- Run `npm test` on `main` (done: passes).

### Phase 1: no behaviour change (`refactor/lazy-cleanup-1`)

Items: #10, #13, #14, #1.

- #10: `keepChanges` uses `s.changes ??= ps.changes ?? []`. The existing test at test.js:403-414 covers the timestamps.
- #13: `const dlg = $('#dlg')` beside the other lookups.
- #14: export `dataFile()` from `store.js` (darwin / win32 / fallback), used by `cli.js` and `mcp-tools.js`. `main.js` keeps Electron's path. Add one test for the default path and for `PMCL_DATA`.
- #1: delete `writeAll`; `save` is `saveIf(db, () => true, () => S)` in one transaction. Keep `save` as the test helper. `migrateV1` switches to `writeChanged` (it is removed in Phase 4 if A1 says so).
- Test: `npm test`. Each item is a separate commit.

### Phase 2: shared write guard (`refactor/lazy-guard-2`)

Items: #9, #2.

- #9: `why(nodes, n, np)` in `logic.js` returns the reason or `null`; `ok = (...) => !why(...)`. `placeErr` goes; `mcp-tools.js` uses `why()` for its two callers. Add test cases in test.js for each reason (cycle, deliverable parent, depth 6).
- #2: `store.commitGuarded(db, base, mutate, label)` in `store.js`. It does the fingerprint check, `keepChanges` / validate, stamps, pendingOf, backup and `saveIf`. `cli.js set` and `mcp-tools.js write` call it. The retry loop stays in `mcp-tools.js`. Keep the existing "Rejected, nothing written" messages (test-cli.js and test-mcp.js check them).
- Ceiling to note in code: the guard runs under `begin immediate`, so it serialises writers. Fine for one user.
- Test: `npm test` (test.js:441-454, test-cli, test-mcp already cover the guard).

### Phase 3: tests (`refactor/lazy-tests-3`)

Items: #12.

- For each check in `test-known-bugs.js`, decide: already covered by test.js / test-page.js, or move it in as a normal `assert`. The save-handshake check (#21) uses `store.saveIf` directly, not `mainLike`.
- Delete `test-known-bugs.js` and `mainLike`.
- Test: `npm test`. The count of asserts must not drop without a reason written in the commit message.

### Phase 4: dead code (A1 answered; #11 waits for your yes on A4)

Items: #11, #3, #4, and #1's `migrateV1` change.

- #11: delete `main.js:19` `old` path and its copy line (if A4 says so).
- #3: delete `migrateV1`, `migrateV2`, `migrateV3`, `DDL3`, `DDL`, `MIGRATABLE` becomes `['4','5']`. An old blob or a schema 1-3 db gets a clear refusal ("This database is schema N; migrate it with an older build" or "legacy blob, not supported"), not `Unknown database schema`.
- #4: one literal DDL for new databases (the schema 6 layout), replacing `DDL5`, `DDL6`, `DDL`.
- N1 and N2: update the store.js header and CLAUDE.md.
- Tests: add a test that a schema-3 db is refused and written to by nothing (the file bytes are unchanged). Keep the migrate tests for 4→5 and 5→6.
- Ship note: this changes which old dbs open. Check the live db is schema ≥ 4 (N3) before merging. Migrations 4→5 and 5→6 stay, so the live migration path is unchanged.

### Phase 5: UI simplifications (`refactor/lazy-ui-5`)

Items: #7, #8.

- #7: one `COLUMNS = [{key, label, get, width, type}]` in index.html. `exportCsv`, `SHEET_W`, `cols` and `sheetHTML` map over it. The sheet keeps its parent column and row number as extra columns, so the CSV and the sheet differ only by those. Decide that in the commit message.
- #8: `STATUS_LIST` and `STATUSES` are replaced with `DELIV_STATUSES` from `logic.js` (check that index.html loads logic.js before its script; the original review says it does).
- Test: `npm test` (test-page.js). Dev run: check the sheet and CSV export.

### Phase 6: parked

- **#5, #6:** dropped (A2, A3: keep as is).
- **#15:** parked (A5). Revisit when a second file schema exists; then update DEC18 "Order of work".

### Not in this plan

- Backup retention and lazy rendering (DEC18 open items): measure first, as DEC18 says. Add them to BACKLOG.md when you ask.
- Doc updates: each merged phase moves its items in ERROR_LOG.md (if any bug is fixed) and BACKLOG.md, per CLAUDE.md step 7.

Nothing above is run or applied. Phase 1 can start as soon as you say so. Phase 4 needs your yes on A4 (#11) before that item; the rest of Phase 4 can go with Phase 1.
