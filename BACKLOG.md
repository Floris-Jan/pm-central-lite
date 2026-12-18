# Backlog

## Next (by priority)

### Priority 1: baseline change tracking
1. [ ] Performance: store baselines as changes from the previous baseline, not full copies

### Priority 2: planning
1. [ ] Data model: one migration for budget per deliverable, dependencies (their own table), and the calendar setting
2. [ ] Planning: dependencies (at least one per deliverable), durations, working calendar (weekends and holidays), Gantt view, Level 1 and Level 2 schedule view with milestones laid out against it
3. [ ] Milestone definition and passing criteria, readable by the MCP (description and goal shipped in v0.6.0; passing criteria not started)

### Priority 3: reporting
1. [ ] Reporting: dashboard in the app, PDF status report (Electron printToPDF), Excel (.xlsx) export (needs a library; ask first), monthly snapshot so past reports can be reproduced

### Priority 4: estimating
1. [ ] Budget per deliverable with rollups by WBS element and milestone

### Priority 5: progress
1. [ ] Rules of credit for progress (earned value = budget x credit)

### Other
1. [ ] Contracts tab: active contracts, deliverable dates and budgets, the WBS each attaches to, and linking contracts to existing deliverables
2. [ ] MCP server so Claude calls app tools (add_element, move, snap_baseline, ...) and reads milestone criteria and the not-updated query. Tool layer merged (550b2fe); stdio server on fix/open-items, not merged; milestone criteria not started
4. [ ] Allow hiding columns in the deliverable table (an attempt on feature/hide-columns stopped before changing anything; not built)
6. [ ] Performance: redraw only the changed row in the spreadsheet and tree
7. [x] Export/import state as JSON from inside the app (built on feature/schema-version, not shipped)
8. [ ] Decide whether the app should migrate an older database when it opens it (ERROR_LOG #36; the CLI guard is on fix/review-bugs, the app has none)
9. [ ] Ship order: merge fix/review-bugs first, then rebase each feature branch onto the new main before its ship (the feature branches are based on older commits)
10. [ ] Diagram zoom
12. [ ] Add new projects at the top level, and log out and log into a different project
13. [ ] Automated tests for baseline approve, reject, undo and history in the Baseline control tab (the page tests cover the change log logic only)

## Done
1. [x] Undo (v0.3.0)
2. [x] Adding a child keeps the current selection instead of selecting the new child (v0.3.0)
3. [x] Show multiple systems stacked on top of each other in one diagram view (v0.3.0)
4. [x] Design milestones: top-bar dropdown, per-milestone WBS, deliverables and baselines (v0.3.0)
5. [x] Diagram view: a collapsed node gets a + button to expand it again (v0.5.0)
6. [x] Double-click on a WBS element starts a rename; double-click on a deliverable opens its card (v0.5.0)
7. [x] Export CSV of the Deliverables tab, with the Show filter and search applied (v0.7.0)
8. [x] Performance: skip the save when only the selection or view changed (v0.7.0)
9. [x] Milestone description and goal, and Enter in the new-milestone box adds the milestone (v0.6.0)
10. [x] Last updated: new items are stamped when created, and `cli.js set` stamps the deliverables it changes (v0.7.0)
11. [x] Resizable spreadsheet columns, with widths saved per pane (v0.7.0)
12. [x] Bug fixes #20 (partly), #21, #22, #23, #24, #29 and #35 (v0.7.0; #20 partly, #24 not yet tried in Electron)
13. [x] Baseline change tracking: change log of every change since the last baseline; approve, reject, and history per baseline (v0.7.0, schema 6)
14. [x] WBS view controls: hide/show deliverables toggle and collapse to level N (merged to main 4778b4e, not shipped)
15. [x] Save only the rows that changed (merged to main f8afc84, not shipped; ERROR_LOG #31)
16. [x] MCP tool layer: list, read, add, rename, move and snap_baseline, with the guarded write path (merged to main 550b2fe, not shipped)
17. [x] MCP stdio server with a live-folder guard, and cli.js set recomputes the pending change log (fix/open-items, not merged; ERROR_LOG #58)

## Future / open
1. [ ] In-app chat panel (app calls the Claude API; needs an API key, billed per token)
2. [ ] Embedded terminal pane running Claude Code inside the app window
