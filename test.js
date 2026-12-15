// Run: node test.js
const assert = require('assert'), { info, ok, diff, validate, toCsv, stampChanged } = require('./logic.js');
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
// Last updated: stampChanged (shared by the page and cli.js set)
{
  const prev = [{ id: "s", name: "S", nodes: [{ id: "d1", p: "", t: "d", name: "A", updated: "old" }, { id: "d2", p: "", t: "d", name: "B" }, { id: "w", p: "", t: "w", name: "W" }] }];
  const next = [{ id: "s", name: "S", nodes: [{ id: "d1", p: "", t: "d", name: "Renamed", updated: "old" }, { name: "B", t: "d", p: "", id: "d2" }, { id: "d3", p: "", t: "d", name: "New" }, { id: "w", p: "", t: "w", name: "W2" }] }];
  assert.equal(stampChanged(prev, next, "NOW"), 2, "changed and new deliverables are stamped");
  assert.equal(next[0].nodes[0].updated, "NOW", "renamed deliverable stamped");
  assert.equal(next[0].nodes[1].updated, undefined, "same content with keys reordered is not a change");
  assert.equal(next[0].nodes[2].updated, "NOW", "new deliverable stamped");
  assert.equal(next[0].nodes[3].updated, undefined, "WBS elements are not stamped");
}
// cli.js set stamps the deliverable it changed
{
  const sdir = fs.mkdtempSync(path.join(os.tmpdir(), "pmcl-stamp-"));
  const sdb = store.open(path.join(sdir, "pmcl.db")); store.save(sdb, state()); sdb.close();
  const scli = (args, input) => require("child_process").spawnSync("node", [path.join(__dirname, "cli.js"), ...args], { env: { ...process.env, PMCL_DATA: sdir }, input, encoding: "utf8" });
  const got = JSON.parse(scli(["get"]).stdout);
  const d1 = got.systems[0].nodes.find(n => n.id === "d1"); d1.name = "Changed by Claude";
  const res = scli(["set"], JSON.stringify(got)); assert.equal(res.status, 0, res.stderr);
  const after = store.load(store.open(path.join(sdir, "pmcl.db"))).systems[0].nodes;
  assert(after.find(n => n.id === "d1").updated, "the changed deliverable has a last updated time");
  assert.equal(after.find(n => n.id === "w1").updated, undefined, "WBS elements are not stamped");
  fs.rmSync(sdir, { recursive: true, force: true });
}
fs.rmSync(dir, { recursive: true, force: true });
// CSV export
assert.equal(toCsv([['a', 'b,c', 'say "hi"'], ['line\nbreak', null, 3]]), '\uFEFFa,"b,c","say ""hi"""\r\n"line\nbreak",,3\r\n', 'CSV quoting, nulls and BOM');
console.log('all tests passed');
