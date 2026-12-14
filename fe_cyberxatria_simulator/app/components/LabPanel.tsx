'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ScenarioAppsData, TriggerEventType } from '../../shared/scenario';
import type { ScenarioSummary } from '../types/scenario';
import styles from './LabPanel.module.css';

export function LabPanel({ title, close, children, open = true }: { title: string; close: () => void; children: ReactNode; open?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const element = dialog.current;
    if (open) element?.showModal();
    return () => element?.close();
  }, [open]);
  return <dialog ref={dialog} aria-labelledby={heading} className={styles.panel}
    onClick={event => event.stopPropagation()} onCancel={event => { event.preventDefault(); close(); }}>
    <header><h2 id={heading}>{title}</h2><button type="button" aria-label="Tutup" onClick={close}>×</button></header>
    {children}
  </dialog>;
}

const difficulty: Record<string, string> = { easy: 'Dasar', medium: 'Menengah', hard: 'Lanjutan' };

export function LabCatalog({ scenarios, start }: { scenarios: ScenarioSummary[]; start: (id: string) => void }) {
  const [selected, setSelected] = useState<string>();
  const scenario = scenarios.find(item => item.id === selected) ?? scenarios[0];
  return <div className={styles.catalogBody}>
    <ul aria-label="Skenario tersedia" className={styles.scenarios}>
      {scenarios.map(item => <li key={item.id}><button type="button" aria-pressed={scenario?.id === item.id}
        onClick={() => setSelected(item.id)}>{item.title}</button></li>)}
    </ul>
    {scenario ? <section className={styles.brief}>
      <h3>{scenario.title}</h3>
      <p className={styles.meta}>{difficulty[scenario.difficulty]} {scenario.estimatedDurationMinutes ? '· ' + scenario.estimatedDurationMinutes + ' menit' : ''}</p>
      <p>{scenario.description}</p>
      <h4>Instruksi</h4>
      <ol>{(scenario.instructions ?? scenario.objectives ?? []).filter(step => step !== scenario.description)
        .map((step, index) => <li key={index}>{step}</li>)}</ol>
      <button className={styles.primary} type="button" onClick={() => start(scenario.id)}>Mulai skenario</button>
    </section> : <p className={styles.brief}>Belum ada skenario yang tersedia.</p>}
  </div>;
}

export function SecurityExercise({ data, onAction }: {
  data: NonNullable<ScenarioAppsData['security']>;
  onAction: (event: TriggerEventType, target: string) => void;
}) {
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<Record<string, boolean>>({});
  const [reported, setReported] = useState<Set<string>>(new Set());
  function inspect(id: string) {
    setChecked(current => new Set(current).add(id));
    onAction('security_checked', id);
  }
  return <div className={styles.security}>
    {data.settings.map(item => {
      const enabled = settings[item.id] ?? item.enabled;
      return <section className={styles.setting} key={item.id}>
        <h3>{item.label}</h3>
        <button type="button" onClick={() => inspect(item.id)}>Periksa pengaturan</button>
        {checked.has(item.id) && <>
          <p>{item.description}</p>
          <label><input type="checkbox" checked={enabled} onChange={event => {
            const next = event.target.checked;
            setSettings(current => ({ ...current, [item.id]: next }));
            onAction('security_changed', item.id + (next ? ':on' : ':off'));
          }} /> Aktifkan {item.label.toLowerCase()}</label>
        </>}
      </section>;
    })}
    {data.activities.map(item => <section className={styles.setting} key={item.id}>
      <h3>{item.title}</h3>
      <button type="button" onClick={() => inspect(item.id)}>Periksa aktivitas</button>
      {checked.has(item.id) && <>
        <p>{item.detail}</p>
        <button type="button" disabled={reported.has(item.id)} onClick={() => {
          setReported(current => new Set(current).add(item.id));
          onAction('security_reported', item.id);
        }}>{reported.has(item.id) ? 'Dilaporkan' : 'Laporkan aktivitas'}</button>
      </>}
    </section>)}
  </div>;
}

