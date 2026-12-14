'use client';

import type { ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { BROWSER_HTML_MAX_LENGTH, parseBrowserPageHtml } from '../../shared/browserPageHtml';
import { BROWSER_PAGE_THEMES } from '../../shared/scenario';
import { asObject, type Draft } from './adminData';
import styles from './admin.module.css';

export const contentApps = ['mail', 'browser', 'chat', 'explorer', 'terminal'] as const;
export type ContentApp = typeof contentApps[number];
const items = (value: unknown) => Array.isArray(value) ? value.map(asObject) : [];
const text = (value: unknown) => typeof value === 'string' ? value : '';
const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const risk = (category: string) => ({ id: id('risiko'), category });

function TextField({ label, value, change, multiline, placeholder }: {
  label: string; value: unknown; change: (value: string) => void; multiline?: boolean; placeholder?: string;
}) {
  return <label className={styles.field}>{label}
    {multiline ? <textarea rows={3} value={text(value)} onChange={event => change(event.target.value)} placeholder={placeholder} /> :
      <input value={text(value)} onChange={event => change(event.target.value)} placeholder={placeholder} />}
  </label>;
}

function List({ title, entries, create, change, children }: {
  title: string; entries: Draft[]; create: () => Draft; change: (entries: Draft[]) => void;
  children: (entry: Draft, update: (entry: Draft) => void) => ReactNode;
}) {
  return <div className={styles.stack}>
    {entries.map((entry, index) => <article className={styles.simpleItem} key={text(entry.id) || index}>
      <div className={styles.fieldHeading}><h3>{title} {index + 1}</h3>
        <button type="button" className={styles.iconButton} aria-label={`Hapus ${title.toLowerCase()} ${index + 1}`}
          onClick={() => change(entries.filter((_, position) => index !== position))}><Trash2 size={16} /></button></div>
      {children(entry, updated => change(entries.map((item, position) => index === position ? updated : item)))}
    </article>)}
    <div><button type="button" onClick={() => change([...entries, create()])}><Plus size={16} /> Tambah {title.toLowerCase()}</button></div>
  </div>;
}

function updateRisk(entry: Draft, checked: boolean, category: string) {
  const updated = { ...entry };
  if (checked && asObject(entry.risk).category !== category) updated.risk = risk(category);
  if (!checked && asObject(entry.risk).category === category) delete updated.risk;
  return updated;
}

const browserHtmlExample = '<section>\n  <h2>Judul bagian</h2>\n  <p>Tulis isi bagian di sini.</p>\n</section>';

function BrowserAppearance({ page, update }: { page: Draft; update: (value: Draft) => void }) {
  const appearance = asObject(page.appearance);
  const html = text(appearance.html);
  const parsed = html ? parseBrowserPageHtml(html) : undefined;
  const setAppearance = (key: string, value: string) => {
    const next = { ...appearance };
    if (value.trim()) next[key] = value;
    else delete next[key];
    update({ ...page, appearance: next });
  };

  return <details className={styles.optionalPreview}>
    <summary>Tampilan halaman Browser</summary>
    <div className={styles.fields}>
      <label className={styles.field}>Tata letak
        <select value={text(appearance.layout)} onChange={event => setAppearance('layout', event.target.value)}>
          <option value="">Otomatis</option>
          <option value="article">Artikel</option>
          <option value="portal">Portal</option>
          <option value="sign-in">Gaya login</option>
        </select>
      </label>
      <label className={styles.field}>Tema warna
        <select value={text(appearance.theme)} onChange={event => setAppearance('theme', event.target.value)}>
          <option value="">Bawaan</option>
          {Object.entries(BROWSER_PAGE_THEMES).map(([key, theme]) => <option key={key} value={key}>{theme.label}</option>)}
        </select>
      </label>
      <TextField label="Nama situs (opsional)" value={appearance.site_name} change={name => setAppearance('site_name', name)} />
    </div>
    <details className={styles.optionalPreview} open={html ? true : undefined}>
      <summary>Ubah HTML isi halaman (opsional)</summary>
      <p className={styles.muted}>Jika diisi, HTML menggantikan teks di kolom Isi halaman. Gunakan judul, paragraf, dan daftar dari contoh.</p>
      {!html && <button type="button" onClick={() => setAppearance('html', browserHtmlExample)}>Pakai contoh HTML</button>}
      <label className={styles.field}>HTML isi halaman
        <textarea aria-label="HTML isi halaman" rows={6} maxLength={BROWSER_HTML_MAX_LENGTH} value={html} spellCheck={false}
          onChange={event => setAppearance('html', event.target.value)} />
      </label>
      {parsed && 'error' in parsed && <p role="status">Format HTML {parsed.error} Ikuti struktur dari contoh.</p>}
      {html && <button type="button" onClick={() => setAppearance('html', '')}>Gunakan isi biasa</button>}
    </details>
  </details>;
}

function BrowserContent({ data, change }: { data: Draft; change: (value: Draft) => void }) {
  const pages = Object.entries(asObject(data.pages));
  const replace = (next: [string, unknown][], from?: string, to?: string) => {
    const defaultUrl = text(data.default_url);
    const bookmarks = items(data.bookmarks).map(bookmark => from && to && bookmark.url === from ? { ...bookmark, url: to } : bookmark);
    change({ ...data, pages: Object.fromEntries(next), bookmarks,
      default_url: from && defaultUrl === from ? to ?? next[0]?.[0] ?? '' : defaultUrl || next[0]?.[0] || '' });
  };
  return <div className={styles.stack}>
    {pages.map(([url, raw], index) => {
      const page = asObject(raw);
      const update = (value: Draft) => replace(pages.map(([key, item]) => [key, key === url ? value : item]));
      return <article key={url} className={styles.simpleItem}>
        <div className={styles.fieldHeading}><h3>Halaman {index + 1}</h3><button type="button" className={styles.iconButton} aria-label={`Hapus halaman ${index + 1}`}
          onClick={() => replace(pages.filter(([key]) => key !== url), url)}><Trash2 size={16} /></button></div>
        <div className={styles.fields}>
          <label className={styles.field}>URL<input defaultValue={url} onBlur={event => {
            const value = event.currentTarget.value.trim();
            if (!value || (value !== url && pages.some(([key]) => key === value))) {
              event.currentTarget.value = url;
              return;
            }
            if (value !== url) replace(pages.map(([key, item]) => key === url ? [value, { ...page, url: value }] : [key, item]), url, value);
          }} /></label>
          <TextField label="Judul halaman" value={page.title} change={title => update({ ...page, title })} />
          <TextField label="Isi halaman" value={page.body} multiline change={body => update({ ...page, body,
            summary: !page.summary || page.summary === text(page.body).slice(0, 140) ? body.slice(0, 140) : page.summary })} />
        </div>
        <label className={styles.check}><input type="checkbox" checked={page.is_suspicious === true} onChange={event => {
          const checked = event.target.checked;
          update({ ...updateRisk(page, checked, 'phishing'), is_suspicious: checked,
            ...(checked && (!Array.isArray(page.risk_indicators) || !page.risk_indicators.length) &&
              { risk_indicators: ['Periksa alamat dan sumber halaman ini sebelum melanjutkan.'] }) });
        }} />Halaman palsu</label>
        <BrowserAppearance page={page} update={update} />
      </article>;
    })}
    <div><button type="button" onClick={() => {
      let number = pages.length + 1;
      while (pages.some(([key]) => key === `https://portal-latihan.test/halaman-${number}`)) number++;
      const url = `https://portal-latihan.test/halaman-${number}`;
      replace([...pages, [url, { url, title: '', summary: '', body: '' }]]);
    }}><Plus size={16} /> Tambah halaman</button></div>
  </div>;
}

function TerminalContent({ data, change }: { data: Draft; change: (value: Draft) => void }) {
  const commands = asObject(data.custom_commands);
  const update = (entries: [string, unknown][]) => change({ ...data,
    banner: text(data.banner) || 'Windows Terminal', custom_commands: Object.fromEntries(entries) });
  return <div className={styles.stack}>
    {Object.entries(commands).map(([command, lines]) => <article className={styles.simpleItem} key={command}>
      <div className={styles.fieldHeading}><label className={styles.field}>Perintah<input defaultValue={command} onBlur={event => {
        const name = event.currentTarget.value.trim();
        if (!name || (name !== command && Object.hasOwn(commands, name))) {
          event.currentTarget.value = command;
          return;
        }
        if (name !== command) update(Object.entries(commands).map(([key, value]) => [key === command ? name : key, value]));
      }} /></label><button type="button" className={styles.iconButton} aria-label={`Hapus perintah ${command}`}
        onClick={() => update(Object.entries(commands).filter(([key]) => key !== command))}><Trash2 size={16} /></button></div>
      <TextField label="Hasil perintah" value={Array.isArray(lines) ? lines.join('\n') : ''} multiline placeholder="Satu baris hasil per baris teks"
        change={result => update(Object.entries({ ...commands, [command]: result.split('\n') }))} />
    </article>)}
    <div><button type="button" onClick={() => {
      let number = 1;
      while (Object.hasOwn(commands, `perintah-${number}`)) number++;
      update([...Object.entries(commands), [`perintah-${number}`, []]]);
    }}><Plus size={16} /> Tambah perintah</button></div>
  </div>;
}

export default function SimpleScenarioContent({ app, data, change }: { app: ContentApp; data: Draft; change: (value: Draft) => void }) {
  if (app === 'browser') return <BrowserContent data={data} change={change} />;
  if (app === 'terminal') return <TerminalContent data={data} change={change} />;
  if (app === 'mail') return <List title="Email" entries={items(data.emails)}
    create={() => ({ id: id('email'), from_name: '', from_email: '', subject: '', preview: '', body: '', unread: true, time: '09:00' })}
    change={emails => change({ ...data, emails })}>
    {(email, update) => <>
      <div className={styles.fields}>
        <TextField label="Nama pengirim" value={email.from_name} change={from_name => update({ ...email, from_name })} />
        <TextField label="Alamat pengirim" value={email.from_email} change={from_email => update({ ...email, from_email })} />
        <TextField label="Subjek" value={email.subject} change={subject => update({ ...email, subject })} />
        <TextField label="Isi email" value={email.body} multiline change={body => update({ ...email, body,
          preview: !email.preview || email.preview === text(email.body).slice(0, 140) ? body.slice(0, 140) : email.preview })} />
      </div>
      <label className={styles.check}><input type="checkbox" checked={email.is_phishing === true || asObject(email.risk).category === 'phishing'}
        onChange={event => {
          const entry = { ...email };
          delete entry.is_phishing;
          update(updateRisk(entry, event.target.checked, 'phishing'));
        }} />Email palsu</label>
      <List title="Tautan" entries={items(email.links)} create={() => ({ label: '', url: '' })} change={links => update({ ...email, links })}>
        {(link, changeLink) => <div className={styles.fields}>
          <TextField label="Teks tautan" value={link.label} change={label => changeLink({ ...link, label })} />
          <TextField label="URL tautan" value={link.url} change={url => changeLink({ ...link, url })} />
        </div>}
      </List>
    </>}
  </List>;
  if (app === 'chat') return <List title="Kontak" entries={items(data.contacts)}
    create={() => ({ id: id('kontak'), name: '', role: '', initials: '', status: 'online',
      messages: [{ id: id('pesan'), sender: '', text: '', time: '09:00', self: false }] })}
    change={contacts => change({ ...data, contacts })}>
    {(contact, update) => <>
      <TextField label="Nama kontak" value={contact.name} change={name => update({ ...contact, name, initials: name.trim().slice(0, 2).toUpperCase(),
        messages: items(contact.messages).map(message => !message.self && (!message.sender || message.sender === contact.name) ? { ...message, sender: name } : message) })} />
      <List title="Pesan" entries={items(contact.messages)}
        create={() => ({ id: id('pesan'), sender: contact.name, text: '', time: '09:00', self: false })}
        change={messages => update({ ...contact, messages })}>
        {(message, changeMessage) => <TextField label="Isi pesan" value={message.text} multiline
          change={body => changeMessage({ ...message, text: body })} />}
      </List>
    </>}
  </List>;
  const folders = asObject(data.folders);
  return <List title="File" entries={items(folders.Documents)}
    create={() => ({ name: '', kind: 'Text Document', content: '', size: '1 KB', modified: '09:00' })}
    change={files => change({ ...data, folders: { ...folders, Documents: files } })}>
    {(file, update) => <>
      <TextField label="Nama file di Documents" value={file.name} change={name => update({ ...file, name })} />
      <TextField label="Isi file" value={file.content} multiline change={content => update({ ...file, content })} />
      <label className={styles.check}><input type="checkbox" checked={file.is_suspicious === true} onChange={event =>
        update({ ...updateRisk(file, event.target.checked, 'malware'), is_suspicious: event.target.checked })} />File berbahaya</label>
    </>}
  </List>;
}
