// cli.js and backup.js, run as child processes against temp data folders (PMCL_DATA). Never touches live data.
// Run: node test-cli.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const { run, finish, ROOT } = require('./test-lib.js');
const store = require('./store.js'), backup = require('./backup.js');
const CLI = path.join(ROOT, 'cli.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pmcl-cli-'));
const cli = (args, dir, input = '') => spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, PMCL_DATA: dir }, input, encoding: 'utf8' });
const backups = dir => (fs.existsSync(path.join(dir, 'backups')) ? fs.readdirSync(path.join(dir, 'backups')) : []);
const S = () => ({
  milestones: [{ id: 'm1', name: 'Design freeze' }],
  systems: [{ id: 's1', name: 'Sys', nodes: [
    { id: 'w1', p: '', t: 'w', name: 'Root' },
    { id: 'd1', p: 'w1', t: 'd', name: 'Deliv', ms: 'm1', status: 'Complete' }], baselines: [] }],
  panes: [{ sys: 's1', view: 'tree', collapsed: {}, sel: null }], tab: 'wbs', fp: 0,
});

(async () => {
  await run('get on a new folder prints an empty state with a base, and creates the db', async () => {
    const dir = tmp();
    const r = cli(['get'], dir);
    assert.equal(r.status, 0, r.stderr);
    const got = JSON.parse(r.stdout);
    assert(got._base, 'a new database still has a base (#37)');
    assert(!got.systems, 'no systems yet');
    assert(fs.existsSync(path.join(dir, 'pmcl.db')));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('no argument prints usage', async () => {
    const dir = tmp();
    const r = cli([], dir);
    assert(r.stdout.includes('usage: node cli.js get|set'));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('set writes a valid state, backs up the old one first, and get returns it', async () => {
    const dir = tmp();
    store.save(store.open(path.join(dir, 'pmcl.db')), { milestones: [], systems: [], panes: [], tab: 'wbs', fp: 0 });
    const before = backups(dir).length;
    const base = JSON.parse(cli(['get'], dir).stdout)._base;
    const r = cli(['set'], dir, JSON.stringify({ ...S(), _base: base }));
    assert.equal(r.status, 0, r.stderr);
    assert.equal(backups(dir).length, before + 1, 'one backup per set');
    const g = JSON.parse(cli(['get'], dir).stdout);
    const d1 = { ...g.systems[0].nodes[1] };
    assert(d1.updated, 'set stamps a deliverable it changes (Last updated)');
    delete d1.updated;
    assert.deepEqual(d1, { id: 'd1', p: 'w1', t: 'd', name: 'Deliv', ms: 'm1', status: 'Complete' });
    assert.deepEqual(g.milestones, [{ id: 'm1', name: 'Design freeze' }]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('set rejects invalid data: nothing written, no backup taken', async () => {
    const dir = tmp();
    store.save(store.open(path.join(dir, 'pmcl.db')), S());
    const before = JSON.parse(cli(['get'], dir).stdout), n = backups(dir).length;
    const bad = S(); bad.systems[0].nodes.push({ id: 'o', p: 'missing', t: 'w', name: 'Orphan' });
    const r = cli(['set'], dir, JSON.stringify(bad));
    assert.equal(r.status, 1);
    assert(r.stderr.includes('Rejected, nothing written'));
    assert.deepEqual(JSON.parse(cli(['get'], dir).stdout), before, 'data unchanged');
    assert.equal(backups(dir).length, n, 'no backup for a rejected set');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('set rejects a state with no systems array', async () => {
    const dir = tmp();
    store.save(store.open(path.join(dir, 'pmcl.db')), S());
    const base = JSON.parse(cli(['get'], dir).stdout)._base;
    const r = cli(['set'], dir, JSON.stringify({ milestones: [], _base: base }));
    assert.equal(r.status, 1);
    assert(r.stderr.includes('state needs a systems array'));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('set with text that is not JSON exits with an error and changes nothing', async () => {
    const dir = tmp();
    store.save(store.open(path.join(dir, 'pmcl.db')), S());
    const before = JSON.parse(cli(['get'], dir).stdout);
    const r = cli(['set'], dir, '{not json');
    assert.notEqual(r.status, 0);
    assert.deepEqual(JSON.parse(cli(['get'], dir).stdout), before);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('get on an older (schema 2) db migrates it and keeps a backup of the old schema', async () => {
    const dir = tmp(), file = path.join(dir, 'pmcl.db');
    const o = new DatabaseSync(file);
    o.exec(`create table meta(key text primary key, value text not null);
      create table systems(id text primary key, pos integer not null, name text not null);
      create table nodes(system_id text not null, id text not null, pos integer not null, parent_id text not null, type text not null, name text not null, note text, primary key(system_id, id));
      create table baselines(system_id text not null, rev integer not null, pos integer not null, date text not null, note text, primary key(system_id, rev));
      create table baseline_nodes(system_id text not null, rev integer not null, pos integer not null, id text not null, parent_id text not null, type text not null, name text not null, note text, primary key(system_id, rev, pos));
      insert into meta values('schema','2'), ('panes','[]'), ('tab','"wbs"'), ('fp','0');
      insert into systems values('s1',0,'Sys');
      insert into nodes values('s1','w1',0,'','w','Root',null);`);
    o.close();
    const r = cli(['get'], dir);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).systems[0].nodes[0].name, 'Root', 'node kept through the migration');
    const bk = backups(dir);
    assert.equal(bk.length, 1, 'one backup taken before migrating');
    const old = new DatabaseSync(path.join(dir, 'backups', bk[0]));
    assert.equal(old.prepare("select value from meta where key='schema'").get().value, '2', 'the backup is the old schema');
    old.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  // backup.js
  await run('backup keeps the newest 30 files', async () => {
    const dir = tmp(), file = path.join(dir, 'pmcl.db');
    fs.writeFileSync(file, 'db');
    fs.mkdirSync(path.join(dir, 'backups'));
    for (let i = 0; i < 35; i++) fs.writeFileSync(path.join(dir, 'backups', `pmcl-2000-01-${String(i + 1).padStart(2, '0')}T00-00-00-000Z.db`), 'old');
    backup(file, 'set');
    const left = backups(dir).sort();
    assert.equal(left.length, 30);
    assert(!left.includes('pmcl-2000-01-06T00-00-00-000Z.db'), 'the oldest files go (36 files, 6 removed)');
    assert(left.includes('pmcl-2000-01-07T00-00-00-000Z.db'), 'the 30 newest stay');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('daily backup is taken once per day', async () => {
    const dir = tmp(), file = path.join(dir, 'pmcl.db');
    fs.writeFileSync(file, 'db');
    backup(file, 'daily'); backup(file, 'daily');
    const today = new Date().toISOString().slice(0, 10);
    assert.deepEqual(backups(dir), [`pmcl-${today}.db`]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('backup does nothing when there is no db yet', async () => {
    const dir = tmp();
    backup(path.join(dir, 'pmcl.db'), 'set');
    assert.equal(fs.existsSync(path.join(dir, 'backups')), false);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  finish();
})();
