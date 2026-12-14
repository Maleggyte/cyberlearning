'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react';
import type { Skin } from '../../store/windowStore';
import type { EmailItem, TriggerEventType } from '../../types/scenario';
import { inferFileKind } from '../../../shared/scenarioFile';
import { MTM_DEMO_USER } from '../../../shared/mtmIdentity';
import DownloadButton, { type DownloadControls } from './DownloadButton';
import ScenarioLink from './ScenarioLink';
import ScenarioButtons from './ScenarioButtons';
import ControlIcon from '../ControlIcon';
import MailComposer, { type Draft } from './MailComposer';
import controls from '../Controls.module.css';
import styles from './MailApp.module.css';

interface Props extends DownloadControls {
  skin: Skin;
  emails?: EmailItem[];
  onTriggerEvent?: (event: TriggerEventType, target?: string) => void;
  onOpenLink: (url: string) => void;
}

type Icon = ComponentProps<typeof ControlIcon>['name'];
type Folder = 'Inbox' | 'Drafts' | 'Sent Items' | 'Archive' | 'Junk Email' | 'Deleted Items';
type Mail = EmailItem & { recipients?: string; cc?: string; bcc?: string };
type MenuItem = { label: string; icon?: Icon; run: () => void; checked?: boolean };
type Menu = { anchor: HTMLElement; id: string; actions: MenuItem[]; point?: { x: number; y: number } };
const FOLDERS: { id: Folder; name: string; icon: Icon }[] = [
  { id: 'Inbox', name: 'Kotak masuk', icon: 'inbox' }, { id: 'Drafts', name: 'Draf', icon: 'edit' },
  { id: 'Sent Items', name: 'Terkirim', icon: 'sent' }, { id: 'Archive', name: 'Arsip', icon: 'archive' },
  { id: 'Junk Email', name: 'Email sampah', icon: 'shield' }, { id: 'Deleted Items', name: 'Item terhapus', icon: 'trash' },
];
const EMPTY_MAIL: EmailItem[] = [];
const FILTERS = { all: 'Semua pesan', unread: 'Belum dibaca', flagged: 'Ditandai' };

function avatar(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase() || '?';
}

function hasContent(draft: Draft) {
  return Boolean(draft.to.trim() || draft.cc.trim() || draft.bcc.trim() || draft.subject.trim() || draft.body.trim() || draft.attachments.length);
}

