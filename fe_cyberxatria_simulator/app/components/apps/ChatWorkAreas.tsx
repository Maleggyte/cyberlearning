import { useState, type FormEvent, type ReactNode } from 'react';
import type { ChatContactItem } from '../../types/scenario';
import ControlIcon from '../ControlIcon';
import type { Meeting } from './ChatMeeting';
import styles from './ChatApp.module.css';

export const CHAT_AREAS = {
  activity: { label: 'Aktivitas', icon: 'bell' }, chat: { label: 'Chat', icon: 'chat' }, teams: { label: 'Tim', icon: 'users' },
  tasks: { label: 'Tugas', icon: 'task' }, calendar: { label: 'Kalender', icon: 'calendar' }, calls: { label: 'Panggilan', icon: 'call' },
  drive: { label: 'OneDrive', icon: 'cloud' }, assistant: { label: 'Copilot', icon: 'help' }, library: { label: 'SharePoint', icon: 'channels' },
  store: { label: 'Katalog', icon: 'store' },
} as const;
export type ChatArea = keyof typeof CHAT_AREAS;
export const OPTIONAL_AREAS = ['drive', 'assistant', 'library'] as const;
type Props = {
  area: Exclude<ChatArea, 'chat'>;
  contacts: ChatContactItem[];
  unread: (contact: ChatContactItem) => boolean;
  openChat: (contact: ChatContactItem) => void;
  openMeeting: (contact: ChatContactItem) => void;
  meetings: ReadonlyMap<string, Meeting>;
  files: ReactNode[];
  links: ReactNode[];
  hiddenAreas: ReadonlySet<ChatArea>;
  toggleArea: (area: ChatArea) => void;
};
const TIPS = [
  { label: 'Periksa pesan mendesak', text: 'Cek identitas pengirim lewat kanal resmi. Verifikasi permintaan mendesak secara terpisah sebelum membagikan data atau melakukan tindakan.' },
  { label: 'Periksa tautan', text: 'Lihat tujuan tautan sebelum membukanya. Cocokkan domain dengan alamat resmi yang sudah Anda kenal.' },
  { label: 'Laporkan pesan', text: 'Gunakan menu titik tiga pada pesan dan pilih Laporkan pesan. Simpan bukti sesuai petunjuk latihan.' },
];

