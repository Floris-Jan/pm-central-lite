// Storage for PM-Central Lite (node only: main.js, cli.js, test.js). The app works on one state object (see CLAUDE.md);
// this file maps it to SQLite tables and back. Schema 3: each system has one WBS + deliverables list and one baseline
// history per milestone (system.lists[milestoneId]). Older dbs migrate on open, backup first:
//   schema 1 = one JSON blob in table `state` (kept as `legacy_state`)
//   schema 2 = tables without milestones (kept as `v2_*`); everything goes to milestone m1
const { DatabaseSync } = require('node:sqlite');
const { validate } = require('./logic.js'), backup = require('./backup.js');
const SCHEMA = '3', TABLES = ['meta', 'systems', 'nodes', 'baselines', 'baseline_nodes'];

const DDL = `
create table if not exists meta(key text primary key, value text not null);
create table if not exists systems(id text primary key, pos integer not null, name text not null);
create table if not exists nodes(system_id text not null, ms_id text not null, id text not null, pos integer not null,
  parent_id text not null, type text not null, name text not null, note text, primary key(system_id, ms_id, id));
create table if not exists baselines(system_id text not null, ms_id text not null, rev integer not null, pos integer not null,
  date text not null, note text, primary key(system_id, ms_id, rev));
create table if not exists baseline_nodes(system_id text not null, ms_id text not null, rev integer not null, pos integer not null,
  id text not null, parent_id text not null, type text not null, name text not null, note text,
  primary key(system_id, ms_id, rev, pos));`;

const hasTable = (db, name) => !!db.prepare("select 1 from sqlite_master where type='table' and name=?").get(name);

function open(file) {
  const db = new DatabaseSync(file);
  db.exec('create table if not exists meta(key text primary key, value text not null)');
  const schema = db.prepare("select value from meta where key='schema'").get()?.value ?? null;
  if (schema === '2') { backup(file, 'migrate'); migrateV2(db); }
  else {
    db.exec(DDL);
    if (schema === null && hasTable(db, 'state')) migrateV1(db, file);
  }
  return db;
}

// Schema 2 -> 3: old tables are renamed and kept; their rows go to milestone m1.
function migrateV2(db) {
  db.exec('begin');
  try {
    db.exec('alter table nodes rename to v2_nodes; alter table baselines rename to v2_baselines; alter table baseline_nodes rename to v2_baseline_nodes;');
    db.exec(DDL);
    db.exec(`insert into nodes select system_id, 'm1', id, pos, parent_id, type, name, note from v2_nodes;
      insert into baselines select system_id, 'm1', rev, pos, date, note from v2_baselines;
      insert into baseline_nodes select system_id, 'm1', rev, pos, id, parent_id, type, name, note from v2_baseline_nodes;`);
    const put = db.prepare('insert or replace into meta values(?,?)');
    put.run('milestones', JSON.stringify([{ id: 'm1', name: 'Milestone 1' }]));
    put.run('cur', JSON.stringify('m1'));
    put.run('schema', SCHEMA);
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

// Schema 1 -> 3: the blob's systems become milestone m1.
function migrateV1(db, file) {
  const row = db.prepare('select json from state where id=1').get();
  backup(file, 'migrate');
  if (row) {
    const old = JSON.parse(row.json);
    const S = { ...old, milestones: [{ id: 'm1', name: 'Milestone 1' }], cur: 'm1',
      systems: old.systems.map(({ nodes, baselines, ...s }) => ({ ...s, lists: { m1: { nodes, baselines } } })) };
    const bad = validate(S);
    if (bad.length) throw new Error('Migration refused, database unchanged:\n' + bad.join('\n'));
    save(db, S);
  }
  db.exec('alter table state rename to legacy_state');
}

// Returns the state object, or null if nothing has been saved yet.
function load(db) {
  if (!db.prepare("select 1 from meta where key='schema'").get()) return null;
  const S = {};
  for (const r of db.prepare("select key, value from meta where key<>'schema'").all()) S[r.key] = JSON.parse(r.value);
  const optNote = (o, r) => (r.note === null ? o : { ...o, note: r.note });
  const nodeOf = r => optNote({ id: r.id, p: r.parent_id, t: r.type, name: r.name }, r);
  const nodesQ = db.prepare('select id, parent_id, type, name, note from nodes where system_id=? and ms_id=? order by pos');
  const basesQ = db.prepare('select rev, date, note from baselines where system_id=? and ms_id=? order by pos');
  const bnodesQ = db.prepare('select id, parent_id, type, name, note from baseline_nodes where system_id=? and ms_id=? and rev=? order by pos');
  S.systems = db.prepare('select id, name from systems order by pos').all().map(s => {
    const lists = {};
    for (const m of S.milestones) lists[m.id] = {
      nodes: nodesQ.all(s.id, m.id).map(nodeOf),
      baselines: basesQ.all(s.id, m.id).map(b => optNote({ rev: b.rev, date: b.date, nodes: bnodesQ.all(s.id, m.id, b.rev).map(nodeOf) }, b)),
    };
    return { id: s.id, name: s.name, lists };
  });
  return S;
}

// Replaces all stored data with S in one transaction. Array order is kept as position.
function save(db, S) {
  db.exec('begin');
  try {
    for (const t of TABLES) db.exec(`delete from ${t}`);
    const insMeta = db.prepare('insert into meta values(?,?)');
    insMeta.run('schema', SCHEMA);
    for (const [k, v] of Object.entries(S)) if (k !== 'systems') insMeta.run(k, JSON.stringify(v));
    const insSys = db.prepare('insert into systems values(?,?,?)');
    const insNode = db.prepare('insert into nodes values(?,?,?,?,?,?,?,?)');
    const insBase = db.prepare('insert into baselines values(?,?,?,?,?,?)');
    const insBN = db.prepare('insert into baseline_nodes values(?,?,?,?,?,?,?,?,?)');
    S.systems.forEach((s, si) => {
      insSys.run(s.id, si, s.name);
      for (const [mid, L] of Object.entries(s.lists)) {
        L.nodes.forEach((n, i) => insNode.run(s.id, mid, n.id, i, n.p, n.t, n.name, n.note ?? null));
        L.baselines.forEach((b, bi) => {
          insBase.run(s.id, mid, b.rev, bi, b.date, b.note ?? null);
          b.nodes.forEach((n, i) => insBN.run(s.id, mid, b.rev, i, n.id, n.p, n.t, n.name, n.note ?? null));
        });
      }
    });
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

module.exports = { open, load, save };