export default function MailApp({ skin, emails = EMPTY_MAIL, onTriggerEvent, onOpenLink, onDownload, isDownloaded }: Props) {
  const [folder, setFolder] = useState<Folder>('Inbox');
  const [selectedId, setSelectedId] = useState('');
  const [locations, setLocations] = useState<Record<string, Folder>>({});
  const [read, setRead] = useState<Record<string, boolean>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [other, setOther] = useState<Record<string, boolean>>({});
  const [reported, setReported] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<Mail[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [section, setSection] = useState<'priority' | 'other'>('priority');
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'sender'>('newest');
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const [compact, setCompact] = useState(false);
  const [appearance, setAppearance] = useState<'light' | 'dark' | 'system'>('light');
  const [notice, setNotice] = useState('');
  const [undo, setUndo] = useState<{ id: string; folder: Folder } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const allMail: Mail[] = [...sent, ...emails];
  const needle = query.trim().toLocaleLowerCase('id-ID');
  const activeFolder = FOLDERS.find(item => item.id === folder)!;
  const mailbox = (item: Mail) => locations[item.id] ?? (item.recipients === undefined ? 'Inbox' : 'Sent Items');
  const unread = (item: Mail) => read[item.id] === undefined ? item.unread : !read[item.id];
  const inbox = allMail.filter(item => mailbox(item) === 'Inbox');
  const unreadCount = inbox.filter(unread).length;
  const otherCount = inbox.filter(item => other[item.id] && unread(item)).length;
  const visible = allMail.filter(item => {
    if (needle) return [item.from_name, item.from_email, item.recipients, item.cc, item.bcc, item.subject, item.body]
      .some(value => value?.toLocaleLowerCase('id-ID').includes(needle));
    if (mailbox(item) !== folder || (folder === 'Inbox' && Boolean(other[item.id]) !== (section === 'other'))) return false;
    return filter === 'all' || (filter === 'unread' ? unread(item) : Boolean(flagged[item.id]));
  });
  if (sort === 'oldest') visible.reverse();
  if (sort === 'sender') visible.sort((a, b) => a.from_name.localeCompare(b.from_name, 'id'));
  const current = allMail.find(item => item.id === selectedId);
  const mailSkin = appearance === 'system' ? skin : appearance === 'light' ? 'win10' : 'win11';

  useLayoutEffect(() => {
    if (!menu || !menuRef.current || !frame.current) return;
    const popup = menuRef.current;
    const outer = frame.current.getBoundingClientRect();
    const anchor = menu.anchor.getBoundingClientRect();
    const x = (menu.point?.x ?? anchor.right) - outer.left;
    const y = (menu.point?.y ?? anchor.bottom) - outer.top;
    const above = (menu.point?.y ?? anchor.top) - outer.top - popup.offsetHeight - 4;
    popup.style.left = `${Math.max(6, Math.min(x - (menu.point ? 0 : popup.offsetWidth), outer.width - popup.offsetWidth - 6))}px`;
    popup.style.top = `${Math.max(6, y + popup.offsetHeight + 6 <= outer.height ? y + 4 : above)}px`;
    const focus = requestAnimationFrame(() => popup.querySelector('button')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(focus);
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target) && !menu?.anchor.contains(event.target)) setMenu(null);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [menu]);

  function toggleMenu(event: MouseEvent<HTMLElement>, id: string, actions: MenuItem[], point?: Menu['point']) {
    const anchor = point ? event.currentTarget.querySelector('button') ?? event.currentTarget : event.currentTarget;
    setMenu(current => current?.id === id ? null : { anchor, id, actions, point });
  }

  function saveDraft() {
    if (!draft) return;
    setDrafts(items => hasContent(draft) ? [draft, ...items.filter(item => item.id !== draft.id)] : items.filter(item => item.id !== draft.id));
    setDraft(null);
  }

  function showFolder(destination: Folder) {
    saveDraft();
    setFolder(destination);
    setSelectedId('');
    setFilter('all');
    setQuery('');
    setNotice('');
    setMenu(null);
  }

  function open(item: Mail) {
    saveDraft();
    setSelectedId(item.id);
    setRead(previous => ({ ...previous, [item.id]: true }));
    setNotice('');
    if (mailbox(item) === 'Inbox') onTriggerEvent?.('email_opened', item.id);
  }

  function startCompose(mode: Draft['mode'] = 'new', source?: Mail, extra = false) {
    saveDraft();
    const forwarding = mode === 'forward';
    const quote = source && forwarding ? [source.body, ...(source.links ?? []).map(link => `${link.label} (${link.url})`)].join('\n\n') : '';
    const prefill = source && forwarding ? `\n\n--- Pesan diteruskan ---\n${source.from_email}\n\n${quote}`.slice(0, 12000) : '';
    const subject = source ? `${forwarding ? 'Fwd' : 'Re'}: ${source.subject.replace(/^(?:(?:Re|Fwd):\s*)+/i, '')}` : '';
    setDraft({ id: `local-draft-${++nextId.current}`, mode, sourceId: source?.id,
      to: source && !forwarding ? source.from_email : '', cc: '', bcc: '', extra, subject, body: prefill,
      attachments: forwarding ? (source?.attachments ?? []).slice(0, 12).map(({ name, size }) => ({ name, size })) : [] });
    setNotice('');
    setMenu(null);
  }

  function sendDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const { id, to, cc, bcc, subject, body, mode, sourceId, attachments } = draft;
    const recipients = to.trim();
    const text = body.trim();
    const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    setSent(previous => [{ id: `sent-${id}`, from_name: MTM_DEMO_USER.name, from_email: MTM_DEMO_USER.email,
      recipients, cc: cc.trim(), bcc: bcc.trim(), subject: subject.trim() || '(Tanpa subjek)',
      preview: text, body: text, time, unread: false, attachments }, ...previous]);
    setDrafts(items => items.filter(item => item.id !== id));
    setDraft(null);
    setNotice('Pesan tersimpan di Terkirim.');
    if (mode === 'reply' && sourceId) onTriggerEvent?.('email_replied', sourceId);
  }

  function move(item: Mail, destination: Folder) {
    const previous = mailbox(item);
    if (previous === destination) return;
    setLocations(current => ({ ...current, [item.id]: destination }));
    setUndo({ id: item.id, folder: previous });
    if (!needle && selectedId === item.id) setSelectedId('');
    setNotice(`Pesan dipindahkan ke ${FOLDERS.find(value => value.id === destination)?.name}.`);
    if (destination === 'Deleted Items' && item.recipients === undefined) onTriggerEvent?.('email_deleted', item.id);
  }

  function undoMove() {
    if (!undo) return;
    setLocations(current => ({ ...current, [undo.id]: undo.folder }));
    setUndo(null);
    setNotice('Pemindahan pesan dibatalkan.');
  }

  function report(item: Mail) {
    if (reported[item.id]) return;
    setReported(current => ({ ...current, [item.id]: true }));
    setLocations(current => ({ ...current, [item.id]: 'Junk Email' }));
    if (undo?.id === item.id) setUndo(null);
    setNotice('Pesan dilaporkan dan dipindahkan ke Email sampah.');
    onTriggerEvent?.('email_reported', item.id);
  }

  const canReport = (item: Mail) => item.recipients === undefined && !reported[item.id];
  function actions(item: Mail): MenuItem[] {
    const location = mailbox(item);
    const destinations = FOLDERS.filter(value => value.id !== 'Drafts' && value.id !== 'Sent Items' && value.id !== location);
    return [
      ...(item.recipients === undefined ? [{ label: 'Balas', icon: 'reply' as const, run: () => startCompose('reply', item) }] : []),
      { label: 'Teruskan', icon: 'forward', run: () => startCompose('forward', item) },
      { label: unread(item) ? 'Tandai sudah dibaca' : 'Tandai belum dibaca', icon: 'mail', run: () => setRead(value => ({ ...value, [item.id]: unread(item) })) },
      { label: flagged[item.id] ? 'Hapus tanda bendera' : 'Tandai dengan bendera', icon: 'flag', run: () => setFlagged(value => ({ ...value, [item.id]: !value[item.id] })) },
      ...(location === 'Inbox' ? [{ label: other[item.id] ? 'Masukkan ke Prioritas' : 'Masukkan ke Lainnya', icon: 'inbox' as const,
        run: () => { setOther(value => ({ ...value, [item.id]: !value[item.id] })); if (selectedId === item.id && !needle) setSelectedId(''); } }] : []),
      ...(canReport(item) ? [{ label: 'Report Phishing', icon: 'shield' as const, run: () => report(item) }] : []),
      ...destinations.map(value => ({ label: `Pindahkan ke ${value.name}`, icon: value.icon, run: () => move(item, value.id) })),
    ];
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (menu && event.key === 'Escape') { event.stopPropagation(); setMenu(null); menu.anchor.focus(); return; }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') { event.preventDefault(); search.current?.focus(); }
    if (event.altKey && event.key.toLowerCase() === 'n') { event.preventDefault(); startCompose(); }
    if (event.nativeEvent.isComposing || menu || draft || (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]'))) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r' && current && current.recipients === undefined) {
      event.preventDefault(); startCompose('reply', current);
    }
    if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey && event.key === 'Delete' && current && mailbox(current) !== 'Deleted Items') {
      event.preventDefault(); move(current, 'Deleted Items');
    }
  }

  return (
    <div ref={frame} className={`${styles.frame} ${controls.theme}`} data-skin={mailSkin} data-compact={compact} onKeyDown={handleKeys}>
      <header className={styles.top}>
        <button type="button" className={styles.icon} title="Panel folder" aria-label="Panel folder" aria-pressed={!collapsed}
          onClick={() => setCollapsed(value => !value)}><ControlIcon name="panel" /></button>
        <span className={styles.brand}><ControlIcon name="mail" /> Mail</span>
        <div className={styles.search}>
          <ControlIcon name="search" /><input ref={search} aria-label="Cari email" placeholder="Cari email" value={query}
            onChange={event => { setQuery(event.currentTarget.value); setSelectedId(''); }} />
          {query && <button type="button" className={styles.icon} aria-label="Kosongkan pencarian" onClick={() => { setQuery(''); search.current?.focus(); }}><ControlIcon name="close" /></button>}
        </div>
      </header>
      <div className={styles.toolbar} aria-label="Aksi Mail" role="group">
        <div className={styles.newMail} role="group" aria-label="Tulis email">
          <button type="button" className={styles.primary} onClick={() => startCompose()}><ControlIcon name="edit" /> Email baru</button>
          <button type="button" className={styles.primary} aria-label="Opsi email baru" title="Opsi email baru" aria-haspopup="menu" aria-expanded={menu?.id === 'compose'}
            onClick={event => toggleMenu(event, 'compose', [
              { label: 'Email dengan Cc/Bcc', icon: 'edit', run: () => startCompose('new', undefined, true) },
              { label: 'Buka Draf', icon: 'folder', run: () => showFolder('Drafts') },
            ])}><ControlIcon name="chevron" /></button>
        </div>
        <span className={styles.separator} />
        <button type="button" className={styles.command} aria-label="Hapus email" title="Hapus email" disabled={!current || mailbox(current) === 'Deleted Items'} onClick={() => current && move(current, 'Deleted Items')}>
          <ControlIcon name="trash" /> <span>Hapus</span></button>
        <button type="button" className={styles.command} aria-label="Arsipkan" title="Arsipkan" disabled={!current || mailbox(current) === 'Archive'} onClick={() => current && move(current, 'Archive')}>
          <ControlIcon name="archive" /> <span>Arsipkan</span></button>
        <button type="button" className={styles.command} aria-label="Pindahkan email" title="Pindahkan email" aria-haspopup="menu" aria-expanded={menu?.id === 'move'} disabled={!current} onClick={event => current && toggleMenu(event, 'move',
          FOLDERS.filter(value => value.id !== mailbox(current) && value.id !== 'Drafts' && (value.id !== 'Sent Items' || current.recipients !== undefined))
            .map(value => ({ label: value.name, icon: value.icon, run: () => move(current, value.id) })))}>
          <ControlIcon name="folder" /> <span>Pindah</span><ControlIcon name="chevron" /></button>
        <button type="button" className={`${styles.command} ${styles.report}`} aria-label={current && reported[current.id] ? 'Sudah dilaporkan' : 'Report Phishing'}
          title="Report Phishing" disabled={!current || !canReport(current)} onClick={() => current && report(current)}>
          <ControlIcon name={current && reported[current.id] ? 'check' : 'shield'} /> <span>{current && reported[current.id] ? 'Sudah dilaporkan' : 'Report Phishing'}</span></button>
        <button type="button" className={`${styles.command} ${styles.replyCommand}`} aria-label="Balas pesan" title="Balas pesan"
          disabled={!current || current.recipients !== undefined} onClick={() => current && startCompose('reply', current)}><ControlIcon name="reply" /> <span>Balas</span></button>
        <button type="button" className={styles.icon} title="Batalkan pemindahan" aria-label="Batalkan pemindahan" disabled={!undo} onClick={undoMove}><ControlIcon name="reset" /></button>
        <button type="button" className={`${styles.icon} ${styles.toolbarMore}`} aria-label="Opsi Mail" title="Opsi Mail" aria-haspopup="menu" aria-expanded={menu?.id === 'toolbar'}
          onClick={event => toggleMenu(event, 'toolbar', [
            ...(current ? actions(current) : []),
            { label: compact ? 'Gunakan tampilan nyaman' : 'Gunakan tampilan ringkas', icon: 'panel', run: () => setCompact(value => !value) },
            { label: mailSkin === 'win10' ? 'Gunakan tema gelap' : 'Gunakan tema terang', run: () => setAppearance(mailSkin === 'win10' ? 'dark' : 'light') },
            ...(appearance !== 'system' ? [{ label: 'Ikuti tema Windows', run: () => setAppearance('system') }] : []),
            ...(undo ? [{ label: 'Batalkan pemindahan', icon: 'reset' as const, run: undoMove }] : []),
          ])}><ControlIcon name="more" /></button>
      </div>

      <div className={styles.workspace} data-collapsed={collapsed} data-reader={Boolean(current || draft)}>
        <nav className={styles.folders} aria-label="Folder email">
          <span className={styles.folderLabel}>Folder</span>
          {FOLDERS.map(value => <button key={value.id} type="button" className={styles.folder} aria-current={folder === value.id ? 'page' : undefined}
            aria-label={value.name} title={value.name} onClick={() => showFolder(value.id)}>
            <ControlIcon name={value.icon} /><span>{value.name}</span>{value.id === 'Inbox' && unreadCount > 0 && <small>{unreadCount}</small>}
          </button>)}
        </nav>

        <section className={styles.list} aria-label="Daftar pesan">
          <header className={styles.listHeader}>
            <div className={styles.listTitle}><h2>{needle ? 'Hasil pencarian' : activeFolder.name}</h2>
              {(folder !== 'Drafts' || needle) && <button type="button" className={styles.icon} aria-label="Filter dan urutan pesan" title="Filter dan urutan pesan"
                aria-haspopup="menu" aria-expanded={menu?.id === 'filter'} onClick={event => toggleMenu(event, 'filter', [
                  ...(!needle ? (Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map(value => ({ label: FILTERS[value], checked: filter === value, run: () => setFilter(value) })) : []),
                  { label: 'Terbaru dahulu', checked: sort === 'newest', run: () => setSort('newest') },
                  { label: 'Terlama dahulu', checked: sort === 'oldest', run: () => setSort('oldest') },
                  { label: 'Urutkan berdasarkan pengirim', checked: sort === 'sender', run: () => setSort('sender') },
                ])}><ControlIcon name="filter" /></button>}
            </div>
            {folder === 'Inbox' && !needle && <div className={styles.segments} role="group" aria-label="Kategori kotak masuk">
              <button type="button" aria-pressed={section === 'priority'} onClick={() => { setSection('priority'); setSelectedId(''); }}>Prioritas</button>
              <button type="button" aria-pressed={section === 'other'} onClick={() => { setSection('other'); setSelectedId(''); }}>Lainnya{otherCount ? ` (${otherCount})` : ''}</button>
            </div>}
            {filter !== 'all' && !needle && <button type="button" className={styles.filterLabel} onClick={() => setFilter('all')}>{FILTERS[filter]} <ControlIcon name="close" /></button>}
          </header>
          <div className={styles.messages}>
            {folder === 'Drafts' && !needle ? drafts.length ? drafts.map(item => (
              <div className={styles.row} key={item.id} data-selected={draft?.id === item.id}>
                <button type="button" className={styles.message} aria-pressed={draft?.id === item.id} onClick={() => { if (draft?.id !== item.id) { saveDraft(); setDraft(item); } }}>
                  <span className={styles.avatar}><ControlIcon name="edit" /></span>
                  <span className={styles.summary}><span>{item.to || 'Tanpa penerima'}</span><strong>{item.subject || '(Tanpa subjek)'}</strong><small>{item.body || 'Draf kosong'}</small></span>
                </button>
              </div>
            )) : <p className={styles.empty}>Belum ada draf.</p> : visible.length ? visible.map(item => (
              <div key={item.id} className={styles.row} data-unread={unread(item)} data-selected={selectedId === item.id}
                onContextMenu={event => { event.preventDefault(); toggleMenu(event, `message-${item.id}`, actions(item), { x: event.clientX, y: event.clientY }); }}>
                <button type="button" className={styles.message} aria-pressed={selectedId === item.id} onClick={() => open(item)}>
                  <span className={styles.avatar} data-tone={item.from_name.length % 3}>{avatar(item.from_name)}</span>
                  <span className={styles.summary}>
                    <span>{item.recipients === undefined ? item.from_name : `Kepada: ${item.recipients}`}</span>
                    <strong>{item.subject}</strong><small>{item.preview}</small>
                  </span>
                  <span className={styles.meta}><time>{item.time}</time><span>
                    {flagged[item.id] && <ControlIcon name="flag" />}{Boolean(item.attachments?.length) && <ControlIcon name="attachment" />}
                  </span></span>
                </button>
                <button type="button" className={`${styles.icon} ${styles.rowMenu}`} aria-haspopup="menu" aria-expanded={menu?.id === `message-${item.id}`}
                  aria-label={`Opsi pesan ${item.subject}`} title="Opsi pesan" onClick={event => toggleMenu(event, `message-${item.id}`, actions(item))}><ControlIcon name="more" /></button>
              </div>
            )) : <p className={styles.empty}>{needle ? 'Tidak ada email yang cocok.' : filter !== 'all' ? 'Tidak ada pesan yang cocok dengan filter.' : 'Belum ada pesan di sini.'}</p>}
          </div>
        </section>

        <section className={styles.reader} aria-label={draft ? 'Editor email' : 'Panel baca'}>
          {Boolean(current || draft) && <button type="button" className={`${styles.command} ${styles.back}`} onClick={() => { saveDraft(); setSelectedId(''); }}>‹ Daftar pesan</button>}
          {draft ? <MailComposer key={draft.id} draft={draft} update={setDraft} send={sendDraft} save={() => {
            setNotice(hasContent(draft) ? 'Draf disimpan.' : '');
            saveDraft();
          }}
            discard={() => { setDrafts(items => items.filter(item => item.id !== draft.id)); setDraft(null); setNotice('Draf dihapus.'); }} />
            : current ? <article className={styles.letter}>
              <div className={styles.letterTop}>
                <h2>{current.subject}</h2>
                <div className={styles.readerActions} role="group" aria-label="Aksi untuk pesan terbuka">
                  {current.recipients === undefined && <button type="button" className={styles.icon} aria-label="Balas" title="Balas" onClick={() => startCompose('reply', current)}><ControlIcon name="reply" /></button>}
                  <button type="button" className={styles.icon} aria-label="Teruskan" title="Teruskan" onClick={() => startCompose('forward', current)}><ControlIcon name="forward" /></button>
                  <button type="button" className={styles.icon} aria-label="Opsi pesan terbuka" title="Opsi pesan" aria-haspopup="menu" aria-expanded={menu?.id === 'reader'}
                    onClick={event => toggleMenu(event, 'reader', actions(current))}><ControlIcon name="more" /></button>
                </div>
              </div>
              <div className={styles.sender}>
                <span className={styles.avatar} data-tone={current.from_name.length % 3}>{avatar(current.from_name)}</span>
                <div><strong>{current.from_name}</strong><span>{current.from_email}</span>
                  {current.recipients && <span>Kepada {current.recipients}</span>}{current.cc && <span>Cc {current.cc}</span>}{current.bcc && <span>Bcc {current.bcc}</span>}
                </div>
                <time>{current.time}</time>
              </div>
              <div className={styles.body}>{current.body}</div>
              {Boolean(current.links?.length) && <div className={styles.links}>
                {current.links?.map((link, index) => <ScenarioLink key={`${link.url}-${index}`} {...link} onClick={() => onOpenLink(link.url)} />)}
              </div>}
              <ScenarioButtons buttons={current.buttons} onPress={id => onTriggerEvent?.('button_clicked', id)} />
              {Boolean(current.attachments?.length) && <div className={styles.attachments} aria-label="Lampiran">
                {current.attachments?.map((attachment, index) => current.recipients !== undefined
                  ? <span key={index}><ControlIcon name="attachment" /> {attachment.name} · {attachment.size}</span>
                  : <DownloadButton key={index} skin={mailSkin} file={{ kind: inferFileKind(attachment.name) ?? 'Text Document', modified: '—',
                    ...attachment.download, name: attachment.name, size: attachment.size, is_suspicious: attachment.is_malicious }}
                    onDownload={onDownload} isDownloaded={isDownloaded} />)}
              </div>}
            </article> : <div className={styles.readerEmpty}><ControlIcon name="mail" /><p>Pilih pesan untuk dibaca</p></div>}
        </section>
      </div>

      <footer className={styles.status} role="status">{notice || `${folder === 'Drafts' && !needle ? drafts.length : visible.length} pesan`}</footer>
      {menu && <div ref={menuRef} role="menu" aria-label="Opsi Mail" className={styles.menu} onKeyDown={event => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Tab'].includes(event.key)) return;
        if (event.key === 'Tab') { setMenu(null); menu.anchor.focus(); return; }
        event.preventDefault();
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
          (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next]?.focus();
      }}>
        {menu.actions.map(item => <button key={item.label} type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked}
          onClick={() => { setMenu(null); menu.anchor.focus({ preventScroll: true }); item.run(); }}>
          <span>{item.checked ? <ControlIcon name="check" /> : item.icon ? <ControlIcon name={item.icon} /> : null}</span>{item.label}
        </button>)}
      </div>}
    </div>
  );
}
