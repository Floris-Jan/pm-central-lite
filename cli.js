// Usage: node cli.js get > state.json   |   node cli.js set < state.json   (set validates, backs up first, and refuses a file
// whose data changed since its get: the file carries a _base fingerprint that set checks and removes)
// Reads/writes the same SQLite db the app uses; a running app live-reloads on `set`. Backups: <data folder>/backups
const path = require('path'), os = require('os'), fs = require('fs');
const { validate, stampChanged, keepChanges, pendingOf } = require('./logic.js'), backup = require('./backup.js'), store = require('./store.js');
const base = { darwin: path.join(os.homedir(), 'Library/Application Support'), win32: process.env.APPDATA }[process.platform] || path.join(os.homedir(), '.config');
const liveFolder = path.join(base, 'pm-central-lite');
const file = process.env.PMCL_DATA ? path.join(process.env.PMCL_DATA, 'pmcl.db') : path.join(liveFolder, 'pmcl.db');
// Live data is migrated only on request (PMCL_ALLOW_MIGRATE=1). A dev copy (PMCL_DATA set to another folder) migrates freely.
// PMCL_DATA pointed at the live folder is live data too, so it is not migrated without the flag (#36).
const pointsAtLive = !!process.env.PMCL_DATA && path.resolve(process.env.PMCL_DATA) === path.resolve(liveFolder);
const allowMigrate = !!process.env.PMCL_ALLOW_MIGRATE || (!!process.env.PMCL_DATA && !pointsAtLive);
let db;
try { db = store.open(file, { allowMigrate }); }
catch (e) { console.error(e.message); process.exit(1); }
if (process.argv[2] === 'get') console.log(JSON.stringify({ ...(store.load(db) ?? {}), _base: store.revision(db) }));
else if (process.argv[2] === 'set') {
  const { _base, ...S } = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (!_base) { console.error('Rejected, nothing written: the file has no _base. Run "node cli.js get" and edit that file.'); process.exit(1); }
  const bad = validate(S);
  if (bad.length) { console.error('Rejected, nothing written:\n' + bad.join('\n')); process.exit(1); }
  // The base check, the stamps and the write are one transaction (#38); the backup is taken only once the check has passed.
  const saved = store.saveIf(db, cur => store.fingerprint(cur) === _base, cur => {
    keepChanges(S, cur?.systems, new Date().toISOString()); // a change log the file leaves out is kept (#42)
    const now = new Date().toISOString();
    stampChanged(cur?.systems ?? [], S.systems, now); // Last updated for what changed
    S.systems.forEach(s => { s.changes = pendingOf(s, now); }); // the pending log is worked out from the data, as the app does (never trusted from the file)
    backup(file, 'set');
    return S;
  });
  if (!saved) { console.error('Rejected, nothing written: the data changed after your get (the app or another edit). Run get again and redo your edit.'); process.exit(1); }
} else console.log('usage: node cli.js get|set');
