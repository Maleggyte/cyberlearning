'use client';

import { useState } from 'react';
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { ArrowDown, ArrowUp, GripVertical, Play, Plus, Trash2 } from 'lucide-react';
import { SCENARIO_EVENTS, type ScenarioConfig, type ScenarioEvent, type TriggerEventType } from '../../shared/scenario';
import { MAX_PREVIEW_EVENTS } from '../../shared/scenarioValidation';
import { api } from './adminData';
import styles from './admin.module.css';

type Step = ScenarioEvent & { key: number };
type Run = {
  score?: number; max_score?: number; completed_steps?: string[];
  outcome?: { status: string; title: string };
  steps: { event: string; target?: string; score?: number; awarded_rules: string[]; effects: string[]; ignored: boolean }[];
};

function EventRow({ step, edit, remove, move, index, total }: {
  step: Step; edit: (step: Step) => void; remove: () => void; move: (delta: number) => void; index: number; total: number;
}) {
  const { setNodeRef: setDragNode, attributes, listeners } = useDraggable({ id: step.key });
  const { setNodeRef: setDropNode, isOver } = useDroppable({ id: step.key });
  return <div ref={setDropNode} className={styles.eventRow} data-over={isOver}>
    <button type="button" className={styles.grip} ref={setDragNode} {...attributes} {...listeners} aria-label={`Seret event ${index + 1}`}><GripVertical size={16} /></button>
    <span className={styles.stepNumber}>{index + 1}</span>
    <select aria-label={`Event ${index + 1}`} value={step.event} onChange={event => edit({ ...step, event: event.target.value as TriggerEventType })}>
      {SCENARIO_EVENTS.filter(event => event !== 'scenario_started').map(event => <option key={event}>{event}</option>)}
    </select>
    <input aria-label={`Target ${index + 1}`} placeholder="URL, ID, atau nama file" value={step.target ?? ''} onChange={event => edit({ ...step, target: event.target.value })} />
    <div className={styles.rowActions}>
      <button type="button" className={styles.iconButton} aria-label="Naikkan event" disabled={!index} onClick={() => move(-1)}><ArrowUp size={15} /></button>
      <button type="button" className={styles.iconButton} aria-label="Turunkan event" disabled={index === total - 1} onClick={() => move(1)}><ArrowDown size={15} /></button>
      <button type="button" className={styles.iconButton} aria-label="Hapus event" onClick={remove}><Trash2 size={15} /></button>
    </div>
  </div>;
}

export default function ScenarioRunner({ config, fromFlow = false }: { config: ScenarioConfig; fromFlow?: boolean }) {
  const [steps, setSteps] = useState<Step[]>(() => fromFlow
    ? config.triggers.filter(trigger => trigger.event !== 'scenario_started').slice(0, MAX_PREVIEW_EVENTS)
      .map(({ event, target }, index) => ({ event, target, key: index + 1 })) : []);
  const [result, setResult] = useState<Run>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  function move(from: number, to: number) {
    if (from < 0 || to < 0 || from === to) return;
    setSteps(current => {
      const updated = current.slice();
      const [item] = updated.splice(from, 1);
      updated.splice(to, 0, item);
      return updated;
    });
  }
  async function run() {
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const reply = await api<{ data: Run }>('/preview', {
        method: 'POST', body: JSON.stringify({ config, events: steps.map(({ event, target }) => ({ event, target: target || undefined })) }),
      });
      setResult(reply.data);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Preview tidak dapat dijalankan.');
    } finally { setBusy(false); }
  }
  return <div className={styles.stack}>
    <div className={styles.fieldHeading}><div><h2>Urutan tindakan uji</h2><p className={styles.muted}>Simulator memulai latihan terlebih dahulu. Kamu bisa mengubah urutan tindakan uji di bawah.</p></div>
      <button type="button" disabled={busy || steps.length >= MAX_PREVIEW_EVENTS} onClick={() => setSteps(current => [...current,
        { key: Math.max(0, ...current.map(step => step.key)) + 1, event: 'app_opened' }])}><Plus size={16} /> Tambah event</button></div>
    <DndContext sensors={sensors} onDragEnd={({ active, over }) => {
      if (!over) return;
      move(steps.findIndex(step => step.key === active.id), steps.findIndex(step => step.key === over.id));
    }}>
      {steps.map((step, index) => <EventRow key={step.key} step={step} index={index} total={steps.length}
        edit={updated => setSteps(current => current.map(item => item.key === step.key ? updated : item))}
        remove={() => setSteps(current => current.filter(item => item.key !== step.key))}
        move={delta => move(index, index + delta)} />)}
    </DndContext>
    <div><button type="button" className={styles.primary} disabled={busy} onClick={() => void run()}><Play size={16} /> {busy ? 'Menjalankan…' : 'Jalankan uji alur'}</button></div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {result && <section className={styles.stack} aria-live="polite">
      <div className={styles.fieldHeading}><h2>{result.outcome?.title ?? 'Skenario masih berjalan'}</h2>
        <span>{result.score !== undefined ? `Skor ${result.score}/${result.max_score}` :
          `${result.completed_steps?.length ?? 0} tahap selesai`}</span></div>
      <div className={styles.tableWrap}><table><thead><tr><th>Event</th><th>Target</th>
        <th>{result.score === undefined ? 'Hasil' : 'Skor'}</th><th>Aturan dan aksi</th></tr></thead>
        <tbody>{result.steps.map((step, index) => <tr key={index}><td><code>{step.event}</code></td><td>{step.target || '—'}</td>
          <td>{step.ignored ? 'Diabaikan' : step.score ?? 'Diproses'}</td><td>{[...step.awarded_rules, ...step.effects].join(', ') || '—'}</td></tr>)}</tbody>
      </table></div>
    </section>}
  </div>;
}
