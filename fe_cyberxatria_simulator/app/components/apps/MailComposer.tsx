import { useRef, useState, type FormEvent } from 'react';
import type { MailAttachment } from '../../types/scenario';
import ControlIcon from '../ControlIcon';
import styles from './MailApp.module.css';

export type Draft = {
  id: string;
  mode: 'new' | 'reply' | 'forward';
  sourceId?: string;
  to: string;
  cc: string;
  bcc: string;
  extra: boolean;
  subject: string;
  body: string;
  attachments: MailAttachment[];
};

const title = { new: 'Email baru', reply: 'Balas email', forward: 'Teruskan email' };
const valid = (line: string) => line.split(/[;,]/).map(value => value.trim()).filter(Boolean).every(value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value));

export default function MailComposer({ draft, update, send, save, discard }: {
  draft: Draft;
  update: (draft: Draft) => void;
  send: (event: FormEvent<HTMLFormElement>) => void;
  save: () => void;
  discard: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const fields = draft.extra ? ['to', 'cc', 'bcc'] as const : ['to'] as const;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.to.split(/[;,]/).some(value => value.trim()) || !valid(draft.to) || !valid(draft.cc) || !valid(draft.bcc)) {
      setError('Masukkan alamat email penerima yang valid. Gunakan titik koma untuk beberapa alamat.');
      return;
    }
    if (!draft.subject.trim() && !draft.body.trim() && !draft.attachments.length) {
      setError('Tambahkan subjek, isi pesan, atau lampiran.');
      return;
    }
    setError('');
    send(event);
  }

  return <form className={styles.composer} onSubmit={submit} onKeyDown={event => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); event.currentTarget.requestSubmit(); }
  }}>
    <div className={styles.composeHeader}>
      <h2>{title[draft.mode]}</h2>
      <button type="button" aria-label="Tutup dan simpan draf" title="Tutup dan simpan draf" className={styles.icon} onClick={save}><ControlIcon name="close" /></button>
    </div>
    {fields.map(key => <div key={key} className={styles.field}>
      <label htmlFor={`mail-${key}`}>{key === 'to' ? 'Kepada' : key === 'cc' ? 'Cc' : 'Bcc'}</label>
      <input id={`mail-${key}`} type="text" inputMode="email" autoFocus={key === 'to' && draft.mode !== 'reply'} autoComplete="off" maxLength={400}
        value={draft[key]} onChange={event => { update({ ...draft, [key]: event.target.value }); setError(''); }} />
      {key === 'to' && <button type="button" className={styles.command} aria-expanded={draft.extra}
        onClick={() => update({ ...draft, extra: !draft.extra })}>Cc/Bcc</button>}
    </div>)}
    <div className={styles.field}>
      <label htmlFor="mail-subject">Subjek</label><input id="mail-subject" value={draft.subject} maxLength={250}
        onChange={event => update({ ...draft, subject: event.target.value })} />
    </div>
    <textarea aria-label="Isi email" autoFocus={draft.mode === 'reply'} placeholder="Tulis pesan…" value={draft.body} maxLength={12000}
      onChange={event => update({ ...draft, body: event.target.value })} />
    {draft.attachments.length > 0 && <div className={styles.attachments} aria-label="Lampiran draf">
      {draft.attachments.map((file, index) => <span key={index}><ControlIcon name="attachment" />{file.name}
        <button type="button" className={styles.icon} aria-label={`Hapus lampiran ${file.name}`}
          onClick={() => update({ ...draft, attachments: draft.attachments.filter((_, offset) => offset !== index) })}><ControlIcon name="close" /></button></span>)}
    </div>}
    <input ref={input} type="file" multiple hidden aria-label="Pilih berkas lampiran" onChange={event => {
      const files = Array.from(event.currentTarget.files ?? []).map(file => ({ name: file.name, size: `${Math.ceil(file.size / 1024)} KB` }));
      update({ ...draft, attachments: [...draft.attachments, ...files].slice(0, 12) });
      event.currentTarget.value = '';
    }} />
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.composeFooter}>
      <button type="submit" className={styles.primary}><ControlIcon name="sent" /> Kirim</button>
      <button type="button" className={styles.command} onClick={() => input.current?.click()}><ControlIcon name="attachment" /> Lampirkan</button>
      <button type="button" className={styles.command} onClick={save}>Simpan draf</button>
      <button type="button" className={`${styles.icon} ${styles.discard}`} aria-label="Buang draf" title="Buang draf" onClick={discard}><ControlIcon name="trash" /></button>
    </div>
    <small className={styles.composeHint}>Pesan latihan tersimpan di simulator.</small>
  </form>;
}
