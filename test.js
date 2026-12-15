// Run: node test.js
const assert = require('assert'), { info, ok, diff, validate } = require('./logic.js');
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

// state shape: systems[].lists[milestoneId] = {nodes, baselines}
const sys = (name, nodes, ms = ['m1']) => ({ id: name, name, lists: Object.fromEntries(ms.map(m => [m, { nodes, baselines: [] }])) });
const MS = [{ id: 'm1', name: 'M1' }, { id: 'm2', name: 'M2' }];
assert.deepEqual(validate({ milestones: MS, systems: [sys('S', nodes.concat(withD.slice(6)))] }), []);
assert(validate({ milestones: MS, systems: [sys('S', [N('o', 'missing', 'w')])] }).length, 'orphan flagged');
assert(validate({ milestones: MS, systems: [sys('S', [N('o', '', 'w'), N('o', '', 'w')])] }).length, 'duplicate id flagged');
assert(validate({ milestones: MS, systems: [sys('S', [], ['m1', 'm2'])] }).length === 0, 'two empty milestone lists are fine');
assert(validate({ milestones: MS, systems: [{ id: 's', name: 'S', lists: { m1: { nodes: [N('o', 'x', 'w')], baselines: [] }, m2: { nodes: [], baselines: [] } } }] })
  .every(m => m.includes('(m1)')), 'problems name the milestone when there are several');

// Storage (store.js)
const os = require('os'), fs = require('fs'), path = require('path'), { DatabaseSync } = require('node:sqlite'), store = require('./store.js');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcl-test-'));
const stateV3 = () => ({
  milestones: MS, cur: 'm2',
  systems: [
    { id: 's1', name: 'Sys', lists: {
      m1: { nodes: [{ id: 'w1', p: '', t: 'w', name: 'Root', note: 'hi' }, { id: 'd1', p: 'w1', t: 'd', name: 'Deliv' }],
        baselines: [{ rev: 1, date: '2026-01-01T00:00:00.000Z', nodes: [{ id: 'w1', p: '', t: 'w', name: 'Root' }] }] },
      m2: { nodes: [{ id: 'w1', p: '', t: 'w', name: 'Root' }, { id: 'd2', p: '', t: 'd', name: 'Other list' }], baselines: [] } } },
    { id: 's2', name: 'Empty', lists: { m1: { nodes: [], baselines: [] }, m2: { nodes: [], baselines: [] } } },
  ],
  panes: [{ edit: null, collapsed: { x: true }, view: 'tree', sys: 's1', sel: null }], tab: 'wbs', fp: 0,
});
let db = store.open(path.join(dir, 'new.db'));
assert.equal(store.load(db), null, 'nothing saved loads as null');
store.save(db, stateV3());
assert.deepEqual(store.load(db), stateV3(), 'save then load gives the same state, with two milestones');
db.close();

// schema 1: one JSON blob in table `state` (old shape: nodes and baselines on the system)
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
const got1 = store.load(db);
assert.deepEqual(got1.systems[0].lists.m1.nodes, v1().systems[0].nodes, 'schema-1 nodes move to milestone m1');
assert.equal(got1.cur, 'm1'); assert.deepEqual(got1.milestones, [{ id: 'm1', name: 'Milestone 1' }]);
db.close();
assert(fs.readdirSync(path.join(dir, 'backups')).length >= 1, 'migration backs up first');

// schema 2: plain tables without milestones; rows must move to m1, nothing lost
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
assert.deepEqual(got2.milestones, [{ id: 'm1', name: 'Milestone 1' }]);
assert.deepEqual(got2.systems[0].lists.m1.nodes, [{ id: 'w1', p: '', t: 'w', name: 'Root' }, { id: 'd1', p: 'w1', t: 'd', name: 'Deliv', note: 'hi' }], 'schema-2 nodes kept, in order');
assert.equal(got2.systems[0].lists.m1.baselines[0].nodes.length, 1, 'schema-2 baseline kept');
assert.equal(got2.panes[0].sys, 's1', 'panes kept');
db.close();
assert.equal(store.load(store.open(v2)).systems[0].lists.m1.nodes.length, 2, 'opening a migrated db again changes nothing');

const bad = path.join(dir, 'bad.db');
old = new DatabaseSync(bad);
old.exec('create table state(id integer primary key, json text)');
old.prepare('insert into state values(1,?)').run(JSON.stringify({ systems: [{ id: 's', name: 'S', nodes: [N('o', 'missing', 'w')], baselines: [] }] }));
old.close();
assert.throws(() => store.open(bad), /Migration refused/, 'invalid blob is refused, not migrated');
fs.rmSync(dir, { recursive: true, force: true });
console.log('all tests passed');
