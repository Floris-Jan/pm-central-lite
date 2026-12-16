// MCP server (mcp-server.js) and the live-folder guard in mcp-tools.js. Temp data folders only, never live data.
// Run: node test-mcp.js
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const { run, finish, ROOT } = require('./test-lib.js');
const { handle } = require('./mcp-server.js');
const { callTool, LIVE_FILE } = require('./mcp-tools.js');
const store = require('./store.js');
const SERVER = path.join(ROOT, 'mcp-server.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pmcl-mcp-'));
const seed = dir => {
  const db = store.open(path.join(dir, 'pmcl.db'));
  store.save(db, { milestones: [], systems: [{ id: 's1', name: 'Sys', nodes: [{ id: 'w1', p: '', t: 'w', name: 'Root' }], baselines: [] }], panes: [{ sys: 's1', view: 'tree', collapsed: {}, sel: null }], tab: 'wbs' });
  db.close();
};

(async () => {
  await run('initialize answers with the tools capability and server name', async () => {
    const r = handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } });
    assert.equal(r.id, 1);
    assert.equal(r.result.protocolVersion, '2025-06-18');
    assert.deepEqual(r.result.capabilities, { tools: {} });
    assert.equal(r.result.serverInfo.name, 'pm-central-lite');
  });
  await run('notifications get no response; tools/list lists every tool with a schema and no delete', async () => {
    assert.equal(handle({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
    const r = handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const names = r.result.tools.map(t => t.name).sort();
    assert.deepEqual(names, ['add_element', 'get_system', 'list_systems', 'move', 'rename', 'snap_baseline']);
    assert(r.result.tools.every(t => t.inputSchema && t.inputSchema.type === 'object'), 'each tool has an object schema');
    assert(!names.some(n => /delete|remove/.test(n)), 'no delete tool');
  });
  await run('unknown method and bad request are JSON-RPC errors', async () => {
    assert.equal(handle({ jsonrpc: '2.0', id: 3, method: 'nope' }).error.code, -32601);
    assert.equal(handle({ id: 4, method: 'ping' }).error.code, -32600, 'missing jsonrpc field');
  });
  await run('tools/call returns the result as text, and isError for a refused call', async () => {
    const dir = tmp(); seed(dir);
    process.env.PMCL_DATA = dir;
    try {
      const ok = handle({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'list_systems', arguments: {} } });
      assert.equal(ok.result.isError, false);
      assert.match(ok.result.content[0].text, /"name": "Sys"/);
      const bad = handle({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'rename', arguments: { system: 's1', id: 'missing', name: 'x' } } });
      assert.equal(bad.result.isError, true);
    } finally { delete process.env.PMCL_DATA; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await run('the live database is refused (never opened, never created)', async () => {
    const before = fs.existsSync(LIVE_FILE);
    const r = callTool('list_systems', {}, { file: LIVE_FILE });
    assert.equal(r.ok, false);
    assert.match(r.error, /live database/);
    const w = callTool('rename', { system: 's1', id: 'w1', name: 'x' }, { file: LIVE_FILE });
    assert.equal(w.ok, false, 'writes are refused too');
    assert.equal(fs.existsSync(LIVE_FILE), before, 'the live file is not created or touched');
  });
  await run('the stdio server speaks newline-delimited JSON-RPC end to end', async () => {
    const dir = tmp(); seed(dir);
    const input = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'add_element', arguments: { system: 's1', parent: 'w1', type: 'WBS', name: 'Child' } } },
    ].map(m => JSON.stringify(m)).join('\n') + '\nnot json\n';
    const r = spawnSync(process.execPath, [SERVER], { env: { ...process.env, PMCL_DATA: dir }, input, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const lines = r.stdout.trim().split('\n').map(l => JSON.parse(l));
    assert.equal(lines.length, 3, 'one reply per request, none for the notification');
    assert.equal(lines[0].result.serverInfo.name, 'pm-central-lite');
    assert.equal(lines[1].result.isError, false);
    assert.equal(lines[2].error.code, -32700, 'bad JSON gets a parse error');
    const db = store.open(path.join(dir, 'pmcl.db'));
    assert.equal(store.load(db).systems[0].nodes.length, 2, 'the add reached the database');
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  finish();
})();
