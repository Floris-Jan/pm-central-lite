# Backlog

## Next (by priority)

### Priority 1: baseline change tracking
1. [ ] Baseline change tracking: a change log of everything changed since the last baseline (added, removed, moved, date and owner changes, reordering); the sole approver approves to create the next baseline (in progress on feature/baseline-changes, not shipped)
2. [ ] Performance: store baselines as changes from the previous baseline, not full copies

### Priority 2: planning
3. [ ] Data model: one migration for budget per deliverable, dependencies (their own table), and the calendar setting
4. [ ] Planning: dependencies (at least one per deliverable), durations, working calendar (weekends and holidays), Gantt view, Level 1 and Level 2 schedule view with milestones laid out against it
5. [ ] Milestone definition and passing criteria, readable by the MCP (description and goal shipped in v0.6.0; passing criteria not started)

### Priority 3: reporting
6. [ ] Reporting: dashboard in the app, PDF status report (Electron printToPDF), Excel (.xlsx) export (needs a library; ask first), monthly snapshot so past reports can be reproduced

### Priority 4: estimating
7. [ ] Budget per deliverable with rollups by WBS element and milestone

### Priority 5: progress
8. [ ] Rules of credit for progress (earned value = budget x credit)

### Other
9. [ ] Contracts tab: active contracts, deliverable dates and budgets, the WBS each attaches to, and linking contracts to existing deliverables
10. [ ] MCP server so Claude calls app tools (add_element, move, snap_baseline, ...) and reads milestone criteria and the not-updated query (build after the data model)
11. [ ] Show/hide deliverables button on the WBS page
12. [ ] Allow hiding columns in the deliverable table (an attempt on feature/hide-columns stopped before changing anything; not built)
13. [ ] Performance: save only the rows that changed, not the whole database
14. [ ] Performance: redraw only the changed row in the spreadsheet and tree
15. [ ] Export/import state as JSON from inside the app
16. [ ] Decide whether the app should migrate an older database when it opens it (ERROR_LOG #36; the CLI guard is on fix/review-bugs, the app has none)
17. [ ] Ship order: merge fix/review-bugs first, then rebase each feature branch onto the new main before its ship (the feature branches are based on older commits)
18. [ ] Diagram zoom
19. [ ] WBS page: button to collapse all items to a chosen WBS level

## Done
1. [x] Undo (v0.3.0)
2. [x] Adding a child keeps the current selection instead of selecting the new child (v0.3.0)
3. [x] Show multiple systems stacked on top of each other in one diagram view (v0.3.0)
4. [x] Design milestones: top-bar dropdown, per-milestone WBS, deliverables and baselines (v0.3.0)
5. [x] Diagram view: a collapsed node gets a + button to expand it again (v0.5.0)
6. [x] Double-click on a WBS element starts a rename; double-click on a deliverable opens its card (v0.5.0)
7. [x] Export CSV of the Deliverables tab, with the Show filter and search applied (built on feature/csv-export, not yet shipped)
8. [x] Performance: skip the save when only the selection or view changed (built on feature/last-updated, not yet shipped)
9. [x] Milestone description and goal, and Enter in the new-milestone box adds the milestone (v0.6.0)
10. [x] Last updated: new items are stamped when created, and `cli.js set` stamps the deliverables it changes (built on feature/last-updated, not yet shipped)
11. [x] Resizable spreadsheet columns, with widths saved per pane (built on feature/last-updated, not yet shipped)
12. [x] Bug fixes #20 (partly), #21, #22, #23, #24, #29 and #35 (built on fix/review-bugs and fix/first-run-save, not yet shipped)
13. [x] Baseline change tracking: change log of every change since the last baseline; approve, reject, and history per baseline (built on feature/baseline-changes, schema 6, not yet shipped; needs a dev check)

## Future / open
1. [ ] In-app chat panel (app calls the Claude API; needs an API key, billed per token)
2. [ ] Embedded terminal pane running Claude Code inside the app window
