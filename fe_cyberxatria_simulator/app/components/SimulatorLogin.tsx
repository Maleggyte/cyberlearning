'use client';

import { useState, type FormEvent } from 'react';
import { MTM_DEMO_USER, MTM_TEST_DOMAIN } from '../../shared/mtmIdentity';
import DesktopShell from './DesktopShell';
import styles from './SimulatorLogin.module.css';

const DEMO_PASSWORD = 'MtmDemo123!';

export default function SimulatorLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [invalidCredentials, setInvalidCredentials] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (email.trim().toLowerCase() === MTM_DEMO_USER.email && password === DEMO_PASSWORD) {
      setPassword('');
      setSignedIn(true);
      return;
    }

    setInvalidCredentials(true);
  }

  function fillDemoAccount() {
    setEmail(MTM_DEMO_USER.email);
    setPassword(DEMO_PASSWORD);
    setInvalidCredentials(false);
  }

  if (signedIn) return <DesktopShell />;

  return (
    <main className={styles.screen}>
      <div className={styles.card}>
        <div className={styles.brandPanel}>
          <div className={styles.brand}>
            <span className={styles.mark} aria-hidden="true">
              <span /><span /><span /><span />
            </span>
            Windows OS Simulator
          </div>
          <div className={styles.artwork} aria-hidden="true">
            <div className={styles.window}>
              <span /><span /><span />
            </div>
          </div>
        </div>

        <section className={styles.formPanel} aria-labelledby="login-heading">
          <header className={styles.heading}>
            <h1 id="login-heading">Masuk ke simulator</h1>
            <p>Gunakan akun demo MTM untuk membuka desktop.</p>
          </header>

          <form className={styles.form} onSubmit={handleSubmit}>
            <div className={styles.field}>
              <label htmlFor="login-email">Email</label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                placeholder={`nama@${MTM_TEST_DOMAIN}`}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setInvalidCredentials(false);
                }}
                aria-invalid={invalidCredentials || undefined}
                aria-describedby={invalidCredentials ? 'login-error' : undefined}
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="login-password">Kata sandi</label>
              <div className={styles.passwordField}>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setInvalidCredentials(false);
                  }}
                  aria-invalid={invalidCredentials || undefined}
                  aria-describedby={invalidCredentials ? 'login-error' : undefined}
                  required
                />
                <button type="button" className={styles.togglePassword} onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? 'Sembunyikan' : 'Tampilkan'}
                </button>
              </div>
            </div>

            {invalidCredentials && (
              <p id="login-error" className={styles.error} role="alert">
                Email atau kata sandi salah. Coba gunakan akun demo.
              </p>
            )}

            <button type="submit" className={styles.submit}>Masuk</button>
          </form>

          <div className={styles.demo}>
            <div>
              <h2>Akun demo</h2>
              <dl>
                <div><dt>Email</dt><dd>{MTM_DEMO_USER.email}</dd></div>
                <div><dt>Kata sandi</dt><dd>{DEMO_PASSWORD}</dd></div>
              </dl>
            </div>
            <button type="button" className={styles.fillDemo} onClick={fillDemoAccount}>Isi otomatis</button>
          </div>
        </section>
      </div>
    </main>
  );
}