export default function ChatWorkAreas({ area, contacts, unread, openChat, openMeeting, meetings, files, links, hiddenAreas, toggleArea }: Props) {
  const [tasks, setTasks] = useState<{ id: number; label: string; done: boolean }[]>([]);
  const [taskLabel, setTaskLabel] = useState('');
  const [events, setEvents] = useState<{ id: number; label: string; date: string }[]>([]);
  const [eventLabel, setEventLabel] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [tip, setTip] = useState<number | null>(null);

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!taskLabel.trim()) return;
    setTasks(before => [...before, { id: before.length + 1, label: taskLabel.trim(), done: false }]);
    setTaskLabel('');
  }

  function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eventLabel.trim() || !eventDate) return;
    setEvents(before => [...before, { id: before.length + 1, label: eventLabel.trim(), date: eventDate }]);
    setEventLabel('');
    setEventDate('');
  }

  const inbox = contacts.filter(contact => contact.messages.some(message => !message.self));

  return <section className={styles.areaPage} aria-label={CHAT_AREAS[area].label}>
    <header className={styles.areaHeading}><span className={styles.sharedIcon}><ControlIcon name={CHAT_AREAS[area].icon} /></span>
      <h2>{CHAT_AREAS[area].label}</h2></header>
    {area === 'activity' && <ul className={styles.dataList}>{inbox.length ? inbox.map(contact => {
      const message = contact.messages.findLast(item => !item.self)!;
      return <li key={contact.id}><ControlIcon name="bell" /><span><strong>{contact.name}</strong><small>{message.text}</small></span>
        {unread(contact) && <small>Baru</small>}<button type="button" className={styles.action} onClick={() => openChat(contact)}>Buka chat</button></li>;
    }) : <li>Belum ada aktivitas percakapan.</li>}</ul>}
    {area === 'teams' && <ul className={styles.dataList}>{contacts.length ? contacts.map(contact => <li key={contact.id}>
      <ControlIcon name="users" /><span><strong>{contact.name}</strong><small>{contact.role}</small></span>
      <button type="button" className={styles.action} onClick={() => openChat(contact)}>Buka chat</button></li>) : <li>Belum ada kontak tim dalam skenario ini.</li>}</ul>}
    {area === 'tasks' && <>
      <form className={styles.areaForm} onSubmit={addTask}><input aria-label="Judul tugas" placeholder="Judul tugas" value={taskLabel} maxLength={120} onChange={event => setTaskLabel(event.target.value)} />
        <button type="submit" className={styles.primary} disabled={!taskLabel.trim()}><ControlIcon name="plus" /> Tambah tugas</button></form>
      <ul className={styles.dataList}>{tasks.length ? tasks.map(task => <li key={task.id}><label><input type="checkbox" checked={task.done}
        onChange={event => { const done = event.target.checked; setTasks(before => before.map(item => item.id === task.id ? { ...item, done } : item)); }} />{task.label}</label></li>) : <li>Belum ada tugas.</li>}</ul>
    </>}
    {area === 'calendar' && <>
      <form className={styles.areaForm} onSubmit={schedule}>
        <input aria-label="Judul agenda" placeholder="Judul agenda" value={eventLabel} maxLength={120} onChange={event => setEventLabel(event.target.value)} />
        <input type="datetime-local" aria-label="Waktu agenda" value={eventDate} onChange={event => setEventDate(event.target.value)} />
        <button type="submit" className={styles.primary} disabled={!eventLabel.trim() || !eventDate}>Simpan agenda</button>
      </form>
      <ul className={styles.dataList}>{events.length ? [...events].sort((a, b) => a.date.localeCompare(b.date)).map(event => <li key={event.id}>
        <ControlIcon name="calendar" /><span>{event.label}</span><time dateTime={event.date}>{new Date(event.date).toLocaleString('id-ID')}</time></li>) : <li>Belum ada agenda.</li>}</ul>
    </>}
    {area === 'calls' && <ul className={styles.dataList}>{contacts.length ? contacts.map(contact => {
      const state = meetings.get(contact.id);
      return <li key={contact.id}><ControlIcon name="call" /><span><strong>{contact.name}</strong>
        <small>{state?.openSince ? 'Sedang dalam rapat' : state?.history.length ? `${state.history.length} sesi tercatat` : 'Belum ada panggilan'}</small></span>
        <button type="button" className={styles.action} onClick={() => openMeeting(contact)}>{state?.openSince ? 'Buka kontrol rapat' : 'Panggil'}</button></li>;
    }) : <li>Belum ada kontak untuk dipanggil.</li>}</ul>}
    {area === 'drive' && <ul className={styles.dataList}>{files.length ? files : <li>Belum ada berkas dari chat.</li>}</ul>}
    {area === 'library' && <ul className={styles.dataList}>{links.length ? links : <li>Belum ada tautan ruang kerja dari chat.</li>}</ul>}
    {area === 'assistant' && <>
      <p className={styles.areaNote}>Panduan keamanan latihan</p>
      <div className={styles.controlRow}>{TIPS.map((item, i) => <button type="button" className={styles.action} aria-pressed={tip === i} key={item.label} onClick={() => setTip(i)}>{item.label}</button>)}</div>
      {tip !== null && <p className={styles.advice} role="status">{TIPS[tip].text}</p>}
    </>}
    {area === 'store' && <ul className={styles.dataList}>{OPTIONAL_AREAS.map(item => <li key={item}>
      <ControlIcon name={CHAT_AREAS[item].icon} /><span>{CHAT_AREAS[item].label}</span>
      <button type="button" className={styles.action} aria-pressed={!hiddenAreas.has(item)} onClick={() => toggleArea(item)}>
        {hiddenAreas.has(item) ? 'Sematkan di navigasi' : 'Lepas dari navigasi'}</button></li>)}</ul>}
  </section>;
}
