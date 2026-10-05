export class ApiClientError extends Error {
  status: number;
  fields: Record<string, string>;
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  options.signal?.throwIfAborted();
  const signal = AbortSignal.any([AbortSignal.timeout(10000), ...(options.signal ? [options.signal] : [])]);
  const method = options.method ?? 'GET';
  let response: Response;
  try {
    response = await fetch(path, {
      method, credentials: 'same-origin', signal,
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-BookShelf-Request': '1' },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    options.signal?.throwIfAborted();
    throw new ApiClientError(0, 'Не удалось связаться с сервером. Проверьте подключение и попробуйте снова.');
  }
  if (response.status === 204) return undefined as T;
  let data;
  try { data = await response.json(); }
  catch { throw new ApiClientError(response.ok ? 0 : response.status, 'Сервер вернул некорректный ответ. Попробуйте снова.'); }
  options.signal?.throwIfAborted();
  if (!response.ok) {
    throw new ApiClientError(response.status, data?.error?.message ?? 'Не удалось выполнить запрос. Попробуйте снова.', data?.error?.fields ?? {});
  }
  return data as T;
}

export const errorMessage = (error: unknown) => error instanceof ApiClientError ? error.message : 'Не удалось выполнить действие. Попробуйте снова.';
