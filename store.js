// Storage for PM-Central Lite (node only: main.js, cli.js, test.js). The app works on one state object (see CLAUDE.md);
// this file maps it to normalized SQLite tables and back. Schema 2. Schema 1 was one JSON blob in table `state`:
// open() migrates it (backup first, validated, old table kept as `legacy_state`).
const { DatabaseSync } = require('node:sqlite');
const { validate } = require('./logic.js'), backup = require('./backup.js');
const SCHEMA = '2', TABLES = ['meta', 'systems', 'nodes', 'baselines', 'baseline_nodes'];

const DDL = `
create table if not exists meta(key text primary key, value text not null);
create table if not exists systems(id text primary key, pos integer not null, name text not null);
create table if not exists nodes(system_id text not null, id text not null, pos integer not null,
  parent_id text not null, type text not null, name text not null, note text, primary key(system_id, id));
create table if not exists baselines(system_id text not null, rev integer not null, pos integer not null,
  date text not null, note text, primary key(system_id, rev));
create table if not exists baseline_nodes(system_id text not null, rev integer not null, pos integer not null,
  id text not null, parent_id text not null, type text not null, name text not null, note text,
  primary key(system_id, rev, pos));`;

const hasTable = (db, name) => !!db.prepare("select 1 from sqlite_master where type='table' and name=?").get(name);

function open(file) {
  const db = new DatabaseSync(file);
  db.exec(DDL);
  const isNew = !db.prepare("select 1 from meta where key='schema'").get();
  if (isNew && hasTable(db, 'state')) migrate(db, file);
  return db;
}

function migrate(db, file) {
  const row = db.prepare('select json from state where id=1').get();
  backup(file, 'migrate');
  if (row) {
    const S = JSON.parse(row.json), bad = validate(S);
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
  const nodesQ = db.prepare('select id, parent_id, type, name, note from nodes where system_id=? order by pos');
  const bnodesQ = db.prepare('select id, parent_id, type, name, note from baseline_nodes where system_id=? and rev=? order by pos');
  const basesQ = db.prepare('select rev, date, note from baselines where system_id=? order by pos');
  S.systems = db.prepare('select id, name from systems order by pos').all().map(s => ({
    id: s.id, name: s.name,
    nodes: nodesQ.all(s.id).map(nodeOf),
    baselines: basesQ.all(s.id).map(b => optNote({ rev: b.rev, date: b.date, nodes: bnodesQ.all(s.id, b.rev).map(nodeOf) }, b)),
  }));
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
    const insNode = db.prepare('insert into nodes values(?,?,?,?,?,?,?)');
    const insBase = db.prepare('insert into baselines values(?,?,?,?,?)');
    const insBN = db.prepare('insert into baseline_nodes values(?,?,?,?,?,?,?,?)');
    S.systems.forEach((s, si) => {
      insSys.run(s.id, si, s.name);
      s.nodes.forEach((n, i) => insNode.run(s.id, n.id, i, n.p, n.t, n.name, n.note ?? null));
      s.baselines.forEach((b, bi) => {
        insBase.run(s.id, b.rev, bi, b.date, b.note ?? null);
        b.nodes.forEach((n, i) => insBN.run(s.id, b.rev, i, n.id, n.p, n.t, n.name, n.note ?? null));
      });
    });
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

module.exports = { open, load, save };
