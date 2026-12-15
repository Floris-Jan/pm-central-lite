// Run: node test.js
const assert = require('assert'), { info, dfs, ok, diff, validate } = require('./logic.js');
const N = (id, p, t, name = id) => ({ id, p, t, name });
let nodes = [], par = '';
for (let i = 1; i <= 6; i++) { nodes.push(N('w' + i, par, 'w')); par = 'w' + i; }
assert.equal(info(nodes).lvl.w6, 6);
const chk = (n, np) => ok([...nodes, n], n, np);
assert(!chk(N('x', 'w6', 'w'), 'w6'), 'WBS level 7 must be refused');
assert(chk(N('d1', 'w6', 'd'), 'w6'), 'deliverable under L6');
assert(chk(N('d2', '', 'd'), ''), 'deliverable straight under root');
assert.equal(info([...nodes, N('d1', 'w2', 'd')]).lvl.d1, 7, 'deliverables are L7 at any depth');
const withD = [...nodes, N('d1', 'w1', 'd')], x = N('x', '', 'w');
assert(!ok([...withD, x], x, 'd1'), 'no children under a deliverable');
assert(!ok(nodes, nodes[0], 'w3'), 'no cycles');
assert(!ok(nodes, nodes[1], 'w6'), 'moving a subtree must not push past level 6');
assert(ok(nodes, nodes[2], ''), 'subtree to root fits');

const a = [N('a', '', 'w'), N('b', '', 'w'), N('c', '', 'w')];
const b = [N('c', '', 'w'), N('a', '', 'w', 'A2'), N('b', 'a', 'w'), N('n', '', 'd')];
const d = diff(a, b);
assert.deepEqual([d.added.map(n => n.id), d.ren.map(n => n.id), d.mov.map(n => n.id)], [['n'], ['a'], ['b']]);
assert(d.reo.some(n => n.id === 'c'), 'reorder detected');

assert.deepEqual(validate({ systems: [{ name: 'S', nodes: nodes.concat(withD.slice(6)) }] }), []);
assert(validate({ systems: [{ name: 'S', nodes: [N('o', 'missing', 'w')] }] }).length, 'orphan flagged');
assert(validate({ systems: [{ name: 'S', nodes: [N('o', '', 'w'), N('o', '', 'w')] }] }).length, 'duplicate id flagged');
assert(validate({ systems: [{ name: 'S', nodes: [{ ...N('d', '', 'd'), ms: 'm1' }] }] }).length === 0, 'a milestone on a deliverable is fine');

