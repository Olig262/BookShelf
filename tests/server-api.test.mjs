import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/database.ts';
import { createOwner } from '../server/owner.ts';

const origin = 'http://127.0.0.1:5174';
const password = 'OnlyForIsolatedApiTests123';
async function fixture(t, options = {}) {
  const db = openDatabase(':memory:');
  await createOwner(db, 'owner@example.local', password);
  const app = createApp(db, { origin, ...options });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = (path, method = 'GET', body, cookie, extra = {}) => fetch(url + path, {
    method, headers: { Origin: origin, 'X-BookShelf-Request': '1', 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...extra },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  });
  const login = () => request('/api/auth/login', 'POST', { email: '  OWNER@EXAMPLE.LOCAL ', password });
  return { db, request, login };
}

test('API requires a session, rejects wrong credentials, and logout revokes cookies', async t => {
  const { db, request, login } = await fixture(t);
  for (const [path, method, body] of [['/api/books','GET'], ['/api/books','POST',{}], ['/api/books/demo-01/status','PATCH',{}], ['/api/auth/me','GET']]) {
    assert.equal((await request(path, method, body)).status, 401);
  }
  const wrong = await request('/api/auth/login','POST',{email:'owner@example.local', password:'wrong'});
  assert.equal(wrong.status, 401);
  assert.equal((await wrong.json()).error.message, 'Неверный email или пароль');
  assert.equal(db.prepare('SELECT count(*) AS n FROM sessions').get().n, 0);
  const success = await login();
  assert.equal(success.status, 200);
  const header = success.headers.get('set-cookie');
  assert.match(header, /HttpOnly/); assert.match(header, /SameSite=Lax/); assert.match(header, /Max-Age=604800/);
  const cookie = header.split(';')[0];
  assert.notEqual(db.prepare('SELECT token_hash FROM sessions').get().token_hash, cookie.split('=')[1]);
  assert.deepEqual(await (await request('/api/auth/me','GET',undefined,cookie)).json(), {user:{email:'owner@example.local'}});
  assert.equal((await request('/api/auth/logout','POST',undefined,cookie)).status, 204);
  assert.equal((await request('/api/books','GET',undefined,cookie)).status, 401);
  assert.equal((await request('/api/auth/logout','POST')).status, 204);
});

test('authenticated book writes validate input, preserve order, and persist in SQLite', async t => {
  const { db, request, login } = await fixture(t);
  const cookie = (await login()).headers.get('set-cookie').split(';')[0];
  const before = await (await request('/api/books','GET',undefined,cookie)).json();
  assert.equal(before.books.length, 8);
  for (const body of [{title:' ',author:'Author',status:'planned'}, {title:'T'.repeat(121),author:'A',status:'planned'}, {title:'T',author:'A'.repeat(81),status:'planned'}, {title:'T',author:'A',status:'unknown'}, {title:'T',author:'A',status:'planned',id:'injected'}]) {
    assert.equal((await request('/api/books','POST',body,cookie)).status, 400);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM books').get().n, 8);
  const created = await request('/api/books','POST',{title:'  Новая книга  ',author:'  Автор  ',status:'planned'},cookie);
  assert.equal(created.status, 201);
  const { book } = await created.json();
  assert.equal(book.title,'Новая книга'); assert.equal(book.author,'Автор');
  const changed = await request(`/api/books/${book.id}/status`,'PATCH',{status:'reading'},cookie);
  assert.equal(changed.status,200);
  const books = (await (await request('/api/books','GET',undefined,cookie)).json()).books;
  assert.equal(books[0].id,book.id); assert.equal(books[0].status,'reading');
  assert.deepEqual(books.slice(1),before.books);
  assert.equal(db.prepare('SELECT status FROM books WHERE id = ?').get(book.id).status,'reading');
  assert.equal((await request('/api/books/missing/status','PATCH',{status:'finished'},cookie)).status,404);
  assert.equal((await request(`/api/books/${book.id}/status`,'PATCH',{status:'bad'},cookie)).status,400);
});

test('CSRF, JSON limits and read tokens cannot bypass book permissions', async t => {
  const { request, login } = await fixture(t);
  const cookie = (await login()).headers.get('set-cookie').split(';')[0];
  const body = {title:'T',author:'A',status:'planned'};
  for (const headers of [{Origin:'https://other.example'}, {Origin:''}, {'X-BookShelf-Request':''}]) {
    assert.equal((await request('/api/books','POST',body,cookie,headers)).status,403);
  }
  assert.equal((await request('/api/books','POST',body,cookie,{'Content-Type':'text/plain'})).status,400);
  assert.equal((await request('/api/books','POST','{broken',cookie)).status,400);
  assert.equal((await request('/api/books','POST',{...body,title:'T'.repeat(17000)},cookie)).status,413);
  assert.equal((await request('/api/books','POST',body,undefined,{Authorization:'Bearer reading-only-token'})).status,401);
});

test('session expiry, Secure cookies, and the login rate limit follow the PRD', async t => {
  let now = Date.now();
  const { request, login } = await fixture(t, { now: () => now, secureCookie: true });
  const success = await login();
  assert.match(success.headers.get('set-cookie'),/Secure/);
  const cookie = success.headers.get('set-cookie').split(';')[0];
  now += 7 * 24 * 60 * 60 * 1000;
  assert.equal((await request('/api/auth/me','GET',undefined,cookie)).status,401);
  for (let i=0;i<10;i++) assert.equal((await request('/api/auth/login','POST',{})).status,400);
  const limited = await request('/api/auth/login','POST',{});
  assert.equal(limited.status,429); assert.equal(limited.headers.get('retry-after'),'900');
  now += 15 * 60 * 1000;
  assert.equal((await login()).status,200);
});
