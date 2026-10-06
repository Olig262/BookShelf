import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/database.ts';

async function fixture(t, options = {}) {
  const db = openDatabase(':memory:');
  const server = createApp(db, { origin: 'https://kodnovo.ru', ...options }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
  return (path, init) => fetch(`http://127.0.0.1:${server.address().port}${path}`, init);
}

test('production serves frontend and assets; API errors stay JSON and private paths stay hidden', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'bookshelf-production-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'index.html'), '<html>BookShelf production fixture</html>');
  await writeFile(join(dir, 'app.js'), 'console.log("fixture")');
  const request = await fixture(t, { staticDirectory: dir });
  for (const path of ['/']) {
    const result = await request(path);
    assert.equal(result.status, 200);
    assert.match(await result.text(), /BookShelf production fixture/);
    assert.match(result.headers.get('cache-control'), /no-cache/);
  }
  assert.equal((await request('/app.js')).status, 200);
  for (const path of ['/api/missing', '/api/read/missing']) {
    const result = await request(path);
    assert.equal(result.status, path.startsWith('/api/read') ? 401 : 404);
    assert.match(result.headers.get('content-type'), /application\/json/);
  }
  for (const path of ['/.env', '/server/index.ts', '/data/bookshelf.sqlite', '/missing.js']) {
    assert.equal((await request(path)).status, 404);
  }
  assert.equal((await request('/api/books')).status, 401);
  assert.deepEqual(await (await request('/api/health')).json(), { ok: true });
});

async function exhaustLogin(request, ip) {
  const init = { method: 'POST', headers: { Origin: 'https://kodnovo.ru', 'X-BookShelf-Request': '1', 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: '{}' };
  for (let i = 0; i < 10; i++) assert.equal((await request('/api/auth/login', init)).status, 400);
  assert.equal((await request('/api/auth/login', init)).status, 429);
  return init;
}

test('trusted proxy separates client rate limits; untrusted forwarding headers cannot bypass them', async t => {
  const trusted = await fixture(t, { trustProxy: ['127.0.0.1/32'] });
  const init = await exhaustLogin(trusted, '198.51.100.10');
  assert.equal((await trusted('/api/auth/login', { ...init, headers: { ...init.headers, 'X-Forwarded-For': '198.51.100.20' } })).status, 400);
  const untrusted = await fixture(t, { trustProxy: ['192.0.2.1/32'] });
  await exhaustLogin(untrusted, '198.51.100.10');
  assert.equal((await untrusted('/api/auth/login', { ...init, headers: { ...init.headers, 'X-Forwarded-For': '198.51.100.20' } })).status, 429);
});
