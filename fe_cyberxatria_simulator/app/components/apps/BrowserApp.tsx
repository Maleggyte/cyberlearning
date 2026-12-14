'use client';

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent } from 'react';
import Image from 'next/image';
import type { Skin } from '../../store/windowStore';
import type { MailLink, ScenarioAppsData, ScenarioDownload, TriggerEventType } from '../../types/scenario';
import type { BrowserSession } from '../../services/browserSession';
import { parseScenarioUrl } from '../../../shared/scenarioUrl';
import { MTM_DEMO_USER, MTM_PORTAL_URL } from '../../../shared/mtmIdentity';
import ControlIcon from '../ControlIcon';
import controls from '../Controls.module.css';
import type { DownloadControls } from './DownloadButton';
import BrowserPage, { TrainingPortalLogin } from './browser/BrowserPage';
import BrowserStartPage from './browser/BrowserStartPage';
import BrowserMenu, { type BrowserMenuCommand } from './browser/BrowserMenu';
import PublicBrowserView from './browser/PublicBrowserView';
import { useNativeViewport } from './browser/useNativeEdge';
import { DownloadsPanel, FavoritesPanel, HistoryPanel, WebDownloads, toolTitles, type Collection, type Favorite, type Tool } from './browser/BrowserTools';
import { useBrowserDownloads } from './browser/useBrowserDownloads';
import { useBrowserTabs, type BrowserTab } from './browser/useBrowserTabs';
import { readBrowserPreferences, saveBrowserPreferences, searchEngines, type SearchEngine } from './browser/browserPreferences';
import styles from './browser/Browser.module.css';

interface Props extends DownloadControls {
  skin: Skin;
  data?: ScenarioAppsData['browser'];
  navigation?: { url: string; trackVisit?: boolean } | null;
  session?: BrowserSession | null;
  linkActivityError?: boolean;
  isOpen: boolean;
  nativeForeground?: boolean;
  trainingUrls?: string[];
  downloads?: ScenarioDownload[];
  onOpenDownloads?: () => void;
  onWindowSize: () => void;
  onCloseBrowser: () => void;
  isMaximized: boolean;
  lab?: boolean;
  allowSiteReport?: boolean;
  localTraining?: boolean;
  onTriggerEvent?: (event: TriggerEventType, target?: string) => void;
}

const warningTitles = {
  certificate: 'Peringatan sertifikat simulasi',
  deceptive: 'Halaman berisiko dalam latihan',
  blocked: 'Diblokir oleh kebijakan latihan',
};
const NO_DOWNLOADS: ScenarioDownload[] = [];

function tabTitle(tab: BrowserTab) {
  return tab.native?.title || tab.remote?.title || tab.page?.title || tab.history[tab.index] || 'Tab baru';
}