// logic.js: codes, levels and traversal order
{
  const T = [N('a', '', 'w', 'A'), N('a1', 'a', 'w'), N('a2', 'a', 'w'), N('a1x', 'a1', 'd'), N('b', '', 'w'), N('d0', '', 'd')];
  const I = info(T);
  assert.deepEqual(I.code, { a: '1', a1: '1.1', a2: '1.2', a1x: '1.1.1', b: '2', d0: '3' }, 'codes come from sibling order');
  assert.deepEqual(I.lvl, { a: 1, a1: 2, a2: 2, a1x: 7, b: 1, d0: 7 }, 'deliverables are L7 wherever they sit');
  assert.deepEqual(dfs(I).map(n => n.id), ['a', 'a1', 'a1x', 'a2', 'b', 'd0'], 'dfs walks depth first in sibling order');
}
// ok(): placements the UI relies on
{
  const base = [N('a', '', 'w'), N('a1', 'a', 'w'), N('a2', 'a1', 'w'), N('b', '', 'w'), N('dx', 'a2', 'd')];
  assert(!ok(base, base[0], 'a2'), 'a node cannot go under its own descendant');
  assert(!ok(base, base[0], 'a'), 'a node cannot be its own parent');
  const x = N('x', '', 'w'), y = N('y', '', 'd');
  assert(!ok([...base, x], x, 'dx'), 'a WBS element cannot go under a deliverable');
  assert(!ok([...base, y], y, 'dx'), 'a deliverable cannot go under a deliverable');
  assert(ok([...base, y], y, 'a1'), 'a deliverable can hang off a WBS element at any depth');
  const chain = ['c1', 'c2', 'c3', 'c4'].map((id, i, arr) => N(id, i ? arr[i - 1] : '', 'w'));
  const e = [N('e', '', 'w'), N('e1', 'e', 'w'), N('e2', 'e1', 'w')];
  const all = [...chain, ...e];
  assert(!ok(all, e[0], 'c4'), 'a subtree 3 deep under L4 would reach L7');
  assert(ok(all, e[0], 'c3'), 'a subtree 3 deep under L3 reaches exactly L6');
  assert(ok(all, e[0], ''), 'a subtree can go to the root');
}
// diff(): rename, move, add, remove, note and reorder kinds, and what they do not count as
{
  const d = diff([N('a', '', 'w'), N('x', 'a', 'd')], [N('a', '', 'w', 'Renamed'), N('x', '', 'd'), N('n', 'a', 'w')]);
  assert.deepEqual(d.added.map(n => n.id), ['n']);
  assert.deepEqual(d.removed.map(n => n.id), []);
  assert.deepEqual(d.ren.map(n => n.id), ['a']);
  assert.deepEqual(d.mov.map(n => n.id), ['x']);
  assert.deepEqual(d.reo.map(n => n.id), [], 'a node moved in or out is not a reorder');
  assert.deepEqual(diff([N('a', '', 'w'), N('b', '', 'w')], [N('a', '', 'w')]).removed.map(n => n.id), ['b']);
  assert.deepEqual(diff([N('a', '', 'w')], [{ ...N('a', '', 'w'), note: 'hi' }]).note.map(n => n.id), ['a']);
  assert.equal(diff([{ ...N('a', '', 'w'), note: '' }], [N('a', '', 'w')]).note.length, 0, 'empty and missing notes are the same');
  assert.deepEqual(diff([N('a', '', 'w'), N('b', '', 'w')], [N('b', '', 'w'), N('a', '', 'w')]).reo.map(n => n.id), ['b', 'a'], 'swapped siblings are both reordered');
}
// validate(): the rules cli.js set relies on
{
  const S = nodes => ({ systems: [{ name: 'S', nodes }] });
  assert.equal(validate(null).length, 1, 'no state');
  assert.equal(validate({}).length, 1, 'no systems array');
  assert(validate(S([{ id: 'x', p: '', t: 'q', name: 'X' }])).some(m => /bad type/.test(m)), 'unknown node type');
  assert(validate(S([N('a', 'b', 'w'), N('b', 'a', 'w')])).some(m => /cycle/.test(m)), 'a cycle');
  assert(validate(S([N('d', '', 'd'), N('w', 'd', 'w')])).some(m => /under a deliverable/.test(m)), 'WBS under a deliverable');
  const chain = [...Array(7)].map((_, i) => N('c' + i, i ? 'c' + (i - 1) : '', 'w'));
  assert(validate(S(chain)).some(m => /deeper than level 6/.test(m)), 'WBS at level 7');
  assert.deepEqual(validate(S(chain.slice(0, 6))), [], 'six WBS levels are fine');
  assert.deepEqual(validate(S([...chain.slice(0, 6), N('dd', 'c5', 'd')])), [], 'a deliverable at L7 is fine');
}

