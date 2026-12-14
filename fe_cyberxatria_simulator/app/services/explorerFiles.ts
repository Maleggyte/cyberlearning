import type { ExplorerFileItem } from '../types/scenario';
import { explorerFileKind } from '../../shared/scenarioFile';
import { strToU8, zipSync } from 'fflate';

export type ExplorerEntry = ExplorerFileItem & { folderId?: string; sourceName?: string; archiveBytes?: Uint8Array };
export type ExplorerFolders = Record<string, ExplorerEntry[]>;
export type ExplorerLocation = { id: string; name: string };
export type FileClipboard = { source: string; items: ExplorerEntry[]; cut: boolean };

const folderPrefix = '@explorer:';
export const newFolderId = () => folderPrefix + crypto.randomUUID();
export const isInternalFolder = (id: string) => id.startsWith(folderPrefix);
export const rootLocation = (name: string): ExplorerLocation => ({ id: name, name });
export const folderLocation = (entry: ExplorerEntry): ExplorerLocation => ({ id: entry.folderId ?? entry.name, name: entry.name });
const namesEqual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function filesIn(folders: ExplorerFolders, id: string): ExplorerEntry[] {
  return Object.hasOwn(folders, id) ? folders[id] : [];
}

export function validateFileName(name: string, list: ExplorerEntry[], original?: ExplorerEntry) {
  if (!name || name.length > 200 || /[<>:"/\\|?*\u0000-\u001f]/.test(name) || /[ .]$/.test(name) ||
      /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) return 'Nama file atau folder tidak valid.';
  if (list.some(item => item !== original && namesEqual(item.name, name))) return 'Nama ini sudah dipakai di folder tersebut.';
  return '';
}

function distinctName(list: ExplorerEntry[], name: string, folder = false) {
  if (!list.some(item => namesEqual(item.name, name))) return name;
  const dot = folder ? -1 : name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let index = 2;
  while (list.some(item => namesEqual(item.name, `${stem} (${index})${extension}`))) index++;
  return `${stem} (${index})${extension}`;
}

function renamed(entry: ExplorerEntry, name: string): ExplorerEntry {
  return { ...entry, name, kind: explorerFileKind(entry), sourceName: entry.sourceName ?? entry.name,
    ...(entry.kind === 'Folder' ? { folderId: folderLocation(entry).id } : {}) };
}

export function renameEntry(folders: ExplorerFolders, directory: string, entry: ExplorerEntry, name: string) {
  const items = filesIn(folders, directory);
  if (entry.name === name || !items.includes(entry) || validateFileName(name, items, entry)) return { folders, entry };
  const updated = renamed(entry, name);
  return { folders: { ...folders, [directory]: items.map(item => item === entry ? updated : item) }, entry: updated };
}

export function insertEntry(folders: ExplorerFolders, directory: string, entry: ExplorerEntry) {
  const list = filesIn(folders, directory);
  if (validateFileName(entry.name, list)) return folders;
  return { ...folders, [directory]: [...list, entry], ...(entry.folderId ? { [entry.folderId]: [] } : {}) };
}

function descendantIds(folders: ExplorerFolders, entries: ExplorerEntry[]) {
  const ids = new Set<string>();
  const stack = [...entries];
  while (stack.length) {
    const entry = stack.pop()!;
    if (entry.kind !== 'Folder') continue;
    const { id } = folderLocation(entry);
    if (ids.has(id)) continue;
    ids.add(id);
    for (const item of filesIn(folders, id)) stack.push(item);
  }
  return ids;
}

export function removeEntries(folders: ExplorerFolders, directory: string, entries: ExplorerEntry[]) {
  const selection = new Set(entries);
  const next = { ...folders, [directory]: filesIn(folders, directory).filter(item => !selection.has(item)) };
  const removed = descendantIds(folders, entries);
  if (removed.size) {
    const roots = Object.entries(next).flatMap(([id, items]) => isInternalFolder(id) ? [] : items);
    const retained = descendantIds(next, roots);
    for (const id of removed) if (id !== directory && isInternalFolder(id) && !retained.has(id)) delete next[id];
  }
  return next;
}

export function pasteEntries(folders: ExplorerFolders, directory: string, clipboard: FileClipboard) {
  const { source, cut } = clipboard;
  const items = filesIn(folders, source).filter(item => clipboard.items.includes(item));
  if (!items.length || (cut && source === directory) || descendantIds(folders, items).has(directory)) return { folders, entries: [], moved: [] };
  const next = { ...folders };
  const destination = [...filesIn(folders, directory)];
  const copied = new Map<string, string>();
  function clone(entry: ExplorerEntry, name: string): ExplorerEntry {
    const copy = renamed(entry, name);
    if (entry.kind !== 'Folder') return copy;
    const sourceId = folderLocation(entry).id;
    const known = copied.get(sourceId);
    if (known) return { ...copy, folderId: known };
    const id = newFolderId();
    copied.set(sourceId, id);
    next[id] = filesIn(folders, sourceId).map(child => clone(child, child.name));
    return { ...copy, folderId: id };
  }
  const entries = items.map(item => {
    const name = distinctName(destination, item.name, item.kind === 'Folder');
    const result = cut ? name === item.name ? item : renamed(item, name) : clone(item, name);
    destination.push(result);
    return result;
  });
  next[directory] = destination;
  if (cut) next[source] = filesIn(folders, source).filter(item => !items.includes(item));
  const moved = cut ? items.map((entry, index) => ({ entry, replacement: entries[index] })) : [];
  return { folders: next, entries, moved };
}

export function makeArchive(folders: ExplorerFolders, directory: string, items: ExplorerEntry[], modified: string): ExplorerEntry {
  const base = items.length === 1 && items[0].kind !== 'Folder' ? items[0].name.replace(/\.[^.]+$/, '') : items[0]?.name;
  const name = distinctName(filesIn(folders, directory), `${base || 'Arsip'}.zip`);
  const entries: NonNullable<NonNullable<ExplorerEntry['preview']>['entries']> = [];
  const records: string[] = [];
  const sizeLimit = 2 * 1024 * 1024;
  let payloadSize = 0;
  function collect(item: ExplorerEntry, prefix: string, ancestors: ReadonlySet<string>) {
    if (entries.length >= 1000) throw new Error('Arsip melebihi batas 1.000 item.');
    const path = prefix + item.name;
    const { name, kind, size, modified, content, is_suspicious, preview } = item;
    const record = JSON.stringify({ path, name, kind, size, modified, content, is_suspicious, preview });
    payloadSize += record.length + 1;
    if (payloadSize > sizeLimit) throw new Error('Data virtual melebihi batas 2 MB per arsip.');
    records.push(record);
    if (kind !== 'Folder') { entries.push({ name: path, size }); return; }
    entries.push({ name: path + '/' });
    const { id } = folderLocation(item);
    if (ancestors.has(id)) return;
    const visited = new Set([...ancestors, id]);
    for (const child of filesIn(folders, id)) collect(child, path + '/', visited);
  }
  for (const item of items) collect(item, '', new Set());
  const payload = strToU8(`{ "files": [${records.join(',')}] }`);
  if (payload.byteLength > sizeLimit) throw new Error('Data virtual melebihi batas 2 MB per arsip.');
  const archiveBytes = zipSync({ 'scenario-files.json': payload });
  return { name, kind: 'Text Document', size: `${archiveBytes.byteLength} bytes`, modified, preview: { entries }, archiveBytes };
}
