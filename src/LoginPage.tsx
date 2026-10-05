import { useRef, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { validateLoginFields } from './auth';
import type { LoginErrors } from './auth';
import { apiRequest, ApiClientError, errorMessage } from './api';
import { useApiScope } from './useApiScope';

interface LoginPageProps {
  onLogin: (email: string) => void;
  notice?: string;
}

export function LoginPage({ onLogin, notice }: LoginPageProps): JSX.Element {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const scope = useApiScope();
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const result = validateLoginFields(email, password);
    setErrors(result.errors);

    if (Object.keys(result.errors).length > 0) {
      if (result.errors.email) emailInput.current?.focus();
      else passwordInput.current?.focus();
      return;
    }

    submitting.current = true;
    setBusy(true);
    const signal = scope.current.signal;
    try {
      const data = await apiRequest<{ user: { email: string } }>('/api/auth/login', { method: 'POST', body: { email: result.email, password }, signal });
      if (signal.aborted) return;
      setPassword('');
      onLogin(data.user.email);
    } catch (error) {
      if (signal.aborted) return;
      setErrors({ ...(error instanceof ApiClientError ? error.fields : {}), form: errorMessage(error) });
    } finally {
      submitting.current = false;
      if (!signal.aborted) setBusy(false);
    }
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
        <p className="login-note">Войдите с аккаунтом владельца полки.</p>
        {notice && <p className="login-note" role="status">{notice}</p>}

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
              disabled={busy}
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
              disabled={busy}
              aria-invalid={Boolean(errors.password || errors.form)}
              aria-describedby={errors.password ? 'login-password-error' : errors.form ? 'login-error' : undefined}
              onChange={(event) => setPassword(event.target.value)}
            />
            {errors.password && <p className="field-error" id="login-password-error">{errors.password}</p>}
          </div>
          {errors.form && <p className="field-error" id="login-error" role="alert">{errors.form}</p>}
          <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
        </form>

      </section>
    </main>
  );
}
