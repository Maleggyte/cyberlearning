'use client';

import { createContext, useContext, useId, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { SCENARIO_APPS } from '../../shared/scenario';
import { SCENARIO_JSON_SCHEMA } from '../../shared/scenarioValidation';
import { asObject, label } from './adminData';
import styles from './admin.module.css';

type Schema = {
  type?: string | string[];
  const?: string;
  enum?: string[];
  oneOf?: Schema[];
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  additionalProperties?: Schema | boolean;
  default?: number;
  minimum?: number;
  maximum?: number;
  maxLength?: number;
  pattern?: string;
};

const root = SCENARIO_JSON_SCHEMA as unknown as Schema;
const properties = root.properties!;
const apps = properties.apps_data.properties!;
export const sections = [
  ['metadata', 'Metadata'], ['initial_desktop', 'Desktop'], ['browser', 'Browser'], ['mail', 'Mail'],
  ['chat', 'Teams'], ['explorer', 'Explorer'], ['terminal', 'Terminal'], ['security', 'Keamanan'],
  ['triggers', 'Pemicu'], ['evaluation', 'Evaluasi'],
] as const;
export type Section = typeof sections[number][0];

const guidedConfig = createContext<Record<string, unknown> | null>(null);
const compactEditor = createContext(false);
export function GuidedFields({ config, compact = false, children }: { config: Record<string, unknown>; compact?: boolean; children: ReactNode }) {
  return <guidedConfig.Provider value={config}><compactEditor.Provider value={compact}>{children}</compactEditor.Provider></guidedConfig.Provider>;
}

export const eventNames: Record<string, string> = {
  scenario_started: 'Latihan dimulai', app_opened: 'Membuka aplikasi', url_visited: 'Mengunjungi halaman',
  email_opened: 'Membuka email', email_link_clicked: 'Mengklik tautan email', email_reported: 'Melaporkan email',
  email_replied: 'Membalas email', email_deleted: 'Menghapus email', chat_opened: 'Membuka percakapan',
  chat_replied: 'Membalas percakapan', chat_reported: 'Melaporkan pesan', chat_link_clicked: 'Mengklik tautan Teams',
  file_opened: 'Membuka file', file_downloaded: 'Mengunduh file', file_inspected: 'Memeriksa file',
  file_reported: 'Melaporkan file', terminal_command: 'Menjalankan perintah Terminal', button_clicked: 'Mengklik tombol',
  form_submitted: 'Mengirim formulir', risk_reported: 'Melaporkan risiko', scenario_finished: 'Menyelesaikan latihan',
  website_reported: 'Melaporkan situs', browser_link_clicked: 'Mengklik tautan Browser',
  browser_popup_opened: 'Membuka pop-up Browser', chat_flagged: 'Menandai pesan Teams',
  warning_ignored: 'Mengabaikan peringatan', warning_back: 'Kembali dari peringatan',
  security_checked: 'Memeriksa keamanan', security_changed: 'Mengubah pengaturan keamanan',
  security_reported: 'Melaporkan temuan keamanan',
};
export const actionNames: Record<string, string> = {
  show_notification: 'Tampilkan notifikasi', show_feedback: 'Tampilkan umpan balik', open_app: 'Buka aplikasi',
  add_chat_message: 'Kirim pesan Teams', add_email: 'Kirim email', set_flag: 'Tandai status',
  award_rule: 'Berikan poin', finish: 'Akhiri latihan', passed: 'Lulus', failed: 'Gagal', completed: 'Selesai',
  incident: 'Peringatan insiden', success: 'Langkah benar',
};
const simpleEvents = new Set([
  'scenario_started', 'app_opened', 'email_opened', 'email_link_clicked', 'email_reported', 'url_visited',
  'file_opened', 'file_downloaded', 'terminal_command', 'chat_replied', 'risk_reported', 'scenario_finished',
]);
const groupNames: Record<string, string> = {
  triggers: 'Reaksi', actions: 'Aksi', emails: 'Email', links: 'Tautan', bookmarks: 'Bookmark',
  contacts: 'Kontak', messages: 'Pesan', pages: 'Halaman', folders: 'Folder', rules: 'Aturan poin', required_steps: 'Tahap wajib',
};
type Choice = { value: string; name: string };
const entries = (value: unknown) => Array.isArray(value) ? value.map(asObject) : [];

export function availableTargets(config: Record<string, unknown>, event: unknown): Choice[] | undefined {
  const data = asObject(config.apps_data);
  const desktop = asObject(config.initial_desktop);
  const enabled = Array.isArray(desktop.enabled_apps) ? desktop.enabled_apps : SCENARIO_APPS;
  const triggers = entries(config.triggers).flatMap(trigger => entries(trigger.actions));
  const emails = enabled.includes('mail') ? [...entries(asObject(data.mail).emails),
    ...triggers.filter(action => action.type === 'add_email').map(action => asObject(action.email))] : [];
  const contacts = enabled.includes('chat') ? entries(asObject(data.chat).contacts) : [];
  const messages: Record<string, unknown>[] = enabled.includes('chat') ? [...contacts.flatMap(contact => entries(contact.messages)),
    ...triggers.filter(action => action.type === 'add_chat_message').map(action => ({ ...action, id: action.message_id }))] : [];
  const browser = asObject(data.browser);
  const pages = enabled.includes('browser') ? Object.entries(asObject(browser.pages)).map(([url, page]) => ({ ...asObject(page), url })) : [];
  const files = [...(enabled.includes('explorer') ? Object.values(asObject(asObject(data.explorer).folders)).flatMap(entries) : []),
    ...emails.flatMap(item => entries(item.attachments)), ...messages.flatMap(item => entries(item.attachments)),
    ...pages.flatMap(item => entries(asObject(item).downloads))];
  const picks = (items: Record<string, unknown>[], key = 'id', title = 'title') =>
    items.flatMap(item => typeof item[key] === 'string' && item[key].trim() ? [{ value: item[key], name: String(item[title] || item[key]) }] : []);
  const emailLinks = emails.flatMap(item => entries(item.links).map(link => ({
    ...link, label: [item.subject, link.label].filter(Boolean).join(' — '),
  })));
  const chatLinks = messages.map(item => ({ url: item.action_link, label: item.text }));
  const pageLinks = pages.flatMap(item => entries(asObject(item).links));
  const pageTargets = picks(pages, 'url');
  const pageUrls = new Set(pageTargets.map(page => page.value));
  const linkedUrls = [...picks(emailLinks, 'url', 'label'), ...picks(chatLinks, 'url', 'label'),
    ...(Array.isArray(browser.live_urls) ? browser.live_urls.filter((url): url is string => typeof url === 'string').map(url => ({ value: url, name: url })) : [])];
  const urls = enabled.includes('browser') ? [...pageTargets, ...linkedUrls.filter(target => !pageUrls.has(target.value))] : [];
  switch (event) {
    case 'app_opened':
      return enabled.filter((app): app is string => typeof app === 'string').map(app => ({ value: app, name: label(app) }));
    case 'email_opened': case 'email_reported': case 'email_replied': case 'email_deleted': return picks(emails, 'id', 'subject');
    case 'email_link_clicked': return picks(emailLinks, 'url', 'label');
    case 'chat_opened': case 'chat_replied': return picks(contacts, 'id', 'name');
    case 'chat_reported': case 'chat_flagged': return picks(messages, 'id', 'text');
    case 'chat_link_clicked': return picks(chatLinks, 'url', 'label');
    case 'url_visited': case 'website_reported': case 'warning_ignored': case 'warning_back': return urls;
    case 'browser_link_clicked': return picks(pageLinks, 'url', 'label');
    case 'file_opened': case 'file_downloaded': case 'file_inspected': case 'file_reported': return picks(files, 'name', 'name');
    case 'terminal_command': return enabled.includes('terminal')
      ? Object.keys(asObject(asObject(data.terminal).custom_commands)).map(value => ({ value, name: value })) : [];
    case 'button_clicked': return picks([...emails, ...pages, ...messages].flatMap(item => entries(asObject(item).buttons)), 'id', 'label');
    case 'form_submitted': return picks(pages.map(item => asObject(asObject(item).form)), 'id', 'id');
    case 'risk_reported': return picks([...emails, ...pages, ...messages, ...files].map(item => {
      const record = asObject(item);
      return { ...asObject(record.risk ?? asObject(record.download).risk), title: record.subject || record.title || record.name || record.text };
    }));
    default: return undefined;
  }
}

const flowActionSchema = properties.triggers.items!.properties!.actions.items!;
export const flowActionTypes = flowActionSchema.oneOf!.map(choice => choice.properties!.type.const!);

export function newFlowAction(type: string) {
  const choice = flowActionSchema.oneOf!.find(item => item.properties?.type.const === type);
  if (!choice) return undefined;
  const action = asObject(initialEntry(choice, 'actions', true));
  if (type === 'show_notification') action.app = 'Simulator';
  return action;
}

export function FlowActionFields({ action, change }: { action: Record<string, unknown>; change: (value: Record<string, unknown>) => void }) {
  const choice = flowActionSchema.oneOf!.find(item => item.properties?.type.const === action.type);
  return choice && <ObjectFields schema={choice} value={action} onChange={value => change(asObject(value))} />;
}

function initialEntry(schema: Schema, name: string, guided: boolean) {
  const initial = defaultValue(schema);
  if (!guided || !initial || typeof initial !== 'object' || Array.isArray(initial)) return initial;
  const entry = asObject(initial);
  const createId = (prefix: string) => `${prefix.replaceAll('_', '-')}-${crypto.randomUUID().slice(0, 8)}`;
  if (Object.hasOwn(entry, 'id')) entry.id = createId(name);
  if (entry.type === 'add_chat_message') entry.message_id = `pesan-${crypto.randomUUID().slice(0, 8)}`;
  if (entry.type === 'add_email') entry.email = { ...asObject(entry.email), id: createId('email'), time: '09:00' };
  if (name === 'rules') Object.assign(entry, { label: 'Langkah benar', description: 'Peserta melakukan tindakan yang dipilih.', points: 10, event: 'email_opened' });
  if (name === 'required_steps') Object.assign(entry, { label: 'Tahap wajib', event: 'email_opened' });
  if (name === 'emails' || name === 'messages') entry.time = '09:00';
  return entry;
}

function defaultValue(schema: Schema): unknown {
  if (schema.const !== undefined) return schema.const;
  if (schema.oneOf) return defaultValue(schema.oneOf[0]);
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'array') return [];
  if (schema.type === 'boolean') return false;
  if (schema.type === 'number' || schema.type === 'integer') return schema.default ?? schema.minimum ?? 0;
  if (schema.type === 'object') return Object.fromEntries((schema.required ?? []).map(key => [key, defaultValue(schema.properties![key])]));
  if (schema.pattern === '^#[0-9a-fA-F]{6}$') return '#00d4ff';
  return '';
}