// Storage (store.js)
const os = require('os'), fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite'), store = require('./store.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcl-test-'));
const MS = [{ id: 'm1', name: 'Design freeze' }, { id: 'm2', name: 'Build' }];
const state = () => ({
  milestones: MS,
  systems: [
    { id: 's1', name: 'Sys', nodes: [
        { id: 'w1', p: '', t: 'w', name: 'Root', note: 'hi' },
        { id: 'd1', p: 'w1', t: 'd', name: 'Deliv', ms: 'm1', owner: 'Ann', plannedStart: '2027-01-05', status: 'In progress' },
        { id: 'd2', p: '', t: 'd', name: 'Untagged' } ],
      baselines: [{ rev: 1, date: '2026-01-01T00:00:00.000Z', nodes: [{ id: 'w1', p: '', t: 'w', name: 'Root' }] }] },
    { id: 's2', name: 'Empty', nodes: [], baselines: [] },
  ],
  panes: [{ edit: null, collapsed: { x: true }, view: 'tree', sys: 's1', sel: null, msf: 'm2' }], tab: 'wbs', fp: 0,
});
let db = store.open(path.join(dir, 'new.db'));
assert.equal(store.load(db), null, 'nothing saved loads as null');
store.save(db, state());
assert.deepEqual(store.load(db), state(), 'save then load gives the same state, including tags');
db.close();

// schema 1: one JSON blob in table `state`
const v1 = () => ({
  systems: [{ id: 's1', name: 'Sys', nodes: [{ id: 'w1', p: '', t: 'w', name: 'Root', note: 'hi' }], baselines: [] }],
  panes: [{ edit: null, collapsed: {}, view: 'tree', sys: 's1', sel: null }], tab: 'wbs', fp: 0,
});
const legacy = path.join(dir, 'legacy.db');
let old = new DatabaseSync(legacy);
old.exec('create table state(id integer primary key, json text)');
old.prepare('insert into state values(1,?)').run(JSON.stringify(v1()));
old.close();
db = store.open(legacy);
assert.deepEqual(store.load(db).systems, v1().systems, 'schema-1 blob migrates to tables');
db.close();
assert(fs.readdirSync(path.join(dir, 'backups')).length >= 1, 'migration backs up first');

// schema 2: plain tables, no milestones; rows go through 3 to 4 with nothing lost
const v2 = path.join(dir, 'v2.db');
old = new DatabaseSync(v2);
old.exec(`create table meta(key text primary key, value text not null);
  create table systems(id text primary key, pos integer not null, name text not null);
  create table nodes(system_id text not null, id text not null, pos integer not null, parent_id text not null, type text not null, name text not null, note text, primary key(system_id, id));
  create table baselines(system_id text not null, rev integer not null, pos integer not null, date text not null, note text, primary key(system_id, rev));
  create table baseline_nodes(system_id text not null, rev integer not null, pos integer not null, id text not null, parent_id text not null, type text not null, name text not null, note text, primary key(system_id, rev, pos));
  insert into meta values('schema','2'), ('panes','[{"sys":"s1","view":"tree","collapsed":{},"sel":null}]'), ('tab','"wbs"'), ('fp','0');
  insert into systems values('s1',0,'Sys');
  insert into nodes values('s1','w1',0,'','w','Root',null), ('s1','d1',1,'w1','d','Deliv','hi');
  insert into baselines values('s1',1,0,'2026-01-01T00:00:00.000Z',null);
  insert into baseline_nodes values('s1',1,0,'w1','','w','Root',null);`);
old.close();
db = store.open(v2);
const got2 = store.load(db);
assert.deepEqual(got2.systems[0].nodes, [{ id: 'w1', p: '', t: 'w', name: 'Root' }, { id: 'd1', p: 'w1', t: 'd', name: 'Deliv', note: 'hi' }], 'schema-2 nodes kept, in order');
assert.equal(got2.systems[0].baselines[0].nodes.length, 1, 'schema-2 baseline kept');
assert.equal(got2.panes[0].sys, 's1', 'panes kept');
db.close();
assert.equal(store.load(store.open(v2)).systems[0].nodes.length, 2, 'opening a migrated db again changes nothing');

