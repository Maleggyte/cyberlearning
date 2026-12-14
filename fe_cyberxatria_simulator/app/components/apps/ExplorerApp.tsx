'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Skin } from '../../store/windowStore';
import type { TriggerEventType } from '../../types/scenario';
import { describeFile, fileExtension } from '../../../shared/scenarioFile';
import { filesIn, folderLocation, insertEntry, isInternalFolder, makeArchive, newFolderId, pasteEntries, removeEntries, renameEntry, rootLocation,
  validateFileName, type ExplorerEntry, type ExplorerFolders, type ExplorerLocation, type FileClipboard } from '../../services/explorerFiles';
import ControlIcon from '../ControlIcon';
import ExplorerFileIcon from './ExplorerFileIcon';
import FilePreview from './FilePreview';
import ExplorerCommands, { sortLabels, type ExplorerAction, type ExplorerGroup, type ExplorerPane, type ExplorerView, type SortColumn } from './ExplorerCommands';
import ExplorerContextMenu from './ExplorerContextMenu';
import ExplorerDialog from './ExplorerDialog';
import ExplorerGlyph from './ExplorerGlyph';
import styles from './ExplorerApp.module.css';

interface Props {
  skin: Skin;
  folders?: ExplorerFolders;
  showHidden?: boolean;
  navigation?: { folder: string } | null;
  onOpenFile?: (file: ExplorerEntry) => void;
  onLabEvent?: (event: TriggerEventType, target: string) => void;
  onEditFolders: (edit: (folders: ExplorerFolders) => ExplorerFolders) => void;
}

const dateGroups = ['Hari ini', '7 hari terakhir', 'Bulan ini', 'Bulan lalu', 'Awal tahun ini', 'Lebih lama', 'Tanggal tidak tersedia'];
const columns = ['name', 'modified', 'kind', 'size'] as const;
const noFolders: ExplorerFolders = {};
const noFiles: ExplorerEntry[] = [];
type ExplorerTab = { id: number; paths: ExplorerLocation[][]; index: number };
type Favorite = { entry: ExplorerEntry; path: ExplorerLocation[] };
type Dialog = { action: 'folder' | 'text' | 'rename' | 'delete' | 'share' | 'path' | 'properties' | 'options'; entries: ExplorerEntry[] };
const collator = new Intl.Collator('id-ID', { numeric: true, sensitivity: 'base' });

function pushPath(tab: ExplorerTab, destination: ExplorerLocation[]) {
  const path = tab.paths[tab.index];
  if (destination.length === path.length && destination.every((location, index) => location.id === path[index].id)) return tab;
  return { ...tab, paths: [...tab.paths.slice(0, tab.index + 1), destination], index: tab.index + 1 };
}

function bytes(value: string) {
  const match = /^\s*([\d.,]+)\s*(B|BYTES?|[KMGT]I?B)?\s*$/i.exec(value);
  if (!match) return Infinity;
  const parts = match[1];
  const number = Number(parts.includes('.') && parts.includes(',')
    ? parts.lastIndexOf(',') > parts.lastIndexOf('.') ? parts.replaceAll('.', '').replace(',', '.') : parts.replaceAll(',', '')
    : parts.replace(',', '.'));
  return Number.isFinite(number) ? number * 1024 ** ('KMGT'.indexOf(match[2]?.[0]?.toUpperCase() ?? 'B') + 1) : Infinity;
}

function groupBySize(items: ExplorerEntry[]) {
  const groups = ['Di bawah 16 KB', '16 KB–1 MB', '1–128 MB', '128 MB ke atas', 'Ukuran tidak tersedia']
    .map(label => ({ label, files: [] as ExplorerEntry[] }));
  for (const file of items) {
    const size = file.kind === 'Folder' ? Infinity : bytes(file.size);
    const index = size < 16384 ? 0 : size < 1048576 ? 1 : size < 134217728 ? 2 : Number.isFinite(size) ? 3 : 4;
    groups[index].files.push(file);
  }
  return groups.filter(group => group.files.length);
}

