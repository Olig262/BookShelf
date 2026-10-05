export class TelegramError extends Error {
  code: number;
  retryAfter: number;
  constructor(code: number, retryAfter = 0) {
    super(code === 401 || code === 404 ? 'Telegram отклонил токен бота.' : code === 409 ? 'У бота уже работает другой polling-процесс или настроен webhook.' : 'Telegram временно недоступен.');
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export async function telegramCall<T>(token: string, method: string, body: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.any([AbortSignal.timeout(35000), ...(signal ? [signal] : [])]),
    });
  } catch {
    signal?.throwIfAborted();
    throw new TelegramError(0);
  }
  let data;
  try { data = await response.json(); } catch { throw new TelegramError(response.status); }
  if (!response.ok || !data.ok) throw new TelegramError(data.error_code ?? response.status, Number(data.parameters?.retry_after) || 0);
  return data.result as T;
}
