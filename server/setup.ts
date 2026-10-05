import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { openDatabase } from './database.ts';
import { createOwner, changeOwnerPassword, normalizeOwnerEmail } from './owner.ts';
import { validateNewPassword } from './passwords.ts';

const action = process.argv[2];
const extraArguments = process.argv.slice(3);
const emailArgument = action === 'create-owner' && extraArguments.length === 2 && extraArguments[0] === '--email'
  ? extraArguments[1] : undefined;
if (extraArguments.length && !emailArgument) {
  console.error('Допускается только owner:create -- --email адрес. Пароль вводится интерактивно.');
  process.exit(1);
}
if (!['init', 'create-owner', 'change-password'].includes(action ?? '')) {
  console.error('Используйте db:init, owner:create или owner:password.');
  process.exit(1);
}

async function askCredentials(changePassword: boolean) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Откройте обычный интерактивный терминал. Ввод пароля из файла или аргументов отключён.');
  let hidden = false;
  const output = new Writable({ write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  }});
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  const abort = new AbortController();
  rl.on('SIGINT', () => abort.abort());
  async function question(label: string, secret = false) {
    hidden = secret;
    if (secret) process.stdout.write(label);
    try { return await rl.question(secret ? '' : label, { signal: abort.signal }); }
    finally { if (secret) process.stdout.write('\n'); hidden = false; }
  }
  try {
    let email = emailArgument ? normalizeOwnerEmail(emailArgument) : '';
    while (!changePassword && !email) {
      const value = await question('Email владельца: ');
      try { email = normalizeOwnerEmail(value); }
      catch { console.log('Введите корректный email. Попробуйте снова или нажмите Ctrl+C для отмены.'); }
    }
    if (emailArgument) console.log(`Email владельца: ${email}`);
    while (true) {
      const password = await question('Новый пароль (12–128 символов, ввод скрыт): ', true);
      try { validateNewPassword(password); }
      catch { console.log('Пароль должен содержать от 12 до 128 символов. Попробуйте снова.'); continue; }
      const confirmation = await question('Повторите пароль: ', true);
      if (password !== confirmation) { console.log('Пароли не совпадают. Попробуйте снова.'); continue; }
      return { email, password };
    }
  } finally { rl.close(); output.destroy(); }
}

try {
  const db = openDatabase();
  try {
    if (action === 'init') {
      const result = db.prepare('SELECT count(*) AS count FROM books').get()!;
      console.log(`База готова. Книг: ${result.count}. Повторная инициализация сохраняет данные.`);
    } else {
      const exists = Boolean(db.prepare('SELECT id FROM owner').get());
      if (action === 'create-owner' && exists) throw new Error('Владелец уже существует. Используйте owner:password.');
      if (action === 'change-password' && !exists) throw new Error('Сначала создайте владельца: owner:create.');
      const credentials = await askCredentials(action === 'change-password');
      if (action === 'create-owner') {
        await createOwner(db, credentials.email, credentials.password);
        console.log('Владелец создан. Настоящий вход на сайте подключим на следующем шаге.');
      } else {
        await changeOwnerPassword(db, credentials.password);
        console.log('Пароль изменён. Все сессии отозваны.');
      }
    }
  } finally { db.close(); }
} catch (error) {
  console.error(error instanceof Error && error.name === 'AbortError' ? 'Настройка отменена.' : error instanceof Error ? error.message : 'Не удалось выполнить настройку.');
  process.exitCode = 1;
}
