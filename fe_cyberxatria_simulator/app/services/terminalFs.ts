import { MTM_DEMO_USER } from '../../shared/mtmIdentity';
import { explorerFileKind } from '../../shared/scenarioFile';
import { filesIn, folderLocation, insertEntry, isInternalFolder, newFolderId, pasteEntries, removeEntries, renameEntry, validateFileName,
  type ExplorerEntry, type ExplorerFolders } from './explorerFiles';

export const terminalHome = ['Users', MTM_DEMO_USER.username];
export const terminalPath = (parts: string[]) => `C:\\${parts.join('\\')}`;
const standard = ['Desktop', 'Documents', 'Downloads', 'Pictures'];
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const virtualFolder = (name: string, folderId = name): ExplorerEntry => ({ name, folderId, kind: 'Folder', size: '', modified: '' });

export function initializeTerminalFolders(folders: ExplorerFolders): ExplorerFolders {
  const next = { ...folders };
  for (const key of standard) if (!Object.hasOwn(next, key)) next[key] = [];
  const existing = filesIn(next, 'Home');
  const shortcuts = Object.keys(next).filter(key => key !== 'Home' && !isInternalFolder(key) && !existing.some(entry => same(entry.name, key)));
  next.Home = [...existing, ...shortcuts.map(key => virtualFolder(key))];
  return next;
}

export function resolveTerminalPath(cwd: string[], input: string): string[] {
  const value = input.replaceAll('/', '\\');
  if (value.startsWith('\\\\') || (/^[a-z]:/i.test(value) && !/^c:(?:\\|$)/i.test(value))) throw new Error('The system cannot find the drive specified.');
  if (/[:*?<>|\u0000-\u001f]/.test(value.replace(/^c:/i, ''))) throw new Error('The filename, directory name, or volume label syntax is incorrect.');
  if (same(value, 'C:')) return cwd;
  const result = /^[cC]:\\|^\\/.test(value) ? [] : [...cwd];
  for (const part of value.replace(/^c:/i, '').split('\\')) {
    if (part === '..') result.pop();
    else if (part && part !== '.') result.push(part);
  }
  return result;
}

const lost = 'The system cannot find the path specified.';
const denied = 'Access is denied.';

type Directory = { id: string | null; path: string[]; entries: ExplorerEntry[] };

export function directory(folders: ExplorerFolders, parts: string[]): Directory {
  if (!parts.length) return { id: null, path: [], entries: [virtualFolder('Users'), virtualFolder('Windows')] };
  if (same(parts[0], 'Windows')) {
    if (parts.length === 1) return { id: null, path: ['Windows'], entries: [virtualFolder('System32')] };
    if (parts.length === 2 && same(parts[1], 'System32')) return { id: null, path: ['Windows', 'System32'], entries: [] };
    throw new Error(lost);
  }
  if (!same(parts[0], 'Users')) throw new Error(lost);
  if (parts.length === 1) return { id: null, path: ['Users'], entries: [virtualFolder(terminalHome[1])] };
  if (!same(parts[1], terminalHome[1])) throw new Error(lost);
  let id = 'Home';
  const path = [...terminalHome];
  for (const name of parts.slice(2)) {
    const entry = filesIn(folders, id).find(item => item.kind === 'Folder' && same(item.name, name));
    if (!entry) throw new Error(lost);
    id = folderLocation(entry).id;
    path.push(entry.name);
  }
  return { id, path, entries: filesIn(folders, id) };
}

function writable(dir: Directory) { if (dir.id === null) throw new Error(denied); return dir.id; }

function protectMount(parent: Directory, entry: ExplorerEntry) {
  if (parent.id === 'Home' && entry.kind === 'Folder' && !isInternalFolder(folderLocation(entry).id)) throw new Error(denied);
}

function locate(folders: ExplorerFolders, cwd: string[], value: string) {
  const parts = resolveTerminalPath(cwd, value);
  const name = parts.at(-1);
  if (!name) throw new Error(denied);
  const parent = directory(folders, parts.slice(0, -1));
  return { parent, name, entry: parent.entries.find(item => same(item.name, name)) };
}

function ensureName(name: string, entries: ExplorerEntry[], existing?: ExplorerEntry) {
  if (validateFileName(name, entries, existing)) throw new Error('A file with that name already exists, or the name is invalid.');
}

const modified = (now: Date) => now.toLocaleDateString('id-ID');

