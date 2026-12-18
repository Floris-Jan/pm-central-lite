const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path'), fs = require('fs'), backup = require('./backup'), store = require('./store');

// Live data: the packaged app and cli.js use the 'pm-central-lite' folder.
// Dev runs (npm start) use 'pm-central-lite-dev', a separate copy made once from live, so development never writes to live data.
// PMCL_DATA overrides both (cli.js honours it too).
const live = path.join(app.getPath('appData'), 'pm-central-lite'), dev = path.join(app.getPath('appData'), 'pm-central-lite-dev');
app.setPath('userData', process.env.PMCL_DATA || (app.isPackaged ? live : dev));
// Older databases are migrated by the packaged app only when PMCL_ALLOW_MIGRATE is set (#36). A dev run migrates its own copy,
// but not the live folder (PMCL_DATA can point there).
const onLive = path.resolve(app.getPath('userData')) === path.resolve(live);
const allowMigrate = !!process.env.PMCL_ALLOW_MIGRATE || (!app.isPackaged && !onLive);
app.whenReady().then(() => {
  const file = path.join(app.getPath('userData'), 'pmcl.db'), old = path.join(__dirname, 'pmcl.db');
  let db;
  try { // startup: any failure here is shown, not thrown (#24)
    if (!app.isPackaged && !process.env.PMCL_DATA && !fs.existsSync(file) && fs.existsSync(path.join(live, 'pmcl.db')))
      fs.copyFileSync(path.join(live, 'pmcl.db'), file); // first dev run: copy live data, then never write to it
    if (!fs.existsSync(file) && fs.existsSync(old)) fs.copyFileSync(old, file); // one-time import of the pre-Electron db
    backup(file, 'daily');
    db = store.open(file, { allowMigrate });
  } catch (e) {
    const why = String((e && e.message) || e);
    try {
      dialog.showErrorBox('PM-Central Lite could not open your data', `${why}\n\nNothing was changed. Data folder: ${app.getPath('userData')}\nBackups are in the backups folder beside pmcl.db.`);
    } catch (e2) { console.error('could not show the startup error:', e2 && e2.message); }
    finally { app.quit(); }
    return;
  }
  // The stored form of the state, or null when nothing is saved yet. The page compares its base with this text.
  const read = () => { const S = store.load(db); return S ? JSON.stringify(S) : null; };
  let last = read(); // last state we know of; a different value on disk means an outside edit (cli.js / Claude)
  ipcMain.handle('load', () => last = read());
  ipcMain.handle('save', (_, { json, base }) => {
    const S = JSON.parse(json);
    if (!Array.isArray(S.systems)) throw new Error('bad state');
    // check and write in one transaction, so a cli.js set cannot land between them (#55)
    const saved = store.saveIf(db, cur => (cur ? JSON.stringify(cur) : null) === base, () => S);
    if (!saved) { last = read(); return { ok: false, json: last }; } // this save wasn't built on the current disk value: reject, caller resyncs
    last = read();
    return { ok: true, json: last }; // the stored form, which the page adopts as its base
  });
  ipcMain.handle('exportCsv', async (_, { name, text }) => { // save dialog, then write the file (no page downloads needed)
    const r = await dialog.showSaveDialog({ defaultPath: name, filters: [{ name: path.extname(name).slice(1).toUpperCase(), extensions: [path.extname(name).slice(1)] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, text, 'utf8');
    return true;
  });
  ipcMain.handle('importFile', async () => { // open dialog, then the file's text (null when cancelled)
    const r = await dialog.showOpenDialog({ filters: [{ name: 'JSON', extensions: ['json'] }], properties: ['openFile'] });
    return r.canceled || !r.filePaths[0] ? null : fs.readFileSync(r.filePaths[0], 'utf8');
  });
  ipcMain.handle('backupNow', () => { backup(file, 'import'); }); // the db copy goes in backups/ beside it, before an import replaces the data
  const win = new BrowserWindow({ width: 1400, height: 900, title: 'PM-Central Lite', webPreferences: { preload: path.join(__dirname, 'preload.js') } });
  win.removeMenu?.();
  win.loadFile('index.html');
  // A poll that fails (for example, the database is locked by a cli.js set) is logged and retried on the next tick (#50).
  fs.watchFile(file, { interval: 300 }, () => {
    try { const j = read(); if (j !== last) { last = j; win.webContents.send('reload', j); } }
    catch (e) { console.error('reload check failed, retrying:', e && e.message); }
  });
});
app.on('window-all-closed', () => app.quit());
