'use client';

import { useEffect, useRef } from 'react';
import type { AppWindow, Skin, WindowId } from '../store/windowStore';
import type { ScenarioConfig } from '../types/scenario';
import { getPointsEvaluation } from '../../shared/scenario';
import { SCENARIO_JSON_SCHEMA } from '../../shared/scenarioValidation';
import { downloadJson } from '../services/scenarioExport';
import { AppIcon } from './WinIcons';
import styles from './DesktopPanel.module.css';

type Props = { skin: Skin; onClose: () => void } & (
  | { view: 'windows'; windows: AppWindow[]; activeId: WindowId | null; onSelect: (id: WindowId) => void }
  | { view: 'brief'; scenario: ScenarioConfig; score: number; completedSteps: string[]; imported?: ScenarioConfig }
);

export default function DesktopPanel(props: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imported = props.view === 'brief' ? props.imported : undefined;
  const points = props.view === 'brief' ? getPointsEvaluation(props.scenario) : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function close() {
    dialogRef.current?.close();
    props.onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.panel}
      data-skin={props.skin}
      aria-labelledby="desktop-panel-title"
      onClick={event => event.stopPropagation()}
      onCancel={event => {
        event.preventDefault();
        close();
      }}
    >
      <header className={styles.header}>
        <h2 id="desktop-panel-title">{props.view === 'windows' ? 'Tampilan tugas' : 'Panduan skenario'}</h2>
        <button type="button" className={styles.close} aria-label="Tutup panel" onClick={close}>×</button>
      </header>

      {props.view === 'windows' ? (
        props.windows.length ? (
          <ul className={styles.windows}>
            {props.windows.map(win => (
              <li key={win.id}>
                <button type="button" className={styles.window} onClick={() => {
                  close();
                  props.onSelect(win.id);
                }}>
                  <AppIcon id={win.id} skin={props.skin} size={26} />
                  <span>
                    <strong>{win.title}</strong>
                    <small>{win.isMinimized ? 'Diminimalkan' : win.id === props.activeId ? 'Aktif' : 'Terbuka'}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className={styles.body}>Belum ada aplikasi yang terbuka.</p>
      ) : (
        <div className={styles.body}>
          <h3>{props.scenario.metadata.title}</h3>
          <p>{props.scenario.metadata.description}</p>
          <h4>Tujuan latihan</h4>
          <ul className={styles.objectives}>
            {props.scenario.metadata.objectives?.map((objective, index) => <li key={index}>{objective}</li>)}
          </ul>
          {points && <div className={styles.score}>
            <div>Skor saat ini <strong>{props.score}/{points.maximum}</strong></div>
            <div>Target kelulusan <strong>{points.threshold}</strong></div>
          </div>}
          {props.scenario.evaluation?.mode === 'non_scoring' && props.scenario.evaluation.required_steps.length > 0 && <>
            <h4>Tahap wajib</h4>
            <ul className={styles.objectives}>
              {props.scenario.evaluation.required_steps.map(step => <li key={step.id}>
                {step.label} · {props.completedSteps.includes(step.id) ? 'Selesai' : 'Belum selesai'}
              </li>)}
            </ul>
          </>}
          <div className={styles.exports}>
            <button type="button" onClick={() => downloadJson(SCENARIO_JSON_SCHEMA, 'scenario.schema.json')}>Unduh Skema JSON</button>
            {imported && <button type="button" onClick={() => downloadJson(
              { $schema: './scenario.schema.json', ...imported }, `${imported.scenario_id}.json`,
            )}>Unduh Skenario JSON</button>}
          </div>
        </div>
      )}
    </dialog>
  );
}
