// Storage for PM-Central Lite (node only: main.js, cli.js, test.js). The app works on one state object (see CLAUDE.md);
// this file maps it to SQLite tables and back. Schema 5: one WBS + deliverables list per system. Deliverables carry
// one milestone per deliverable (node.ms = milestone id); milestones are in meta. Any other node field (owner, dates, status...)
// is kept as JSON in the `props` column, so new fields need no schema change. Older dbs migrate on open, backup first:
//   schema 1 = one JSON blob in table `state` (kept as `legacy_state`)
//   schema 2 = tables without milestones (kept as `v2_*`)
//   schema 3 = one WBS list per milestone (kept as `v3_*`); the current milestone's list becomes the WBS,
//              refused if other milestones hold WBS rows or baselines
//   schema 4 = no props column; migration adds it
//   schema 5 = no change log; migration adds table `changes` and fills it (see migrateV5)
// Change log (schema 6): one row per change. rev 0 = the pending changes of a system (since its last baseline);
// rev n = the changes that baseline n approved. Each entry: at, item (node id), code, name, kind, field, old, new.
const { DatabaseSync } = require('node:sqlite'), { createHash } = require('node:crypto'), path = require('path'), os = require('os');
const { validate, changesOf, pendingOf, stampChanged } = require('./logic.js'), backup = require('./backup.js');
// The data folder for a db name: 'pm-central-lite' (live) or 'pm-central-lite-dev' (dev). Used by cli.js and mcp-tools.js. main.js uses Electron's appData.
const dataFolder = name => path.join({ darwin: path.join(os.homedir(), 'Library/Application Support'), win32: process.env.APPDATA }[process.platform] || path.join(os.homedir(), '.config'), name);
const SCHEMA = '6', TABLES = ['meta', 'systems', 'nodes', 'baselines', 'baseline_nodes', 'changes'];

// schema 4 layout (no props column), used by the migrations
const DDL = `
create table if not exists meta(key text primary key, value text not null);
create table if not exists systems(id text primary key, pos integer not null, name text not null);
create table if not exists nodes(system_id text not null, id text not null, pos integer not null,
  parent_id text not null, type text not null, name text not null, note text, ms text, primary key(system_id, id));
create table if not exists baselines(system_id text not null, rev integer not null, pos integer not null,
  date text not null, note text, primary key(system_id, rev));
create table if not exists baseline_nodes(system_id text not null, rev integer not null, pos integer not null,
  id text not null, parent_id text not null, type text not null, name text not null, note text, ms text,
  primary key(system_id, rev, pos));`;
// schema 5 layout (props column), used by the migrations
const DDL5 = DDL.replace('ms text, primary key(system_id, id));', 'ms text, props text, primary key(system_id, id));')
  .replace('ms text,\n  primary key(system_id, rev, pos));', 'ms text, props text,\n  primary key(system_id, rev, pos));');
const DDL_CHANGES = `create table if not exists changes(system_id text not null, rev integer not null, pos integer not null,
  at text not null, item text not null, code text, name text not null, kind text not null, field text, old_val text, new_val text,
  primary key(system_id, rev, pos));`;
// current layout
const DDL6 = DDL5 + DDL_CHANGES;
// schema 3 layout, used only by the migrations
const DDL3 = `
create table if not exists nodes(system_id text not null, ms_id text not null, id text not null, pos integer not null,
  parent_id text not null, type text not null, name text not null, note text, primary key(system_id, ms_id, id));
create table if not exists baselines(system_id text not null, ms_id text not null, rev integer not null, pos integer not null,
  date text not null, note text, primary key(system_id, ms_id, rev));
create table if not exists baseline_nodes(system_id text not null, ms_id text not null, rev integer not null, pos integer not null,
  id text not null, parent_id text not null, type text not null, name text not null, note text,
  primary key(system_id, ms_id, rev, pos));`;

const hasTable = (db, name) => !!db.prepare("select 1 from sqlite_master where type='table' and name=?").get(name);
// A deliverable has one milestone (node.ms = id). Rows saved before that stored a list: the first entry is kept.
const msOf = r => { if (r.ms === null) return {}; const v = JSON.parse(r.ms), id = Array.isArray(v) ? v[0] : v; return id ? { ms: id } : {}; };

