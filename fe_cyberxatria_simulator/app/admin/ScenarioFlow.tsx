'use client';

import { useState } from 'react';
import { DndContext, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { ArrowDown, ArrowUp, Copy, GripVertical, Plus, Trash2 } from 'lucide-react';
import { SCENARIO_APPS, SCENARIO_EVENTS } from '../../shared/scenario';
import { asObject, label, type Draft } from './adminData';
import { actionNames, availableTargets, eventNames, FlowActionFields, flowActionTypes, newFlowAction } from './ScenarioFields';
import styles from './admin.module.css';

const eventGroups = [
  ['Mail', ['email_opened', 'email_link_clicked', 'email_replied', 'email_deleted', 'email_reported'], 'mail'],
  ['Browser', ['url_visited', 'browser_link_clicked', 'browser_popup_opened', 'form_submitted', 'website_reported', 'warning_ignored', 'warning_back'], 'browser'],
  ['Teams', ['chat_opened', 'chat_replied', 'chat_link_clicked', 'chat_flagged', 'chat_reported'], 'chat'],
  ['File', ['file_downloaded', 'file_opened', 'file_inspected', 'file_reported'], undefined],
  ['Terminal', ['terminal_command'], 'terminal'],
  ['Simulator', ['scenario_started', 'scenario_finished', 'app_opened', 'button_clicked', 'risk_reported', 'security_checked', 'security_changed', 'security_reported'], undefined],
] as const;

const eventLabels: Record<string, string> = {
  email_opened: 'Buka pesan', email_link_clicked: 'Klik tautan', email_replied: 'Balas pesan',
  email_deleted: 'Hapus pesan', email_reported: 'Laporkan phishing', url_visited: 'Buka halaman',
  browser_popup_opened: 'Buka pop-up', form_submitted: 'Kirim formulir demo',
};

const basicResponses = [
  { value: '', name: 'Tanpa respons otomatis' },
  { value: 'show_feedback:incident', name: 'Tampilkan alert virus' },
  { value: 'show_feedback:success', name: 'Tampilkan pesan langkah benar' },
  { value: 'show_notification', name: 'Tampilkan notifikasi' },
  { value: 'open_app:mail', name: 'Buka Mail' },
  { value: 'open_app:browser', name: 'Buka halaman Browser' },
  { value: 'finish', name: 'Akhiri skenario' },
];
const otherResponses = [
  ...SCENARIO_APPS.filter(app => app !== 'mail' && app !== 'browser').map(app => ({ value: `open_app:${app}`, name: `Buka ${label(app)}` })),
  ...flowActionTypes.filter(type => !['open_app', 'finish', 'show_feedback', 'show_notification'].includes(type))
    .map(type => ({ value: type, name: actionNames[type] ?? label(type) })),
];
const responseOptions = [...basicResponses, ...otherResponses];

export const flowEntries = (value: unknown) => Array.isArray(value) ? value.map(asObject) : [];
const text = (value: unknown) => typeof value === 'string' ? value : '';
export const eventTitle = (value: unknown) => (eventNames[text(value)] ?? label(text(value))) || 'Pilih tindakan';
const newId = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 12)}`;

export function flowProblems(config: Draft) {
  return flowEntries(config.triggers).flatMap((card, index) => !SCENARIO_EVENTS.some(event => event === card.event)
    ? [`Baris ${index + 1} belum memiliki tindakan. Pilih tindakan pada kolom Ketika.`]
    : card.target === '' && availableTargets(config, card.event) !== undefined
      ? [`Aturan ${index + 1} belum memiliki pilihan untuk tindakan peserta. Pilih satu item atau Semua yang cocok.`] : []);
}

function moveItem<T>(items: T[], from: number, to: number) {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function cloneAction(action: Draft) {
  const copy = structuredClone(action);
  const renewIds = (item: Draft) => {
    if (typeof item.id === 'string') item.id = newId('item');
    for (const button of flowEntries(item.buttons)) if (typeof button.id === 'string') button.id = newId('tombol');
  };
  if (copy.type === 'add_chat_message' && copy.message_id) copy.message_id = newId('pesan');
  if (copy.type === 'add_email') renewIds(asObject(copy.email));
  renewIds(copy);
  return copy;
}

function responseKey(action?: Draft) {
  if (action?.type === 'open_app') return `open_app:${text(action.app)}`;
  if (action?.type === 'show_feedback') return `show_feedback:${text(action.kind)}`;
  return text(action?.type);
}

export function responseTitle(action: Draft) {
  return responseOptions.find(option => option.value === responseKey(action))?.name ?? label(text(action.type));
}

function createResponse(key: string) {
  const [type, choice] = key.split(':');
  const action = newFlowAction(type);
  if (!action) return undefined;
  if (type === 'open_app') action.app = choice;
  if (type === 'show_feedback') Object.assign(action, choice === 'incident'
    ? { kind: choice, title: 'Tindakan berisiko', message: 'Periksa kembali sebelum melanjutkan.' }
    : { kind: choice, title: 'Langkah benar' });
  if (type === 'finish') Object.assign(action, { status: 'completed', title: 'Latihan selesai' });
  return action;
}

function FlowRow({ config, card, index, count, previous, update, move, duplicate, remove, openContent, openJson }: {
  config: Draft; card: Draft; index: number; count: number; previous?: Draft; update: (value: Draft) => void;
  move: (to: number) => void; duplicate: () => void; remove: () => void; openContent: () => void; openJson: () => void;
}) {
  const rowNumber = index + 1;
  const id = `baris:${index}`;
  const { setNodeRef: dropNode, isOver } = useDroppable({ id, data: { index } });
  const { setNodeRef: dragNode, attributes, listeners } = useDraggable({ id, data: { index } });
  const [extra, setExtra] = useState('');
  const actions = flowEntries(card.actions);
  const conditions = flowEntries(card.when);
  const enabledApps = asObject(config.initial_desktop).enabled_apps;
  const visibleEvents = eventGroups.filter(([, events, app]) =>
    !app || !Array.isArray(enabledApps) || enabledApps.includes(app) || events.some(event => event === card.event));
  const targets = availableTargets(config, card.event);
  const targetChoices = targets && [...new Map(targets.map(item => [item.value, item])).values()];
  const mainAction = actions[0];
  const primary = responseKey(mainAction);
  const pages = Object.entries(asObject(asObject(asObject(config.apps_data).browser).pages));
  const destination = text(actions[0]?.url);
  const priorTarget = text(previous?.target);
  const priorIndex = conditions.findIndex(condition => previous && condition.type === 'event_seen' &&
    condition.event === previous.event && text(condition.target) === priorTarget && (condition.min_count === undefined || condition.min_count === 1));
  const setActions = (next: Draft[]) => update({ ...card, actions: next });
  const setPrimary = (action: Draft) => setActions([action, ...actions.slice(1)]);
  const setConditions = (next: Draft[]) => {
    const updated = { ...card };
    if (next.length) updated.when = next;
    else delete updated.when;
    update(updated);
  };

  return <article ref={dropNode} className={styles.flowRule} data-over={isOver} aria-labelledby={`flow-rule-${rowNumber}`}>
    <div className={styles.fieldHeading}>
      <h3 id={`flow-rule-${rowNumber}`}>Aturan {rowNumber}</h3>
      <button type="button" className={styles.iconButton} aria-label={`Hapus aturan ${rowNumber}`} onClick={remove}><Trash2 size={16} /></button>
    </div>
    <div className={styles.flowRuleFields}>
      <div className={styles.stack}>
        <label className={styles.field}>Ketika peserta <select aria-label={`Ketika peserta, aturan ${rowNumber}`} value={text(card.event)} onChange={event => {
          const value = event.target.value;
          const next: Draft = { ...card, event: value };
          delete next.target;
          const choices = availableTargets(config, value);
          if (choices) {
            const values = [...new Set(choices.map(item => item.value))];
            next.target = values.length === 1 ? values[0] : '';
          }
          update(next);
        }}>
          <option value="">Pilih tindakan…</option>
          {visibleEvents.map(([group, events]) => <optgroup key={group} label={group}>
            {events.map(event => <option key={event} value={event}>{group}: {eventLabels[event] ?? eventTitle(event)}</option>)}
          </optgroup>)}
        </select></label>
        {targetChoices && <label className={styles.field}>Berlaku untuk
          <select aria-label={`Berlaku untuk, aturan ${rowNumber}`}
            value={card.target === undefined ? 'all' : `target:${text(card.target)}`} onChange={event => {
              const next = { ...card };
              if (event.target.value === 'all') delete next.target;
              else next.target = event.target.value.slice(7);
              update(next);
            }}>
            {card.target === '' && <option value="target:" disabled>Pilih item…</option>}
            {targetChoices.map(item => <option key={item.value} value={`target:${item.value}`}>{item.name}</option>)}
            {!!card.target && !targetChoices.some(item => item.value === card.target) && <option value={`target:${text(card.target)}`}>{text(card.target)}</option>}
            <option value="all">Semua yang cocok</option>
          </select>
        </label>}
        {targetChoices?.length === 0 && <div className={styles.flowHint}>
          <p>Belum ada item untuk tindakan ini.</p>
          <button type="button" onClick={openContent}>Isi konten</button><button type="button" onClick={openJson}>Editor JSON</button>
        </div>}
      </div>
      <div className={styles.stack}>
        <label className={styles.field}>Maka simulator <select aria-label={`Maka simulator, aturan ${rowNumber}`} value={primary} onChange={event => {
          const action = createResponse(event.target.value);
          if (action) setPrimary(action);
          else setActions([]);
        }}>
          {!!primary && !responseOptions.some(option => option.value === primary) && <option value={primary}>{primary}</option>}
          {basicResponses.map(option => <option key={option.value} value={option.value} disabled={!option.value && actions.length > 1}>{option.name}</option>)}
          <optgroup label="Respons lain">
            {otherResponses.map(option => <option key={option.value} value={option.value}>{option.name}</option>)}
          </optgroup>
        </select></label>
        {primary === 'open_app:browser' && <label className={styles.field}>Halaman tujuan
          <select value={destination} onChange={event => {
            const action = { ...actions[0] };
            if (event.target.value) action.url = event.target.value;
            else delete action.url;
            setPrimary(action);
          }}>
            <option value="">Halaman bawaan Browser</option>
            {destination && !pages.some(([url]) => url === destination) && <option value={destination}>{destination}</option>}
            {pages.map(([url, page]) => <option key={url} value={url}>{text(asObject(page).title) || url}</option>)}
          </select>
        </label>}
        {mainAction?.type === 'show_feedback' && <>
          <label className={styles.field}>Judul respons
            <input maxLength={160} value={text(mainAction.title)} onChange={event => setPrimary({ ...mainAction, title: event.target.value })} />
          </label>
          <label className={styles.field}>Pesan (opsional)
            <textarea rows={2} maxLength={160} value={text(mainAction.message)}
              onChange={event => setPrimary({ ...mainAction, message: event.target.value.trim() ? event.target.value : undefined })} />
          </label>
        </>}
        {mainAction && !['show_feedback', 'open_app', 'finish'].includes(text(mainAction.type)) &&
          <FlowActionFields action={mainAction} change={setPrimary} />}
      </div>
    </div>
    <details className={styles.flowSettings}>
      <summary>Opsi lanjutan{actions.length > 1 ? ` · ${actions.length - 1} respons tambahan` : ''}{conditions.length ? ' · Bersyarat' : ''}</summary>
      <div className={styles.stack}>
        <div className={styles.rowActions}>
          <button type="button" ref={dragNode} {...attributes} {...listeners} className={styles.grip} aria-label={`Seret baris ${rowNumber}`}><GripVertical size={16} /></button>
          <button type="button" className={styles.iconButton} disabled={index === 0} onClick={() => move(index - 1)} aria-label={`Naikkan baris ${rowNumber}`}><ArrowUp size={15} /></button>
          <button type="button" className={styles.iconButton} disabled={index === count - 1} onClick={() => move(index + 1)} aria-label={`Turunkan baris ${rowNumber}`}><ArrowDown size={15} /></button>
          <button type="button" onClick={duplicate}><Copy size={15} /> Duplikat</button>
          <label className={styles.check}><input type="checkbox" checked={card.once === true}
            onChange={event => update({ ...card, once: event.target.checked })} />Jalankan sekali</label>
        </div>
        {previous && <label className={styles.check}><input type="checkbox" checked={priorIndex >= 0} disabled={!previous.event || previous.target === ''}
          onChange={event => setConditions(event.target.checked
            ? [...conditions, { type: 'event_seen', event: previous.event, ...(priorTarget ? { target: priorTarget } : {}) }]
            : conditions.filter((_, position) => position !== priorIndex))} />Setelah tindakan sebelumnya terjadi</label>}
        {conditions.length > 0 && <ul className={styles.flowConditions}>{conditions.map((condition, position) => <li key={position}>
          <span>{condition.type === 'event_seen' ? `Setelah ${eventTitle(condition.event).toLowerCase()}${condition.target ? ` · ${text(condition.target)}` : ''}` : `Kondisi lanjutan ${position + 1}`}</span>
          <button type="button" className={styles.iconButton} aria-label={`Hapus kondisi ${position + 1}`}
            onClick={() => setConditions(conditions.filter((_, other) => other !== position))}><Trash2 size={14} /></button>
        </li>)}</ul>}
        {actions.map((action, position) => <div className={styles.flowAction} key={position}>
          <div className={styles.fieldHeading}><strong>{responseTitle(action)}</strong>
            <div className={styles.rowActions}>
              <button type="button" className={styles.iconButton} disabled={position === 0} aria-label={`Naikkan reaksi ${position + 1}`}
                onClick={() => setActions(moveItem(actions, position, position - 1))}><ArrowUp size={15} /></button>
              <button type="button" className={styles.iconButton} disabled={position === actions.length - 1} aria-label={`Turunkan reaksi ${position + 1}`}
                onClick={() => setActions(moveItem(actions, position, position + 1))}><ArrowDown size={15} /></button>
              <button type="button" className={styles.iconButton} aria-label={`Hapus reaksi ${position + 1}`}
                onClick={() => setActions(actions.filter((_, other) => position !== other))}><Trash2 size={15} /></button>
            </div></div>
          {(position > 0 || action.type === 'open_app' || action.type === 'finish') &&
            <FlowActionFields action={action} change={value => setActions(actions.map((item, other) => position === other ? value : item))} />}
        </div>)}
        <div className={styles.inlineField}><label className={styles.field}>Reaksi tambahan
          <select value={extra} onChange={event => setExtra(event.target.value)}>
            <option value="">Pilih reaksi…</option>
            {responseOptions.filter(option => option.value).map(option => <option key={option.value} value={option.value}>{option.name}</option>)}
          </select></label><button type="button" disabled={!extra} onClick={() => {
            const action = createResponse(extra);
            if (action) setActions([...actions, action]);
            setExtra('');
          }}><Plus size={15} /> Tambah reaksi</button></div>
      </div>
    </details>
  </article>;
}

export default function ScenarioFlow({ config, change, openJson, openContent }: {
  config: Draft; change: (config: Draft) => void; openJson: () => void; openContent: () => void;
}) {
  const cards = flowEntries(config.triggers);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const save = (triggers: Draft[]) => change({ ...config, triggers });
  return <DndContext id="scenario-flow" sensors={sensors} collisionDetection={pointerWithin} onDragEnd={({ active, over }) => {
    const from = active.data.current?.index;
    const to = over?.data.current?.index;
    if (typeof from === 'number' && typeof to === 'number' && from !== to) save(moveItem(cards, from, to));
  }}>
    <div className={styles.flowRules}>
      {!cards.length && <p className={styles.muted}>Tambahkan aturan untuk menghubungkan tindakan peserta dengan reaksi simulator.</p>}
      {cards.map((card, index) => <FlowRow key={text(card.id) || index} config={config} card={card} index={index} count={cards.length}
        previous={cards[index - 1]} update={value => save(cards.map((item, other) => index === other ? value : item))}
        move={to => save(moveItem(cards, index, to))}
        duplicate={() => save([...cards.slice(0, index + 1), { ...structuredClone(card), id: newId('reaksi'),
          actions: flowEntries(card.actions).map(cloneAction) }, ...cards.slice(index + 1)])}
        remove={() => save(cards.filter((_, other) => index !== other))} openContent={openContent} openJson={openJson} />)}
      <div><button type="button" onClick={() => save([...cards, { id: newId('reaksi'), event: '', actions: [] }])}><Plus size={17} /> Tambah aturan</button></div>
    </div>
  </DndContext>;
}
