# Backlog

## Next
1. [ ] MCP server so Claude calls app tools (add_element, move, snap_baseline, ...) instead of editing JSON
2. [ ] Export/import state as JSON from inside the app
3. [ ] Diagram zoom
4. [x] Undo (v0.3.0)
5. [x] Adding a child keeps the current selection instead of selecting the new child (v0.3.0)
6. [x] Show multiple systems stacked on top of each other in one diagram view (v0.3.0)
7. [x] Design milestones: top-bar dropdown, per-milestone WBS, deliverables and baselines (v0.3.0)
8. [ ] Diagram view: a collapsed node has no + button to expand it again
9. [ ] Double-click or Enter on a selected element starts a rename
10. [ ] MCP query: list deliverables not updated recently (uses each deliverable's last updated time)
11. [ ] Performance: skip the save when only the selection or view changed (today every click saves the whole database)
12. [ ] Performance: save only the rows that changed, not the whole database (about 0.4 s per save at 5,000 deliverables)
13. [ ] Performance: redraw only the changed row in the spreadsheet and tree (today every edit redraws the whole view)
14. [ ] Performance: store baselines as changes from the previous baseline, not full copies (each baseline copies every row)
15. [ ] Schedule: dependencies between deliverables (at least one per deliverable), durations, and a working calendar that skips weekends and holidays; Gantt view
16. [ ] Milestone definition and passing criteria (readable by the MCP so it can judge which deliverables belong to each milestone)
17. [ ] Level 1 and Level 2 schedule visualization, with milestones laid out against it
18. [ ] Excel (.xlsx) export of the deliverables and monthly reports (needs an Excel library; ask before adding it)
19. [ ] Data model: plan one migration for budget per deliverable, dependencies (their own table), and the calendar setting
20. [ ] Budget per deliverable with rollups by WBS element and milestone; rules of credit for progress (earned value = budget x credit)
21. [ ] Planning: dependencies, working calendar (weekends and holidays), Gantt view, Level 1 and Level 2 schedule view
22. [ ] Reporting: dashboard in the app, PDF status report (Electron printToPDF), monthly snapshot so past reports can be reproduced
23. [ ] MCP server for milestone definitions and criteria and the not-updated query (build after the data model is stable)
24. [ ] Contracts tab: list of active contracts with their deliverable dates and budgets, the WBS each attaches to, and a way to link contracts to existing deliverables

## Future / open
1. [ ] In-app chat panel (app calls the Claude API; needs an API key, billed per token)
2. [ ] Embedded terminal pane running Claude Code inside the app window
