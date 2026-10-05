import { useState } from 'react';
import type { JSX } from 'react';
import { LibraryPage } from './LibraryPage';
import { LoginPage } from './LoginPage';

export function App(): JSX.Element {
  const [email, setEmail] = useState<string | null>(null);

  return email === null
    ? <LoginPage onLogin={setEmail} />
    : <LibraryPage email={email} onLogout={() => setEmail(null)} />;
}
