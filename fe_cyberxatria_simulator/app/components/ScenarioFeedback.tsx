'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { ScenarioCue } from '../services/scenarioAudio';
import type { Skin } from '../store/windowStore';
import ControlIcon from './ControlIcon';
import styles from './ScenarioFeedback.module.css';

export interface ScenarioResult {
  id: number;
  type: ScenarioCue;
  label: string;
  detail?: string;
  points: number;
  stepOnly?: boolean;
}

interface Props {
  results: ScenarioResult[];
  skin: Skin;
  onDismiss: (id: number) => void;
}

const pointFormat = new Intl.NumberFormat('id-ID', { signDisplay: 'exceptZero', maximumSignificantDigits: 12 });

const threatWindows = [
  ['Ancaman terdeteksi', 'Pemindaian menemukan ancaman baru.'],
  ['Peringatan keamanan', 'Aktivitas mencurigakan terdeteksi.'],
  ['Peringatan malware', 'Berkas simulasi terancam.'],
  ['Peringatan firewall', 'Koneksi tidak dikenal terdeteksi.'],
  ['Peringatan sistem', 'Upaya akses tidak sah terdeteksi.'],
  ['Hasil pemindaian', 'Beberapa ancaman ditemukan.'],
  ['Gangguan browser', 'Tab mencurigakan bermunculan.'],
  ['Perlindungan perangkat', 'Pemeriksaan keamanan diperlukan.'],
] as const;

export default function ScenarioFeedback({ results, skin, onDismiss }: Props) {
  return (
    <div className={styles.stack} data-native-occlusion>
      {results.map(result => <FeedbackItem key={result.id} result={result} skin={skin} onDismiss={onDismiss} />)}
    </div>
  );
}

function FeedbackItem({ result, skin, onDismiss }: Omit<Props, 'results'> & { result: ScenarioResult }) {
  const { id, type, label, detail, points, stepOnly } = result;
  const pointsLabel = `${pointFormat.format(points)} poin`;
  const dialogRef = useRef<HTMLDialogElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const [showWarning, setShowWarning] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      const timer = window.setTimeout(() => onDismiss(id), 3800);
      return () => window.clearTimeout(timer);
    }

    dialog.showModal();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timer = window.setTimeout(() => setShowWarning(true), reduceMotion ? 0 : 1150);
    return () => {
      window.clearTimeout(timer);
      dialog.close();
    };
  }, [id, onDismiss]);

  useEffect(() => {
    if (showWarning) continueRef.current?.focus({ preventScroll: true });
  }, [showWarning]);

  function closeWarning() {
    dialogRef.current?.close();
    onDismiss(id);
  }

  if (type !== 'malware') {
    return (
      <div className={styles.toast} data-skin={skin} role="status">
        <span className={styles.check} aria-hidden="true"><ControlIcon name="check" /></span>
        <div className={styles.toastText}>
          <strong>{stepOnly ? 'Langkah Benar' : points > 0 ? 'Poin bertambah' : 'Langkah benar'}</strong>
          {!stepOnly && <p>{label}</p>}
          {!stepOnly && detail && detail !== label && <p>{detail}</p>}
        </div>
        {!stepOnly && points > 0 && <span className={styles.points}>{pointsLabel}</span>}
      </div>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      data-skin={skin}
      aria-label="Peringatan keamanan simulasi"
      onClick={event => event.stopPropagation()}
      onCancel={event => {
        event.preventDefault();
        closeWarning();
      }}
    >
      <div className={styles.incidentBar}>
        <div className={styles.tabs} aria-hidden="true">
          {threatWindows.map(([title], index) => (
            <div key={title} className={styles.threatTab} style={{ '--order': index } as CSSProperties}>
              <ControlIcon name="shield" /><span>{title}</span><ControlIcon name="close" />
            </div>
          ))}
        </div>
        <button className={styles.close} type="button" aria-label="Tutup simulasi" onClick={closeWarning}><ControlIcon name="close" /></button>
      </div>
      <div className={styles.cascade} aria-hidden="true">
        {threatWindows.map(([title, detail], index) => (
          <div className={styles.threatWindow} key={title} style={{ '--order': index } as CSSProperties}>
            <div className={styles.titleBar}><span>{title}</span><ControlIcon name="close" /></div>
            <div className={styles.threatBody}><span>!</span>{detail}</div>
          </div>
        ))}
      </div>

      {showWarning && (
        <section className={styles.warning}>
          <div className={styles.titleBar}>Keamanan Windows · Simulasi</div>
          <div className={styles.warningBody}>
            <div className={styles.warningHeading}>
              <span aria-hidden="true"><ControlIcon name="shield" /></span>
              <h2 role="alert">VIRUS BERBAHAYA!!!</h2>
            </div>
            <p>{label}{points < 0 && <> <strong className={styles.points}>{pointsLabel}</strong></>}</p>
            {detail && detail !== label && <p>{detail}</p>}
            <button ref={continueRef} type="button" onClick={closeWarning}>Kembali ke skenario</button>
          </div>
        </section>
      )}
    </dialog>
  );
}
