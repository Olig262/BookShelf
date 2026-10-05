import { useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { demoCredentials, validateDemoLogin } from './auth';
import type { LoginErrors } from './auth';

interface LoginPageProps {
  onLogin: (email: string) => void;
}

export function LoginPage({ onLogin }: LoginPageProps): JSX.Element {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);

  function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateDemoLogin(email, password);
    setErrors(result.errors);

    if (Object.keys(result.errors).length > 0) {
      if (result.errors.email) emailInput.current?.focus();
      else passwordInput.current?.focus();
      return;
    }

    setPassword('');
    onLogin(result.email);
  }

  return (
    <main className="login-page">
      <section className="login-card" aria-labelledby="login-title">
        <header className="login-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <h1>BookShelf</h1>
          </div>
          <p className="subtitle">Личная книжная полка</p>
        </header>
        <h2 id="login-title">Вход в книжную полку</h2>
        <p className="login-note">Учебный вход · настоящая авторизация появится на втором этапе</p>

        <form className="login-form" noValidate onSubmit={submitLogin}>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              ref={emailInput}
              id="login-email"
              type="email"
              autoComplete="username"
              value={email}
              required
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
            {errors.email && <p className="field-error" id="login-email-error">{errors.email}</p>}
          </div>
          <div className="field">
            <label htmlFor="login-password">Пароль</label>
            <input
              ref={passwordInput}
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              required
              aria-invalid={Boolean(errors.password || errors.form)}
              aria-describedby={errors.password ? 'login-password-error' : errors.form ? 'login-error' : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
            {errors.password && <p className="field-error" id="login-password-error">{errors.password}</p>}
          </div>
          {errors.form && <p className="field-error" id="login-error" role="alert">{errors.form}</p>}
          <button className="primary-button" type="submit">Войти</button>
        </form>

        <aside className="demo-credentials" aria-label="Данные для учебного входа">
          <h3>Данные для учебного входа</h3>
          <dl>
            <div><dt>Email</dt><dd><code>{demoCredentials.email}</code></dd></div>
            <div><dt>Пароль</dt><dd><code>{demoCredentials.password}</code></dd></div>
          </dl>
        </aside>
      </section>
    </main>
  );
}
