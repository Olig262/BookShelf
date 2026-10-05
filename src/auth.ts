export const demoCredentials = {
  email: 'demo@bookshelf.local',
  password: 'BookShelfDemo123',
};

export type LoginErrors = Partial<Record<'email' | 'password' | 'form', string>>;

export function validateDemoLogin(email: string, password: string): { email: string; errors: LoginErrors } {
  const normalizedEmail = email.trim().toLowerCase();
  const errors: LoginErrors = {};

  if (!normalizedEmail) errors.email = 'Введите email';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) errors.email = 'Введите корректный email';

  if (!password) errors.password = 'Введите пароль';

  if (!errors.email && !errors.password
    && (normalizedEmail !== demoCredentials.email || password !== demoCredentials.password)) {
    errors.form = 'Неверный email или пароль';
  }

  return { email: normalizedEmail, errors };
}
