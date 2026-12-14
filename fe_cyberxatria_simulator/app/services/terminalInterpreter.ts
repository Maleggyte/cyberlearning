import type { ExplorerFolders } from './explorerFiles';
import { directory, executeTerminalFile, resolveTerminalPath, terminalFileCommands, terminalHome, writeTerminalText } from './terminalFs';
import { networkCommands, runTerminalNetwork, type TerminalNetwork } from './terminalNetwork';
import { runTerminalSystem, systemCommands, type ShellSettings, type SystemCommand, type TerminalSystem, type TerminalProcess, type TerminalPower } from './terminalSystem';
import type { CommandCategory, TerminalActivity } from '../../shared/terminalActivity';

const aliases: Record<string, string> = { ls: 'dir', clear: 'cls', md: 'mkdir', rd: 'rmdir', erase: 'del', rename: 'ren' };
const denied = new Set(['powershell', 'pwsh', 'cmd', 'wsl', 'bash', 'sh', 'curl', 'wget', 'bitsadmin', 'net', 'net1', 'runas', 'reg',
  'schtasks', 'wmic', 'mshta', 'wscript', 'cscript', 'start', 'ftp', 'ssh', 'sc', 'dism', 'diskpart', 'format', 'rundll32']);
const risks = new Set(['del', 'rmdir', 'move', 'taskkill', 'shutdown', 'certutil']);
type Segment = { gate: '&' | '&&' | '||'; words: string[]; redirect?: '>' | '>>' };

export function parseTerminalLine(line: string): Segment[] {
  if (line.length > 4096 || /[\r\n\u0000]/.test(line)) throw new Error('The command line is too long or invalid.');
  const segments: Segment[] = [];
  let segment: Segment = { gate: '&', words: [] };
  let quote = false, word = '', started = false;
  const pushWord = () => { if (started) { segment.words.push(word); word = ''; started = false; } };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    const next = line[i + 1];
    if (c === '"') { quote = !quote; started = true; continue; }
    if (!quote && c === '^' && next) { word += next; started = true; i++; continue; }
    if (!quote && /\s/.test(c)) { pushWord(); continue; }
    if (!quote && (c === '&' || c === '|' || c === '>' || c === '<')) {
      pushWord();
      if (c === '>' && !segment.redirect && segment.words[0]?.toLowerCase() === 'echo') {
        segment.redirect = next === '>' ? '>>' : '>';
        if (next === '>') i++;
        segment.words.push('>');
        continue;
      }
      if (c !== '&' && !(c === '|' && next === '|')) throw new Error('Pipes and this redirection operator are not supported in the virtual shell.');
      if (!segment.words[0] || segments.length >= 15) throw new Error('The syntax of the command is incorrect.');
      segments.push(segment);
      const pair = next === c;
      if (pair) i++;
      segment = { gate: pair ? c === '&' ? '&&' : '||' : '&', words: [] };
      continue;
    }
    word += c;
    started = true;
  }
  pushWord();
  if (quote || (!segment.words[0] && segments.length)) throw new Error('The syntax of the command is incorrect.');
  if (segment.words[0]) segments.push(segment);
  return segments;
}

export function availableTerminalCommands(custom: Record<string, string[]> = {}) {
  return [...new Set([...terminalFileCommands, ...networkCommands, ...systemCommands, ...Object.keys(custom).filter(name => !denied.has(name) && /^[a-z\d_-]{1,32}$/i.test(name))])].sort();
}

export function rejectedTerminalCommand(input: string): TerminalActivity {
  const first = input.trim().match(/^"([^"\r\n]*)"|^(\S+)/);
  const base = (first?.[1] ?? first?.[2] ?? '').toLowerCase();
  if (denied.has(base)) return { command: base, category: 'restricted', result: 'blocked', risky: true };
  return { command: 'unknown', category: 'unknown', result: 'error', risky: false };
}

type Context = { folders: ExplorerFolders; cwd: string[]; settings: ShellSettings; system: TerminalSystem; network: TerminalNetwork;
  custom?: Record<string, string[]>; errorLevel?: number };
export type TerminalResult = { folders: ExplorerFolders; cwd: string[]; settings: ShellSettings; lines: string[]; code: number;
  activity: TerminalActivity; target?: string; delay?: number; clear?: boolean; close?: TerminalProcess; power?: TerminalPower };

