// MCP server for PM-Central Lite: a stdio server (newline-delimited JSON-RPC 2.0) with no dependency.
// It exposes the tools in mcp-tools.js. Data: the dev copy by default; PMCL_DATA=<folder> points it elsewhere;
// the live database is refused unless PMCL_MCP_ALLOW_LIVE=1 is set (see mcp-tools.js).
// Run: node mcp-server.js   (npm run mcp). Client config: command "node", args ["<path>/mcp-server.js"].
const readline = require('readline');
const { tools, callTool } = require('./mcp-tools.js');
const pkg = require('./package.json');

const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05'];
const ERR = { parse: -32700, method: -32601, params: -32602, internal: -32603 };

function reply(id, result) { return { jsonrpc: '2.0', id, result }; }
function fail(id, code, message) { return { jsonrpc: '2.0', id, error: { code, message } }; }

// Returns the response object for one message, or null when no response is due (notifications).
function handle(msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return fail(msg && msg.id !== undefined ? msg.id : null, -32600, 'Invalid request.');
  }
  const isNotification = msg.id === undefined;
  const id = msg.id;
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion;
      return reply(id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : SUPPORTED[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'pm-central-lite', version: pkg.version },
      });
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null;
    case 'ping':
      return isNotification ? null : reply(id, {});
    case 'tools/list':
      return reply(id, { tools: tools.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) });
    case 'tools/call': {
      const name = msg.params?.name;
      if (typeof name !== 'string') return fail(id, ERR.params, 'tools/call needs a tool name.');
      const r = callTool(name, msg.params?.arguments ?? {});
      const text = r.ok ? JSON.stringify(r.result, null, 2) : r.error;
      return reply(id, { content: [{ type: 'text', text }], isError: !r.ok });
    }
    default:
      return isNotification ? null : fail(id, ERR.method, `Unknown method ${msg.method}.`);
  }
}

function run() {
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', line => {
    if (!line.trim()) return;
    let out;
    try {
      out = handle(JSON.parse(line));
    } catch (e) {
      out = e instanceof SyntaxError ? fail(null, ERR.parse, 'Parse error.') : fail(null, ERR.internal, e.message);
    }
    if (out) process.stdout.write(JSON.stringify(out) + '\n');
  });
}

if (require.main === module) run();
module.exports = { handle };
