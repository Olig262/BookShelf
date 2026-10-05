export async function requestReadApi(base: string, token: string, path: '/books' | '/summary', query = new URLSearchParams()): Promise<unknown> {
  const url = new URL(`/api/read${path}`, base);
  url.search = query.toString();
  let response: Response;
  try {
    response = await fetch(url, { method: 'GET', headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(10000) });
  } catch { throw new Error('API BookShelf недоступен или не ответил за 10 секунд. Проверьте, что сервер запущен.'); }
  if (response.status === 401 || response.status === 403) throw new Error('API BookShelf отклонил токен чтения. Проверьте настройки.');
  if (!response.ok) throw new Error(`API BookShelf вернул ошибку HTTP ${response.status}.`);
  try { return await response.json(); }
  catch { throw new Error('API BookShelf вернул некорректный JSON.'); }
}

export function validateApiUrl(value: string): string {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('BOOKSHELF_API_URL должен содержать только адрес сервера без пути и учётных данных.');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) {
    throw new Error('Для локального API используйте HTTP на localhost, для VPS — HTTPS.');
  }
  return url.origin;
}
