import assert from 'node:assert/strict';
import test from 'node:test';
import { apiRequest, ApiClientError } from '../src/api.ts';

test('API client sends credentials and the required JSON mutation header', async t => {
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/books'); assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers['X-BookShelf-Request'], '1');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), {title:'Book'});
    return new Response(JSON.stringify({book:{id:'1'}}),{status:201});
  });
  assert.deepEqual(await apiRequest('/api/books',{method:'POST',body:{title:'Book'}}),{book:{id:'1'}});
});

test('API client exposes session and field errors without losing their status', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({error:{message:'Проверьте поля',fields:{title:'Введите название'}}}),{status:400}));
  await assert.rejects(apiRequest('/api/books'), error => error instanceof ApiClientError && error.status===400 && error.fields.title==='Введите название');
});

test('logout accepts an empty 204 response', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null,{status:204}));
  assert.equal(await apiRequest('/api/auth/logout',{method:'POST'}), undefined);
});

test('network failures become a retryable error, and aborts remain aborts', async t => {
  t.mock.method(globalThis, 'fetch', async () => {throw new TypeError('Failed to fetch');});
  await assert.rejects(apiRequest('/api/auth/me'), error => error instanceof ApiClientError && error.status===0);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(apiRequest('/api/auth/me',{signal:controller.signal}), error => error.name==='AbortError');
});