type FieldProps = { name: string; schema: Schema; value: unknown; onChange: (value: unknown) => void; optional?: boolean; title?: string; choices?: Choice[] };

function ArrayField({ name, schema, value, onChange, title }: FieldProps) {
  const guided = useContext(guidedConfig) !== null;
  const items = Array.isArray(value) ? value : [];
  const itemSchema = schema.items!;
  function move(index: number, delta: number) {
    const next = items.slice();
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    onChange(next);
  }
  return <div className={styles.collection}>
    <div className={styles.fieldHeading}><span>{title ?? label(name)} <small>{items.length}</small></span>
      <button type="button" onClick={() => onChange([...items, initialEntry(itemSchema, name, guided)])}><Plus size={15} /> Tambah{guided && groupNames[name] ? ` ${groupNames[name].toLowerCase()}` : ''}</button></div>
    {items.map((item, index) => {
      const obj = asObject(item);
      const caption = obj.title || obj.subject || obj.name || obj.label ||
        (guided && typeof obj.event === 'string' && (eventNames[obj.event] ?? label(obj.event))) ||
        (guided && typeof obj.type === 'string' && (actionNames[obj.type] ?? label(obj.type))) ||
        (guided ? obj.text : obj.id || obj.type || obj.text) || `Entri ${index + 1}`;
      const controls = <div className={styles.rowActions}>
        {['triggers', 'actions'].includes(name) && <>
          <button type="button" className={styles.iconButton} disabled={index === 0} aria-label={`Naikkan ${label(name)} ${index + 1}`} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
          <button type="button" className={styles.iconButton} disabled={index === items.length - 1} aria-label={`Turunkan ${label(name)} ${index + 1}`} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
        </>}
        <button type="button" className={styles.iconButton} aria-label={`Hapus ${label(name)} ${index + 1}`}
          onClick={() => onChange(items.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
      </div>;
      const field = <Field name={name} title={`${label(name)} ${index + 1}`} schema={itemSchema} value={item}
        onChange={next => onChange(items.map((current, i) => i === index ? next : current))} />;
      return itemSchema.properties || itemSchema.oneOf || itemSchema.items
        ? <details key={index} className={styles.item}>
            <summary><ChevronRight size={16} /><span>{String(caption)}</span></summary>
            <div className={styles.itemBody}>{field}<div className={styles.end}>{controls}</div></div>
          </details>
        : <div key={index} className={styles.inlineField}>{field}{controls}</div>;
    })}
  </div>;
}

function RecordField({ name, schema, value, onChange }: FieldProps) {
  const guided = useContext(guidedConfig) !== null;
  const values = Object.entries(asObject(value));
  const itemSchema = schema.additionalProperties as Schema;
  const add = () => {
    let index = 1;
    const makeKey = () => name === 'pages' ? `https://portal-latihan.test/halaman-${index}` : name === 'folders' ? `Folder ${index}` : `perintah-${index}`;
    while (values.some(([key]) => key === makeKey())) index++;
    const key = makeKey();
    const initial = defaultValue(itemSchema);
    onChange(Object.fromEntries([...values, [key, name === 'pages' ? { ...asObject(initial), url: key } : initial]]));
  };
  return <div className={styles.collection}>
    <div className={styles.fieldHeading}><span>{label(name)} <small>{values.length}</small></span><button type="button" onClick={add}><Plus size={15} />
      Tambah{guided && groupNames[name] ? ` ${groupNames[name].toLowerCase()}` : ''}</button></div>
    {values.map(([key, item]) => <details className={styles.item} key={key}>
      <summary><ChevronRight size={16} /><span>{key}</span></summary>
      <div className={styles.itemBody}>
        <label className={styles.field}>{name === 'pages' ? 'URL halaman' : 'Nama'}<input defaultValue={key} onChange={event => event.currentTarget.setCustomValidity('')}
          onBlur={event => {
            const control = event.currentTarget;
            const changed = control.value.trim();
            if (changed === key) return;
            if (!changed || values.some(([current]) => current === changed)) {
              control.setCustomValidity('Masukkan nama yang unik.');
              control.reportValidity();
              control.value = key;
              control.setCustomValidity('');
              return;
            }
            onChange(Object.fromEntries(values.map(([current, entry]) => current !== key ? [current, entry] :
              [changed, name === 'pages' ? { ...asObject(entry), url: changed } : entry])));
          }} /></label>
        <Field name={name} schema={name === 'pages' ? { ...itemSchema,
          properties: Object.fromEntries(Object.entries(itemSchema.properties ?? {}).filter(([field]) => field !== 'url')) } : itemSchema}
          value={item} onChange={next => onChange(Object.fromEntries(values.map(([current, entry]) => [current, current === key ? next : entry])))} />
        <div className={styles.end}><button type="button" onClick={() => onChange(Object.fromEntries(values.filter(([current]) => current !== key)))}>
          <Trash2 size={15} /> Hapus entri
        </button></div>
      </div>
    </details>)}
  </div>;
}

function ObjectFields({ schema, value, onChange }: Omit<FieldProps, 'name'>) {
  const config = useContext(guidedConfig);
  const compact = useContext(compactEditor);
  const object = asObject(value);
  return <div className={styles.fields}>
    {Object.entries(schema.properties ?? {}).filter(([key, field]) => key !== 'is_phishing' && field.const === undefined &&
      (!compact || !['when', 'once', 'max_awards', 'feedback_message'].includes(key)) &&
      (!config || !['id', 'message_id'].includes(key))).map(([key, field]) => (
      <Field key={key} name={key} schema={key === 'target' && object.event === 'app_opened' ? { enum: [...SCENARIO_APPS] } : field}
        title={config && key === 'event' ? 'Ketika peserta' : undefined}
        choices={config && key === 'target' ? availableTargets(config, object.event) :
          config && compact && key === 'url' && object.type === 'open_app' && object.app === 'browser' ? availableTargets(config, 'url_visited') :
          config && key === 'contact_id' ? entries(asObject(asObject(config.apps_data).chat).contacts)
            .flatMap(contact => typeof contact.id === 'string' ? [{ value: contact.id, name: String(contact.name || contact.id) }] : []) : undefined}
        value={object[key]} optional={!schema.required?.includes(key)}
        onChange={next => {
          const updated = { ...object };
          if (next === undefined) delete updated[key];
          else updated[key] = next;
          if (config && key === 'event' && next !== object.event) delete updated.target;
          if (config && key === 'body' && typeof next === 'string') {
            for (const preview of ['preview', 'summary']) {
              const oldPreview = typeof object.body === 'string' ? object.body.trim().slice(0, 140) : '';
              if (Object.hasOwn(object, preview) && (!object[preview] || object[preview] === oldPreview)) updated[preview] = next.trim().slice(0, 140);
            }
          }
          onChange(updated);
        }} />
    ))}
  </div>;
}

function Field({ name, title, schema, value, onChange, optional, choices }: FieldProps) {
  const id = useId();
  const guided = useContext(guidedConfig) !== null;
  const compact = useContext(compactEditor);
  const display = title ?? label(name);
  if (schema.oneOf) {
    const type = asObject(value).type;
    const choice = schema.oneOf.find(item => item.properties?.type.const === type) ?? schema.oneOf[0];
    return <div className={styles.fields}>
      <label className={styles.field}>{guided && name === 'actions' ? 'Maka lakukan' : 'Jenis'}
        <select aria-label={guided && name === 'actions' ? 'Maka lakukan' : 'Jenis'} value={String(type ?? choice.properties?.type.const)} onChange={event =>
          onChange(initialEntry(schema.oneOf!.find(item => item.properties?.type.const === event.target.value)!, name, guided))}>
          {schema.oneOf.map(item => {
            const option = item.properties?.type.const ?? '';
            return <option key={option} value={option}>{guided ? actionNames[option] ?? label(option) : option}</option>;
          })}
        </select>
      </label>
      <ObjectFields schema={choice} value={value} onChange={onChange} />
    </div>;
  }
  const collection = schema.type === 'array' || schema.type === 'object';
  if (optional && collection) return <div className={styles.optional}>
    <div className={styles.fieldHeading}><span>{display}</span>
      <button type="button" onClick={() => onChange(value === undefined ? initialEntry(schema, name, guided) : undefined)}>
        {value === undefined ? <><Plus size={15} /> Tambah</> : <><Trash2 size={15} /> Hapus</>}
      </button></div>
    {value !== undefined && <Field name={name} schema={schema} value={value} onChange={onChange} />}
  </div>;
  if (schema.items) return <ArrayField {...{ name, title, schema, value, onChange }} />;
  if (schema.type === 'object') {
    return typeof schema.additionalProperties === 'object' ? <RecordField {...{ name, schema, value, onChange }} /> :
      <ObjectFields {...{ schema, value, onChange }} />;
  }
  if (Array.isArray(schema.type)) {
    const type = typeof value === 'number' || typeof value === 'boolean' ? typeof value : 'string';
    return <div className={styles.fields}>
      <label className={styles.field}>Tipe {display}<select value={type} onChange={event => onChange(defaultValue({ type: event.target.value }))}>
        {schema.type.map(option => <option key={option} value={option}>{({ string: 'Teks', number: 'Angka', boolean: 'Boolean' } as Record<string, string>)[option]}</option>)}
      </select></label>
      <Field name={name} schema={{ ...schema, type }} value={value} onChange={onChange} />
    </div>;
  }
  if (schema.type === 'boolean') return <label className={styles.check}><input type="checkbox" checked={value === true}
    onChange={event => onChange(event.target.checked)} />{display}</label>;
  const change = (raw: string) => onChange(raw === '' && optional ? undefined : schema.type === 'number' || schema.type === 'integer'
    ? raw === '' ? '' : Number(raw) : raw);
  const multiline = ['body', 'text', 'description', 'content', 'html', 'risk_explanation', 'login_description'].includes(name);
  const color = schema.pattern === '^#[0-9a-fA-F]{6}$';
  const colorPicker = color && <input aria-label={`Pilih warna ${display}`} type="color"
    value={typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : '#00d4ff'} onChange={event => change(event.target.value)} />;
  return <label className={styles.field} htmlFor={id}>
    {display}
    {choices ? <select id={id} aria-label={display} value={String(value ?? '')} onChange={event => change(event.target.value)}>
      <option value="">{name === 'target' ? 'Semua target' : 'Pilih…'}</option>
      {typeof value === 'string' && value && !choices.some(choice => choice.value === value) && <option value={value}>{value}</option>}
      {[...new Map(choices.map(item => [item.value, item])).values()].map(item => <option key={item.value} value={item.value}>{item.name}</option>)}
    </select> : schema.enum ? <select id={id} aria-label={display} value={String(value ?? '')} onChange={event => change(event.target.value)}>
      <option value="">Pilih…</option>{schema.enum.filter(option => !compact || name !== 'event' || value === option || simpleEvents.has(option)).map(option => <option key={option} value={option}>{
        name === 'event' ? guided ? eventNames[option] ?? label(option) : option : guided ? actionNames[option] ?? label(option) : label(option)}</option>)}
    </select> : multiline ? <textarea id={id} rows={name === 'html' ? 6 : 3} value={String(value ?? '')}
      maxLength={schema.maxLength} onChange={event => change(event.target.value)} /> :
      <span className={color ? styles.colorField : undefined}><input id={id} type={['integer', 'number'].includes(String(schema.type)) ? 'number' : 'text'}
        step={schema.type === 'number' ? 'any' : undefined} min={schema.minimum} max={schema.maximum}
        maxLength={schema.maxLength} value={String(value ?? '')} onChange={event => change(event.target.value)} />{colorPicker}</span>}
  </label>;
}

function CompactRules({ rules, config, change }: { rules: unknown; config: Record<string, unknown>; change: (value: unknown) => void }) {
  const values = entries(rules);
  const fields = properties.evaluation.properties!.rules.items!.properties!;
  const update = (index: number, rule: Record<string, unknown>) => change(values.map((item, position) => position === index ? rule : item));
  return <div className={styles.collection}>
    <div className={styles.fieldHeading}><h3>Aturan poin</h3><button type="button" onClick={() => change([...values, {
      ...asObject(initialEntry(properties.evaluation.properties!.rules.items!, 'rules', true)), event: '',
    }])}><Plus size={16} /> Tambah aturan</button></div>
    {!!values.length && <div className={styles.tableWrap}><table>
      <thead><tr><th>Tindakan</th><th>Target</th><th>Poin</th><th><span className="sr-only">Aksi</span></th></tr></thead>
      <tbody>{values.map((rule, index) => <tr key={String(rule.id)}>
        <td><Field name="event" title={`Ketika peserta · ${index + 1}`} schema={fields.event} value={rule.event}
          onChange={event => {
            const next = { ...rule, event, label: eventNames[String(event)] ?? 'Langkah benar' };
            delete (next as Record<string, unknown>).target;
            update(index, next);
          }} /></td>
        <td><Field name="target" title={`Target · ${index + 1}`} schema={fields.target} choices={availableTargets(config, rule.event)}
          value={rule.target} optional onChange={target => update(index, { ...rule, target })} /></td>
        <td><Field name="points" title={`Poin · ${index + 1}`} schema={{ ...fields.points, minimum: 0 }} value={rule.points}
          onChange={points => {
            const amount = typeof points === 'number' ? Math.max(0, points) : points;
            update(index, { ...rule, points: amount, type: amount === 0 ? 'penalty' : 'positive' });
          }} /></td>
        <td><button type="button" className={styles.iconButton} aria-label={`Hapus aturan ${index + 1}`}
          onClick={() => change(values.filter((_, position) => position !== index))}><Trash2 size={16} /></button></td>
      </tr>)}</tbody>
    </table></div>}
  </div>;
}

export function ScenarioFields({ section, config, change }: { section: Section; config: Record<string, unknown>; change: (config: Record<string, unknown>) => void }) {
  const guided = useContext(guidedConfig) !== null;
  const compact = useContext(compactEditor);
  const desktop = asObject(config.initial_desktop);
  const applicationData = asObject(config.apps_data);
  if (section === 'metadata') return <>
    <div className={styles.fields}>
      <Field name="scenario_id" schema={properties.scenario_id} value={config.scenario_id} onChange={value => change({ ...config, scenario_id: value })} />
      <label className={styles.field}>Versi skema<input value={String(config.schema_version ?? '1.0')} readOnly /></label>
      <Field name="os_version" schema={properties.os_version} value={config.os_version} onChange={value => change({ ...config, os_version: value })} />
    </div>
    <ObjectFields schema={properties.metadata} value={config.metadata} onChange={value => change({ ...config, metadata: value })} />
  </>;
  if (section === 'initial_desktop') {
    const enabled = Array.isArray(desktop.enabled_apps) ? desktop.enabled_apps : SCENARIO_APPS;
    const toggle = (name: string, app: string, checked: boolean) => {
      const list = name === 'enabled_apps' ? enabled : Array.isArray(desktop[name]) ? desktop[name] : [];
      const changed = { ...desktop, [name]: checked ? [...list, app] : list.filter(item => item !== app) };
      if (name === 'enabled_apps' && Array.isArray(changed.enabled_apps) && !changed.enabled_apps.length) {
        delete changed.enabled_apps;
        change({ ...config, initial_desktop: changed });
        return;
      }
      if (name === 'enabled_apps' && !checked) for (const field of ['open_windows', 'desktop_icons']) {
        if (Array.isArray(changed[field])) changed[field] = changed[field].filter(item => item !== app);
      }
      if (!Array.isArray(changed.open_windows) || !changed.open_windows.includes(changed.focused_window)) delete changed.focused_window;
      change({ ...config, initial_desktop: changed });
    };
    return <div className={styles.fields}>
      {['enabled_apps', 'open_windows', 'desktop_icons'].map(name => <fieldset key={name} className={styles.collection}>
        <legend>{label(name)}</legend><div className={styles.checkList}>{SCENARIO_APPS.map(app => (
          <label key={app} className={styles.check}><input type="checkbox" disabled={name !== 'enabled_apps' && !enabled.includes(app)}
            checked={name === 'enabled_apps' ? enabled.includes(app) : Array.isArray(desktop[name]) && desktop[name].includes(app)}
            onChange={event => toggle(name, app, event.target.checked)} />{label(app)}</label>
        ))}</div>
        {name === 'enabled_apps' && <div className={styles.fieldHeading}>
          <p className={styles.muted}>Tanpa pembatasan, semua aplikasi tersedia di simulator.</p>
          <button type="button" disabled={desktop.enabled_apps === undefined} onClick={() => {
            const changed = { ...desktop };
            delete changed.enabled_apps;
            change({ ...config, initial_desktop: changed });
          }}>Aktifkan semua</button>
        </div>}
      </fieldset>)}
      <Field name="focused_window" schema={{ enum: Array.isArray(desktop.open_windows) ? desktop.open_windows : [] }} optional
        value={desktop.focused_window} onChange={value => {
          const changed = { ...desktop };
          if (value) changed.focused_window = value;
          else delete changed.focused_window;
          change({ ...config, initial_desktop: changed });
        }} />
      <Field name="notifications" schema={properties.initial_desktop.properties!.notifications} value={desktop.notifications}
        onChange={value => change({ ...config, initial_desktop: { ...desktop, notifications: value } })} />
    </div>;
  }
  if (section === 'evaluation') {
    const legacy = asObject(config.scoring_rules);
    const evaluation = asObject(config.evaluation ?? { mode: 'scoring', maximum: legacy.max_score, threshold: legacy.passing_score, rules: legacy.rules });
    const setEvaluation = (value: unknown) => {
      if (compact && config.scoring_rules !== undefined) {
        const points = asObject(value);
        change({ ...config, scoring_rules: { max_score: points.maximum, passing_score: points.threshold, rules: points.rules } });
        return;
      }
      const updated = { ...config, evaluation: value };
      delete (updated as Record<string, unknown>).scoring_rules;
      change(updated);
    };
    const fields = properties.evaluation.properties!;
    const scored = evaluation.mode === 'scoring';
    return <div className={styles.fields}>
      {!guided && <Field name="mode" schema={fields.mode} value={evaluation.mode} onChange={next => {
        if (next === evaluation.mode || !next) return;
        setEvaluation(next === 'scoring' ? { mode: next, maximum: 100, threshold: 70, rules: [] } : { mode: next, required_steps: [] });
      }} />}
      {config.scoring_rules !== undefined && !compact && <p className={styles.muted}>Mengedit evaluasi akan mengonversi aturan format lama ke format terbaru.</p>}
      {scored && <p className={styles.muted}>{compact ? 'Isi poin untuk tindakan benar. Gunakan 0 jika tindakan hanya perlu umpan balik.' :
        'Aturan tanpa event dijalankan lewat aksi award_rule. Gunakan 0 poin pada tindakan salah yang hanya perlu umpan balik.'}</p>}
      {scored ? <>
        {(compact ? ['maximum', 'threshold'] : ['maximum', 'threshold', 'rules']).map(key => <Field key={key} name={key} schema={fields[key]} value={evaluation[key]}
          onChange={value => setEvaluation({ ...evaluation, [key]: value })} />)}
        {compact && <CompactRules rules={evaluation.rules} config={config} change={rules => setEvaluation({ ...evaluation, rules })} />}
      </> :
        <Field name="required_steps" schema={fields.required_steps} value={evaluation.required_steps}
          onChange={value => setEvaluation({ ...evaluation, required_steps: value })} />}
    </div>;
  }
  if (section === 'triggers') return <>
    <p className={styles.muted}>{guided ? 'Pilih tindakan dan konten yang sesuai, lalu tambahkan aksi yang dijalankan simulator.' :
      'Target laporan risiko memakai ID risiko. Target tombol memakai ID tombol, dan target kunjungan memakai URL.'}</p>
    <Field name="triggers" schema={properties.triggers} value={config.triggers} onChange={value => change({ ...config, triggers: value })} />
  </>;
  return <Field name={section} optional={section === 'security'} schema={apps[section]} value={applicationData[section]} onChange={value => {
    const updated = { ...applicationData };
    if (value === undefined) delete updated[section];
    else if (section === 'browser' && guided) {
      const browser = asObject(value);
      const pages = asObject(browser.pages);
      const previousPages = asObject(asObject(applicationData.browser).pages);
      const previousUrl = browser.default_url;
      const replacedPage = typeof previousUrl === 'string' && Object.hasOwn(previousPages, previousUrl) && !Object.hasOwn(pages, previousUrl);
      updated[section] = { ...browser, default_url: !previousUrl || replacedPage ? Object.keys(pages)[0] ?? '' : previousUrl };
    } else updated[section] = value;
    change({ ...config, apps_data: updated });
  }} />;
}
