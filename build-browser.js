// Builds the Microsoft (browser) package: index.html + logic.js only. Run: npm run dist:browser
// Nothing else goes in (no cli.js, MCP, Electron or Node modules). Output: dist-browser/
const fs = require('fs'), path = require('path');
const out = path.join(__dirname, 'dist-browser');
const files = ['index.html', 'logic.js'];

// Fail if the page pulls in Node or Electron code, since the browser package has none of it
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
for (const bad of ["require('", 'require("', "from './store", 'cli.js', 'mcp-']) {
  if (html.includes(bad)) throw new Error(`index.html mentions ${bad}: the browser package must not depend on Node or the CLI/MCP code`);
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const f of files) fs.copyFileSync(path.join(__dirname, f), path.join(out, f));
console.log(`Browser package written to ${out}: ${files.join(', ')}`);
