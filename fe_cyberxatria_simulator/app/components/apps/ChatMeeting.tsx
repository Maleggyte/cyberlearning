import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { MTM_DEMO_USER } from '../../../shared/mtmIdentity';
import type { ChatContactItem } from '../../types/scenario';
import ControlIcon from '../ControlIcon';
import styles from './ChatApp.module.css';

export const MEETING_TABS = {
  recap: 'Ringkasan', attendance: 'Kehadiran', rooms: 'Ruang kecil', board: 'Papan tulis', notes: 'Catatan',
} as const;
export type MeetingTab = keyof typeof MEETING_TABS;
export type Meeting = {
  openSince?: string;
  history: { joined: string; left: string }[];
  rooms: string[];
  room?: string;
  board: string[];
  notes: string;
  notesAdded?: boolean;
};
export const EMPTY_MEETING: Meeting = { history: [], rooms: [], board: [], notes: '' };

export function meetingTime() {
  return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export default function ChatMeeting({ tab, state, update }: {
  tab: MeetingTab;
  state: Meeting;
  update: (change: (before: Meeting) => Meeting) => void;
}) {
  const [roomName, setRoomName] = useState('');

  function addRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = roomName.trim();
    if (!name || state.rooms.some(room => room.toLocaleLowerCase() === name.toLocaleLowerCase())) return;
    update(before => ({ ...before, rooms: [...before.rooms, name] }));
    setRoomName('');
  }

  return <section className={styles.areaPage} aria-label={MEETING_TABS[tab]}>
    <h3>{MEETING_TABS[tab]}</h3>
    {tab === 'recap' && <><div className={styles.statRow}>
      <div><strong>{state.history.length + Number(Boolean(state.openSince))}</strong><span>Sesi</span></div>
      <div><strong>{state.rooms.length}</strong><span>Ruang kecil</span></div>
      <div><strong>{state.board.length}</strong><span>Catatan papan</span></div>
    </div>{state.history.length ? <ul className={styles.dataList}>{state.history.map((visit, i) => <li key={i}>
      <ControlIcon name="video" /><span>Sesi {i + 1}</span><small>{visit.joined} – {visit.left}</small></li>)}</ul>
      : <p className={styles.areaNote}>{state.openSince ? `Sesi dimulai pukul ${state.openSince}.` : 'Riwayat akan muncul setelah Anda bergabung dalam rapat simulasi.'}</p>}</>}
    {tab === 'attendance' && <ul className={styles.dataList}>
      {state.openSince && <li><ControlIcon name="users" /><span>{MTM_DEMO_USER.name}</span><small>Hadir sejak {state.openSince}</small></li>}
      {state.history.map((visit, i) => <li key={i}><ControlIcon name="users" /><span>{MTM_DEMO_USER.name}</span><small>{visit.joined} – {visit.left}</small></li>)}
      {!state.openSince && state.history.length === 0 && <li>Belum ada kehadiran yang tercatat.</li>}
    </ul>}
    {tab === 'rooms' && <>
      <form className={styles.areaForm} onSubmit={addRoom}><input aria-label="Nama ruang" placeholder="Nama ruang" value={roomName} maxLength={48} onChange={event => setRoomName(event.target.value)} />
        <button type="submit" className={styles.primary} disabled={!roomName.trim() || state.rooms.length >= 12}><ControlIcon name="plus" /> Buat ruang</button></form>
      <ul className={styles.dataList}>{state.rooms.map(room => <li key={room}><ControlIcon name="users" /><span>{room}</span>
        <button type="button" className={styles.action} aria-pressed={state.room === room} onClick={() => update(before => ({ ...before, room: before.room === room ? undefined : room }))}>
          {state.room === room ? 'Keluar dari ruang' : 'Masuk ruang'}</button></li>)}</ul>
    </>}
    {tab === 'board' && <>
      <button type="button" className={styles.action} disabled={state.board.length >= 12} onClick={() => update(before => ({ ...before, board: [...before.board, ''] }))}><ControlIcon name="plus" /> Tambah tempelan</button>
      <div className={styles.board}>{state.board.map((note, i) => <div className={styles.sticky} key={i}>
        <button type="button" className={styles.icon} aria-label={`Hapus tempelan ${i + 1}`} onClick={() => update(before => ({ ...before, board: before.board.filter((_, index) => index !== i) }))}><ControlIcon name="close" /></button>
        <textarea aria-label={`Tempelan ${i + 1}`} placeholder="Tulis ide" value={note} maxLength={240} onChange={event => {
          const value = event.target.value;
          update(before => ({ ...before, board: before.board.map((text, index) => index === i ? value : text) }));
        }} />
      </div>)}</div>
    </>}
    {tab === 'notes' && <textarea className={styles.meetingNotes} aria-label="Catatan rapat" placeholder="Tulis agenda atau catatan rapat" value={state.notes} maxLength={4000} onChange={event => {
      const value = event.target.value;
      update(before => ({ ...before, notes: value }));
    }} />}
  </section>;
}

export function MeetingPanel({ contact, state, onJoin, onLeave, onClose }: {
  contact: ChatContactItem; state: Meeting; onJoin: () => void; onLeave: () => void; onClose: () => void;
}) {
  const [mic, setMic] = useState(false);
  const [camera, setCamera] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { panel.current?.querySelector('button')?.focus(); }, []);
  return <div ref={panel} className={styles.meetingPanel} role="dialog" aria-modal="true" aria-label="Kontrol rapat" onKeyDown={event => {
    if (event.key !== 'Tab') return;
    const items = Array.from(event.currentTarget.querySelectorAll('button'));
    const first = items[0];
    const last = items.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>
    <div className={styles.panelTitle}><strong>{state.openSince ? 'Rapat sedang berjalan' : 'Gabung rapat simulasi'}</strong>
      <button type="button" className={styles.icon} aria-label="Tutup kontrol rapat" onClick={onClose}><ControlIcon name="close" /></button></div>
    <p>{contact.name}{state.openSince ? ` · sejak ${state.openSince}` : ''}</p>
    <div className={styles.controlRow}>
      <button type="button" className={styles.action} aria-pressed={mic} onClick={() => setMic(value => !value)}><ControlIcon name="mic" /> Mikrofon {mic ? 'aktif' : 'mati'}</button>
      <button type="button" className={styles.action} aria-pressed={camera} onClick={() => setCamera(value => !value)}><ControlIcon name="video" /> Kamera {camera ? 'aktif' : 'mati'}</button>
      <button type="button" className={styles.primary} onClick={state.openSince ? onLeave : onJoin}>{state.openSince ? 'Keluar dari rapat' : 'Gabung sekarang'}</button>
    </div>
  </div>;
}