// schema 4 -> 5: adds the props column; rows keep their fields
const v4 = path.join(dir, 'v4.db');
old = new DatabaseSync(v4);
old.exec(`create table meta(key text primary key, value text not null);
  create table systems(id text primary key, pos integer not null, name text not null);
  create table nodes(system_id text not null, id text not null, pos integer not null, parent_id text not null, type text not null, name text not null, note text, ms text, primary key(system_id, id));
  create table baselines(system_id text not null, rev integer not null, pos integer not null, date text not null, note text, primary key(system_id, rev));
  create table baseline_nodes(system_id text not null, rev integer not null, pos integer not null, id text not null, parent_id text not null, type text not null, name text not null, note text, ms text, primary key(system_id, rev, pos));
  insert into meta values('schema','4'), ('milestones','[{"id":"m1","name":"M1"}]'), ('panes','[]'), ('tab','"wbs"'), ('fp','0');
  insert into systems values('s1',0,'Sys');
  insert into nodes values('s1','w1',0,'','w','Root',null,null), ('s1','d1',1,'w1','d','Deliv',null,'["m1"]');`);
old.close();
db = store.open(v4);
const got4 = store.load(db);
assert.deepEqual(got4.systems[0].nodes, [{ id: 'w1', p: '', t: 'w', name: 'Root' }, { id: 'd1', p: 'w1', t: 'd', name: 'Deliv', ms: 'm1' }], 'schema-4 rows kept (a stored list reads as its first milestone)');
assert.equal(db.prepare("select value from meta where key='schema'").get().value, '5', 'schema is now 5');
db.close();

// schema 3: one WBS list per milestone; the current one becomes the WBS
const v3 = path.join(dir, 'v3.db');
old = new DatabaseSync(v3);
old.exec(`create table meta(key text primary key, value text not null);
  create table systems(id text primary key, pos integer not null, name text not null);
  create table nodes(system_id text not null, ms_id text not null, id text not null, pos integer not null, parent_id text not null, type text not null, name text not null, note text, primary key(system_id, ms_id, id));
  create table baselines(system_id text not null, ms_id text not null, rev integer not null, pos integer not null, date text not null, note text, primary key(system_id, ms_id, rev));
  create table baseline_nodes(system_id text not null, ms_id text not null, rev integer not null, pos integer not null, id text not null, parent_id text not null, type text not null, name text not null, note text, primary key(system_id, ms_id, rev, pos));
  insert into meta values('schema','3'), ('milestones','[{"id":"m1","name":"Milestone 1"}]'), ('cur','"m1"'), ('panes','[]'), ('tab','"wbs"'), ('fp','0');
  insert into systems values('s1',0,'Sys');
  insert into nodes values('s1','m1','w1',0,'','w','Root',null);`);
old.close();
const v3b = path.join(dir, 'v3b.db');
fs.copyFileSync(v3, v3b); // copy before the first open migrates it
db = store.open(v3);
const got3 = store.load(db);
assert.deepEqual(got3.systems[0].nodes, [{ id: 'w1', p: '', t: 'w', name: 'Root' }], 'schema-3 current list becomes the WBS');
assert.equal(got3.cur, undefined, 'the milestone pointer is gone');
assert.deepEqual(got3.milestones, [{ id: 'm1', name: 'Milestone 1' }], 'milestones kept');
db.close();

old = new DatabaseSync(v3b);
old.exec(`insert into nodes values('s1','m2','w9',0,'','w','Other milestone',null);`);
old.close();
assert.throws(() => store.open(v3b), /Migration refused/, 'other milestones with rows block the migration');
{
  const after = new DatabaseSync(v3b);
  assert.equal(after.prepare("select value from meta where key='schema'").get().value, '3', 'refused migration leaves schema 3');
  assert.equal(after.prepare('select count(*) c from nodes').get().c, 2, 'refused migration keeps every row');
  after.close();
}

