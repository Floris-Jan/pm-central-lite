const { app, BrowserWindow, ipcMain } = require('electron');
const { DatabaseSync } = require('node:sqlite');
const path = require('path'), fs = require('fs'), backup = require('./backup');

app.setPath('userData', path.join(app.getPath('appData'), 'pm-central-lite')); // same folder in dev and packaged builds, so cli.js can find it
app.whenReady().then(() => {
  const file = path.join(app.getPath('userData'), 'pmcl.db'), old = path.join(__dirname, 'pmcl.db');
  if (!fs.existsSync(file) && fs.existsSync(old)) fs.copyFileSync(old, file); // one-time import of the pre-Electron db
  backup(file, 'daily');
  const db = new DatabaseSync(file);
  db.exec('create table if not exists state(id integer primary key, json text)');
  const read = () => db.prepare('select json from state where id=1').get()?.json ?? null;
  let last = read(); // last state we know of; a different value on disk means an outside edit (cli.js / Claude)
  ipcMain.handle('load', () => last = read());
  ipcMain.handle('save', (_, { json, base }) => {
    if (!Array.isArray(JSON.parse(json).systems)) throw new Error('bad state');
    const disk = read();
    if (disk !== base) { last = disk; return { ok: false, json: disk }; } // this save wasn't built on the current disk value: reject, caller resyncs
    last = json; db.prepare('insert or replace into state values(1,?)').run(json);
    return { ok: true };
  });
  const win = new BrowserWindow({ width: 1400, height: 900, title: 'PM-Central Lite', webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.removeMenu?.();
  win.loadFile('index.html');
  fs.watchFile(file, { interval: 300 }, () => { const j = read(); if (j !== last) { last = j; win.webContents.send('reload', j); } });
});
app.on('window-all-closed', () => app.quit());
