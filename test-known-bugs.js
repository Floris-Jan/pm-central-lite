// Known bugs: each check states the correct behaviour. Run: node test-known-bugs.js
// Not part of npm test. A line says BUG while the bug is present; PASSES means it no longer reproduces.
// Numbers are ERROR_LOG.md rows. Exits 0 either way; read the output.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const { DatabaseSync } = require('node:sqlite');
const { loadPage, sample, ROOT } = require('./test-lib.js');
const store = require('./store.js'), { validate } = require('./logic.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pmcl-known-'));
const results = [];
// #28: the page's startup promise rejects when there is no tab; the browser only logs it. Keep node from exiting on it here.
process.on('unhandledRejection', () => {});
async function known(num, name, fn) {
  try { await fn(); results.push(`PASSES  #${num}  ${name} (no longer reproduces)`); }
  catch (e) { results.push(`BUG     #${num}  ${name}\n          ${String(e.message).split('\n')[0]}`); }
}
// main.js save/load logic, copied (electron cannot run here): base check against the disk value
function mainLike(db) {
  const read = () => { const S = store.load(db); return S ? JSON.stringify(S) : null; };
  let last = read();
  return {
    load: async () => (last = read()),
    save: ({ json, base }) => {
      const S = JSON.parse(json), disk = read();
      if (disk !== base) { last = disk; return { ok: false, json: disk }; }
      store.save(db, S); last = read();
      return { ok: true, json: last }; // as main.js does now (#21 fix)
    },
  };
}

