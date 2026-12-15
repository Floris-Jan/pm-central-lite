// Usage: node cli.js get > state.json   |   node cli.js set < state.json   (set validates, backs up first, and refuses a file
// whose data changed since its get: the file carries a _base fingerprint that set checks and removes)
// Reads/writes the same SQLite db the app uses; a running app live-reloads on `set`. Backups: <data folder>/backups
const path = require('path'), os = require('os'), fs = require('fs');
const { validate, stampChanged } = require('./logic.js'), backup = require('./backup.js'), store = require('./store.js');
const base = { darwin: path.join(os.homedir(), 'Library/Application Support'), win32: process.env.APPDATA }[process.platform] || path.join(os.homedir(), '.config');
const file = process.env.PMCL_DATA ? path.join(process.env.PMCL_DATA, 'pmcl.db') : path.join(base, 'pm-central-lite', 'pmcl.db');
// Live data is migrated only on request (PMCL_ALLOW_MIGRATE=1). Dev copies (PMCL_DATA set) migrate freely.
let db;
try { db = store.open(file, { allowMigrate: !!process.env.PMCL_DATA || !!process.env.PMCL_ALLOW_MIGRATE }); }
catch (e) { console.error(e.message); process.exit(1); }
if (process.argv[2] === 'get') console.log(JSON.stringify({ ...(store.load(db) ?? {}), _base: store.revision(db) }));
else if (process.argv[2] === 'set') {
  const { _base, ...S } = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (!_base) { console.error('Rejected, nothing written: the file has no _base. Run "node cli.js get" and edit that file.'); process.exit(1); }
  if (_base !== store.revision(db)) { console.error('Rejected, nothing written: the data changed after your get (the app or another edit). Run get again and redo your edit.'); process.exit(1); }
  const bad = validate(S);
  if (bad.length) { console.error('Rejected, nothing written:\n' + bad.join('\n')); process.exit(1); }
  stampChanged((store.load(db) ?? { systems: [] }).systems, S.systems, new Date().toISOString()); // Last updated for what changed
  backup(file, 'set');
  store.save(db, S);
} else console.log('usage: node cli.js get|set');