export default function BrowserApp(props: Props) {
  const { skin, data, session, downloads = NO_DOWNLOADS, onDownload, isDownloaded } = props;
  const home = parseScenarioUrl(data?.default_url || MTM_PORTAL_URL)?.href ?? '';
  const [preferences, setPreferences] = useState(readBrowserPreferences);
  const { theme, showBookmarks, searchEngine } = preferences;
  const browser = useBrowserTabs({ ...props, home, searchEngine });
  const { active, address, tabs, navigate, track, signal } = browser;
  const [expired, setExpired] = useState(false);
  const sessionEnded = (!session || expired) && !props.localTraining;
  const page = active.status === 'loaded' && !sessionEnded ? active.page : undefined;
  const url = parseScenarioUrl(active.pending ?? address);
  const [draft, setDraft] = useState<string | null>(null);
  const [lastInbound, setLastInbound] = useState(props.navigation);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState(-1);
  const [menu, setMenu] = useState(false);
  const [tool, setTool] = useState<Tool | null>(null);
  const [context, setContext] = useState<{ id: number; x: number; y: number } | null>(null);
  const [popup, setPopup] = useState<{ tab: number; url: string; link: MailLink } | null>(null);
  const [notice, setNotice] = useState('');
  const [find, setFind] = useState('');
  const [finding, setFinding] = useState(false);
  const [findIndex, setFindIndex] = useState(-1);
  const [favorites, setFavorites] = useState<Favorite[]>(() =>
    (data?.bookmarks ?? []).map(item => ({ ...item, folder: 'Favorit skenario' })),
  );
  const [collections, setCollections] = useState<Collection[]>([]);
  const transfer = useBrowserDownloads({ onDownload, isDownloaded }, track, (file, location, requestSignal) =>
    session ? session.download(location.url, file.name, requestSignal) : props.localTraining
      ? Promise.resolve(file) : Promise.reject(new Error('Sesi latihan tidak tersedia.')));
  const startPageDownloads = useEffectEvent((files: ScenarioDownload[], tabId: number, address: string) => {
    for (const file of files) void transfer.start(file, { tabId, url: address });
  });
  useEffect(() => {
    if (props.isOpen && page?.auto_download && page.downloads?.length && !active.awaitingPortal) {
      startPageDownloads(page.downloads, active.id, address);
    }
  }, [props.isOpen, page, active.awaitingPortal, active.id, address]);
  if (lastInbound !== props.navigation) {
    setLastInbound(props.navigation);
    setDraft(null);
    setSuggesting(false);
    setPopup(null);
    setNotice('');
  }
  const frame = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const addressField = useRef<HTMLInputElement>(null);
  const optionsButton = useRef<HTMLButtonElement>(null);
  const findField = useRef<HTMLInputElement>(null);
  const scrollPositions = useRef(new Map<number, { address: string; top: number }>());
  const dragging = useRef<number | null>(null);
  const themeSkin = theme === 'system' ? skin : theme;
  const shownAddress = draft ?? active.pending ?? address;
  const candidates = new Map<string, string>([
    ...Array.from(browser.pages, ([value, item]) => [value, item.title] as const),
    ...favorites.map(item => [item.url, item.title] as const),
    ...browser.visits.map(item => [item.url, item.title] as const),
  ]);
  const query = draft?.trim().toLowerCase() ?? '';
  const suggestions = query ? Array.from(candidates).filter(([value, title]) =>
    value.toLowerCase().includes(query) || title.toLowerCase().includes(query),
  ).slice(0, 6) : [];
  const liveVisible = active.native && props.nativeForeground && active.status !== 'error' &&
    !tool && !menu && !context && !(suggesting && suggestions.length) && !finding;
  const canGoBack = active.index > 0;
  const canGoForward = active.index < active.history.length - 1;
  useNativeViewport(content, liveVisible ? active.id : null, active.zoom, canGoBack, canGoForward, browser.native.send);

  useEffect(() => { saveBrowserPreferences(preferences); }, [preferences]);

  useEffect(() => {
    if (!session) return;
    const expiry = setTimeout(() => setExpired(true), Math.max(0, session.expiresAt - Date.now()));
    return () => clearTimeout(expiry);
  }, [session]);

  useEffect(() => {
    const previous = scrollPositions.current.get(active.id);
    if (content.current) content.current.scrollTop = previous?.address === address ? previous.top : 0;
  }, [active.id, address]);

  useEffect(() => {
    if (finding) findField.current?.focus();
  }, [finding]);

  function show(toolName: Tool) {
    setMenu(false);
    setContext(null);
    if (active.native && toolName === 'print') {
      browser.native.send(toolName, { tab: active.id });
      return;
    }
    setTool(toolName);
  }

  function open(value: string, training = false) {
    const { target, message } = browser.resolveInput(value);
    setSuggesting(false);
    setSuggestion(-1);
    setNotice('');
    if (target === undefined) {
      setNotice(message ?? 'Alamat tidak valid.');
      return;
    }
    setDraft(null);
    setPopup(null);
    track('url_entered', active.id, target);
    void navigate(active, target, { training });
  }

  function select(tab: BrowserTab) {
    setDraft(null);
    setSuggesting(false);
    setNotice('');
    setContext(null);
    browser.select(tab.id);
  }

  function addTab(privateTab = false, target = '', training = false) {
    setDraft(null);
    setSuggesting(false);
    setMenu(false);
    setContext(null);
    browser.addTab(target, privateTab, training);
  }

  function closeTabs(ids: number[]) {
    setDraft(null);
    setContext(null);
    browser.removeTabs(ids);
  }

  function reopen() {
    setContext(null);
    setMenu(false);
    setDraft(null);
    if (!browser.reopen()) setNotice('Belum ada tab tertutup yang bisa dibuka kembali.');
  }

  function reload(tab = active) {
    const target = tab.status === 'error' ? tab.pending ?? tab.history[tab.index] : tab.history[tab.index];
    setContext(null);
    setDraft(null);
    track('page_reloaded', tab.id, target);
    void navigate(tab, target, { reload: target === tab.history[tab.index], live: tab.native ? true : tab.liveHistory?.[tab.index] });
  }

  function traverse(offset: number) {
    setDraft(null);
    setPopup(null);
    browser.traverse(offset);
  }

  function favorite() {
    if (!parseScenarioUrl(address)) { setNotice('Buka halaman terlebih dahulu untuk menambah favorit.'); return; }
    setFavorites(current => current.some(item => item.url === address)
      ? current.filter(item => item.url !== address)
      : [...current, { url: address, title: tabTitle(active), folder: 'Favorit' }]);
  }

  function zoom(delta: number) {
    browser.patch(active.id, { zoom: delta === 0 ? 100 : Math.min(175, Math.max(60, active.zoom + delta)) });
  }

  function locateHit(delta: number) {
    const hits = Array.from(content.current?.querySelectorAll('mark[data-hit]') ?? []);
    if (!hits.length) { setNotice('Tidak ada teks yang cocok.'); return; }
    const index = findIndex < 0 ? (delta > 0 ? 0 : hits.length - 1) : (findIndex + delta + hits.length) % hits.length;
    hits.forEach((hit, offset) => hit.toggleAttribute('data-active', offset === index));
    hits[index].scrollIntoView({ block: 'nearest' });
    setFindIndex(index);
    setNotice('Temuan ' + (index + 1) + ' dari ' + hits.length);
  }

  function openFind() {
    setMenu(false);
    if (active.native) browser.native.send('find', { tab: active.id });
    else { setFinding(true); findField.current?.focus(); }
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    const key = event.key.toLowerCase();
    const control = event.ctrlKey && !event.altKey;
    let action: (() => void) | undefined;
    function focusAddress() { addressField.current?.focus(); addressField.current?.select(); }
    if (event.key === 'Escape') {
      if (suggesting) action = () => setSuggesting(false);
      else if (context || menu || tool) action = () => { setContext(null); setMenu(false); setTool(null); };
      else if (active.status === 'loading') action = () => browser.stop();
      else if (finding) action = () => { setFinding(false); setFind(''); };
    } else if (event.key === 'F6' || (event.altKey && key === 'd')) action = focusAddress;
    else if (event.key === 'F10') action = () => optionsButton.current?.focus();
    else if ((control && key === 'r') || event.key === 'F5') action = () => reload();
    else if (event.altKey && event.key === 'ArrowLeft') action = () => traverse(-1);
    else if (event.altKey && event.key === 'ArrowRight') action = () => traverse(1);
    else if (control) {
      const shortcuts: Record<string, () => void> = {
        t: event.shiftKey ? reopen : () => addTab(),
        ...(event.shiftKey ? { n: () => addTab(true), o: () => show('favorites') } : {}),
        w: () => closeTabs([active.id]),
        tab: () => select(tabs[(tabs.indexOf(active) + (event.shiftKey ? -1 : 1) + tabs.length) % tabs.length]),
        l: focusAddress, k: focusAddress, e: focusAddress,
        h: () => show('history'), j: () => show('downloads'), d: favorite, p: () => show('print'),
        f: openFind,
        '+': () => zoom(10), '=': () => zoom(10), '-': () => zoom(-10), '0': () => zoom(0),
      };
      action = shortcuts[key];
    }
    if (action) { event.preventDefault(); event.stopPropagation(); action(); }
  }

  function follow(link: MailLink, newTab = false, training = true) {
    const target = parseScenarioUrl(link.url)?.href;
    if (!target) { setNotice('Alamat tautan tidak valid untuk latihan.'); return; }
    if (training) signal('browser_link_clicked', target);
    if (newTab) addTab(active.private, target, training);
    else open(target, training);
  }

  function openFavorite(item: Favorite) {
    if (data?.bookmarks.some(bookmark => bookmark.url === item.url)) follow({ label: item.title, url: item.url });
    else open(item.url);
  }

  const commandGroups: BrowserMenuCommand[][] = [
    [
      { name: 'Tab baru', icon: 'plus', shortcut: 'Ctrl+T', activate: () => addTab() },
      { name: 'Tab InPrivate', icon: 'shield', shortcut: 'Ctrl+Shift+N', activate: () => addTab(true) },
      { name: 'Duplikat tab aktif', icon: 'tab', activate: () => { setDraft(null); browser.duplicate(active); } },
      { name: 'Buka kembali tab tertutup', icon: 'reset', shortcut: 'Ctrl+Shift+T', activate: reopen },
    ],
    [],
    [
      { name: 'Favorit', icon: 'star', shortcut: 'Ctrl+Shift+O', activate: () => show('favorites') },
      { name: 'Riwayat', icon: 'history', shortcut: 'Ctrl+H', activate: () => show('history') },
      { name: 'Unduhan', icon: 'download', shortcut: 'Ctrl+J', activate: () => show('downloads') },
      { name: 'Daftar tab', icon: 'tab', activate: () => show('tabs') },
      { name: 'Koleksi', icon: 'archive', activate: () => show('collections') },
    ],
    [
      { name: 'Cetak', icon: 'print', shortcut: 'Ctrl+P', activate: () => show('print') },
      { name: 'Cari di halaman', icon: 'search', shortcut: 'Ctrl+F', activate: openFind },
    ],
    [
      { name: 'Pengaturan', icon: 'settings', activate: () => show('settings') },
      { name: 'Bantuan dan umpan balik', icon: 'help', activate: () => show('help') },
      { name: 'Tutup Browser', icon: 'close', activate: props.onCloseBrowser },
    ],
  ];

  const contextTab = context && tabs.find(tab => tab.id === context.id);
  const warning = active.status === 'blocked' && active.page?.warning;
  const warningPage = active.page;

  return (
    <div ref={frame} className={styles.frame + ' ' + controls.theme} data-skin={themeSkin} onKeyDown={keyDown}>
      <div className={styles.tabs} aria-label="Tab browser">
        <button type="button" className={styles.tabList} aria-label="Daftar tab" title="Daftar tab" aria-expanded={tool === 'tabs'} onClick={() => {
          if (tool === 'tabs') setTool(null); else show('tabs');
        }}><ControlIcon name="chevron" /></button>
        {tabs.map(tab => (
          <div key={tab.id} className={styles.tab} data-active={tab.id === active.id} data-private={tab.private || undefined} draggable
            onDragStart={event => { dragging.current = tab.id; event.dataTransfer.setData('text/plain', String(tab.id)); }}
            onDragEnd={() => { dragging.current = null; }}
            onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); if (dragging.current !== null) browser.move(dragging.current, tab.id); dragging.current = null; }}
            onAuxClick={event => { if (event.button === 1) { event.preventDefault(); closeTabs([tab.id]); } }}
            onContextMenu={event => {
              event.preventDefault();
              const bounds = frame.current?.getBoundingClientRect();
              if (bounds) setContext({ id: tab.id, x: Math.max(4, Math.min(event.clientX - bounds.left, bounds.width - 195)), y: Math.max(4, Math.min(event.clientY - bounds.top, bounds.height - 245)) });
            }}>
            <button type="button" title={tabTitle(tab)} aria-pressed={tab.id === active.id} onClick={() => select(tab)}>
              {tab.page?.favicon_png_base64
                ? <Image unoptimized width={14} height={14} alt="" src={'data:image/png;base64,' + tab.page.favicon_png_base64} />
                : <ControlIcon name={tab.private ? 'shield' : tab.native ? 'globe' : 'tab'} />}
              <span>{tabTitle(tab)}</span>
              {tab.pinned && <small title="Disematkan">•</small>}
              {tab.muted && <small title="Tab dibisukan">×</small>}
              {tab.status === 'loading' && <small aria-label="Memuat">…</small>}
            </button>
            <button type="button" aria-label="Tutup tab" title="Tutup tab" onClick={() => closeTabs([tab.id])}><ControlIcon name="close" /></button>
          </div>
        ))}
        <button type="button" className={styles.addTab} aria-label="Tab baru" title="Tab baru" onClick={() => addTab()}><ControlIcon name="plus" /></button>
      </div>
      {context && contextTab && <div className={styles.context} style={{ top: context.y, left: context.x }} aria-label="Menu tab">
        <button type="button" onClick={() => addTab()}>Tab baru</button>
        <button type="button" onClick={() => reload(contextTab)}>Muat ulang tab</button>
        <button type="button" onClick={() => { browser.duplicate(contextTab); setContext(null); setDraft(null); }}>Duplikat tab</button>
        <button type="button" onClick={() => { browser.patch(contextTab.id, { pinned: !contextTab.pinned }); if (!contextTab.pinned) browser.move(contextTab.id, tabs[0].id); setContext(null); }}>{contextTab.pinned ? 'Lepas sematan' : 'Sematkan tab'}</button>
        <button type="button" onClick={() => { browser.toggleMute(contextTab); setContext(null); }}>{contextTab.muted ? 'Aktifkan suara tab' : 'Bisukan tab'}</button>
        <button type="button" onClick={() => closeTabs([contextTab.id])}>Tutup tab</button>
        <button type="button" onClick={() => closeTabs(tabs.filter(item => item.id !== contextTab.id).map(item => item.id))}>Tutup tab lain</button>
        <button type="button" onClick={() => closeTabs(tabs.slice(tabs.indexOf(contextTab) + 1).map(item => item.id))}>Tutup tab di kanan</button>
        <button type="button" onClick={reopen}>Buka kembali tab tertutup</button>
        <button type="button" onClick={() => setContext(null)}>Tutup menu</button>
      </div>}
      <div className={styles.bar}>
        <button type="button" aria-label="Kembali" title="Kembali" disabled={!canGoBack} onClick={() => traverse(-1)}><ControlIcon name="back" /></button>
        <button type="button" className={styles.forward} aria-label="Maju" title="Maju" disabled={!canGoForward} onClick={() => traverse(1)}><ControlIcon name="back" /></button>
        {active.status === 'loading'
          ? <button type="button" aria-label="Hentikan pemuatan" title="Hentikan pemuatan" onClick={() => browser.stop()}><ControlIcon name="close" /></button>
          : <button type="button" aria-label="Muat ulang" title="Muat ulang" onClick={() => reload()}><ControlIcon name="reset" /></button>}
        <button type="button" aria-label="Beranda" title="Beranda" onClick={() => open(home)}><ControlIcon name="home" /></button>
        <form className={styles.address} onSubmit={event => {
          event.preventDefault();
          open(suggestion >= 0 && suggestions[suggestion] ? suggestions[suggestion][0] : addressField.current?.value ?? shownAddress);
        }}>
          <button type="button" className={styles.siteIndicator} aria-label="Informasi situs" title={url?.protocol === 'http:' ? 'HTTP · Tanpa enkripsi' : 'Informasi situs'} onClick={() => show('site')}>
            <ControlIcon name={url?.protocol === 'https:' ? 'filter' : 'globe'} />{url?.protocol === 'http:' && <span>HTTP</span>}
          </button>
          <input ref={addressField} value={shownAddress} aria-label="Alamat browser simulasi" placeholder="Cari atau masukkan alamat" autoComplete="off" spellCheck={false}
            aria-autocomplete="list" aria-controls={suggesting && suggestions.length ? 'browser-suggestions' : undefined}
            onFocus={() => setSuggesting(true)}
            onBlur={event => { if (!event.currentTarget.form?.contains(event.relatedTarget)) setSuggesting(false); }}
            onChange={event => { setDraft(event.target.value); setSuggesting(true); setSuggestion(-1); }}
            onKeyDown={event => {
              if (!suggestions.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
              event.preventDefault();
              setSuggestion(current => event.key === 'ArrowDown' ? (current + 1) % suggestions.length : (current <= 0 ? suggestions.length - 1 : current - 1));
            }} />
          {suggesting && !!suggestions.length && <div className={styles.suggestions} id="browser-suggestions" role="listbox">
            {suggestions.map(([value, title], index) => <button type="button" role="option" aria-selected={index === suggestion} key={value} onClick={() => open(value)}>{title} · {value}</button>)}
          </div>}
        </form>
        <button type="button" className={styles.favorite} aria-pressed={favorites.some(item => item.url === address)}
          aria-label="Tambah atau hapus favorit" title="Tambah atau hapus favorit" onClick={favorite}><ControlIcon name="star" /></button>
        <button type="button" aria-label="Ekstensi" title="Ekstensi" onClick={() => show('extensions')}><ControlIcon name="channels" /></button>
        <button type="button" className={styles.profile} aria-label="Profil" title={active.private ? 'InPrivate' : 'Profil latihan'} onClick={() => show('profile')}><ControlIcon name={active.private ? 'shield' : 'users'} /></button>
        <button ref={optionsButton} type="button" className={styles.options} aria-label="Pengaturan dan lainnya" title="Pengaturan dan lainnya" aria-haspopup="menu"
          aria-expanded={menu} aria-controls={menu ? 'browser-options' : undefined} onClick={() => { setMenu(!menu); setTool(null); setContext(null); }}><ControlIcon name="more" /></button>
      </div>
      {showBookmarks && !!favorites.length && <div className={styles.bookmarks} aria-label="Bilah favorit">
        {favorites.map(item => (
          <button type="button" key={item.url} title={item.url} onClick={() => openFavorite(item)}><ControlIcon name="globe" /> {item.title}</button>
        ))}
      </div>}
      {finding && <form className={styles.find} onSubmit={event => { event.preventDefault(); locateHit(1); }}>
        <input ref={findField} aria-label="Cari di halaman" value={find} onChange={event => { setFind(event.target.value); setFindIndex(-1); }} />
        <button type="button" onClick={() => locateHit(-1)}>Sebelumnya</button>
        <button type="submit">Berikutnya</button>
        <button type="button" onClick={() => { setFinding(false); setFind(''); }}>Tutup</button>
      </form>}
      {menu && <BrowserMenu groups={commandGroups} zoom={active.zoom} onZoom={zoom} onWindowSize={props.onWindowSize}
        isMaximized={props.isMaximized} anchor={optionsButton} onDismiss={() => setMenu(false)} />}
      {tool && <section className={styles.panel} aria-label={toolTitles[tool]}>
        <div className={styles.row}><h3>{toolTitles[tool]}</h3><button type="button" aria-label="Tutup panel browser" onClick={() => setTool(null)}>×</button></div>
        {tool === 'history' && <HistoryPanel visits={browser.visits} open={open} clear={browser.clearHistory} />}
        {tool === 'tabs' && tabs.map(tab => <div key={tab.id} className={`${styles.listItem} ${styles.tabEntry}`}>
          <button type="button" aria-current={tab.id === active.id ? 'page' : undefined} onClick={() => { select(tab); setTool(null); }}>
            <ControlIcon name={tab.private ? 'shield' : 'tab'} /><span>{tabTitle(tab)}</span></button>
          <button type="button" aria-label={`Tutup ${tabTitle(tab)}`} onClick={() => closeTabs([tab.id])}><ControlIcon name="close" /></button>
        </div>)}
        {tool === 'downloads' && <>
          {browser.native.version && <WebDownloads items={browser.native.downloads} cancel={id => browser.native.send('cancelDownload', { id })} />}
          <DownloadsPanel transfers={transfer.transfers} installed={downloads} cancel={transfer.cancel} openFolder={props.onOpenDownloads} />
        </>}
        {tool === 'favorites' && <FavoritesPanel items={favorites} open={open}
          remove={value => setFavorites(current => current.filter(item => item.url !== value))}
          move={(value, folder) => setFavorites(current => current.map(item => item.url === value ? { ...item, folder } : item))} />}
        {tool === 'collections' && <>
          <button type="button" disabled={!url || collections.some(item => item.url === address)}
            onClick={() => setCollections(current => [...current, { url: address, title: tabTitle(active), note: '' }])}>Simpan halaman</button>
          {collections.map(item => <div className={styles.listItem} key={item.url}>
            <button type="button" onClick={() => open(item.url)}>{item.title}</button>
            <textarea aria-label={'Catatan ' + item.title} value={item.note}
              onChange={event => setCollections(current => current.map(value => value.url === item.url ? { ...value, note: event.target.value } : value))} />
            <button type="button" onClick={() => setCollections(current => current.filter(value => value.url !== item.url))}>Hapus</button>
          </div>)}
        </>}
        {tool === 'settings' && <>
          <div className={styles.listItem}><strong>Tampilan</strong><label>Tema <select value={theme} onChange={event => setPreferences({ ...preferences, theme: event.target.value as typeof theme })}>
            <option value="system">Ikuti simulator</option><option value="win10">Terang</option><option value="win11">Gelap</option>
          </select></label>
          <label><input type="checkbox" checked={showBookmarks} onChange={event => setPreferences({ ...preferences, showBookmarks: event.target.checked })} /> Tampilkan bilah favorit</label></div>
          <div className={styles.listItem}><strong>Pencarian</strong>
            <label>Mesin pencari web <select value={searchEngine} onChange={event => setPreferences({ ...preferences, searchEngine: event.target.value as SearchEngine })}>
              {Object.entries(searchEngines).map(([id, engine]) => <option key={id} value={id}>{engine.label}</option>)}
            </select></label>
          </div>
          <div className={styles.listItem}><strong>Privasi</strong><p>InPrivate melewati riwayat lokal. Aktivitas SAT tetap dicatat pada sesi server.</p>
            {browser.native.version && <small>Microsoft Edge WebView2 {browser.native.version}</small>}
          </div>
          <div className={styles.listItem}><strong>Beranda</strong><button type="button" onClick={() => open(home)}>{home || 'Tab baru'}</button></div>
          <button type="button" onClick={() => show('downloads')}>Tampilkan unduhan</button>
        </>}
        {tool === 'site' && <div className={styles.listItem}>
          <strong>{url?.hostname ?? 'Tab lokal'}</strong>
          <p>{url?.protocol === 'http:' ? 'HTTP · tanpa enkripsi pada alamat yang ditampilkan.' : url ? 'HTTPS · skema alamat yang ditampilkan.' : 'Halaman internal simulator.'}</p>
          <p>{active.native ? 'Halaman web dirender oleh Microsoft Edge WebView2.' : active.remote
            ? 'Halaman web dirender oleh mesin browser di server.' : 'Indikator alamat berasal dari konfigurasi latihan.'}</p>
        </div>}
        {tool === 'print' && <div className={styles.document}><h2>{tabTitle(active)}</h2><p className={styles.prose}>{active.awaitingPortal ? 'Masuk untuk melihat isi portal.' : page?.body || 'Halaman ini tidak memiliki dokumen yang bisa dipratinjau.'}</p></div>}
        {tool === 'help' && <div className={styles.listItem}><strong>Tentang Browser latihan</strong>
          <p>Gunakan menu tab atau Ctrl+T, Ctrl+L, Ctrl+H, Ctrl+J, dan Ctrl+F ketika fokus berada di jendela latihan.</p>
          <p>Untuk umpan balik latihan, catat ID skenario dan langkah yang ingin dibahas dengan fasilitator.</p></div>}
        {tool === 'profile' && <div className={styles.listItem}><strong>{MTM_DEMO_USER.name}</strong><p>{MTM_DEMO_USER.email}</p><small>{session ? 'Sesi pembelajaran server' : 'Mode latihan lokal'}</small></div>}
        {tool === 'extensions' && <p>Ekstensi eksternal tidak tersedia di Browser latihan.</p>}
      </section>}
      {active.status === 'loading' && <progress className={styles.progress} aria-label="Memuat halaman" />}
      <div ref={content} className={styles.content} data-navigation-class={active.classification}
        data-browser-engine={active.native ? 'webview2' : active.status === 'remote' ? 'remote' : 'scenario'}
        onClick={() => { if (menu || context) { setMenu(false); setContext(null); } }}
        onScroll={event => { scrollPositions.current.set(active.id, { address, top: event.currentTarget.scrollTop }); }}>
        {props.isOpen && tabs.map(tab => tab.remote && <PublicBrowserView key={tab.id} request={tab.remote}
          visible={tab.id === active.id && tab.status === 'remote'}
          onPage={(revision, value, title) => browser.acceptRemotePage(tab.id, revision, value, title)} />)}
        {active.status !== 'remote' && <div className={styles.pageFrame} style={{ fontSize: active.zoom + '%' }}>
          {active.native && active.status !== 'error' ? <div className={styles.document}>
              <p role="status">{active.status === 'loading' ? 'Microsoft Edge memuat halaman…' : 'Halaman dirender oleh Microsoft Edge WebView2.'}</p>
            </div> : active.classification === 'TRAINING_SCENARIO_URL' && sessionEnded ? <div className={styles.document}>
              <h2>Akses diblokir</h2><p>Sesi pembelajaran selesai atau tidak tersedia. Muat ulang skenario untuk memulai sesi baru.</p>
            </div> : active.status === 'loading' ? <div className={styles.document}><p role="status">Memuat halaman latihan…</p></div>
            : active.status === 'error' || active.status === 'blocked' ? <div className={styles.document}>
              <h2>{warning ? warningTitles[warning] : active.status === 'blocked' ? 'Akses diblokir' : 'Halaman tidak dapat dimuat'}</h2>
              <p>{active.error ?? 'Periksa alamat dan konteks latihan sebelum memilih tindakan.'}</p>
              <div className={styles.row}>
                <button type="button" onClick={() => { if (warning) signal('warning_back', address); if (active.index > 0) traverse(-1); else void navigate(active, '', { emit: false }); }}>Kembali</button>
                {warningPage && warning && warning !== 'blocked' && <button type="button" onClick={() => {
                  signal('warning_ignored', address);
                  void navigate(active, parseScenarioUrl(warningPage.redirect_to ?? '')?.href ?? address, {
                    reload: true, proceed: !warningPage.redirect_to,
                  });
                }}>Lanjutkan dalam simulasi</button>}
                {warning && <button type="button" onClick={() => { signal('website_reported', address); setNotice('Halaman ditandai untuk ditinjau pada sesi ini.'); }}>Laporkan situs</button>}
                {!warning && <button type="button" onClick={() => reload()}>Coba lagi</button>}
              </div>
            </div> : page && active.awaitingPortal ? <TrainingPortalLogin page={page} onEnter={() => {
              browser.enterPortal();
              content.current?.scrollTo({ top: 0 });
            }} /> : page ? <>
              {(props.lab || props.allowSiteReport || page.risk) && <div className={styles.row}><button type="button" onClick={() => {
                signal('website_reported', address);
                setNotice('Halaman ditandai untuk ditinjau pada sesi ini.');
              }}>Laporkan situs</button></div>}
              <BrowserPage key={active.id + ':' + address} page={page} find={find.trim()}
              popup={popup?.tab === active.id && popup.url === address ? popup.link : null}
              onLink={follow} onPopup={link => { setPopup({ tab: active.id, url: address, link }); signal('browser_popup_opened', link.url); }}
              onPopupLink={link => follow(link, true)} onClosePopup={() => setPopup(null)}
              onButton={id => signal('button_clicked', id)}
              submitted={!!page.form && page.form.id === active.submittedForm}
              onForm={id => { browser.patch(active.id, { submittedForm: id }); signal('form_submitted', id); }}
              onDownload={onDownload ? file => transfer.start(file, { tabId: active.id, url: address }) : undefined} isDownloaded={isDownloaded}
              downloading={file => transfer.transfers.some(item => item.file.name === file.name && item.status === 'running')} /></>
              : <BrowserStartPage key={active.id} privateTab={active.private} favorites={favorites} hasPortal={Boolean(home)}
                open={open} openPortal={() => open(home)} openFavorite={openFavorite} show={show} />}
        </div>}
      </div>
      <div className={styles.status}>
        <span>{url ? 'Host: ' + url.hostname + (url.protocol === 'http:' ? ' · Tanpa enkripsi (HTTP)' : '') : 'Browser latihan'}</span>
        <button type="button" onClick={() => show('downloads')}>Unduhan: {downloads.length + browser.native.downloads.length}</button>
        <span className={notice ? styles.feedback : undefined} role="status">{notice ||
          (active.native ? 'Web nyata · Microsoft Edge WebView2' : active.status === 'remote' ? 'Situs publik · Browser web' :
            browser.activityError || props.linkActivityError ? 'Sebagian aktivitas gagal disimpan.' : sessionEnded ? 'Sesi SAT tidak tersedia' : 'Sesi pembelajaran')}</span>
      </div>
    </div>
  );
}
