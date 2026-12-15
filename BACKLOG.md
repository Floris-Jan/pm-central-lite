# Backlog

## Next
- [ ] MCP server so Claude calls app tools (add_element, move, snap_baseline, ...) instead of editing JSON
- [ ] Export/import state as JSON from inside the app
- [ ] Diagram zoom
- [x] Undo (v0.3.0)
- [x] Adding a child keeps the current selection instead of selecting the new child (v0.3.0)
- [x] Show multiple systems stacked on top of each other in one diagram view (v0.3.0)
- [x] Design milestones: top-bar dropdown, per-milestone WBS, deliverables and baselines (v0.3.0)
- [ ] Diagram view: a collapsed node has no + button to expand it again
- [ ] Double-click or Enter on a selected element starts a rename
- [ ] MCP query: list deliverables not updated recently (uses each deliverable's last updated time)
- [ ] Performance: skip the save when only the selection or view changed (today every click saves the whole database)
- [ ] Performance: save only the rows that changed, not the whole database (about 0.4 s per save at 5,000 deliverables)
- [ ] Performance: redraw only the changed row in the spreadsheet and tree (today every edit redraws the whole view)
- [ ] Performance: store baselines as changes from the previous baseline, not full copies (each baseline copies every row)
- [ ] Schedule: dependencies between deliverables (at least one per deliverable), durations, and a working calendar that skips weekends and holidays; Gantt view
- [ ] Milestone definition and passing criteria (readable by the MCP so it can judge which deliverables belong to each milestone)
- [ ] Level 1 and Level 2 schedule visualization, with milestones laid out against it
- [ ] Excel (.xlsx) export of the deliverables and monthly reports (needs an Excel library; ask before adding it)
- [ ] Data model: plan one migration for budget per deliverable, dependencies (their own table), and the calendar setting
- [ ] Budget per deliverable with rollups by WBS element and milestone; rules of credit for progress (earned value = budget x credit)
- [ ] Planning: dependencies, working calendar (weekends and holidays), Gantt view, Level 1 and Level 2 schedule view
- [ ] Reporting: dashboard in the app, PDF status report (Electron printToPDF), monthly snapshot so past reports can be reproduced
- [ ] MCP server for milestone definitions and criteria and the not-updated query (build after the data model is stable)
- [ ] Contracts tab: list of active contracts with their deliverable dates and budgets, the WBS each attaches to, and a way to link contracts to existing deliverables

## Future / open
- [ ] In-app chat panel (app calls the Claude API; needs an API key, billed per token)
- [ ] Embedded terminal pane running Claude Code inside the app window
