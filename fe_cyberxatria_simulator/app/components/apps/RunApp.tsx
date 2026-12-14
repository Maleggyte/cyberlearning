'use client';

import { useState, type FormEvent } from 'react';
import type { Skin, WindowId } from '../../store/windowStore';
import { AppIcon } from '../WinIcons';
import controls from '../Controls.module.css';
import styles from './RunApp.module.css';

const commands = new Map<string, WindowId>([
  ['cmd', 'terminal'], ['powershell', 'terminal'], ['wt', 'terminal'], ['msedge', 'browser'], ['edge', 'browser'],
  ['explorer', 'explorer'], ['outlook', 'mail'], ['mail', 'mail'], ['teams', 'chat'],
]);
const recentKey = 'sat.run.recent';

function readRecent(): string[] {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(recentKey) ?? '[]');
    return Array.isArray(stored) ? stored.filter((value): value is string => typeof value === 'string' && commands.has(value)) : [];
  } catch { return []; }
}

export default function RunApp({ skin, enabledApps, onClose, onLaunchApp }: {
  skin: Skin; enabledApps: readonly WindowId[]; onClose: () => void; onLaunchApp?: (id: WindowId) => void;
}) {
  const [command, setCommand] = useState(enabledApps.includes('terminal') ? 'cmd' : '');
  const [error, setError] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = command.trim().toLowerCase().replace(/\.exe$/, '');
    const application = commands.get(key);
    if (!application || !enabledApps.includes(application)) { setError(true); return; }
    try { sessionStorage.setItem(recentKey, JSON.stringify([key, ...readRecent().filter(value => value !== key)].slice(0, 6))); } catch { /* Optional session history. */ }
    onLaunchApp?.(application);
    onClose();
  }

  return <form className={`${styles.run} ${controls.theme}`} data-skin={skin} onSubmit={run} onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
  }}>
    <div className={styles.description}><AppIcon id="run" skin={skin} size={27} /><p>Ketik nama aplikasi yang ingin dibuka di simulator.</p></div>
    <div className={styles.field}>
      <label htmlFor="simulator-run-command">Buka</label>
      <input id="simulator-run-command" list="simulator-run-suggestions" autoFocus autoComplete="off" spellCheck={false}
        value={command} aria-invalid={error} aria-describedby={error ? 'simulator-run-error' : undefined}
        onFocus={event => { setRecent(readRecent()); event.currentTarget.select(); }} onChange={event => { setCommand(event.target.value); setError(false); }} />
      <datalist id="simulator-run-suggestions">{[...new Set([...recent, ...commands.keys()])].filter(value => enabledApps.some(app => commands.get(value) === app))
        .map(value => <option value={value} key={value} />)}</datalist>
    </div>
    {error && <p id="simulator-run-error" role="alert" className={styles.error}>Aplikasi itu tidak tersedia di skenario ini.</p>}
    <footer className={styles.actions}>
      <button type="submit" className={`${controls.button} ${styles.launch}`} disabled={!command.trim()}>OK</button>
      <button type="button" className={controls.button} onClick={onClose}>Batal</button>
    </footer>
  </form>;
}
