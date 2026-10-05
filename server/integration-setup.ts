import { randomBytes, randomInt } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { localEnv, saveLocalEnv } from './env-file.ts';
import { telegramCall, TelegramError } from './telegram-api.ts';
import type { TelegramMessage } from './telegram-replies.ts';

async function setup() {
  const action = process.argv[2];
  if (action === 'read-token') {
    saveLocalEnv({ BOOKSHELF_READ_TOKEN: randomBytes(32).toString('hex') });
    console.log('Токен чтения сохранён в .env. Перезапустите API. Предыдущий токен больше не будет действовать после перезапуска.');
    return;
  }
  if (action !== 'telegram') throw new Error('Используйте telegram:setup или read-token:new.');
  let token = localEnv().TELEGRAM_BOT_TOKEN;
  if (!token) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Запустите настройку в обычном интерактивном терминале.');
    const output = new Writable({ write(_chunk, _encoding, done) { done(); } });
    const rl = createInterface({ input: process.stdin, output, terminal: true });
    const abort = new AbortController();
    rl.on('SIGINT', () => abort.abort());
    process.stdout.write('Токен от BotFather (ввод скрыт): ');
    try { token = (await rl.question('', { signal: abort.signal })).trim(); }
    finally { rl.close(); output.destroy(); process.stdout.write('\n'); }
  }
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) throw new Error('Некорректный формат токена.');
  const me = await telegramCall<{username:string}>(token, 'getMe');
  const webhook = await telegramCall<{url:string}>(token, 'getWebhookInfo');
  if (webhook.url) throw new Error('У бота настроен webhook. Настройка не изменена; нужен бот без webhook.');
  const code = String(randomInt(100000, 1000000));
  console.log(`Откройте https://t.me/${me.username} и отправьте сообщение: /setup ${code}`);
  console.log('Ожидаем ваше сообщение до 5 минут. Другой процесс бота должен быть остановлен.');
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.once('SIGINT', cancel);
  let offset = 0;
  try {
    const deadline = Date.now() + 5 * 60 * 1000;
    while (Date.now() < deadline && !controller.signal.aborted) {
      const updates = await telegramCall<Array<{update_id:number;message?:TelegramMessage}>>(token,'getUpdates',{offset,timeout:25,allowed_updates:['message']},controller.signal);
      for (const update of updates) {
        offset = update.update_id + 1;
        const message = update.message;
        if (message?.chat.type === 'private' && message.from && !message.from.is_bot && message.chat.id === message.from.id && message.text?.trim() === `/setup ${code}`) {
          saveLocalEnv({ TELEGRAM_BOT_TOKEN: token, TELEGRAM_ALLOWED_USER_ID: String(message.from.id),
            BOOKSHELF_READ_TOKEN: localEnv().BOOKSHELF_READ_TOKEN ?? randomBytes(32).toString('hex') });
          console.log(`Настройка завершена. Разрешён Telegram ID: ${message.from.id}. Запустите npm.cmd run start:bot.`);
          return;
        }
      }
    }
    throw new Error('Время ожидания истекло. Повторите telegram:setup.');
  } finally { process.removeListener('SIGINT', cancel); }
}

setup().catch(error => {
  console.error(error instanceof TelegramError ? error.message : error instanceof Error && !error.message.includes('https://') ? error.message : 'Не удалось выполнить настройку. Попробуйте снова.');
  process.exitCode = 1;
});
