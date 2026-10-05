import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { openReadDatabase } from './database.ts';
import { readLibrary, readSummary } from './library-read.ts';
import { replyToMessage } from './telegram-replies.ts';
import type { TelegramMessage } from './telegram-replies.ts';
import { telegramCall, TelegramError } from './telegram-api.ts';

const controller = new AbortController();
process.once('SIGINT', () => controller.abort());
process.once('SIGTERM', () => controller.abort());

async function run() {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const idText = process.env.TELEGRAM_ALLOWED_USER_ID ?? '';
  const allowedId = Number(idText);
  if (!token || !/^\d+:[A-Za-z0-9_-]{20,}$/.test(token) || !/^\d+$/.test(idText) || !Number.isSafeInteger(allowedId) || allowedId <= 0) {
    throw new Error('Сначала выполните npm.cmd run telegram:setup для настройки токена и Telegram ID.');
  }
  const me = await telegramCall<{ username: string }>(token, 'getMe', {}, controller.signal);
  const webhook = await telegramCall<{ url: string }>(token, 'getWebhookInfo', {}, controller.signal);
  if (webhook.url) throw new Error('У бота настроен webhook. Для BookShelf нужен бот без webhook; настройка не изменена.');
  const db = openReadDatabase();
  const checkpoint = fileURLToPath(new URL(`../data/telegram-offset-${token.split(':')[0]}.json`, import.meta.url));
  let offset = 0;
  try {
    try {
      const saved = JSON.parse(readFileSync(checkpoint, 'utf8'));
      if (Number.isSafeInteger(saved.offset) && saved.offset >= 0) offset = saved.offset;
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('Не удалось прочитать позицию Telegram. Проверьте локальный файл offset в data/.'); }
    console.log(`Бот @${me.username} запущен. Доступ разрешён одному Telegram ID. Остановка: Ctrl+C.`);
    let backoff = 1000;
    while (!controller.signal.aborted) {
      try {
        const updates = await telegramCall<Array<{ update_id: number; message?: TelegramMessage }>>(token, 'getUpdates', { offset, timeout: 25, allowed_updates: ['message'] }, controller.signal);
        for (const update of updates) {
          const replies = update.message ? replyToMessage(update.message, allowedId, { books: (query, status) => readLibrary(db, query, status), summary: () => readSummary(db) }) : null;
          if (replies && update.message) {
            try {
              for (const text of replies) await telegramCall(token, 'sendMessage', { chat_id: update.message.chat.id, text, link_preview_options: { is_disabled: true } }, controller.signal);
            } catch (error) { if (!(error instanceof TelegramError && error.code === 403)) throw error; }
          }
          offset = update.update_id + 1;
          writeFileSync(checkpoint + '.tmp', JSON.stringify({ offset }), { mode: 0o600 });
          renameSync(checkpoint + '.tmp', checkpoint);
        }
        backoff = 1000;
      } catch (error) {
        if (controller.signal.aborted) break;
        if (error instanceof TelegramError && [401, 404, 409].includes(error.code)) throw error;
        if (!(error instanceof TelegramError)) throw new Error('Не удалось сохранить состояние бота. Проверьте доступ к data/.');
        console.error('Telegram временно недоступен. Повторяем подключение.');
        await delay(Math.max(backoff, error.retryAfter * 1000), undefined, { signal: controller.signal });
        backoff = Math.min(backoff * 2, 30000);
      }
    }
  } finally { db.close(); }
}

run().catch(error => {
  if (controller.signal.aborted) return;
  console.error(error instanceof TelegramError ? error.message : error instanceof Error && !error.message.includes('https://') ? error.message : 'Не удалось запустить бота. Проверьте настройки.');
  process.exitCode = 1;
});