const bad = path.join(dir, 'bad.db');
old = new DatabaseSync(bad);
old.exec('create table state(id integer primary key, json text)');
old.prepare('insert into state values(1,?)').run(JSON.stringify({ systems: [{ id: 's', name: 'S', nodes: [N('o', 'missing', 'w')], baselines: [] }] }));
old.close();
assert.throws(() => store.open(bad), /Migration refused/, 'invalid blob is refused, not migrated');
// milestone description and goal are kept with the milestone
{
  const mdb = store.open(path.join(dir, "milestones.db"));
  const mstate = { milestones: [{ id: "q1", name: "Design freeze", description: "Design locked", goal: "No open design changes" }, { id: "q2", name: "Test" }], systems: [], panes: [], tab: "ms", fp: 0 };
  store.save(mdb, mstate);
  assert.deepEqual(store.load(mdb).milestones, mstate.milestones, "description and goal round trip");
  mdb.close();
}

// store: a save replaces everything; nothing from an earlier save is left behind
{
  const f = store.open(path.join(dir, 'replace.db'));
  store.save(f, state());
  const only = { milestones: [], systems: [{ id: 's9', name: 'Only', nodes: [{ id: 'w9', p: '', t: 'w', name: 'Lone' }], baselines: [] }], panes: [], tab: 'wbs', fp: 0 };
  store.save(f, only);
  assert.deepEqual(store.load(f), only, 'second save leaves only the second state');
  f.close();
}
// store: every schema-5 deliverable field round-trips; a cleared field is removed, not kept as an empty value
{
  const f = store.open(path.join(dir, 'fields.db'));
  const full = { id: 'd1', p: '', t: 'd', name: 'Full', note: 'n', ms: 'm1', manager: 'M', preparer: 'P', reviewer: 'R', approver: 'A', evmStart: '2027-01-02', evmFinish: '2027-02-02', plannedStart: '2027-01-05', plannedFinish: '2027-03-01', status: 'On hold' };
  const st = { milestones: MS, systems: [{ id: 's1', name: 'Sys', nodes: [full], baselines: [{ rev: 1, date: 'x', note: '', nodes: [full] }] }], panes: [], tab: 'del', fp: 0 };
  store.save(f, st);
  assert.deepEqual(store.load(f), st, 'all deliverable fields and a baseline copy come back');
  assert.equal(JSON.parse(f.prepare("select props from nodes where id='d1'").get().props).status, 'On hold', 'extra fields go to props');
  const { status, ...noStatus } = full;
  store.save(f, { ...st, systems: [{ ...st.systems[0], nodes: [noStatus] }] });
  assert.equal(store.load(f).systems[0].nodes[0].status, undefined, 'a removed field is gone');
  f.close();
}
// store: opening a current-schema db takes no backup; an unknown schema is refused and left alone
{
  const f = path.join(dir, 'current.db');
  const c = store.open(f); store.save(c, state()); c.close();
  const bdir = path.join(dir, 'backups'), count = () => (fs.existsSync(bdir) ? fs.readdirSync(bdir).length : 0);
  const before = count();
  store.open(f).close();
  assert.equal(count(), before, 'no backup on a plain open');
  const future = path.join(dir, 'future.db'), o = new DatabaseSync(future);
  o.exec("create table meta(key text primary key, value text not null); insert into meta values('schema','9')"); o.close();
  assert.throws(() => store.open(future), /Unknown database schema 9/);
  const o2 = new DatabaseSync(future);
  assert.equal(o2.prepare("select value from meta where key='schema'").get().value, '9', 'unknown schema is not changed');
  o2.close();
}
// store: schema 1 keeps the old blob table as legacy_state
{
  const o = new DatabaseSync(path.join(dir, 'legacy.db'));
  assert(o.prepare("select 1 from sqlite_master where name='legacy_state'").get(), 'legacy blob kept');
  assert.equal(o.prepare("select 1 from sqlite_master where name='state'").get(), undefined, 'old state table renamed');
  o.close();
}
fs.rmSync(dir, { recursive: true, force: true });
console.log('all tests passed');
