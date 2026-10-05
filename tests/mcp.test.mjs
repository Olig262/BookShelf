import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/database.ts';
import { requestReadApi } from '../server/mcp-api.ts';

async function fixture(t, token = 'ab'.repeat(32)) {
  const db = openDatabase(':memory:');
  const api = createApp(db, {readToken:'ab'.repeat(32)}).listen(0,'127.0.0.1');
  await once(api,'listening');
  const transport = new StdioClientTransport({
    command: process.execPath, args:[fileURLToPath(new URL('../server/mcp.ts',import.meta.url))],
    env:{BOOKSHELF_API_URL:`http://127.0.0.1:${api.address().port}`,BOOKSHELF_READ_TOKEN:token},
    stderr:'pipe',
  });
  const client = new Client({name:'bookshelf-test',version:'1.0.0'});
  t.after(async()=>{await client.close();await new Promise(resolve=>api.close(resolve));db.close();});
  await client.connect(transport);
  return {client,db,api};
}

test('stdio MCP exposes exactly three read tools and returns fresh library data', async t=>{
  const {client,db}=await fixture(t);
  const list=await client.listTools();
  assert.deepEqual(list.tools.map(tool=>tool.name).sort(),['get_library_summary','list_books','search_books']);
  assert.ok(list.tools.every(tool=>tool.annotations.readOnlyHint===true));
  const summary=await client.callTool({name:'get_library_summary',arguments:{}});
  assert.equal(summary.isError ?? false,false);
  assert.equal(summary.structuredContent.total,8);
  const found=await client.callTool({name:'search_books',arguments:{query:'ЛЕС',status:'finished'}});
  assert.deepEqual(found.structuredContent.books.map(book=>book.id),['demo-06']);
  db.prepare("UPDATE books SET status='reading' WHERE id='demo-01'").run();
  const reading=await client.callTool({name:'list_books',arguments:{status:'reading'}});
  assert.equal(reading.structuredContent.books.length,3);
  const invalid=await client.callTool({name:'search_books',arguments:{query:'   '}}).catch(()=>({isError:true}));
  assert.equal(invalid.isError,true);
});

test('MCP rejects access and does not turn a failed API request into an empty shelf',async t=>{
  const {client,api}=await fixture(t,'cd'.repeat(32));
  const unauthorized=await client.callTool({name:'get_library_summary',arguments:{}});
  assert.equal(unauthorized.isError,true);
  assert.match(unauthorized.content[0].text,/токен/);
  await new Promise(resolve=>api.close(resolve));
  const offline=await client.callTool({name:'list_books',arguments:{}});
  assert.equal(offline.isError,true);
  assert.equal(offline.structuredContent,undefined);
});

test('HTTP reader uses only GET with a bearer token and refuses redirects',async t=>{
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.method,'GET'); assert.equal(options.redirect,'error');
    assert.equal(options.headers.Authorization,'Bearer '+ 'ab'.repeat(32));
    assert.equal(new URL(url).pathname,'/api/read/books');
    return new Response(JSON.stringify({books:[]}),{status:200});
  });
  assert.deepEqual(await requestReadApi('http://127.0.0.1:3000','ab'.repeat(32),'/books'),{books:[]});
});
