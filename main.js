const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path'), fs = require('fs'), backup = require('./backup'), store = require('./store');

// Live data: the packaged app and cli.js use the 'pm-central-lite' folder.
// Dev runs (npm start) use 'pm-central-lite-dev', a separate copy made once from live, so development never writes to live data.
// PMCL_DATA overrides both (cli.js honours it too).
const live = path.join(app.getPath('appData'), 'pm-central-lite'), dev = path.join(app.getPath('appData'), 'pm-central-lite-dev');
app.setPath('userData', process.env.PMCL_DATA || (app.isPackaged ? live : dev));
app.whenReady().then(() => {
  const file = path.join(app.getPath('userData'), 'pmcl.db'), old = path.join(__dirname, 'pmcl.db');
  if (!app.isPackaged && !process.env.PMCL_DATA && !fs.existsSync(file) && fs.existsSync(path.join(live, 'pmcl.db')))
    fs.copyFileSync(path.join(live, 'pmcl.db'), file); // first dev run: copy live data, then never write to it
  if (!fs.existsSync(file) && fs.existsSync(old)) fs.copyFileSync(old, file); // one-time import of the pre-Electron db
  backup(file, 'daily');
  let db;
  try { db = store.open(file); } // migrates a schema-1 db on first open
  catch (e) { // say why we cannot start, instead of showing nothing (#24)
    dialog.showErrorBox('PM-Central Lite could not open your data', `${e.message}\n\nNothing was changed. Data folder: ${app.getPath('userData')}\nBackups are in the backups folder beside pmcl.db.`);
    app.quit(); return;
  }
  const read = () => { const S = store.load(db); return S ? JSON.stringify(S) : null; };
  let last = read(); // last state we know of; a different value on disk means an outside edit (cli.js / Claude)
  ipcMain.handle('load', () => last = read());
  ipcMain.handle('save', (_, { json, base }) => {
    const S = JSON.parse(json);
    if (!Array.isArray(S.systems)) throw new Error('bad state');
    const disk = read();
    if (disk !== base) { last = disk; return { ok: false, json: disk }; } // this save wasn't built on the current disk value: reject, caller resyncs
    store.save(db, S); last = read();
    return { ok: true, json: last }; // the stored form, which the page adopts as its base
  });
  ipcMain.handle('exportCsv', async (_, { name, text }) => { // save dialog, then write the file (no page downloads needed)
    const r = await dialog.showSaveDialog({ defaultPath: name, filters: [{ name: 'CSV', extensions: ['csv'] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, text, 'utf8');
    return true;
  });
  const win = new BrowserWindow({ width: 1400, height: 900, title: 'PM-Central Lite', webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.removeMenu?.();
  win.loadFile('index.html');
  fs.watchFile(file, { interval: 300 }, () => { const j = read(); if (j !== last) { last = j; win.webContents.send('reload', j); } });
});
app.on('window-all-closed', () => app.quit());