export function executeTerminalSegment(segment: Segment, context: Context): TerminalResult {
  const [typed, ...tokens] = segment.words;
  const base = typed.toLowerCase();
  const command = Object.hasOwn(aliases, base) ? aliases[base] : base;
  const custom = context.custom ?? {};
  const args = tokens.map(token => token.replace(/%([a-z_][\w]*)%/gi, (_, name: string) => {
    const key = name.toUpperCase();
    return context.settings.env[key] ?? (key === 'ERRORLEVEL' ? String(context.errorLevel ?? 0) : '');
  }));
  let cwd = context.cwd;
  try { directory(context.folders, cwd); } catch { cwd = [...terminalHome]; }
  const result: TerminalResult = { folders: context.folders, cwd, settings: context.settings, lines: [], code: 0,
    activity: { command: 'unknown', category: 'unknown', result: 'success', risky: risks.has(command) } };
  function category(type: CommandCategory, name = command) {
    result.activity = { ...result.activity, category: type, command: name };
  }
  function setResult(value: Omit<Partial<TerminalResult>, 'activity'>) { Object.assign(result, value); }
  const allowFixture = command === 'certutil' && Object.hasOwn(custom, command) &&
    (!args.length || (args.length === 3 && args[0].toLowerCase() === '-hashfile' && /^sha256$/i.test(args[2]) &&
      !/^(?:[a-z]:|\\\\)|:\/\//i.test(args[1]) && /(?:^|[\\/])Invoice_2026\.pdf\.exe$/i.test(args[1])));
  try {
    if (denied.has(base) || /[\\/:]|\.(?:exe|bat|cmd|ps1|vbs|js|msi|com|scr)$/i.test(base) || (command === 'certutil' && !allowFixture)) {
      category('restricted', denied.has(command) || command === 'certutil' ? command : 'script');
      result.activity = { ...result.activity, result: 'blocked', risky: true };
      setResult({ code: 1, lines: ['Access is denied. This action is unavailable in the virtual shell.'] });
      return result;
    }
    if ((terminalFileCommands as readonly string[]).includes(command)) {
      category('file');
      setResult(executeTerminalFile(command as typeof terminalFileCommands[number], args, result.folders, cwd, context.system.now, availableTerminalCommands(custom)));
    } else if ((networkCommands as readonly string[]).includes(command)) {
      category('network');
      setResult(runTerminalNetwork(command as typeof networkCommands[number], args, context.network));
    } else if ((systemCommands as readonly string[]).includes(command)) {
      category(command === 'echo' && segment.redirect ? 'file' : 'system');
      if (segment.redirect) {
        const index = tokens.lastIndexOf('>');
        if (index !== args.length - 2 || index < 0) throw new Error('The syntax of the command is incorrect.');
        result.folders = writeTerminalText(result.folders, cwd, args[index + 1], args.slice(0, index).join(' '), segment.redirect === '>>', context.system.now);
      } else {
        setResult(runTerminalSystem(command as SystemCommand, args, result.settings, context.system, availableTerminalCommands(custom)));
        if (command === 'chkdsk' && !result.code) {
          result.lines.push(`${Object.values(result.folders).reduce((count, entries) => count + entries.length, 0)} virtual directory entries processed.`);
        }
      }
    } else if (Object.hasOwn(custom, command) && /^[a-z\d_-]{1,32}$/.test(command)) {
      category('scenario');
      result.lines = custom[command].slice(0, 400);
    } else {
      setResult({ code: 1, lines: [`'${typed}' is not recognized as an internal or external command, operable program or batch file.`] });
    }
  } catch (error) {
    setResult({ code: 1, lines: [error instanceof Error ? error.message : 'The command could not be completed.'] });
  }
  result.code ??= 0;
  result.activity.result = result.code ? 'error' : 'success';
  result.target = result.activity.category !== 'unknown' && (!result.code || (command === 'nslookup' && args.length > 0)) ? base : undefined;
  return result;
}

export function terminalCwd(value: string | undefined, folders: ExplorerFolders) {
  try { return directory(folders, resolveTerminalPath(terminalHome, (value ?? '').replace(/^PS\s+/i, '').replace(/>\s*$/, '').trim())).path; }
  catch { return [...terminalHome]; }
}

export function completeTerminal(input: string, folders: ExplorerFolders, cwd: string[], commands: string[]) {
  let quoted = false, start = 0, commandStart = 0, argument = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '"') { quoted = !quoted; continue; }
    if (quoted) continue;
    if (char === '^' && i + 1 < input.length) { i++; continue; }
    if (char === '&' || char === '|') { start = commandStart = i + 1; argument = false; }
    else if (/\s/.test(char)) {
      if (i > commandStart) argument = true; else commandStart++;
      start = i + 1;
    }
  }
  const value = input.slice(start).replaceAll('"', '');
  const before = input.slice(0, start);
  if (!argument) return commands.filter(name => name.startsWith(value.toLowerCase())).map(name => before + name + ' ');
  const split = Math.max(value.lastIndexOf('\\'), value.lastIndexOf('/')) + 1;
  const prefix = value.slice(0, split);
  try {
    const candidates = directory(folders, prefix ? resolveTerminalPath(cwd, prefix) : cwd).entries;
    return candidates.filter(item => item.name.toLowerCase().startsWith(value.slice(split).toLowerCase())).slice(0, 150).map(item => {
      const path = prefix + item.name;
      return before + (/\s/.test(path) ? `"${path}"` : path);
    });
  } catch { return []; }
}