(async () => {
  await known(21, 'fresh db: the second save after the first is accepted (main.js + index.html save path, real store)', async () => {
    const dir = tmp(), db = store.open(path.join(dir, 'pmcl.db')), m = mainLike(db);
    const page = await loadPage({ loaded: await m.load(), saveResult: m.save });
    page.ev("add(S.panes[0], '', 'w', null)");
    await new Promise(r => setImmediate(r));
    assert.equal(store.load(db).systems[0].nodes.length, 1, 'the node reached the db');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await known(25, 'Esc on a reopened card does not save (returnValue left from the previous Save)', async () => {
    const page = await loadPage({ loaded: sample() });
    page.ev("openCard(S.panes[0], S.systems[0].nodes.find(n=>n.id==='d1'))");
    ['cname', 'cpar', 'cms'].forEach(k => page.setVal(k, { cname: 'Spec', cpar: 'w2', cms: 'm1' }[k]));
    page.closeCard('save');
    page.ev("openCard(S.panes[0], S.systems[0].nodes.find(n=>n.id==='d1'))");
    page.setVal('cname', 'Typed');
    (page.card().listeners.close || []).forEach(f => f()); // Esc: the browser leaves returnValue as it was
    assert.equal(page.state().systems[0].nodes.find(n => n.id === 'd1').name, 'Spec');
  });
  await known(26, 'first change after an outside reload can be undone', async () => {
    const page = await loadPage({ loaded: sample() });
    page.host.reload(sample());
    page.ev("add(S.panes[0], '', 'w', null)");
    page.ev('undo()');
    assert.equal(page.ev('S.systems[0].nodes.length'), 6);
  });
  await known(27, 'startup with bad saved data does not write it back', async () => {
    const bad = JSON.stringify({ milestones: [], systems: [{ id: 's1', name: 'Sys', nodes: [{ id: 'o', p: 'missing', t: 'w', name: 'Orphan' }], baselines: [] }], panes: [{ sys: 's1', collapsed: {}, sel: null }], tab: 'wbs' });
    const page = await loadPage({ loaded: bad });
    assert.equal(page.host.saves.length, 0);
  });
  await known(28, 'a state with no tab still renders', async () => {
    const j = JSON.parse(sample()); delete j.tab;
    const page = await loadPage({ loaded: JSON.stringify(j) });
    assert.doesNotThrow(() => page.ev('paneHTML(S.panes[0])'));
  });
  await known(30, 'validate() flags a deliverable tagged with a milestone that does not exist', async () => {
    assert(validate({ systems: [{ name: 'S', nodes: [{ id: 'd', p: '', t: 'd', name: 'D', ms: 'nope' }] }] }).length > 0);
  });
  await known(32, 'an unknown schema is refused without first taking a backup', async () => {
    const dir = tmp(), file = path.join(dir, 'pmcl.db'), o = new DatabaseSync(file);
    o.exec("create table meta(key text primary key, value text not null); insert into meta values('schema','9')"); o.close();
    assert.throws(() => store.open(file));
    assert.equal(fs.existsSync(path.join(dir, 'backups')), false);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await known(33, 'summary panel lists every deliverable it counts in the heading', async () => {
    const page = await loadPage({ loaded: sample() });
    page.ev("S.systems[0].nodes.push({id:'d4', p:'w1', t:'d', name:'Gone tag', ms:'gone'})");
    const h = page.ev(`summaryHTML({sys:'s1', view:'tree', collapsed:{}, sel:'w1', msf:''}, S.systems[0], info(S.systems[0].nodes))`);
    assert(h.includes('3 deliverables'));
    assert.equal((h.match(/<li>/g) || []).length, 3);
  });
  await known(36, 'cli.js get refuses to migrate the live folder (PMCL_DATA pointing at it) without PMCL_ALLOW_MIGRATE', async () => {
    // A fake HOME, so the live folder is a temp path. (A dev copy in another folder still migrates, by design.)
    const home = tmp(), dir = path.join(home, 'Library', 'Application Support', 'pm-central-lite'), file = path.join(dir, 'pmcl.db');
    fs.mkdirSync(dir, { recursive: true });
    const o = new DatabaseSync(file);
    o.exec(`create table meta(key text primary key, value text not null);
      create table systems(id text primary key, pos integer not null, name text not null);
      create table nodes(system_id text not null, id text not null, pos integer not null, parent_id text not null, type text not null, name text not null, note text, ms text, primary key(system_id, id));
      create table baselines(system_id text not null, rev integer not null, pos integer not null, date text not null, note text, primary key(system_id, rev));
      create table baseline_nodes(system_id text not null, rev integer not null, pos integer not null, id text not null, parent_id text not null, type text not null, name text not null, note text, ms text, primary key(system_id, rev, pos));
      insert into meta values('schema','4'), ('panes','[]'), ('tab','"wbs"'), ('fp','0');`);
    o.close();
    const env = { ...process.env, HOME: home, PMCL_DATA: dir };
    delete env.PMCL_ALLOW_MIGRATE;
    const r = spawnSync(process.execPath, [path.join(ROOT, 'cli.js'), 'get'], { env, encoding: 'utf8' });
    const check = new DatabaseSync(file), schema = check.prepare("select value from meta where key='schema'").get().value; check.close();
    assert.notEqual(r.status, 0, 'cli.js exits with an error');
    assert.equal(schema, '4', 'the db was not migrated');
    fs.rmSync(home, { recursive: true, force: true });
  });
  await known(40, 'changing the Show filter clears a selection the filter now hides', async () => {
    const page = await loadPage({ loaded: sample() });
    page.ev("S.panes[0].sel = 'd2'");
    page.fire('change', { target: { dataset: { act: 'msf' }, value: 'm1', closest: () => ({ dataset: { pane: '0' } }) } });
    assert.equal(page.ev('S.panes[0].sel'), null);
  });
  await known(41, 'validate() rejects an unknown deliverable status and a bad date', async () => {
    const d = props => validate({ systems: [{ name: 'S', nodes: [{ id: 'd', p: '', t: 'd', name: 'D', ...props }] }] });
    assert(d({ status: 'Bogus' }).length > 0, 'status');
    assert(d({ plannedStart: '2027-13-45' }).length > 0, 'date');
  });
  await known(56, 'a refused schema-1 migration leaves the database as it was (only the blob table)', async () => {
    const dir = tmp(), file = path.join(dir, 'legacy.db'), o = new DatabaseSync(file);
    o.exec('create table state(id integer primary key, json text)');
    o.prepare('insert into state values(1,?)').run(JSON.stringify({ systems: [{ id: 's', name: 'S', nodes: [{ id: 'o', p: 'missing', t: 'w', name: 'O' }], baselines: [] }] }));
    o.close();
    assert.throws(() => store.open(file), /Migration refused/);
    const c = new DatabaseSync(file), names = c.prepare("select name from sqlite_master where type='table' order by name").all().map(r => r.name);
    c.close();
    assert.deepEqual(names, ['state'], 'the new tables were created before the check failed');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await known(57, 'validate() reports a system with no nodes array instead of throwing', async () => {
    let res;
    assert.doesNotThrow(() => { res = validate({ systems: [{ name: 'S' }] }); });
    assert(Array.isArray(res) && res.length > 0);
  });

  console.log(results.join('\n'));
  console.log(`\n${results.filter(r => r.startsWith('BUG')).length} known bugs still reproduce, ${results.filter(r => r.startsWith('PASSES')).length} pass.`);
})();
