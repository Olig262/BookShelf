import assert from 'node:assert/strict';
import test from 'node:test';
import { demoCredentials, validateDemoLogin } from '../src/auth.ts';

test('accepts the documented demo credentials', () => {
  assert.deepEqual(validateDemoLogin(demoCredentials.email, demoCredentials.password), {
    email: demoCredentials.email, errors: {},
  });
});

test('normalizes email case and edge spaces', () => {
  const result = validateDemoLogin('  DEMO@BOOKSHELF.LOCAL  ', demoCredentials.password);
  assert.equal(result.email, demoCredentials.email);
  assert.deepEqual(result.errors, {});
});

test('empty email and password produce field errors', () => {
  const result = validateDemoLogin('   ', '');
  assert.equal(result.errors.email, 'Введите email');
  assert.equal(result.errors.password, 'Введите пароль');
});

test('malformed email produces a format error', () => {
  const result = validateDemoLogin('demo@', demoCredentials.password);
  assert.equal(result.errors.email, 'Введите корректный email');
});

test('wrong email and wrong password produce the same pair error', () => {
  assert.equal(validateDemoLogin('other@bookshelf.local', demoCredentials.password).errors.form, 'Неверный email или пароль');
  assert.equal(validateDemoLogin(demoCredentials.email, 'wrong-password').errors.form, 'Неверный email или пароль');
});

test('password is compared exactly without trimming or lowercasing', () => {
  assert.ok(validateDemoLogin(demoCredentials.email, ` ${demoCredentials.password}`).errors.form);
  assert.ok(validateDemoLogin(demoCredentials.email, demoCredentials.password.toLowerCase()).errors.form);
});
