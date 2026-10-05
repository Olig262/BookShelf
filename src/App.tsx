import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { LibraryPage } from './LibraryPage';
import { LoginPage } from './LoginPage';
import { apiRequest, ApiClientError, errorMessage } from './api';

export function App(): JSX.Element {
  const [email, setEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loginNotice, setLoginNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setChecking(true);
    setCheckError('');
    apiRequest<{ user: { email: string } }>('/api/auth/me', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setEmail(data.user.email); })
      .catch(error => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiClientError && error.status === 401) setEmail(null);
        else setCheckError(errorMessage(error));
      })
      .finally(() => { if (!controller.signal.aborted) setChecking(false); });
    return () => controller.abort();
  }, [retry]);

  if (checking || checkError) return (
    <main className="login-page"><section className="login-card" aria-live="polite">
      <h1>BookShelf</h1>
      <p className="login-note">{checking ? 'Проверяем вход…' : checkError}</p>
      {!checking && <button className="secondary-button state-retry" onClick={() => setRetry(value => value + 1)}>Повторить</button>}
    </section></main>
  );

  return email === null
    ? <LoginPage notice={loginNotice} onLogin={value => { setLoginNotice(''); setEmail(value); }} />
    : <LibraryPage email={email} onLogout={() => { setLoginNotice(''); setEmail(null); }} onExpired={() => {
      setLoginNotice('Сессия истекла. Войдите снова.'); setEmail(null);
    }} />;
}
