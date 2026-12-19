// Copies the db into a backups/ folder next to it. Daily, set, migrate and import copies: newest 30 kept.
// Automatic copies (every 20 saves, on quit) are named pmcl-auto-* and kept apart (newest 10), so they never push out the others.
const fs = require('fs'), path = require('path');
const AUTO = new Set(['save', 'quit']);
module.exports = (file, mode) => {
  if (!fs.existsSync(file)) return;
  const dir = path.join(path.dirname(file), 'backups'), now = new Date().toISOString(), auto = AUTO.has(mode);
  fs.mkdirSync(dir, { recursive: true });
  const stamp = mode === 'daily' ? now.slice(0, 10) : now.replace(/[:.]/g, '-');
  const dest = path.join(dir, `pmcl-${auto ? 'auto-' : ''}${stamp}.db`);
  if (mode === 'daily' && fs.existsSync(dest)) return;
  fs.copyFileSync(file, dest);
  fs.readdirSync(dir).filter(f => f.endsWith('.db') && f.startsWith('pmcl-auto-') === auto).sort()
    .slice(0, auto ? -10 : -30).forEach(f => fs.unlinkSync(path.join(dir, f)));
};
