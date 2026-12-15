// Copies the db into a backups/ folder next to it; keeps the newest 30.
const fs = require('fs'), path = require('path');
module.exports = (file, mode) => {
  if (!fs.existsSync(file)) return;
  const dir = path.join(path.dirname(file), 'backups'), now = new Date().toISOString();
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `pmcl-${mode === 'daily' ? now.slice(0, 10) : now.replace(/[:.]/g, '-')}.db`);
  if (mode === 'daily' && fs.existsSync(dest)) return;
  fs.copyFileSync(file, dest);
  fs.readdirSync(dir).filter(f => f.endsWith('.db')).sort().slice(0, -30).forEach(f => fs.unlinkSync(path.join(dir, f)));
};
