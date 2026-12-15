// Usage: node cli.js get > state.json   |   node cli.js set < state.json   (set validates and backs up first)
// Reads/writes the same SQLite db the app uses; a running app live-reloads on `set`. Backups: <data folder>/backups
const path = require('path'), os = require('os'), fs = require('fs');
const { validate, stampChanged } = require('./logic.js'), backup = require('./backup.js'), store = require('./store.js');
const base = { darwin: path.join(os.homedir(), 'Library/Application Support'), win32: process.env.APPDATA }[process.platform] || path.join(os.homedir(), '.config');
const file = process.env.PMCL_DATA ? path.join(process.env.PMCL_DATA, 'pmcl.db') : path.join(base, 'pm-central-lite', 'pmcl.db');
const db = store.open(file); // migrates a schema-1 db on first open
if (process.argv[2] === 'get') console.log(JSON.stringify(store.load(db)));
else if (process.argv[2] === 'set') {
  const j = fs.readFileSync(0, 'utf8'), S = JSON.parse(j), bad = validate(S);
  if (bad.length) { console.error('Rejected, nothing written:\n' + bad.join('\n')); process.exit(1); }
  stampChanged((store.load(db) ?? { systems: [] }).systems, S.systems, new Date().toISOString()); // Last updated for what changed
  backup(file, 'set');
  store.save(db, S);
} else console.log('usage: node cli.js get|set');
