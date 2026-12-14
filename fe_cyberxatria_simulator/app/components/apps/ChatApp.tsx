'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { MTM_DEMO_USER } from '../../../shared/mtmIdentity';
import type { Skin } from '../../store/windowStore';
import type { ChatContactItem, ChatMessageItem, ScenarioDownload, TriggerEventType } from '../../types/scenario';
import DownloadButton, { type DownloadControls } from './DownloadButton';
import ScenarioLink from './ScenarioLink';
import ScenarioButtons from './ScenarioButtons';
import ControlIcon from '../ControlIcon';
import ChatMeeting, { EMPTY_MEETING, MEETING_TABS, MeetingPanel, meetingTime, type Meeting, type MeetingTab } from './ChatMeeting';
import ChatWorkAreas, { CHAT_AREAS, OPTIONAL_AREAS, type ChatArea } from './ChatWorkAreas';
import controls from '../Controls.module.css';
import styles from './ChatApp.module.css';

interface Props extends DownloadControls {
  skin: Skin;
  contacts?: ChatContactItem[];
  onTriggerEvent?: (event: TriggerEventType, target?: string) => void;
  onOpenLink: (url: string) => void;
}

type LocalFile = { name: string; size: string };
type Quote = Pick<ChatMessageItem, 'sender' | 'text'>;
type Message = ChatMessageItem & { localFiles?: LocalFile[]; quote?: Quote };
type SentMessage = Message & { after?: string };
type Draft = { text: string; files: LocalFile[]; quote?: Quote };
type Icon = ComponentProps<typeof ControlIcon>['name'];
type Action = { label: string; icon: Icon; run: () => void };
type Menu = { key: string; anchor: HTMLElement; actions: Action[] };
type SharedItem = { type: 'link'; url: string } | { type: 'file'; file: ScenarioDownload } | { type: 'local'; file: LocalFile };
const NO_CONTACTS: ChatContactItem[] = [];
const EMPTY_DRAFT: Draft = { text: '', files: [] };
const FILTERS = { all: 'Semua', unread: 'Belum dibaca', favorites: 'Favorit', unmuted: 'Tidak dibisukan', drafts: 'Draf' } as const;
const SHARED_FILTERS = {
  all: { label: 'Terbaru', icon: 'reset' }, files: { label: 'Berkas', icon: 'file' },
  links: { label: 'Tautan', icon: 'link' }, media: { label: 'Media', icon: 'media' },
} as const;
const STATUS = { online: 'Tersedia', away: 'Sedang pergi', offline: 'Offline' };
const normalized = (value: string) => value.trim().toLocaleLowerCase('id-ID');
const hasDraft = (draft?: Draft) => Boolean(draft && (draft.text.trim() || draft.files.length || draft.quote));
const itemName = (item: SharedItem) => item.type === 'link' ? item.url : item.file.name;
const isMedia = (name: string) => /\.(?:png|jpe?g|gif|webp|svg|avif|mp4|mov|webm|mp3|wav|ogg)$/i.test(name);

function timeline(remote: ChatMessageItem[], sent: SentMessage[]): Message[] {
  const ids = new Set(remote.map(message => message.id));
  const byAnchor = new Map<string | undefined, SentMessage[]>();
  for (const message of sent) {
    const key = message.after && ids.has(message.after) ? message.after : undefined;
    const group = byAnchor.get(key) ?? [];
    group.push(message);
    byAnchor.set(key, group);
  }
  return [...(byAnchor.get(undefined) ?? []), ...remote.flatMap(message => [message, ...(byAnchor.get(message.id) ?? [])])];
}

function sharedContent(message: Message): SharedItem[] {
  return [
    ...(message.action_link ? [{ type: 'link' as const, url: message.action_link }] : []),
    ...(message.attachments ?? []).map(file => ({ type: 'file' as const, file })),
    ...(message.localFiles ?? []).map(file => ({ type: 'local' as const, file })),
  ];
}

function Avatar({ contact }: { contact: ChatContactItem }) {
  return <span className={styles.avatar} aria-hidden="true">{contact.initials}<i data-status={contact.status} /></span>;
}

