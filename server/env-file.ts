import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const path = fileURLToPath(new URL('../.env', import.meta.url));
export function localEnv(): Record<string, string> {
  try { return parseEnv(readFileSync(path, 'utf8')) as Record<string, string>; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}; throw error; }
}

export function saveLocalEnv(values: Record<string, string>): void {
  let content = '';
  try { content = readFileSync(path, 'utf8'); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const remaining = { ...values };
  const lines = content.split(/\r?\n/).filter(line => {
    const match = /^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=/.exec(line);
    return !match || !(match[1]! in values);
  });
  const additions = Object.entries(remaining).map(([key, value]) => {
    if (!/^[A-Z_][A-Z0-9_]*$/.test(key) || /[\r\n]/.test(value)) throw new Error('Некорректная настройка окружения.');
    return `${key}=${JSON.stringify(value)}`;
  });
  writeFileSync(path + '.tmp', lines.join('\n').trimEnd() + '\n' + additions.join('\n') + '\n', { mode: 0o600 });
  renameSync(path + '.tmp', path);
}
