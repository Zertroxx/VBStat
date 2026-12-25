import { useState } from 'react';
import type { FormEvent } from 'react';
import type { SignInResult } from '../account/accounts';

interface LoginScreenProps {
  onSignIn: (email: string, password: string) => Promise<SignInResult>;
  onMenu: (() => void) | null; // null: opublikowana aplikacja, bez pracy bez logowania
}

const PROBLEMS: Record<Exclude<SignInResult, 'ok'>, string> = {
  wrong: 'Nieprawidłowy e-mail lub hasło.',
  offline: 'Nie udało się połączyć z bazą. Sprawdź internet i spróbuj ponownie.',
  failed: 'Nie udało się zalogować. Spróbuj ponownie za chwilę.',
};

// Logowanie admina i statystyków. Kont nie zakłada się w aplikacji.
function LoginScreen({ onSignIn, onMenu }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isSending) {
      return;
    }
    if (!email.trim() || !password) {
      setProblem('Podaj e-mail i hasło.');
      return;
    }
    setProblem(null);
    setIsSending(true);
    const result = await onSignIn(email.trim(), password).catch(() => 'failed' as const);
    setIsSending(false);
    if (result !== 'ok') {
      setProblem(
        result === 'offline' && onMenu
          ? `${PROBLEMS.offline} Mecz możesz rejestrować bez logowania.`
          : PROBLEMS[result]
      );
    }
  }

  return (
    <div className="app">
      <header className="topbar login-topbar">
        {onMenu && (
          <button className="secondary-button" onClick={onMenu}>
            Menu
          </button>
        )}
        <strong className="app-name">VBStat</strong>
      </header>
      <form className="login-form" onSubmit={submit} noValidate>
        <div>
          <h1>Zaloguj się</h1>
          <p>
            Dla admina i statystyków.{' '}
            {onMenu
              ? 'Mecz możesz rejestrować także bez logowania.'
              : 'Mecze i statystyki drużyny obejrzysz bez logowania, z linku od osoby, która je prowadzi.'}
          </p>
        </div>
        <label>
          <span>E-mail</span>
          <input
            type="email"
            name="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <div className="login-password">
          <label htmlFor="login-password">Hasło</label>
          <input
            id="login-password"
            type={isPasswordVisible ? 'text' : 'password'}
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            className="secondary-button"
            aria-label={isPasswordVisible ? 'Ukryj hasło' : 'Pokaż hasło'}
            onClick={() => setIsPasswordVisible(!isPasswordVisible)}
          >
            {isPasswordVisible ? 'Ukryj' : 'Pokaż'}
          </button>
        </div>
        <button type="submit" className="login-submit" disabled={isSending}>
          {isSending ? 'Logowanie…' : 'Zaloguj się'}
        </button>
        {problem && (
          <p className="login-problem" role="alert">
            {problem}
          </p>
        )}
        <p>Konta zakłada admin. Jeśli nie pamiętasz hasła, napisz do niego.</p>
      </form>
    </div>
  );
}

export default LoginScreen;