export default function ChatApp({ skin, contacts = NO_CONTACTS, onTriggerEvent, onOpenLink, onDownload, isDownloaded }: Props) {
  const [selectedId, setSelectedId] = useState(contacts[0]?.id ?? '');
  const [mobileThread, setMobileThread] = useState(false);
  const [tab, setTab] = useState<'messages' | 'shared' | MeetingTab>('messages');
  const [area, setArea] = useState<ChatArea>('chat');
  const [workArea, setWorkArea] = useState<Exclude<ChatArea, 'chat'>>('activity');
  const [hiddenAreas, setHiddenAreas] = useState<Set<ChatArea>>(() => new Set());
  const [meetings, setMeetings] = useState<Map<string, Meeting>>(() => new Map());
  const [meetingContactId, setMeetingContactId] = useState<string | null>(null);
  const [showParticipants, setShowParticipants] = useState(false);
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all');
  const [sharedFilter, setSharedFilter] = useState<keyof typeof SHARED_FILTERS>('all');
  const [query, setQuery] = useState('');
  const [sharedQuery, setSharedQuery] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [muted, setMuted] = useState<Set<string>>(() => new Set());
  const [readThrough, setReadThrough] = useState<Map<string, string>>(() => new Map());
  const [sent, setSent] = useState<Map<string, SentMessage[]>>(() => new Map());
  const [drafts, setDrafts] = useState<Map<string, Draft>>(() => new Map());
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set());
  const [reported, setReported] = useState<Set<string>>(() => new Set());
  const [menu, setMenu] = useState<Menu | null>(null);
  const [notice, setNotice] = useState('');
  const frame = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const attachment = useRef<HTMLInputElement>(null);
  const meetingOpener = useRef<HTMLElement | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  const active = contacts.find(contact => contact.id === selectedId) ?? contacts[0];
  const activeMeeting = (active && meetings.get(active.id)) ?? EMPTY_MEETING;
  const meetingContact = contacts.find(contact => contact.id === meetingContactId);
  const visibleMeeting = (meetingContact && meetings.get(meetingContact.id)) ?? EMPTY_MEETING;
  const draft = (active && drafts.get(active.id)) || EMPTY_DRAFT;
  const threads = useMemo(() => new Map(contacts.map(contact => [contact.id, timeline(contact.messages, sent.get(contact.id) ?? [])])), [contacts, sent]);
  const messages = active ? threads.get(active.id) ?? [] : [];
  const lastMessageId = messages.at(-1)?.id;
  const search = normalized(query);
  const sharedSearch = normalized(sharedQuery);
  const chatList = contacts.filter(contact => {
    if (!choosing && ((filter === 'unread' && !isUnread(contact)) || (filter === 'favorites' && !favorites.has(contact.id)) ||
      (filter === 'unmuted' && muted.has(contact.id)) ||
      (filter === 'drafts' && !hasDraft(drafts.get(contact.id))))) return false;
    return !search || [contact.name, contact.role].some(value => normalized(value).includes(search)) ||
      threads.get(contact.id)?.some(message => normalized(message.text).includes(search));
  });
  const shared = [...messages].reverse().flatMap(message => sharedContent(message).map((item, index) => ({ item, message, index })));
  const visibleShared = shared.filter(({ item }) => {
    if (!normalized(itemName(item)).includes(sharedSearch)) return false;
    if (sharedFilter === 'links') return item.type === 'link';
    if (sharedFilter === 'files') return item.type !== 'link';
    if (sharedFilter === 'media') return item.type !== 'link' && isMedia(item.file.name);
    return true;
  });

  function lastIncoming(contact: ChatContactItem) {
    return contact.messages.findLast(message => !message.self)?.id ?? '';
  }

  function isUnread(contact: ChatContactItem) {
    const latest = lastIncoming(contact);
    return Boolean(latest && readThrough.get(contact.id) !== latest);
  }

  function markRead(contact: ChatContactItem) {
    setReadThrough(current => new Map(current).set(contact.id, lastIncoming(contact)));
  }

  useLayoutEffect(() => {
    if (!menu || !popup.current || !frame.current) return;
    const element = popup.current;
    const anchor = menu.anchor.getBoundingClientRect();
    const area = frame.current.getBoundingClientRect();
    const above = anchor.top - area.top - element.offsetHeight - 4;
    const below = anchor.bottom - area.top + 4;
    element.style.left = `${Math.max(6, Math.min(anchor.right - area.left - element.offsetWidth, area.width - element.offsetWidth - 6))}px`;
    element.style.top = `${Math.max(6, below + element.offsetHeight + 6 <= area.height ? below : above)}px`;
    const focus = requestAnimationFrame(() => element.querySelector('button')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(focus);
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !popup.current?.contains(event.target) && !menu?.anchor.contains(event.target)) setMenu(null);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [menu]);

  useLayoutEffect(() => {
    if (tab === 'messages' && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [tab, active?.id, lastMessageId]);

  function openMenu(event: MouseEvent<HTMLButtonElement>, key: string, actions: Action[]) {
    const anchor = event.currentTarget;
    setMenu(current => current?.key === key ? null : { key, anchor, actions });
  }

  function conversationActions(contact: ChatContactItem): Action[] {
    const id = contact.id;
    return [
      { label: favorites.has(id) ? 'Hapus dari favorit' : 'Tambahkan ke favorit', icon: 'star', run: () => toggle(id, setFavorites) },
      { label: muted.has(id) ? 'Aktifkan notifikasi' : 'Bisukan notifikasi', icon: 'bell', run: () => toggle(id, setMuted) },
      { label: isUnread(contact) ? 'Tandai sudah dibaca' : 'Tandai belum dibaca', icon: 'chat', run: () => {
        if (isUnread(contact)) markRead(contact);
        else setReadThrough(current => new Map(current).set(id, ''));
      } },
    ];
  }

  function select(contact: ChatContactItem) {
    onTriggerEvent?.('chat_opened', contact.id);
    setSelectedId(contact.id);
    setMobileThread(true);
    setChoosing(false);
    setTab('messages');
    setSharedFilter('all');
    setSharedQuery('');
    setShowParticipants(false);
    setMenu(null);
    setNotice('');
    markRead(contact);
    if (choosing) setQuery('');
  }

  function openArea(next: ChatArea) {
    setArea(next);
    if (next !== 'chat') setWorkArea(next);
    setMenu(null);
    setMeetingContactId(null);
  }

  function editMeeting(id: string, change: (before: Meeting) => Meeting) {
    setMeetings(current => new Map(current).set(id, change(current.get(id) ?? EMPTY_MEETING)));
  }

  function showMeeting(id: string, opener?: HTMLElement) {
    meetingOpener.current = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setMenu(null);
    setMeetingContactId(id);
  }

  function closeMeeting() {
    const opener = meetingOpener.current;
    setMeetingContactId(null);
    requestAnimationFrame(() => opener?.focus({ preventScroll: true }));
  }

  function updateDraft(next: Draft) {
    if (!active) return;
    setDrafts(current => new Map(current).set(active.id, next));
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.text.trim();
    if (!active || (!text && !draft.files.length)) return;
    const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const message: SentMessage = { id: `local-chat-${++nextId.current}`, sender: MTM_DEMO_USER.name,
      text, time, self: true, localFiles: draft.files, quote: draft.quote, after: active.messages.at(-1)?.id };
    setSent(current => new Map(current).set(active.id, [...(current.get(active.id) ?? []), message]));
    updateDraft(EMPTY_DRAFT);
    markRead(active);
    setNotice('Pesan terkirim di simulator.');
    onTriggerEvent?.('chat_replied', active.id);
  }

  function openPicker() {
    if (!active) return;
    setTab('messages');
    attachment.current?.click();
  }

  function toggle<T>(id: T, update: (change: (previous: Set<T>) => Set<T>) => void) {
    update(previous => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  function messageActions(message: Message, key: string): Action[] {
    const marked = flagged.has(key);
    return [
      { label: 'Balas pesan', icon: 'reply', run: () => { updateDraft({ ...draft, quote: { sender: message.sender, text: message.text || 'Lampiran' } }); composer.current?.focus(); } },
      ...(!message.self ? [
        { label: marked ? 'Hapus tanda pesan' : 'Tandai pesan', icon: 'flag' as const, run: () => {
          toggle(key, setFlagged);
          if (!marked) onTriggerEvent?.('chat_flagged', message.id);
        } },
        ...(!reported.has(key) ? [{ label: 'Laporkan pesan', icon: 'shield' as const, run: () => {
          setReported(previous => new Set(previous).add(key));
          setNotice('Pesan dilaporkan.');
          onTriggerEvent?.('chat_reported', message.id);
        } }] : []),
      ] : []),
    ];
  }

  function renderShared(item: SharedItem) {
    if (item.type === 'link') return <ScenarioLink label="Buka tautan" url={item.url} onClick={() => onOpenLink(item.url)} />;
    if (item.type === 'file') return <DownloadButton file={item.file} skin={skin} onDownload={onDownload} isDownloaded={isDownloaded} />;
    return <span className={styles.localFile}><ControlIcon name="attachment" /><span>{item.file.name}</span><small>{item.file.size}</small></span>;
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && menu) { setMenu(null); menu.anchor.focus(); return; }
    if (event.key === 'Escape' && meetingContact) { closeMeeting(); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'e') { event.preventDefault(); openArea('chat'); searchField.current?.focus(); }
  }

  const directory = area === 'drive' || area === 'library' ? contacts.flatMap(contact => (threads.get(contact.id) ?? []).flatMap(message =>
    sharedContent(message).filter(item => area === 'library' ? item.type === 'link' : item.type !== 'link').map((item, index) => <li key={JSON.stringify([contact.id, message.id, index])}>
      <span><strong>{itemName(item)}</strong><small>{contact.name}</small></span>{renderShared(item)}</li>))) : [];

  return <div ref={frame} className={`${styles.frame} ${controls.theme}`} data-skin={skin} onKeyDown={keys}>
    <header className={styles.top} inert={Boolean(meetingContact)}>
      <div className={styles.brand}><span><ControlIcon name="chat" /></span><strong>Chat kerja</strong></div>
      <div className={styles.search}>
        <ControlIcon name="search" /><input ref={searchField} value={query} onChange={event => { if (area !== 'chat') openArea('chat'); setQuery(event.target.value); setMobileThread(false); }}
          placeholder={choosing ? 'Cari kontak' : 'Cari percakapan atau pesan'} aria-label="Cari percakapan atau pesan" />
        {query && <button type="button" className={styles.icon} aria-label="Hapus pencarian" onClick={() => { setQuery(''); searchField.current?.focus(); }}><ControlIcon name="close" /></button>}
      </div>
      <button type="button" className={styles.primary} aria-label="Chat baru" onClick={() => { openArea('chat'); setChoosing(true); setMobileThread(false); setQuery(''); searchField.current?.focus(); }}>
        <ControlIcon name="edit" /> <span>Chat baru</span></button>
    </header>

    <div className={styles.appShell} inert={Boolean(meetingContact)}>
      <nav className={styles.rail} aria-label="Navigasi Chat kerja">
        {(Object.keys(CHAT_AREAS) as ChatArea[]).filter(item => !hiddenAreas.has(item)).map(item => <button type="button" key={item}
          aria-label={CHAT_AREAS[item].label} title={CHAT_AREAS[item].label} aria-current={area === item ? 'page' : undefined} onClick={() => openArea(item)}>
          <ControlIcon name={CHAT_AREAS[item].icon} /><span>{CHAT_AREAS[item].label}</span></button>)}
        <button type="button" title="Aplikasi lainnya" aria-label="Aplikasi lainnya" aria-haspopup="menu" aria-expanded={menu?.key === 'apps'}
          onClick={event => openMenu(event, 'apps', [...OPTIONAL_AREAS, 'store' as const].map(item => ({ label: CHAT_AREAS[item].label,
            icon: CHAT_AREAS[item].icon, run: () => openArea(item) })))}><ControlIcon name="more" /><span>Lainnya</span></button>
      </nav>
      <div className={styles.areaHost} hidden={area === 'chat'}>
        <ChatWorkAreas area={workArea} contacts={contacts} unread={isUnread} openChat={contact => { openArea('chat'); setQuery(''); setFilter('all'); select(contact); }}
          openMeeting={contact => showMeeting(contact.id)} meetings={meetings} files={area === 'drive' ? directory : []}
          links={area === 'library' ? directory : []} hiddenAreas={hiddenAreas} toggleArea={item => toggle(item, setHiddenAreas)} />
      </div>
      <div className={`${styles.workspace} ${styles.areaHost}`} data-thread={mobileThread} hidden={area !== 'chat'}>
      <aside className={styles.sidebar} aria-label="Daftar chat">
        <div className={styles.sideTitle}><h2>{choosing ? 'Pilih kontak' : 'Percakapan'}</h2>
          {choosing && <button className={styles.icon} type="button" aria-label="Tutup pemilihan kontak" onClick={() => { setChoosing(false); setQuery(''); }}><ControlIcon name="close" /></button>}
        </div>
        {!choosing && <div className={styles.filters} role="group" aria-label="Filter percakapan">
          {Object.entries(FILTERS).map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id}
            onClick={() => setFilter(id as keyof typeof FILTERS)}>{label}</button>)}
        </div>}
        <div className={styles.contacts}>
          {chatList.length ? chatList.map(contact => {
            const last = threads.get(contact.id)?.at(-1);
            const saved = drafts.get(contact.id);
            const menuKey = `contact-${contact.id}`;
            return <div className={styles.contactRow} key={contact.id}>
            <button type="button" className={styles.contact} aria-current={!choosing && active?.id === contact.id ? 'true' : undefined}
              data-unread={isUnread(contact)} onClick={() => select(contact)} onContextMenu={event => {
                if (choosing) return;
                event.preventDefault(); openMenu(event, menuKey, conversationActions(contact));
              }}>
              <Avatar contact={contact} />
              <span className={styles.contactInfo}><strong>{contact.name}</strong>
                <small>{hasDraft(saved) ? `Draf: ${saved?.text || 'Lampiran atau balasan'}` : last?.text || contact.role}</small></span>
              <span className={styles.contactMeta}>{last?.time && <time>{last.time}</time>}
                {favorites.has(contact.id) && <ControlIcon name="star" />}{muted.has(contact.id) && <span aria-label="Notifikasi dibisukan"><ControlIcon name="bell" /></span>}
                {isUnread(contact) && <i aria-label="Belum dibaca" />}</span>
            </button>
            {!choosing && <button type="button" className={`${styles.icon} ${styles.contactMore}`} aria-label={`Opsi chat ${contact.name}`} title="Opsi chat"
              aria-haspopup="menu" aria-expanded={menu?.key === menuKey} onClick={event => openMenu(event, menuKey, conversationActions(contact))}><ControlIcon name="more" /></button>}
            </div>;
          }) : <p className={styles.listEmpty}>{search ? 'Pencarian tidak menemukan percakapan.' : 'Tidak ada percakapan di daftar ini.'}</p>}
        </div>
      </aside>

      <section className={styles.main} aria-label="Percakapan aktif">
        {active ? <>
          <header className={styles.threadHeader}>
            <button type="button" className={`${styles.icon} ${styles.back}`} aria-label="Kembali ke daftar chat" onClick={() => setMobileThread(false)}><ControlIcon name="back" /></button>
            <Avatar contact={active} />
            <div className={styles.threadIdentity}><h2>{active.name}</h2><small>{active.role} · {STATUS[active.status]}</small></div>
            <div className={styles.threadControls}>
              <button type="button" className={styles.primary} aria-label={activeMeeting.openSince ? 'Buka rapat' : 'Gabung rapat'} onClick={event => showMeeting(active.id, event.currentTarget)}>
                <ControlIcon name="video" /><span>{activeMeeting.openSince ? 'Buka rapat' : 'Gabung'}</span></button>
              <button type="button" className={styles.action} aria-label="Peserta" title="Peserta" aria-expanded={showParticipants} onClick={() => setShowParticipants(value => !value)}>
                <ControlIcon name="users" /><span>2</span></button>
            <button type="button" className={styles.icon} aria-label="Opsi percakapan" title="Opsi percakapan" aria-haspopup="menu" aria-expanded={menu?.key === 'thread'}
              onClick={event => openMenu(event, 'thread', conversationActions(active))}><ControlIcon name="more" /></button></div>
          </header>
          <div className={styles.tabs} role="group" aria-label="Tampilan percakapan">
            <button type="button" aria-pressed={tab === 'messages'} onClick={() => setTab('messages')}><ControlIcon name="chat" /> Pesan</button>
            <button type="button" aria-pressed={tab === 'shared'} onClick={() => setTab('shared')}><ControlIcon name="folder" /> Berbagi {shared.length > 0 && <small>{shared.length}</small>}</button>
            {(Object.keys(MEETING_TABS) as MeetingTab[]).filter(value => value !== 'notes' || activeMeeting.notesAdded).map(value => <button type="button" key={value}
              aria-pressed={tab === value} onClick={() => setTab(value)}>{MEETING_TABS[value]}</button>)}
            <button type="button" aria-label="Tambah tab" aria-haspopup="menu" aria-expanded={menu?.key === 'tabs'}
              onClick={event => openMenu(event, 'tabs', [
                { label: activeMeeting.notesAdded ? 'Buka Catatan' : 'Tambah Catatan', icon: 'edit', run: () => { editMeeting(active.id, before => ({ ...before, notesAdded: true })); setTab('notes'); } },
                ...(activeMeeting.notesAdded ? [{ label: 'Lepas tab Catatan', icon: 'close' as const, run: () => { editMeeting(active.id, before => ({ ...before, notesAdded: false })); if (tab === 'notes') setTab('messages'); } }] : []),
              ])}><ControlIcon name="plus" /></button>
          </div>
          {showParticipants && <div className={styles.participants} aria-label="Daftar peserta">
            <span><ControlIcon name="users" />{active.name} <small>Kontak skenario</small></span>
            <span><ControlIcon name="users" />{MTM_DEMO_USER.name} <small>{activeMeeting.openSince ? 'Hadir di rapat' : 'Anda'}</small></span>
          </div>}
          {tab === 'messages' ? <>
            <div ref={scroll} className={styles.messageList} aria-label="Riwayat pesan">
              {!messages.length && <div className={styles.empty}><span><ControlIcon name="chat" /></span><strong>Belum ada pesan</strong><p>Tulis pesan untuk memulai percakapan.</p></div>}
              {messages.map(message => {
                const key = JSON.stringify([active.id, message.id]);
                return <article className={styles.message} data-self={message.self} key={key}>
                  <header><strong>{message.sender}</strong><time>{message.time}</time>{flagged.has(key) && <span title="Ditandai"><ControlIcon name="flag" /></span>}
                    <button type="button" className={`${styles.icon} ${styles.messageMore}`} aria-haspopup="menu" aria-expanded={menu?.key === key}
                      aria-label={`Opsi pesan dari ${message.sender}`} title="Opsi pesan" onClick={event => openMenu(event, key, messageActions(message, key))}><ControlIcon name="more" /></button></header>
                  <div className={styles.bubble}>
                    {message.quote && <blockquote><strong>{message.quote.sender}</strong><span>{message.quote.text}</span></blockquote>}
                    {message.text && <p>{message.text}</p>}
                    <ScenarioButtons buttons={message.buttons} onPress={id => onTriggerEvent?.('button_clicked', id)} />
                    {sharedContent(message).map((item, index) => <div key={index} className={styles.inlineShared}>{renderShared(item)}</div>)}
                    {reported.has(key) && <small className={styles.reported}><ControlIcon name="check" /> Pesan dilaporkan</small>}
                  </div>
                </article>;
              })}
            </div>
            <form className={styles.composer} onSubmit={send}>
              {draft.quote && <blockquote><div><strong>{draft.quote.sender}</strong><span>{draft.quote.text}</span></div>
                <button type="button" className={styles.icon} aria-label="Hapus kutipan balasan" onClick={() => updateDraft({ ...draft, quote: undefined })}><ControlIcon name="close" /></button></blockquote>}
              {draft.files.length > 0 && <div className={styles.draftFiles} aria-label="Lampiran draf">{draft.files.map((file, index) => <span key={index}>
                <ControlIcon name="attachment" /> {file.name}<button type="button" className={styles.icon} aria-label={`Hapus lampiran ${file.name}`}
                  onClick={() => updateDraft({ ...draft, files: draft.files.filter((_, i) => i !== index) })}><ControlIcon name="close" /></button></span>)}</div>}
              <textarea ref={composer} aria-label="Tulis pesan" placeholder="Tulis pesan" value={draft.text} maxLength={4000} rows={2} onFocus={() => markRead(active)}
                onChange={event => updateDraft({ ...draft, text: event.target.value })} onKeyDown={event => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); }
                }} />
              <div className={styles.composeActions}>
                <button type="button" className={styles.icon} title="Lampirkan berkas" aria-label="Lampirkan berkas" onClick={openPicker}><ControlIcon name="attachment" /></button>
                {notice && <small role="status">{notice}</small>}
                <button type="submit" className={styles.primary} disabled={!draft.text.trim() && !draft.files.length}><ControlIcon name="sent" /> Kirim</button>
              </div>
            </form>
          </> : tab === 'shared' ? <>
            <div className={styles.sharedToolbar}>
              <div className={styles.filters} role="group" aria-label="Jenis konten bersama">
                {Object.entries(SHARED_FILTERS).map(([id, item]) => <button type="button" key={id} aria-pressed={sharedFilter === id}
                  onClick={() => setSharedFilter(id as keyof typeof SHARED_FILTERS)}><ControlIcon name={item.icon} /> {item.label}</button>)}
              </div>
              <input aria-label="Filter konten bersama" placeholder="Filter konten" value={sharedQuery} onChange={event => setSharedQuery(event.target.value)} />
              <button type="button" className={styles.action} onClick={openPicker}><ControlIcon name="upload" /> Tambah berkas</button>
            </div>
            <div className={styles.sharedList} aria-label="Konten bersama">
              {visibleShared.length ? visibleShared.map(({ item, message, index }) => <article key={JSON.stringify([message.id, index])}>
                <span className={styles.sharedIcon}><ControlIcon name={item.type === 'link' ? 'link' : isMedia(item.file.name) ? 'media' : 'file'} /></span>
                <div className={styles.sharedDetails}><strong>{itemName(item)}</strong><small>{message.sender} · {message.time}</small></div>
                {item.type !== 'local' && renderShared(item)}
              </article>) : <div className={styles.empty}><span><ControlIcon name="folder" /></span>
                <strong>{sharedSearch || shared.length ? 'Tidak ada konten yang cocok' : 'Belum ada konten bersama'}</strong>
                {!sharedSearch && !shared.length && <p>Berkas dan tautan dari percakapan akan muncul di sini.</p>}</div>}
            </div>
          </> : <ChatMeeting key={active.id} tab={tab} state={activeMeeting} update={change => editMeeting(active.id, change)} />}
        </> : <div className={styles.empty}><span><ControlIcon name="chat" /></span><strong>Tidak ada percakapan</strong></div>}
      </section>
    </div>
    </div>
    {meetingContact && <div className={styles.meetingOverlay} onClick={event => { if (event.currentTarget === event.target) closeMeeting(); }}>
      <MeetingPanel key={meetingContact.id} contact={meetingContact} state={visibleMeeting} onClose={closeMeeting}
        onJoin={() => editMeeting(meetingContact.id, before => before.openSince ? before : { ...before, openSince: meetingTime() })}
        onLeave={() => { editMeeting(meetingContact.id, before => before.openSince ? { ...before, openSince: undefined, room: undefined,
          history: [...before.history, { joined: before.openSince, left: meetingTime() }] } : before); closeMeeting(); }} />
    </div>}
    <input ref={attachment} type="file" multiple hidden aria-label="Pilih lampiran chat" onChange={event => {
      const files = Array.from(event.currentTarget.files ?? []).map(file => ({ name: file.name, size: `${Math.ceil(file.size / 1024)} KB` }));
      if (files.length) { updateDraft({ ...draft, files: [...draft.files, ...files].slice(0, 8) }); composer.current?.focus(); }
      event.currentTarget.value = '';
    }} />
    {menu && <div ref={popup} role="menu" aria-label="Opsi chat" className={styles.menu} onKeyDown={event => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Tab'].includes(event.key)) return;
      if (event.key === 'Tab') { setMenu(null); menu.anchor.focus(); return; }
      event.preventDefault();
      const items = Array.from(event.currentTarget.querySelectorAll('button'));
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const target = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
        (current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items[target]?.focus();
    }}>
      {menu.actions.map(action => <button type="button" role="menuitem" key={action.label} onClick={() => {
        setMenu(null); menu.anchor.focus({ preventScroll: true }); action.run();
      }}><ControlIcon name={action.icon} /> {action.label}</button>)}
    </div>}
  </div>;
}
