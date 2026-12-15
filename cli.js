// Usage: node cli.js get > state.json   |   node cli.js set < state.json   (set validates and backs up first)
// Reads/writes the same SQLite db the app uses; a running app live-reloads on `set`. Backups: <data folder>/backups
const { DatabaseSync } = require('node:sqlite'), path = require('path'), os = require('os'), fs = require('fs');
const { validate } = require('./logic.js'), backup = require('./backup.js');
const base = { darwin: path.join(os.homedir(), 'Library/Application Support'), win32: process.env.APPDATA }[process.platform] || path.join(os.homedir(), '.config');
const file = path.join(base, 'pm-central-lite', 'pmcl.db');
const db = new DatabaseSync(file);
db.exec('create table if not exists state(id integer primary key, json text)');
if (process.argv[2] === 'get') console.log(db.prepare('select json from state where id=1').get()?.json ?? 'null');
else if (process.argv[2] === 'set') {
  const j = fs.readFileSync(0, 'utf8'), bad = validate(JSON.parse(j));
  if (bad.length) { console.error('Rejected, nothing written:\n' + bad.join('\n')); process.exit(1); }
  backup(file, 'set');
  db.prepare('insert or replace into state values(1,?)').run(j);
} else console.log('usage: node cli.js get|set');