// opts.allowMigrate: false refuses to migrate an older database (cli.js and the packaged app use this on live data; #20, #36).
// Nothing is written before the schema is known, and a backup is taken only when a migration is about to run (#32).
const MIGRATABLE = ['2', '3', '4', '5'];
function open(file, opts = {}) {
  const db = new DatabaseSync(file);
  try {
    const hasMeta = hasTable(db, 'meta');
    let schema = hasMeta ? db.prepare("select value from meta where key='schema'").get()?.value ?? null : null;
    if (schema === SCHEMA) return db;
    if (schema === null && !hasTable(db, 'state')) { db.exec(DDL6); return db; } // new database
    if (schema === null) { // schema 1: the old blob. It is checked first, so a refused blob changes nothing and takes no backup (#56)
      refuseIf(opts, 'the old blob');
      const row = db.prepare('select json from state where id=1').get();
      const S = row ? JSON.parse(row.json) : null;
      if (S) { const bad = validate({ milestones: [], ...S }); if (bad.length) throw new Error('Migration refused, database unchanged:\n' + bad.join('\n')); }
      backup(file, 'migrate');
      migrateV1(db, S);
      return db;
    }
    if (!MIGRATABLE.includes(schema)) throw new Error(`Unknown database schema ${schema}`);
    refuseIf(opts, schema);
    backup(file, 'migrate');
    if (schema === '2') { migrateV2(db); schema = '3'; }
    if (schema === '3') { migrateV3(db); schema = '4'; }
    if (schema === '4') { migrateV4(db); schema = '5'; }
    migrateV5(db);
    return db;
  } catch (e) { db.close(); throw e; }
}
function refuseIf(opts, schema) {
  if (opts.allowMigrate === false) throw new Error(`This database is schema ${schema}; the code expects ${SCHEMA}. Migrations run from the live folder: PMCL_ALLOW_MIGRATE=1 node cli.js get`);
}

