#!/usr/bin/env node
// MCP-Server (stdio, ohne Abhängigkeiten): Claude baut ein ERD, der Server öffnet es in ERD Studio.
// Registrieren: claude mcp add erd -- node /pfad/zu/mcp/server.mjs
import { execFile } from 'node:child_process';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';

const BASE = process.env.ERD_URL || 'https://adyanmidzic08.github.io/ERD-Design-In-Browser/';

const TOOL = {
  name: 'create_erd',
  description: 'Creates an ER diagram and opens it in the user\'s ERD Studio browser app as a new document. '
    + 'Tables without x/y are laid out in a grid automatically.',
  inputSchema: {
    type: 'object', required: ['name', 'tables'],
    properties: {
      name: { type: 'string', description: 'Diagram name' },
      tables: { type: 'array', items: { type: 'object', required: ['id', 'name', 'fields'], properties: {
        id: { type: 'string', description: 'Short id, letters/digits/-/_' },
        name: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' },
        color: { type: 'string', description: 'Header color #rrggbb, e.g. #dbe7fb, #d4f1e4, #fde2c8' },
        fields: { type: 'array', items: { type: 'object', required: ['id', 'name'], properties: {
          id: { type: 'string', description: 'Unique within the diagram' }, name: { type: 'string' },
          type: { type: 'string', description: 'SQL type, e.g. INT, VARCHAR(50)' },
          key: { type: 'string', enum: ['', 'PK', 'FK', 'PK, FK', 'UQ'] } } } } } } },
      relations: { type: 'array', items: { type: 'object', required: ['from', 'to'], properties: {
        from: { type: 'object', description: '{ table: id, field: id }' },
        to: { type: 'object', description: '{ table: id, field: id }' },
        fromCard: { type: 'string', enum: ['only', 'one', 'zeroOne', 'many', 'oneMany', 'zeroMany'] },
        toCard: { type: 'string', enum: ['only', 'one', 'zeroOne', 'many', 'oneMany', 'zeroMany'] },
        label: { type: 'string' } } } },
    },
  },
};

// Eingabe -> Dokumentformat der App (Bereinigung passiert in der App über ERD.clean).
export function toDoc({ name, tables = [], relations = [] }) {
  const rowH = Math.max(...tables.map(t => (t.fields || []).length), 1) * 28 + 120;
  return {
    name,
    shapes: tables.map((t, i) => ({ id: t.id, type: 'entity', name: t.name, color: t.color, w: 250, fields: t.fields,
      x: t.x ?? (i % 3) * 360, y: t.y ?? Math.floor(i / 3) * rowH })),
    rels: relations.map((r, i) => ({ id: 'r' + i, a: { e: r.from?.table, f: r.from?.field }, b: { e: r.to?.table, f: r.to?.field },
      ca: r.fromCard, cb: r.toCard, label: r.label })),
  };
}

export const linkFor = doc => BASE + '#/import/' + Buffer.from(JSON.stringify(doc)).toString('base64url');

function open(url) {
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  execFile(cmd, args, () => {});
}

function handle(msg) {
  const { id, method, params } = msg;
  if (method === 'initialize') return { protocolVersion: params?.protocolVersion || '2025-06-18',
    capabilities: { tools: {} }, serverInfo: { name: 'erd-studio', version: '1.0.0' } };
  if (method === 'tools/list') return { tools: [TOOL] };
  if (method === 'ping') return {};
  if (method === 'tools/call') {
    if (params?.name !== TOOL.name) throw { code: -32602, message: 'Unknown tool' };
    const url = linkFor(toDoc(params.arguments || {}));
    open(url);
    return { content: [{ type: 'text', text: 'Opened in ERD Studio: ' + url }] };
  }
  if (id !== undefined) throw { code: -32601, message: 'Method not found: ' + method };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createInterface({ input: process.stdin }).on('line', line => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; }
    let reply;
    try { const result = handle(msg); reply = { result }; }
    catch (e) { reply = { error: { code: e.code || -32603, message: e.message || String(e) } }; }
    if (msg.id !== undefined) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, ...reply }) + '\n');
  });
}