function fileDate(value: string) {
  const date = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:\s|$)/.exec(value);
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]|$)/.exec(value);
  if (!date && !iso) return;
  const [year, month, day] = date ? [Number(date[3]), Number(date[2]), Number(date[1])] : [Number(iso![1]), Number(iso![2]), Number(iso![3])];
  const result = new Date(Date.UTC(year, month - 1, day));
  if (result.getUTCDate() === day && result.getUTCMonth() === month - 1) return result;
}

function groupByDate(items: ExplorerEntry[], today: Date) {
  const groups = dateGroups.map(label => ({ label, files: [] as ExplorerEntry[] }));
  const currentDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const recent = Date.UTC(today.getFullYear(), today.getMonth(), 1);
  const lastMonth = Date.UTC(today.getFullYear(), today.getMonth() - 1, 1);
  const firstDay = Date.UTC(today.getFullYear(), 0, 1);
  for (const file of items) {
    const date = fileDate(file.modified)?.valueOf();
    const bucket = date === undefined ? 6 : date >= currentDay ? 0 : date >= currentDay - 6 * 86400000 ? 1 :
      date >= recent ? 2 : date >= lastMonth ? 3 : date >= firstDay ? 4 : 5;
    groups[bucket].files.push(file);
  }
  return groups.filter(group => group.files.length);
}