// Schema 5 -> 6: adds the change log. Each baseline gets the changes it approved (against the baseline before it;
// the first baseline has none), and the pending log is worked out from the current data.
function migrateV5(db) {
  db.exec('begin');
  try {
    db.exec(DDL_CHANGES + "update meta set value='6' where key='schema';");
    const S = load(db), now = new Date().toISOString();
    for (const s of S.systems) {
      s.baselines.forEach((b, i) => { b.changes = i ? changesOf(s.baselines[i - 1].nodes, b.nodes, [], b.date) : []; });
      s.changes = pendingOf(s, now);
    }
    writeChanged(db, S); // only the change rows differ from what is stored
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

// Schema 4 -> 5: adds the props column for extra deliverable fields. Existing rows get no props.
function migrateV4(db) {
  db.exec('begin');
  try {
    db.exec("alter table nodes add column props text; alter table baseline_nodes add column props text; update meta set value='5' where key='schema';");
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

// Schema 2 -> 3: old tables are renamed and kept; their rows go to milestone m1.
function migrateV2(db) {
  db.exec('begin');
  try {
    db.exec('alter table nodes rename to v2_nodes; alter table baselines rename to v2_baselines; alter table baseline_nodes rename to v2_baseline_nodes;');
    db.exec(DDL3);
    db.exec(`insert into nodes select system_id, 'm1', id, pos, parent_id, type, name, note from v2_nodes;
      insert into baselines select system_id, 'm1', rev, pos, date, note from v2_baselines;
      insert into baseline_nodes select system_id, 'm1', rev, pos, id, parent_id, type, name, note from v2_baseline_nodes;`);
    const put = db.prepare('insert or replace into meta values(?,?)');
    put.run('milestones', JSON.stringify([{ id: 'm1', name: 'Milestone 1' }]));
    put.run('cur', JSON.stringify('m1'));
    put.run('schema', '3');
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

// Schema 3 -> 4: the current milestone's WBS and baselines become the system's. Other milestones' rows block it.
function migrateV3(db) {
  const cur = JSON.parse(db.prepare("select value from meta where key='cur'").get()?.value ?? '"m1"');
  db.exec('begin');
  try {
    db.exec('alter table nodes rename to v3_nodes; alter table baselines rename to v3_baselines; alter table baseline_nodes rename to v3_baseline_nodes;');
    const others = db.prepare('select (select count(*) from v3_nodes where ms_id<>?) + (select count(*) from v3_baselines where ms_id<>?) c').get(cur, cur).c;
    if (others) throw new Error('Migration refused, database unchanged: other milestones hold WBS rows or baselines.');
    db.exec(DDL);
    db.prepare(`insert into nodes(system_id, id, pos, parent_id, type, name, note) select system_id, id, pos, parent_id, type, name, note from v3_nodes where ms_id=?`).run(cur);
    db.prepare(`insert into baselines(system_id, rev, pos, date, note) select system_id, rev, pos, date, note from v3_baselines where ms_id=?`).run(cur);
    db.prepare(`insert into baseline_nodes(system_id, rev, pos, id, parent_id, type, name, note) select system_id, rev, pos, id, parent_id, type, name, note from v3_baseline_nodes where ms_id=?`).run(cur);
    db.exec("delete from meta where key='cur'; update meta set value='4' where key='schema';");
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

// Schema 1 -> 6: the blob's systems are kept as they are (no milestones yet). open() has checked the blob already.
function migrateV1(db, S) {
  db.exec('begin');
  try {
    db.exec(DDL6);
    if (S) writeChanged(db, { milestones: [], ...S });
    db.exec('alter table state rename to legacy_state');
    db.exec('commit');
  } catch (e) { db.exec('rollback'); throw e; }
}

// Returns the state object, or null if nothing has been saved yet.
function load(db) {
  if (!db.prepare("select 1 from meta where key='schema'").get()) return null;
  const S = {};
  for (const r of db.prepare("select key, value from meta where key<>'schema'").all()) S[r.key] = JSON.parse(r.value);
  const optNote = (o, r) => (r.note === null ? o : { ...o, note: r.note });
  const nodeOf = r => optNote({ id: r.id, p: r.parent_id, t: r.type, name: r.name, ...msOf(r), ...(r.props === null ? {} : JSON.parse(r.props)) }, r);
  const nodesQ = db.prepare('select id, parent_id, type, name, note, ms, props from nodes where system_id=? order by pos');
  const bnodesQ = db.prepare('select id, parent_id, type, name, note, ms, props from baseline_nodes where system_id=? and rev=? order by pos');
  const basesQ = db.prepare('select rev, date, note from baselines where system_id=? order by pos');
  const chgQ = db.prepare('select at, item, code, name, kind, field, old_val, new_val from changes where system_id=? and rev=? order by pos');
  const chgOf = (sid, rev) => chgQ.all(sid, rev).map(r => ({ at: r.at, item: r.item, code: r.code, name: r.name, kind: r.kind, field: r.field, old: r.old_val, new: r.new_val }));
  S.systems = db.prepare('select id, name from systems order by pos').all().map(s => ({
    id: s.id, name: s.name,
    nodes: nodesQ.all(s.id).map(nodeOf),
    changes: chgOf(s.id, 0),
    baselines: basesQ.all(s.id).map(b => optNote({ rev: b.rev, date: b.date, nodes: bnodesQ.all(s.id, b.rev).map(nodeOf), changes: chgOf(s.id, b.rev) }, b)),
  }));
  return S;
}

// Replaces all stored data with S (tests and helpers). Same write as saveIf, with no check.
function save(db, S) {
  saveIf(db, () => true, () => S);
}

// Column names and primary-key width of each table. The primary key is always the first columns of a row.
const COLS = {
  meta: ['key', 'value'], systems: ['id', 'pos', 'name'],
  nodes: ['system_id', 'id', 'pos', 'parent_id', 'type', 'name', 'note', 'ms', 'props'],
  baselines: ['system_id', 'rev', 'pos', 'date', 'note'],
  baseline_nodes: ['system_id', 'rev', 'pos', 'id', 'parent_id', 'type', 'name', 'note', 'ms', 'props'],
  changes: ['system_id', 'rev', 'pos', 'at', 'item', 'code', 'name', 'kind', 'field', 'old_val', 'new_val'],
};
const PK = { meta: 1, systems: 1, nodes: 2, baselines: 2, baseline_nodes: 3, changes: 3 };

// The rows a state is stored as: table -> Map(primary key text -> row values, in COLS order). Both writes use this.
// Change rows: rev 0 = the pending changes of a system; a baseline's approved changes are under its rev.
function rowsOf(S) {
  const R = Object.fromEntries(TABLES.map(t => [t, new Map()]));
  const put = (t, row) => R[t].set(JSON.stringify(row.slice(0, PK[t])), row);
  put('meta', ['schema', SCHEMA]);
  for (const [k, v] of Object.entries(S)) if (k !== 'systems') put('meta', [k, JSON.stringify(v)]);
  const tags = n => (n.ms ? JSON.stringify(n.ms) : null);
  const BASE = new Set(['id', 'p', 't', 'name', 'note', 'ms']);
  const props = n => { const o = Object.fromEntries(Object.entries(n).filter(([k]) => !BASE.has(k))); return Object.keys(o).length ? JSON.stringify(o) : null; };
  const changeRows = (sid, rev, list = []) => list.forEach((c, i) => put('changes', [sid, rev, i, c.at, c.item, c.code ?? null, c.name, c.kind, c.field ?? null, c.old ?? null, c.new ?? null]));
  S.systems.forEach((s, si) => {
    put('systems', [s.id, si, s.name]);
    s.nodes.forEach((n, i) => put('nodes', [s.id, n.id, i, n.p, n.t, n.name, n.note ?? null, tags(n), props(n)]));
    s.baselines.forEach((b, bi) => {
      put('baselines', [s.id, b.rev, bi, b.date, b.note ?? null]);
      b.nodes.forEach((n, i) => put('baseline_nodes', [s.id, b.rev, i, n.id, n.p, n.t, n.name, n.note ?? null, tags(n), props(n)]));
      changeRows(s.id, b.rev, b.changes);
    });
    changeRows(s.id, 0, s.changes);
  });
  return R;
}

// Changed-rows write (saveIf, save, the migrations): compares the stored rows with the new state and writes only the difference,
// in the caller's transaction. Unchanged rows are not touched, and a state equal to the stored one writes nothing.
function writeChanged(db, S) {
  const next = rowsOf(S);
  for (const t of TABLES) {
    const cols = COLS[t].join(',');
    const old = new Map(db.prepare(`select ${cols} from ${t}`).all().map(r => { const row = COLS[t].map(c => r[c]); return [JSON.stringify(row.slice(0, PK[t])), row]; }));
    const keyCols = COLS[t].slice(0, PK[t]);
    for (const [k, row] of old) if (!next[t].has(k)) db.prepare(`delete from ${t} where ${keyCols.map(c => `${c}=?`).join(' and ')}`).run(...row.slice(0, PK[t]));
    const ups = db.prepare(`insert or replace into ${t}(${cols}) values(${COLS[t].map(() => '?').join(',')})`);
    for (const [k, row] of next[t]) if (JSON.stringify(old.get(k)) !== JSON.stringify(row)) ups.run(...row);
  }
}

// Fingerprint of a state (the same canonical form load() gives; null for an empty database, which has one too (#37)).
// cli.js get records it as _base; set checks it.
const fingerprint = S => createHash('sha256').update(JSON.stringify(S ?? null)).digest('hex');
const revision = db => fingerprint(load(db));

// Checks and writes in one immediate transaction (#38, #55): isCurrent(stored) is evaluated while no other writer can
// commit. If it is true, build(stored) returns the state to write (it may also do side work, such as a backup, and it
// sees the same stored state the check saw). Returns false, writing nothing, when the check fails.
function saveIf(db, isCurrent, build) {
  db.exec('begin immediate');
  try {
    const stored = load(db);
    if (!isCurrent(stored)) { db.exec('rollback'); return false; }
    writeChanged(db, build(stored));
    db.exec('commit');
    return true;
  } catch (e) { db.exec('rollback'); throw e; }
}

// The write guard for cli.js set and the MCP (#38, #55), in one immediate transaction. If the stored data still has fingerprint
// `base`, mutate(S, now) changes the stored state S and returns the state to write. It is validated (GuardError with the
// problems, nothing written), stamped (Last updated, pending change log), backed up to `file`, and written. Returns false when `base` is stale.
// ponytail: one immediate transaction serialises writers; fine for one user, the lock is held only for the write.
class GuardError extends Error { constructor(problems) { super(problems.join('\n')); this.name = 'GuardError'; this.problems = problems; } }
function commitGuarded(db, file, base, mutate, label) {
  return saveIf(db, cur => fingerprint(cur) === base, stored => {
    const now = new Date().toISOString(), prev = structuredClone(stored?.systems ?? []);
    const next = mutate(stored, now);
    const problems = validate(next);
    if (problems.length) throw new GuardError(problems);
    stampChanged(prev, next.systems, now);                            // Last updated on deliverables that changed
    next.systems.forEach(s => { s.changes = pendingOf(s, now); });     // the pending log is worked out from the data, as the app does
    backup(file, label);
    return next;
  });
}

// The stored form of the state (JSON text), or null when nothing is saved yet. The page compares its base with this text.
const storedText = db => { const S = load(db); return S ? JSON.stringify(S) : null; };
// The app's save (main.js 'save'): writes the page's state only if its base is still the stored text (#55). Returns the stored text
// after the call, and whether it was written; on false the page takes that text and resyncs.
function saveFromPage(db, json, base) {
  const S = JSON.parse(json);
  if (!Array.isArray(S.systems)) throw new Error('bad state');
  const ok = saveIf(db, cur => (cur ? JSON.stringify(cur) : null) === base, () => S);
  return { ok, json: storedText(db) };
}

module.exports = { open, load, save, saveIf, commitGuarded, GuardError, saveFromPage, storedText, revision, fingerprint, dataFolder };