export function writeTerminalText(folders: ExplorerFolders, cwd: string[], path: string, text: string, append: boolean, now: Date) {
  const { parent, name, entry } = locate(folders, cwd, path);
  const id = writable(parent);
  if (entry && (explorerFileKind(entry) !== 'Text Document' || entry.archiveBytes || entry.preview)) throw new Error(denied);
  ensureName(name, parent.entries, entry);
  const content = (append ? entry?.content ?? '' : '') + text + '\n';
  if (content.length > 64_000) throw new Error('The virtual file exceeds the supported size.');
  const next: ExplorerEntry = { ...entry, name, content, kind: 'Text Document', size: `${new TextEncoder().encode(content).length} bytes`, modified: modified(now) };
  return { ...folders, [id]: entry ? parent.entries.map(item => item === entry ? next : item) : [...parent.entries, next] };
}

export const terminalFileCommands = ['dir', 'cd', 'mkdir', 'rmdir', 'tree', 'type', 'copy', 'move', 'del', 'ren', 'find', 'where'] as const;
type FileCommand = typeof terminalFileCommands[number];

export function executeTerminalFile(command: FileCommand, args: string[], folders: ExplorerFolders, cwd: string[], now: Date, commands: string[]) {
  const result: { folders: ExplorerFolders; cwd: string[]; lines: string[]; code?: number } = { folders, cwd, lines: [] };
  const flags = args.filter(arg => /^\/[a-z]+$/i.test(arg)).map(arg => arg.toLowerCase());
  const values = args.filter(arg => !/^\/[a-z]+$/i.test(arg));
  function syntax(min: number, max = min, allowed: string[] = []) {
    if (values.length < min || values.length > max || flags.some(flag => !allowed.includes(flag))) throw new Error('The syntax of the command is incorrect.');
  }
  const target = () => directory(folders, values.length ? resolveTerminalPath(cwd, values[0]) : cwd);
  const item = () => {
    const location = locate(folders, cwd, values[0]);
    if (!location.entry) throw new Error('The system cannot find the file specified.');
    return { ...location, entry: location.entry };
  };

  switch (command) {
    case 'cd':
      syntax(0, 1, ['/d']);
      if (values.length) result.cwd = target().path; else result.lines.push(terminalPath(cwd));
      break;
    case 'dir': case 'tree': {
      syntax(0, 1, command === 'tree' ? ['/f', '/a'] : ['/b', '/s']);
      const first = target();
      if (!flags.includes('/b')) result.lines.push(command === 'dir' ? ` Directory of ${terminalPath(first.path)}` : terminalPath(first.path));
      function list(dir: Directory, prefix: string, seen: Set<string>) {
        if (result.lines.length >= 400 || (dir.id && seen.has(dir.id))) return;
        const next = new Set(seen);
        if (dir.id) next.add(dir.id);
        for (const entry of dir.entries) {
          if (result.lines.length >= 400) break;
          if (command === 'dir' || entry.kind === 'Folder' || flags.includes('/f')) {
            result.lines.push(command === 'tree' ? `${prefix}+-- ${entry.name}` : flags.includes('/b') ?
              (flags.includes('/s') ? terminalPath([...dir.path, entry.name]) : entry.name) :
              `${entry.modified.padEnd(15)} ${entry.kind === 'Folder' ? '<DIR>'.padEnd(12) : entry.size.padEnd(12)} ${entry.name}`);
          }
          if (entry.kind === 'Folder' && (command === 'tree' || flags.includes('/s'))) list(directory(folders, [...dir.path, entry.name]), prefix + '    ', next);
        }
      }
      list(first, '', new Set());
      if (command === 'dir' && !flags.includes('/b')) result.lines.push(`${first.entries.filter(entry => entry.kind !== 'Folder').length} File(s)`);
      break;
    }
    case 'mkdir': {
      syntax(1);
      const parts = resolveTerminalPath(cwd, values[0]);
      let created = false;
      for (let index = 2; index < parts.length; index++) {
        const parent = directory(result.folders, parts.slice(0, index));
        const existing = parent.entries.find(entry => same(entry.name, parts[index]));
        if (existing?.kind === 'Folder') continue;
        ensureName(parts[index], parent.entries);
        result.folders = insertEntry(result.folders, writable(parent), { ...virtualFolder(parts[index], newFolderId()), modified: modified(now) });
        created = true;
      }
      if (!created) throw new Error('A subdirectory or file already exists.');
      break;
    }
    case 'rmdir': case 'del': {
      syntax(1, 1, command === 'rmdir' ? ['/s', '/q'] : ['/q']);
      const { parent, entry } = item();
      const isFolder = entry.kind === 'Folder';
      if (isFolder !== (command === 'rmdir')) throw new Error(denied);
      protectMount(parent, entry);
      if (isFolder) {
        const folder = directory(folders, [...parent.path, entry.name]);
        if (folder.path.every((part, index) => cwd[index] !== undefined && same(cwd[index], part))) throw new Error('The process cannot access the directory because it is in use.');
        if (folder.entries.length && !flags.includes('/s')) throw new Error('The directory is not empty.');
      }
      result.folders = removeEntries(folders, writable(parent), [entry]);
      break;
    }
    case 'type': case 'find': {
      syntax(command === 'type' ? 1 : 2, command === 'type' ? 1 : 2, command === 'find' ? ['/i', '/n'] : []);
      const file = command === 'type' ? item().entry : locate(folders, cwd, values[1]).entry;
      if (!file) throw new Error('The system cannot find the file specified.');
      if (explorerFileKind(file) !== 'Text Document' || file.archiveBytes || file.preview) throw new Error('The file is not readable as plain text in this session.');
      const lines = (file.content ?? '').split(/\r?\n/);
      if (command === 'type') result.lines = lines.slice(0, 400);
      else {
        const term = flags.includes('/i') ? values[0].toLowerCase() : values[0];
        result.lines = lines.flatMap((line, index) => (flags.includes('/i') ? line.toLowerCase() : line).includes(term)
          ? [flags.includes('/n') ? `[${index + 1}]${line}` : line] : []).slice(0, 400);
        if (!result.lines.length) result.code = 1;
      }
      break;
    }
    case 'ren': {
      syntax(2);
      const { parent, entry } = item();
      protectMount(parent, entry);
      ensureName(values[1], parent.entries, entry);
      result.folders = renameEntry(folders, writable(parent), entry, values[1]).folders;
      if (entry.kind === 'Folder') {
        const old = [...parent.path, entry.name];
        if (old.every((part, index) => cwd[index] !== undefined && same(cwd[index], part))) result.cwd = [...parent.path, values[1], ...cwd.slice(old.length)];
      }
      break;
    }
    case 'copy': case 'move': {
      syntax(2);
      const { parent, entry } = item();
      const destination = locate(folders, cwd, values[1]);
      const isFolder = destination.entry?.kind === 'Folder';
      const to = isFolder ? directory(folders, [...destination.parent.path, destination.entry!.name]) : destination.parent;
      const name = isFolder ? entry.name : destination.name;
      const cut = command === 'move';
      if (cut) protectMount(parent, entry);
      if (cut && entry.kind === 'Folder') {
        const sourcePath = [...parent.path, entry.name];
        if (sourcePath.every((part, index) => cwd[index] !== undefined && same(cwd[index], part))) throw new Error(denied);
      }
      const sourceId = writable(parent);
      const toId = writable(to);
      if (cut && toId === sourceId) {
        ensureName(name, to.entries, entry);
        result.folders = renameEntry(folders, sourceId, entry, name).folders;
      } else {
        ensureName(name, to.entries);
        const pasted = pasteEntries(folders, toId, { source: sourceId, items: [entry], cut });
        if (!pasted.entries.length) throw new Error('The file or folder cannot be moved or copied to this location.');
        const renamed = renameEntry(pasted.folders, toId, pasted.entries[0], name);
        if (renamed.entry.name !== name) throw new Error('The destination name conflicts with an existing file.');
        result.folders = renamed.folders;
      }
      result.lines.push(`        1 item(s) ${cut ? 'moved' : 'copied'}.`);
      break;
    }
    case 'where': {
      syntax(1);
      const commandName = values[0].toLowerCase().replace(/\.exe$/, '');
      const file = locate(folders, cwd, values[0]);
      if (file.entry && file.entry.kind !== 'Folder') result.lines.push(terminalPath([...file.parent.path, file.entry.name]));
      if (commands.includes(commandName) && !/[\\/]/.test(values[0])) result.lines.push(`C:\\Windows\\System32\\${commandName}.exe [simulated]`);
      if (!result.lines.length) { result.lines.push('INFO: Could not find files for the given pattern(s).'); result.code = 1; }
      break;
    }
  }
  return result;
}
