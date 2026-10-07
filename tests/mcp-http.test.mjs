import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { request } from 'node:http';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/database.ts';

const readToken = 'ab'.repeat(32);
const mcpToken = 'cd'.repeat(32);
async function fixture(t) {
  const db = openDatabase(':memory:');
  const api = createApp(db, { readToken }).listen(0, '127.0.0.1');
  await once(api, 'listening');
  const http = createApp(db, { readToken, mcp: { token: mcpToken, apiUrl: `http://127.0.0.1:${api.address().port}` } }).listen(0, '127.0.0.1');
  await once(http, 'listening');
  t.after(async () => { await Promise.all([new Promise(r => api.close(r)), new Promise(r => http.close(r))]); db.close(); });
  return { db, url: `http://127.0.0.1:${http.address().port}` };
}

test('HTTP MCP requires its separate token and rejects foreign origins and hosts', async t => {
  const { url } = await fixture(t);
  for (const method of ['GET', 'POST', 'DELETE']) {
    assert.equal((await fetch(url + '/mcp', { method })).status, 401);
  }
  assert.equal((await fetch(url + '/mcp', { headers: { Authorization: `Bearer ${readToken}` } })).status, 401);
  assert.equal((await fetch(url + '/mcp', { headers: { Authorization: `Bearer ${mcpToken}`, Origin: 'https://other.example' } })).status, 403);
  const forbiddenHost = await new Promise((resolve, reject) => {
    const req = request(url + '/mcp', { headers: { Authorization: `Bearer ${mcpToken}`, Host: 'other.example' } }, response => {
      response.resume(); response.on('end', () => resolve(response.statusCode));
    });
    req.on('error', reject); req.end();
  });
  assert.equal(forbiddenHost, 403);
  assert.equal((await fetch(url + '/api/read/summary', { headers: { Authorization: `Bearer ${mcpToken}` } })).status, 401);
  assert.equal((await fetch(url + '/api/books', { headers: { Authorization: `Bearer ${mcpToken}` } })).status, 401);
});

test('Streamable HTTP MCP exposes three read tools, sees updates, and refuses a write tool', async t => {
  const { db, url } = await fixture(t);
  const client = new Client({ name: 'bookshelf-http-test', version: '1.0.0' });
  t.after(() => client.close());
  await client.connect(new StreamableHTTPClientTransport(new URL(url + '/mcp'), { requestInit: { headers: { Authorization: `Bearer ${mcpToken}` } } }));
  const tools = await client.listTools();
  assert.deepEqual(tools.tools.map(tool => tool.name).sort(), ['get_library_summary', 'list_books', 'search_books']);
  assert.ok(tools.tools.every(tool => tool.annotations.readOnlyHint));
  const summary = await client.callTool({ name: 'get_library_summary', arguments: {} });
  assert.equal(summary.structuredContent.total, 8);
  const found = await client.callTool({ name: 'search_books', arguments: { query: 'Дом на краю леса' } });
  assert.equal(found.structuredContent.books[0].status, 'finished');
  db.prepare("UPDATE books SET status='reading' WHERE id='demo-06'").run();
  const updated = await client.callTool({ name: 'search_books', arguments: { query: 'Дом на краю леса' } });
  assert.equal(updated.structuredContent.books[0].status, 'reading');
  const rejected = await client.callTool({ name: 'update_book', arguments: { id: 'demo-06', status: 'finished' } }).catch(() => ({ isError: true }));
  assert.equal(rejected.isError, true);
  assert.equal(db.prepare("SELECT status FROM books WHERE id='demo-06'").get().status, 'reading');
});
