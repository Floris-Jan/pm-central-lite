// Page logic from index.html, run through test-lib.js's loader. Run: node test-page.js
const assert = require('assert');
const { run, finish, loadPage, sample, MS } = require('./test-lib.js');
// element-like object for run(act, a): a.closest('[data-pane]') returns the pane
const A = (id, extra = '') => `({dataset:{id:${JSON.stringify(id)}${extra}}, closest:()=>({dataset:{pane:'0'}, querySelector:()=>null})})`;

(async () => {
  // ---- Show filter and visibility ----
  await run('showN: WBS always shows; deliverables follow the filter', async () => {
    const p = await loadPage({ loaded: sample() });
    const ids = msf => p.ev(`visible(${JSON.stringify({ msf, collapsed: {} })}, info(S.systems[0].nodes)).map(x => x[0].id).join(' ')`);
    assert.equal(ids(''), 'w1 w2 d1 d2 w3 d3', 'all deliverables');
    assert.equal(ids('none'), 'w1 w2 d2 w3', 'untagged only');
    assert.equal(ids('m1'), 'w1 w2 d1 w3', 'one milestone only');
  });
  await run('visible: depth and collapsed branches', async () => {
    const p = await loadPage({ loaded: sample() });
    const rows = (msf, collapsed) => p.ev(`visible(${JSON.stringify({ msf, collapsed })}, info(S.systems[0].nodes)).map(x => x[0].id + ':' + x[1]).join(' ')`);
    assert.equal(rows('', {}), 'w1:0 w2:1 d1:2 d2:1 w3:0 d3:1');
    assert.equal(rows('', { w1: 1 }), 'w1:0 w3:0 d3:1', 'collapsing hides everything below');
    assert.equal(rows('', { w2: 1 }), 'w1:0 w2:1 d2:1 w3:0 d3:1', 'collapsing a sub-branch');
  });
  await run('msName: Untagged, a milestone name, and a deleted milestone', async () => {
    const p = await loadPage({ loaded: sample() });
    assert.equal(p.ev("msName('none')"), 'Untagged');
    assert.equal(p.ev("msName('m1')"), 'Design freeze');
    assert.equal(p.ev("msName('zzz')"), '(deleted milestone)');
  });

  // ---- Summary panel ----
  const sumHTML = (p, sel) => p.ev(`summaryHTML(${JSON.stringify({ sys: 's1', view: 'tree', collapsed: {}, sel, msf: '' })}, S.systems[0], info(S.systems[0].nodes))`);
  await run('summary panel: a WBS element counts its deliverables and groups them by milestone', async () => {
    const p = await loadPage({ loaded: sample() });
    const h = sumHTML(p, 'w1');
    assert(h.includes('Scope A'), 'heading names the element');
    assert(h.includes('2 deliverables'), 'two deliverables under Scope A');
    assert.equal((h.match(/<li>/g) || []).length, 2, 'both listed');
    assert(h.includes('class="grp warn"'), 'untagged group is flagged');
  });
  await run('summary panel: a selected deliverable uses its parent; nothing selected means the system', async () => {
    const p = await loadPage({ loaded: sample() });
    assert(sumHTML(p, 'd1').includes('1 deliverable'), 'parent Sub B has one');
    assert(sumHTML(p, null).includes('Sys (system root): 3 deliverables'), 'system root totals');
  });

  // ---- Milestones tab ----
  await run('milestones tab: tagged counts and the description/goal fields', async () => {
    const p = await loadPage({ loaded: sample() });
    const h = p.ev('msHTML()');
    assert(/<td>1<td><button data-act="delms" data-id="m1">/.test(h), 'Design freeze has one tagged deliverable');
    assert(/<td>1<td><button data-act="delms" data-id="m2">/.test(h), 'Build has one');
    assert(h.includes('Design locked') && h.includes('No open design changes'), 'description and goal shown');
  });

  // ---- Baseline badges and diff text ----
  await run('badges and diff text: new, renamed, moved against the last baseline', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev(`S.systems[0].baselines.push({rev:1, date:'2026-01-01T00:00:00.000Z', note:'', nodes: JSON.parse(JSON.stringify(S.systems[0].nodes))})`);
    p.ev(`S.systems[0].nodes.find(n=>n.id==='d2').name='Plan 2'; S.systems[0].nodes.find(n=>n.id==='d2').p='w3'; S.systems[0].nodes.push({id:'n1',p:'',t:'w',name:'New one'})`);
    const b = JSON.parse(p.ev('JSON.stringify(badges(S.systems[0]))'));
    assert.deepEqual(b.n1, ['new', ''], 'new node');
    assert.deepEqual(b.d2, ['renamed', 'r'], 'renamed wins over moved');
    assert.equal(b.w2, undefined, 'unchanged node has no badge');
    const L = JSON.parse(p.ev("JSON.stringify(changesOf(S.systems[0].baselines[0].nodes, S.systems[0].nodes, [], 'x'))"));
    const has = (kind, id, field) => L.some(e => e.kind === kind && e.item === id && (field === undefined || e.field === field));
    assert(has('moved', 'd2'), 'the move is in the change log');
    assert(has('changed', 'd2', 'name'), 'the rename is in the change log');
    assert(has('added', 'n1'), 'the new item is in the change log');
    assert.equal(p.ev("changesOf(S.systems[0].nodes, S.systems[0].nodes, [], 'x').length"), 0, 'no change, no entries');
  });

  // ---- Undo / redo ----
  await run('undo and redo: an add is undone and redone', async () => {
    const p = await loadPage({ loaded: sample() });
    const n = () => p.ev('S.systems[0].nodes.length');
    p.ev("add(S.panes[0], '', 'w', null)");
    assert.equal(n(), 7);
    p.ev('undo()'); assert.equal(n(), 6);
    p.ev('redo()'); assert.equal(n(), 7);
  });
  await run('undo covers milestones too', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("S.milestones.push({id:'m9', name:'Extra'}); commit()");
    assert.equal(p.ev('S.milestones.length'), 3);
    p.ev('undo()');
    assert.equal(p.ev('S.milestones.length'), 2);
  });
  await run('a new change after an undo clears the redo stack', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("add(S.panes[0], '', 'w', null)"); p.ev('undo()');
    assert.equal(p.ev('hist.redo.length'), 1);
    p.ev("add(S.panes[0], '', 'w', null)");
    assert.equal(p.ev('hist.redo.length'), 0);
  });
  await run('selection-only moves are not undo steps', async () => {
    const p = await loadPage({ loaded: sample() });
    await p.ev(`run('sel', ${A('w1')})`);
    assert.equal(p.ev('hist.undo.length'), 0);
  });
  await run('undo history is capped at 100 steps', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("for (let i = 0; i < 101; i++) add(S.panes[0], '', 'w', null)");
    assert.equal(p.ev('S.systems[0].nodes.length'), 107);
    for (let i = 0; i < 100; i++) p.ev('undo()');
    assert.equal(p.ev('S.systems[0].nodes.length'), 7, 'the 101st step is gone');
    p.ev('undo()');
    assert.equal(p.ev('S.systems[0].nodes.length'), 7, 'nothing more to undo');
  });
  await run('an outside change resets the undo history', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("add(S.panes[0], '', 'w', null)");
    p.host.reload(sample());
    assert.equal(p.ev('hist.undo.length'), 0);
    assert.equal(p.ev('hist.redo.length'), 0);
  });
  await run('Ctrl+Z undoes, and is ignored inside a text field', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("add(S.panes[0], '', 'w', null)");
    const key = (extra) => ({ key: 'z', ctrlKey: true, metaKey: false, shiftKey: false, preventDefault() {}, ...extra });
    p.fire('keydown', key({ target: { tagName: 'INPUT', classList: { contains: () => false }, closest: () => null } }));
    assert.equal(p.ev('S.systems[0].nodes.length'), 7, 'input keeps its own undo');
    p.fire('keydown', key({ target: { tagName: 'DIV', classList: { contains: () => false }, closest: () => null } }));
    assert.equal(p.ev('S.systems[0].nodes.length'), 6, 'Ctrl+Z on the page undoes');
  });

  // ---- Editing guards ----
  await run('refused placements show the NO message and change nothing', async () => {
    const p = await loadPage({ loaded: sample() });
    const before = p.ev('S.systems[0].nodes.length');
    p.ev("S.panes[0].sel = 'd1'; addChild(S.panes[0])");
    p.ev("move(S.panes[0], 'w1', 'w2', null)");
    p.ev("move(S.panes[0], 'd2', 'd1', null)");
    assert.equal(p.ev('S.systems[0].nodes.length'), before);
    assert.equal(p.host.alerts.length, 3);
    assert(p.host.alerts.every(m => m.startsWith('Not allowed')));
  });
  await run('+ Deliverable with a deliverable selected adds a sibling under its parent', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("S.panes[0].sel = 'd1'; addDel(S.panes[0])");
    const last = p.state().systems[0].nodes.at(-1);
    assert.equal(last.p, 'w2'); assert.equal(last.t, 'd');
  });
  await run('removing a WBS element with children asks first, and Cancel keeps it', async () => {
    const p = await loadPage({ loaded: sample() });
    p.host.confirmAnswer = false;
    p.ev("remove(S.panes[0], 'w1')");
    assert.equal(p.host.confirms.length, 1);
    assert(p.host.confirms[0].includes('“Scope A”'), 'names what goes');
    assert.equal(p.ev('S.systems[0].nodes.length'), 6);
  });
  await run('a keyboard delete always asks, even for a leaf', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("remove(S.panes[0], 'd2', true)");
    assert.equal(p.host.confirms.length, 1);
    assert.equal(p.ev('S.systems[0].nodes.length'), 5);
  });

  // ---- Milestone actions ----
  await run('delete milestone: tags removed everywhere and the pane filter reset', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("S.panes[0].msf = 'm1'");
    await p.ev(`run('delms', ${A('m1')})`);
    assert.equal(p.state().milestones.length, 1);
    assert.equal(p.ev("S.systems[0].nodes.find(n=>n.id==='d1').ms"), undefined);
    assert.equal(p.ev('S.panes[0].msf'), '');
    assert(p.host.confirms[0].includes('Design freeze'));
  });
  await run('delete milestone: cancel changes nothing', async () => {
    const p = await loadPage({ loaded: sample() });
    p.host.confirmAnswer = false;
    await p.ev(`run('delms', ${A('m1')})`);
    assert.equal(p.state().milestones.length, 2);
    assert.equal(p.ev("S.systems[0].nodes.find(n=>n.id==='d1').ms"), 'm1');
  });
  await run('add milestone: trims, keeps description, drops an empty goal, ignores a blank name', async () => {
    const p = await loadPage({ loaded: sample() });
    const pane = `{dataset:{pane:'0'}, querySelector: s => ({'.newms':{value:' Testing '}, '.newmsdesc':{value:' Desc '}, '.newmsgoal':{value:''}})[s]}`;
    await p.ev(`run('addms', {dataset:{}, closest:()=>(${pane})})`);
    const m = p.state().milestones.at(-1);
    assert.deepEqual(m.name, 'Testing'); assert.equal(m.description, 'Desc'); assert.equal(m.goal, undefined);
    const blank = `{dataset:{pane:'0'}, querySelector: s => ({'.newms':{value:'  '}, '.newmsdesc':{value:''}, '.newmsgoal':{value:''}})[s]}`;
    await p.ev(`run('addms', {dataset:{}, closest:()=>(${blank})})`);
    assert.equal(p.state().milestones.length, 3);
  });

  // ---- Deliverable card ----
  await run('card: Save writes the fields; blank values clear them', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("openCard(S.panes[0], S.systems[0].nodes.find(n=>n.id==='d1'))");
    Object.entries({ cpar: 'w2', cname: 'Spec', c_manager: 'Ann', c_plannedStart: '2027-01-05', c_status: 'Complete', cms: 'm2', cnote: ' hi ' }).forEach(([k, v]) => p.setVal(k, v));
    p.closeCard('save');
    const d = p.state().systems[0].nodes.find(n => n.id === 'd1');
    assert.equal(d.manager, 'Ann'); assert.equal(d.plannedStart, '2027-01-05'); assert.equal(d.status, 'Complete');
    assert.equal(d.ms, 'm2'); assert.equal(d.note, 'hi');
    p.ev("openCard(S.panes[0], S.systems[0].nodes.find(n=>n.id==='d1'))");
    Object.entries({ cpar: 'w2', cname: 'Spec', c_manager: '', c_plannedStart: '', c_status: '', cms: '', cnote: '' }).forEach(([k, v]) => p.setVal(k, v));
    p.closeCard('save');
    const e = p.state().systems[0].nodes.find(n => n.id === 'd1');
    assert.equal(e.manager, undefined); assert.equal(e.plannedStart, undefined); assert.equal(e.status, undefined); assert.equal(e.ms, undefined);
    assert.equal(e.note, '');
  });
  await run('card: Cancel (Esc without a save) changes nothing', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("openCard(S.panes[0], S.systems[0].nodes.find(n=>n.id==='d1'))");
    p.setVal('cname', 'Typed');
    p.closeCard('cancel');
    assert.equal(p.state().systems[0].nodes.find(n => n.id === 'd1').name, 'Spec');
  });

  // ---- Filter change and startup ----
  await run('changing the Show filter re-renders and does not save (view-only change)', async () => {
    const p = await loadPage({ loaded: sample() });
    const n = p.host.saves.length;
    p.fire('change', { target: { dataset: { act: 'msf' }, value: 'm2', closest: () => ({ dataset: { pane: '0' } }) } });
    assert.equal(p.ev('S.panes[0].msf'), 'm2');
    assert.equal(p.host.saves.length, n, 'a view change is not saved (recommendation 1)');
  });
  await run('startup with nothing saved makes one system and no alert', async () => {
    const p = await loadPage({ loaded: null });
    assert.equal(p.state().systems[0].name, 'System 1');
    assert.deepEqual(p.state().milestones, []);
    assert.equal(p.host.alerts.length, 0);
  });
  await run('startup with bad saved data alerts and names the problem', async () => {
    const bad = JSON.stringify({ milestones: [], systems: [{ id: 's1', name: 'Sys', nodes: [{ id: 'o', p: 'missing', t: 'w', name: 'Orphan' }], baselines: [] }], panes: [{ sys: 's1', collapsed: {}, sel: null }], tab: 'wbs' });
    const p = await loadPage({ loaded: bad });
    assert(p.host.alerts[0].startsWith('Problems in the saved data'));
    assert(p.host.alerts[0].includes('missing parent'));
  });
  await run('outside change: the view takes the disk data and keeps the UI state', async () => {
    const p = await loadPage({ loaded: sample() });
    p.ev("S.panes[0].sel = 'w1'");
    const other = JSON.parse(sample()); other.systems[0].nodes.push({ id: 'z1', p: '', t: 'w', name: 'From outside' });
    p.host.reload(JSON.stringify(other));
    assert.equal(p.ev('S.systems[0].nodes.length'), 7);
    assert.equal(p.ev('S.panes[0].sel'), 'w1');
  });
  await run('save conflict: the page takes disk data and alerts', async () => {
    const other = JSON.parse(sample()); other.systems[0].name = 'Renamed outside';
    const p = await loadPage({ loaded: sample(), saveResult: { ok: false, json: JSON.stringify(other) } });
    p.ev("add(S.panes[0], '', 'w', null)");
    await new Promise(r => setImmediate(r));
    assert(p.host.alerts.some(m => m.includes('changed outside the app')), 'alert shown');
    assert.equal(p.ev('S.systems[0].name'), 'Renamed outside');
  });
  finish();
})();