export default function ExplorerApp({ skin, folders = noFolders, showHidden = true, navigation, onOpenFile, onLabEvent, onEditFolders }: Props) {
  const folderNames = [...new Set([...Object.keys(folders).filter(name => !isInternalFolder(name)), 'Documents', 'Downloads'])];
  const [tabs, setTabs] = useState<ExplorerTab[]>(() => [{ id: 1, paths: [[rootLocation(navigation?.folder ?? folderNames[0])]], index: 0 }]);
  const [activeId, setActiveId] = useState(1);
  const nextId = useRef(1);
  const [selection, setSelection] = useState<ExplorerEntry[]>([]);
  const selectionAnchor = useRef<ExplorerEntry | null>(null);
  const [previewItem, setPreviewItem] = useState<ExplorerEntry | null>(null);
  const [lastNavigation, setLastNavigation] = useState(navigation);
  const [groupBy, setGroupBy] = useState<ExplorerGroup | null>(null);
  const [sort, setSort] = useState<{ column: SortColumn; ascending: boolean }>({ column: 'name', ascending: true });
  const [query, setQuery] = useState('');
  const [folded, setFolded] = useState<Set<string>>(() => new Set());
  const [today] = useState(() => new Date());
  const [pane, setPane] = useState<ExplorerPane>('preview');
  const [view, setView] = useState<ExplorerView>('details');
  const [extensions, setExtensions] = useState(true);
  const [hidden, setHidden] = useState(showHidden);
  const [clipboard, setClipboard] = useState<FileClipboard | null>(null);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [context, setContext] = useState<{ anchor: { x: number; y: number }; origin: HTMLElement } | null>(null);
  const [dialogError, setDialogError] = useState('');
  const [notice, setNotice] = useState('');
  const [previewWidth, setPreviewWidth] = useState(48);
  const split = useRef<HTMLDivElement>(null);
  const selectedButton = useRef<HTMLButtonElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const restoreFileFocus = useRef(false);
  const tab = tabs.find(item => item.id === activeId) ?? tabs[0];
  const path = tab.paths[tab.index];
  const missing = path.findIndex(location => isInternalFolder(location.id) && !Object.hasOwn(folders, location.id));
  const folderTrail = missing < 0 ? path : path.slice(0, missing);
  const current = folderTrail.at(-1) ?? rootLocation(folderNames[0]);
  const currentFolder = current.name;
  const folderItems = Object.hasOwn(folders, current.id) ? folders[current.id] : noFiles;
  const search = query.trim().toLocaleLowerCase('id-ID');
  const items = useMemo(() => folderItems.filter(file => (hidden || !file.name.startsWith('.')) &&
    (!search || file.name.toLocaleLowerCase('id-ID').includes(search))).sort((a, b) => {
    if ((a.kind === 'Folder') !== (b.kind === 'Folder')) return a.kind === 'Folder' ? -1 : 1;
    let order: number;
    switch (sort.column) {
      case 'modified': order = (fileDate(a.modified)?.valueOf() ?? 0) - (fileDate(b.modified)?.valueOf() ?? 0); break;
      case 'kind': order = collator.compare(describeFile(a).label, describeFile(b).label); break;
      case 'size': order = (bytes(a.size) - bytes(b.size)) || 0; break;
      case 'extension': order = collator.compare(fileExtension(a.name), fileExtension(b.name)); break;
      default: order = collator.compare(a.name, b.name);
    }
    return (sort.ascending ? order : -order) || collator.compare(a.name, b.name);
  }), [folderItems, hidden, search, sort]);
  const fileIndices = useMemo(() => new Map(folderItems.map((file, index) => [file, index])), [folderItems]);
  const group = groupBy ?? (current.id === 'Downloads' ? 'date' : 'none');

  const groups = useMemo(() => {
    if (group === 'date') return groupByDate(items, today);
    if (group === 'size') return groupBySize(items);
    if (group === 'none') return [{ label: '', files: items }];
    const groups = new Map<string, ExplorerEntry[]>();
    for (const file of items) {
      const label = group === 'kind' ? describeFile(file).label : file.name[0]?.toLocaleUpperCase('id-ID') ?? '#';
      const files = groups.get(label);
      if (files) files.push(file); else groups.set(label, [file]);
    }
    return Array.from(groups, ([label, files]) => ({ label, files })).sort((a, b) => collator.compare(a.label, b.label));
  }, [group, items, today]);
  const displayOrder = groups.flatMap(value => folded.has(value.label) ? [] : value.files);
  const visibleItems = new Set(displayOrder);
  const selectedItems = selection.filter(file => visibleItems.has(file));
  const selectedSet = new Set(selectedItems);
  const selected = selectedItems.length === 1 ? selectedItems[0] : null;

  if (lastNavigation !== navigation) {
    setLastNavigation(navigation);
    if (navigation) {
      setTabs(current => current.map(value => value.id === tab.id ? pushPath(value, [rootLocation(navigation.folder)]) : value));
      setSelection([]);
      setQuery('');
      setFolded(new Set());
      setNotice('');
      setContext(null);
      setPreviewItem(null);
    }
  }

  useEffect(() => {
    if (!previewItem && restoreFileFocus.current) {
      restoreFileFocus.current = false;
      selectedButton.current?.focus({ preventScroll: true });
    }
  }, [previewItem]);

  function clearSelection() {
    setSelection([]);
    selectionAnchor.current = null;
    setQuery('');
    setFolded(new Set());
    setNotice('');
    setContext(null);
  }

  function changePath(destination: ExplorerLocation[]) {
    setTabs(current => current.map(value => value.id === tab.id ? pushPath(value, destination) : value));
    clearSelection();
  }

  function traverse(offset: number) {
    if (!tab.paths[tab.index + offset]) return;
    setTabs(current => current.map(value => value.id === tab.id ? { ...value, index: value.index + offset } : value));
    clearSelection();
  }

  function addTab() {
    const id = ++nextId.current;
    setTabs(tabs => [...tabs, { id, paths: [folderTrail.length ? [...folderTrail] : [current]], index: 0 }]);
    setActiveId(id);
    clearSelection();
  }

  function closeTab(id: number) {
    if (tabs.length === 1) return;
    const index = tabs.findIndex(value => value.id === id);
    const remaining = tabs.filter(value => value.id !== id);
    if (id === activeId) {
      setActiveId(remaining[Math.min(index, remaining.length - 1)].id);
      clearSelection();
    }
    setTabs(remaining);
  }

  function openFile(item: ExplorerEntry) {
    if (item.kind === 'Folder') {
      const location = folderLocation(item);
      if (!folderTrail.some(level => level.id === location.id)) changePath([...folderTrail, location]);
    } else {
      setSelection([item]);
      setPreviewItem(item);
    }
    onOpenFile?.(item);
  }

  function goUp() {
    if (folderTrail.length > 1) changePath(folderTrail.slice(0, -1));
  }

  function pick(item: ExplorerEntry, toggle = false, range = false) {
    const anchor = selectionAnchor.current ? displayOrder.indexOf(selectionAnchor.current) : -1;
    if (range && anchor >= 0) {
      const index = displayOrder.indexOf(item);
      setSelection(displayOrder.slice(Math.min(anchor, index), Math.max(anchor, index) + 1));
    } else {
      selectionAnchor.current = item;
      setSelection(toggle ? selectedSet.has(item) ? selectedItems.filter(value => value !== item) : [...selectedItems, item] : [item]);
    }
  }

  function showContext(origin: HTMLElement, item?: ExplorerEntry, x?: number, y?: number) {
    if (item) {
      if (!selectedSet.has(item)) pick(item);
    } else {
      setSelection([]);
      selectionAnchor.current = null;
    }
    const bounds = origin.getBoundingClientRect();
    setContext({ origin, anchor: { x: x ?? bounds.left + 12, y: y ?? bounds.bottom } });
  }

  function dismissContext(restore = false) {
    if (restore) context?.origin.focus({ preventScroll: true });
    setContext(null);
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-file-row]'));
    const index = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 :
      Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)));
    rows[target]?.focus();
    const next = displayOrder[target];
    if (next) pick(next, false, event.shiftKey);
  }

  function resizePreview(width: number) {
    setPreviewWidth(Math.round(Math.max(28, Math.min(66, width))));
  }

  const modifiedToday = () => new Date().toLocaleDateString('id-ID');
  const virtualPaths = (entries: ExplorerEntry[]) => entries.map(entry => `S:\\${[...folderTrail.map(level => level.name), entry.name].join('\\')}`).join('\n');

  function copyPath(entries: ExplorerEntry[]) {
    const value = virtualPaths(entries);
    if (!navigator.clipboard) { setDialog({ action: 'path', entries }); return; }
    void navigator.clipboard.writeText(value).then(() => {
      setNotice('Lokasi virtual disalin.');
    }).catch(() => setDialog({ action: 'path', entries }));
  }

  function doAction(action: ExplorerAction) {
    switch (action) {
      case 'open': if (selected) openFile(selected); return;
      case 'cut': case 'copy':
        if (!selectedItems.length) return;
        setClipboard({ source: current.id, items: selectedItems, cut: action === 'cut' });
        setNotice(action === 'cut' ? 'Siap dipindahkan. Buka lokasi tujuan dan pilih Paste.' : 'File disalin ke clipboard Explorer.');
        return;
      case 'paste': {
        if (!clipboard) return;
        onEditFolders(folders => {
          const result = pasteEntries(folders, current.id, clipboard);
          if (!result.entries.length) { setNotice('Item tidak dapat ditempel di folder ini.'); return folders; }
          if (clipboard.cut) {
            const replacements = new Map(result.moved.map(value => [value.entry, value.replacement]));
            const movedFolders = new Map(result.moved.filter(value => value.entry.kind === 'Folder')
              .map(value => [folderLocation(value.entry).id, folderLocation(value.replacement)]));
            const rebase = (path: ExplorerLocation[]) => {
              const index = path.findIndex(location => movedFolders.has(location.id));
              return index < 0 ? path : [...folderTrail, movedFolders.get(path[index].id)!, ...path.slice(index + 1)];
            };
            setFavorites(existing => existing.map(item => replacements.has(item.entry)
              ? { entry: replacements.get(item.entry)!, path: folderTrail } : { ...item, path: rebase(item.path) }));
            if (movedFolders.size) setTabs(existing => existing.map(tab => ({ ...tab, paths: tab.paths.map(rebase) })));
            setClipboard(null);
          }
          setSelection(result.entries);
          setNotice(`${result.entries.length} item ditempel.`);
          return result.folders;
        });
        return;
      }
      case 'zip':
        if (!selectedItems.length) return;
        onEditFolders(folders => {
          try {
            const entry = makeArchive(folders, current.id, selectedItems, modifiedToday());
            const next = insertEntry(folders, current.id, entry);
            if (next !== folders) { setSelection([entry]); setNotice(`Arsip virtual ${entry.name} dibuat.`); }
            return next;
          } catch (error) {
            setNotice(error instanceof Error ? error.message : 'Arsip tidak dapat dibuat.');
            return folders;
          }
        });
        return;
      case 'favorite':
        if (!selectedItems.length) return;
        setFavorites(existing => [...existing, ...selectedItems.filter(entry => !existing.some(item => item.entry === entry)).map(entry => ({ entry, path: folderTrail }))]);
        setNotice('Pilihan ditambahkan ke Favorites.');
        return;
      case 'path': if (selectedItems.length) copyPath(selectedItems); return;
      case 'all': setSelection(displayOrder); return;
      case 'none': selectionAnchor.current = null; setSelection([]); return;
      case 'invert': setSelection(displayOrder.filter(item => !selectedSet.has(item))); return;
      case 'rename': if (!selected) return; break;
      case 'properties':
        if (selected && selected.kind !== 'Folder') onLabEvent?.('file_inspected', selected.sourceName ?? selected.name);
        break;
      case 'delete': case 'share': if (!selectedItems.length) return; break;
    }
    setDialogError('');
    setDialog({ action, entries: selectedItems });
  }

  function commitDialog(name: string) {
    if (!dialog) return;
    if (dialog.action === 'delete') {
      onEditFolders(folders => removeEntries(folders, current.id, dialog.entries));
      setSelection([]);
      setNotice(`${dialog.entries.length} item dihapus dari lokasi virtual.`);
      setDialog(null);
      return;
    }
    onEditFolders(folders => {
      const list = filesIn(folders, current.id);
      const original = dialog.action === 'rename' ? dialog.entries[0] : undefined;
      const error = validateFileName(name, list, original);
      if (error) { setDialogError(error); return folders; }
      if (original) {
        const result = renameEntry(folders, current.id, original, name);
        setSelection([result.entry]);
        setFavorites(existing => existing.map(item => item.entry === original ? { ...item, entry: result.entry } : item));
        if (original.kind === 'Folder' && original !== result.entry) {
          const id = folderLocation(original).id;
          setTabs(existing => existing.map(tab => ({ ...tab, paths: tab.paths.map(path => path.map(level => level.id === id ? { id, name } : level)) })));
        }
        setDialog(null);
        return result.folders;
      }
      const folder = dialog.action === 'folder';
      const entry: ExplorerEntry = { name, kind: folder ? 'Folder' : 'Text Document', size: folder ? '' : '0 bytes', modified: modifiedToday(),
        ...(folder ? { folderId: newFolderId() } : { content: '' }) };
      const next = insertEntry(folders, current.id, entry);
      if (next !== folders) { setSelection([entry]); setDialog(null); }
      return next;
    });
  }

  function showName(entry: ExplorerEntry) {
    if (extensions || entry.kind === 'Folder' || !fileExtension(entry.name) || entry.name.startsWith('.')) return entry.name;
    return entry.name.slice(0, entry.name.lastIndexOf('.'));
  }

  function details(entries: ExplorerEntry[]) {
    const entry = entries.length === 1 ? entries[0] : null;
    return <dl className={styles.details}>
      <dt>Nama</dt><dd>{entry?.name ?? currentFolder}</dd>
      <dt>Jenis</dt><dd>{entry ? describeFile(entry).label : entries.length ? `${entries.length} item terpilih` : 'Folder virtual'}</dd>
      {entry && <><dt>Ukuran</dt><dd>{entry.size || '—'}</dd><dt>Diubah</dt><dd>{entry.modified || '—'}</dd></>}
      <dt>Lokasi</dt><dd>{entry ? virtualPaths(entries) : `S:\\${folderTrail.map(level => level.name).join('\\')}`}</dd>
    </dl>;
  }

  function renderDialog() {
    if (!dialog) return null;
    const { action, entries } = dialog;
    const close = () => setDialog(null);
    if (action === 'options') return <ExplorerDialog title="Explorer Options" dismiss={close}>
      <label className={styles.option}><input type="checkbox" checked={extensions} onChange={event => setExtensions(event.target.checked)} /> Tampilkan ekstensi file</label>
      <label className={styles.option}><input type="checkbox" checked={hidden} onChange={event => setHidden(event.target.checked)} /> Tampilkan file tersembunyi</label>
      <button type="button" onClick={() => { setView('details'); setPane('preview'); setSort({ column: 'name', ascending: true }); setGroupBy(null); setFolded(new Set()); setExtensions(true); setHidden(true); }}>
        Pulihkan pengaturan tampilan
      </button>
    </ExplorerDialog>;
    if (action === 'properties') return <ExplorerDialog title="Properties" dismiss={close}>
      {details(entries)}
      {onLabEvent && entries.length === 1 && entries[0].kind !== 'Folder' && <button type="button" onClick={() => {
        onLabEvent('file_reported', entries[0].sourceName ?? entries[0].name);
        close();
      }}>Laporkan file</button>}
    </ExplorerDialog>;
    if (action === 'share' || action === 'path') return <ExplorerDialog title={action === 'share' ? 'Share' : 'Copy path'} dismiss={close}>
      <label className={styles.dialogField}>Lokasi virtual<textarea readOnly value={virtualPaths(entries)} onFocus={event => event.currentTarget.select()} autoFocus rows={3} /></label>
      {action === 'share' && <button type="button" onClick={() => copyPath(entries)}>Salin lokasi</button>}
    </ExplorerDialog>;
    if (action === 'delete') return <ExplorerDialog title="Delete" dismiss={close} confirm="Hapus" submit={() => commitDialog('')}>
      <p>Hapus {entries.length === 1 ? entries[0].name : `${entries.length} item`} dari Explorer virtual?</p>
    </ExplorerDialog>;
    const initialName = action === 'rename' ? entries[0].name : action === 'folder' ? 'New folder' : 'New text document.txt';
    return <ExplorerDialog title={action === 'rename' ? 'Rename' : action === 'folder' ? 'New folder' : 'New text document'} dismiss={close}
      confirm={action === 'rename' ? 'Ganti nama' : 'Buat'} submit={event => commitDialog(String(new FormData(event.currentTarget).get('name') ?? '').trim())}>
      <label className={styles.dialogField}>Nama<input name="name" defaultValue={initialName} autoFocus onFocus={event => event.currentTarget.select()} maxLength={200} required /></label>
      {dialogError && <p role="alert" className={styles.dialogError}>{dialogError}</p>}
    </ExplorerDialog>;
  }

  if (previewItem) return <FilePreview file={previewItem} skin={skin} onClose={() => {
    restoreFileFocus.current = true;
    setPreviewItem(null);
  }} />;

  return <div className={styles.explorer} data-explorer-window data-skin={skin} onKeyDown={event => {
    if (dialog || event.defaultPrevented) return;
    if (event.key === 'F3' || (event.ctrlKey && event.key.toLowerCase() === 'e')) {
      event.preventDefault(); searchField.current?.focus(); searchField.current?.select();
    } else if (event.altKey && event.key === 'ArrowUp') { event.preventDefault(); goUp(); }
    else if (event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault(); traverse(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (!(event.target as HTMLElement).closest('input, textarea, select')) {
      const shortcuts: Record<string, ExplorerAction> = { a: 'all', x: 'cut', c: 'copy', v: 'paste' };
      const command = event.ctrlKey && !event.altKey ? event.shiftKey && event.key.toLowerCase() === 'c' ? 'path' : shortcuts[event.key.toLowerCase()] :
        event.altKey && event.key === 'Enter' ? 'properties' : event.key === 'F2' ? 'rename' : event.key === 'Delete' ? 'delete' : undefined;
      if (command) { event.preventDefault(); doAction(command); }
    }
  }}>
    <div className={styles.tabBar} aria-label="Tab folder">
      {tabs.map(value => {
        const name = value.paths[value.index].findLast(level => !isInternalFolder(level.id) || Object.hasOwn(folders, level.id))?.name ?? currentFolder;
        return <div className={styles.tab} key={value.id} data-active={tab.id === value.id}>
          <button type="button" aria-pressed={tab.id === value.id} title={name} onClick={() => {
            if (value.id !== activeId) { setActiveId(value.id); clearSelection(); }
          }}><ExplorerFileIcon file={{ kind: 'Folder', name }} location /><span>{name}</span></button>
          {tabs.length > 1 && <button type="button" className={styles.closeTab} aria-label={'Tutup tab ' + name} onClick={() => closeTab(value.id)}>
            <ExplorerGlyph name="dismiss" size={13} />
          </button>}
        </div>;
      })}
      <button type="button" className={styles.newTab} aria-label="Tab folder baru" title="Tab folder baru" onClick={addTab}><ExplorerGlyph name="add_circle" /></button>
    </div>
    <div className={styles.toolbar}>
      <div className={styles.stepButtons}>
        <button type="button" aria-label="Kembali" title="Kembali" disabled={!tab.index} onClick={() => traverse(-1)}><ExplorerGlyph name="arrow_left" /></button>
        <button type="button" aria-label="Maju" title="Maju" disabled={tab.index >= tab.paths.length - 1} onClick={() => traverse(1)}><ExplorerGlyph name="arrow_right" /></button>
        <button type="button" aria-label="Folder induk" title="Folder induk" disabled={folderTrail.length < 2} onClick={goUp}><ExplorerGlyph name="arrow_up" /></button>
        <button type="button" aria-label="Segarkan daftar" title="Segarkan daftar" onClick={clearSelection}><ExplorerGlyph name="arrow_sync" /></button>
      </div>
      <nav className={styles.address} aria-label="Lokasi folder">
        <ExplorerGlyph name="desktop" size={16} />
        {folderTrail.map(({ name }, index) => <span key={index} className={styles.crumb}>
          <ControlIcon name="chevron" />
          {index === folderTrail.length - 1 ? <span aria-current="location" title={name}>{name}</span>
            : <button type="button" title={name} onClick={() => changePath(folderTrail.slice(0, index + 1))}>{name}</button>}
        </span>)}
      </nav>
      <div className={styles.search}><ControlIcon name="search" />
        <input ref={searchField} aria-label="Cari file dalam folder" placeholder={'Cari di ' + currentFolder} value={query} onChange={event => {
          setQuery(event.target.value); setSelection([]);
        }} />
        {query && <button type="button" aria-label="Hapus pencarian file" onClick={() => { setQuery(''); setSelection([]); searchField.current?.focus(); }}><ControlIcon name="close" /></button>}
      </div>
    </div>
    <ExplorerCommands selected={selectedItems.length} count={displayOrder.length} canPaste={!!clipboard && (!clipboard.cut || clipboard.source !== current.id)}
      sort={sort} view={view} group={group} pane={pane} extensions={extensions} hidden={hidden} action={doAction} setSort={setSort} setView={setView}
      setGroup={value => { setGroupBy(value); setFolded(new Set()); }} setPane={setPane}
      toggleExtensions={() => setExtensions(value => !value)} toggleHidden={() => setHidden(value => !value)} />
    <div className={styles.main}>
      <nav className={styles.folders} aria-label="Folder Explorer">
        <span>Akses cepat</span>
        {folderNames.map(name => <button key={name} type="button" aria-current={current.id === name ? 'page' : undefined} title={name}
          onClick={() => changePath([rootLocation(name)])}><ExplorerFileIcon file={{ name, kind: 'Folder' }} location /><span>{name}</span></button>)}
        {!!favorites.length && <><hr /><span>Favorites</span>{favorites.map(({ entry, path }, index) => {
          const parent = path.at(-1);
          if (!parent || !filesIn(folders, parent.id).includes(entry)) return null;
          return <button key={index} type="button" title={entry.name} onClick={() => {
            if (entry.kind === 'Folder') changePath([...path, folderLocation(entry)]);
            else { changePath(path); setSelection([entry]); }
          }}><ExplorerGlyph name="star" /><span>{entry.name}</span></button>;
        })}</>}
      </nav>
      <div ref={split} className={styles.split} data-preview={pane !== 'none'} style={{ '--preview-width': previewWidth + '%' } as CSSProperties}>
        <div className={styles.list} data-view={view} aria-label="Daftar file" tabIndex={0} onKeyDown={event => {
          if (event.target === event.currentTarget && (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) {
            event.preventDefault(); showContext(event.currentTarget);
          } else handleKeys(event);
        }} onContextMenu={event => {
          if ((event.target as HTMLElement).closest('button')) return;
          event.preventDefault(); showContext(event.currentTarget, undefined, event.clientX, event.clientY);
        }} onScroll={() => { if (context) dismissContext(); }}>
          {view === 'details' && <div className={styles.columns}>{columns.map(column => <button type="button" key={column}
            aria-label={'Urutkan menurut ' + sortLabels[column]} aria-pressed={sort.column === column}
            onClick={() => setSort({ column, ascending: sort.column !== column || !sort.ascending })}>
            {sortLabels[column]}{sort.column === column && <span aria-label={sort.ascending ? 'Naik' : 'Turun'}>{sort.ascending ? ' ↑' : ' ↓'}</span>}
          </button>)}</div>}
          {items.length === 0 ? <p className={styles.empty}>{search ? 'Tidak ada file yang cocok.' : 'Folder ini kosong.'}</p> : groups.map(({ label, files }) => (
            <section key={label} className={styles.fileGroup} aria-label={label || undefined}>
              {label && <button type="button" className={styles.group} aria-expanded={!folded.has(label)} onClick={() => {
                setFolded(previous => { const next = new Set(previous); if (!next.delete(label)) next.add(label); return next; });
                setSelection(current => current.filter(item => !files.includes(item)));
              }}><ControlIcon name="chevron" />{label}<small>{files.length}</small></button>}
              {!folded.has(label) && files.map(item => {
                const isSelected = selectedSet.has(item);
                const format = describeFile(item);
                return <button key={fileIndices.get(item)} type="button" className={styles.row} ref={selected === item ? selectedButton : undefined}
                  data-file-row data-file-format={format.format} data-suspicious={Boolean(item.is_suspicious)} aria-pressed={isSelected}
                  data-cut={Boolean(clipboard?.cut && clipboard.items.includes(item))}
                  onClick={event => pick(item, event.ctrlKey || event.metaKey, event.shiftKey)} onDoubleClick={() => openFile(item)}
                  onContextMenu={event => { event.preventDefault(); event.stopPropagation(); showContext(event.currentTarget, item, event.clientX, event.clientY); }}
                  onKeyDown={event => {
                    if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
                      event.preventDefault(); showContext(event.currentTarget, item);
                    } else if (event.key === 'Enter' && !event.altKey) { event.preventDefault(); openFile(item); }
                  }}>
                  <span className={styles.name}><ExplorerFileIcon file={item} /><span title={item.name}>{showName(item)}</span></span>
                  <span title={item.modified}>{item.modified}</span><span title={format.label}>{format.label}</span><span title={item.size}>{item.size}</span>
                </button>;
              })}
            </section>
          ))}
        </div>
        {pane !== 'none' && <>
          <div className={styles.divider} role="separator" aria-label="Lebar panel pratinjau" aria-orientation="vertical"
            aria-valuemin={28} aria-valuemax={66} aria-valuenow={previewWidth} tabIndex={0}
            onPointerDown={event => { if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId); }}
            onPointerMove={event => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId) || !split.current) return;
              const bounds = split.current.getBoundingClientRect();
              if (bounds.width) resizePreview(100 * (bounds.right - event.clientX) / bounds.width);
            }}
            onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
              event.preventDefault(); resizePreview(previewWidth + (event.key === 'ArrowLeft' ? 5 : -5));
            }} />
          <aside className={styles.preview} aria-label={pane === 'preview' ? 'Panel pratinjau' : 'Details pane'}>
            {pane === 'details' ? details(selectedItems) : selected && selected.kind !== 'Folder' ? <FilePreview key={fileIndices.get(selected)} file={selected} skin={skin} />
              : <div className={styles.emptyPreview}>
                {selected ? <ExplorerFileIcon file={selected} size={32} /> : <ControlIcon name="panel" />}
                <p>{selected ? selected.name : selectedItems.length > 1 ? `${selectedItems.length} item terpilih` : 'Pilih file untuk melihat pratinjau.'}</p>
              </div>}
          </aside>
        </>}
      </div>
    </div>
    <footer className={styles.status}><span>{items.length} item</span>{selectedItems.length > 0 && <span title={selected?.name}>{selected ? selected.name : `${selectedItems.length} item terpilih`}{selected?.size ? ' · ' + selected.size : ''}</span>}
      {notice && <span role="status">{notice}</span>}</footer>
    {context && <ExplorerContextMenu anchor={context.anchor} selected={selectedItems} count={displayOrder.length}
      canPaste={!!clipboard && (!clipboard.cut || clipboard.source !== current.id)} dismiss={dismissContext} action={doAction} preview={() => setPane('preview')} />}
    {renderDialog()}
  </div>;
}
