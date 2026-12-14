import { MTM_DEMO_USER } from '../../shared/mtmIdentity';
import { terminalHome, terminalPath } from './terminalFs';
import { terminalMachine as machine } from './terminalNetwork';

export const terminalProcesses = {
  browser: { image: 'msedge.exe', pid: 1040, memory: '35,840 K' },
  mail: { image: 'mail.exe', pid: 1044, memory: '14,848 K' },
  chat: { image: 'teams.exe', pid: 1048, memory: '27,648 K' },
  explorer: { image: 'explorer.exe', pid: 1052, memory: '22,528 K' },
  terminal: { image: 'cmd.exe', pid: 1056, memory: '3,072 K' },
  run: { image: 'run.exe', pid: 1060, memory: '1,536 K' },
} as const;
export type TerminalProcess = keyof typeof terminalProcesses;
export type TerminalPower = { mode: 'shutdown' | 'restart'; seconds: number } | null;
export type TerminalSystem = { skin: 'win10' | 'win11'; processes: TerminalProcess[]; power: TerminalPower; now: Date };
export const systemCommands = ['systeminfo', 'hostname', 'whoami', 'ver', 'date', 'time', 'tasklist', 'taskkill', 'set', 'help',
  'chkdsk', 'sfc', 'shutdown', 'color', 'title', 'prompt', 'exit', 'cls', 'echo'] as const;
export type SystemCommand = typeof systemCommands[number];

export type ShellSettings = { env: Record<string, string>; color: string; title: string; prompt: string };
export const defaultTerminalSettings = (): ShellSettings => ({
  env: Object.assign(Object.create(null), {
    COMPUTERNAME: machine.name, USERNAME: MTM_DEMO_USER.username, USERDOMAIN: 'MTM', USERPROFILE: terminalPath(terminalHome),
    SYSTEMROOT: 'C:\\Windows', PATH: 'C:\\Windows\\System32;C:\\Windows', OS: 'Windows_NT',
  }), color: '07', title: 'Command Prompt', prompt: '$P$G'
});
export const terminalVersion = (skin: string) => skin === 'win11' ? '11.0.26100' : '10.0.19045';
export const terminalColors = ['#000000', '#000080', '#008000', '#008080', '#800000', '#800080', '#806000', '#cccccc',
  '#767676', '#619bff', '#62e65c', '#5de8ef', '#ff7777', '#ee83ef', '#f8e275', '#ffffff'];

export function formatTerminalPrompt(settings: ShellSettings, cwd: string[], code: number, now = new Date()) {
  const marks: Record<string, string> = {
    P: terminalPath(cwd), G: '>', L: '<', B: '|', S: ' ', Q: '=', N: 'C',
    D: now.toLocaleDateString('id-ID'), T: now.toLocaleTimeString('id-ID'), '$': '$', _: '\n', '+': '', E: ''
  };
  return settings.prompt.replace(/\$([a-z$+_])/gi, (all, key: string) => marks[key.toUpperCase()] ?? all).replace(/%ERRORLEVEL%/gi, String(code));
}

export function runTerminalSystem(command: SystemCommand, args: string[], settings: ShellSettings, system: TerminalSystem, commands: string[]) {
  const result: { lines: string[]; code: number; settings: ShellSettings; clear?: boolean; close?: TerminalProcess; power?: TerminalPower; delay?: number } =
    { lines: [], code: 0, settings };
  const lower = args.map(arg => arg.toLowerCase());
  const print = (...lines: string[]) => result.lines.push(...lines);
  const fail = (message: string) => { result.code = 1; print(message); };
  const syntax = () => fail('The syntax of the command is incorrect.');
  const noArgs: SystemCommand[] = ['systeminfo', 'hostname', 'whoami', 'ver', 'tasklist', 'cls', 'exit'];
  if (args.length && noArgs.includes(command)) { syntax(); return result; }
  const version = terminalVersion(system.skin);
  switch (command) {
    case 'systeminfo': print(`Host Name:                 ${machine.name}`, `OS Name:                   Microsoft Windows ${system.skin === 'win11' ? '11' : '10'}`,
      `OS Version:                ${version} Build ${version.split('.').at(-1)}`, `Domain:                    ${machine.domain}`,
      `Processor(s):              ${machine.processor}`, `Total Physical Memory:     ${machine.ram}`, 'System Type:               x64-based PC (virtual)'); break;
    case 'hostname': print(machine.name); break;
    case 'whoami': print(`mtm\\${MTM_DEMO_USER.username}`); break;
    case 'ver': print(`Microsoft Windows [Version ${version}]`); break;
    case 'date': case 'time':
      if (args.length && (args.length !== 1 || lower[0] !== '/t')) fail('A required privilege is not held by the client.');
      else print(command === 'date' ? system.now.toLocaleDateString('id-ID') : system.now.toLocaleTimeString('id-ID'));
      break;
    case 'tasklist':
      print('Image Name                   PID   Session Name      Mem Usage', 'System                         4   Services           1,024 K',
        ...system.processes.map(id => { const p = terminalProcesses[id]; return `${p.image.padEnd(25)}${String(p.pid).padStart(7)}   Console       ${p.memory.padStart(11)}`; }));
      break;
    case 'taskkill': {
      if (args.length < 2 || args.length > 3 || !['/im', '/pid'].includes(lower[0]) || (args.length === 3 && lower[2] !== '/f')) { syntax(); break; }
      if ((lower[0] === '/pid' && args[1] === '4') || lower[1] === 'system') { fail('ERROR: Access is denied.'); break; }
      const target = system.processes.find(id => lower[0] === '/pid' ? String(terminalProcesses[id].pid) === args[1] : terminalProcesses[id].image === lower[1]);
      if (!target) fail('ERROR: The process was not found.');
      else { result.close = target; print(`SUCCESS: The process with PID ${terminalProcesses[target].pid} has been terminated.`); }
      break;
    }
    case 'set': {
      const expression = args.join(' ');
      const equal = expression.indexOf('=');
      if (equal >= 0) {
        const name = expression.slice(0, equal).toUpperCase();
        if (!/^[A-Z_][A-Z0-9_]{0,47}$/.test(name)) { syntax(); break; }
        const env = Object.assign(Object.create(null), settings.env);
        const value = expression.slice(equal + 1);
        if (value) env[name] = value; else delete env[name];
        result.settings = { ...settings, env };
      } else {
        const values = Object.keys(settings.env).sort().filter(key => key.startsWith(expression.toUpperCase()));
        if (!values.length && expression) fail(`Environment variable ${expression} not defined`);
        else print(...values.map(key => `${key}=${settings.env[key]}`));
      }
      break;
    }
    case 'help':
      if (args.length > 1) syntax();
      else if (args.length && !commands.includes(lower[0])) fail('This command is not supported by the virtual shell.');
      else if (args.length) print(`${lower[0].toUpperCase()}: supported by the virtual shell.`, 'Use quoted names for paths containing spaces.');
      else print('Available commands:', ...Array.from({ length: Math.ceil(commands.length / 7) }, (_, index) => commands.slice(index * 7, index * 7 + 7).map(item => item.padEnd(11)).join('')), 'Commands operate within this simulator.');
      break;
    case 'chkdsk': case 'sfc':
      if (lower.some(value => ['/f', '/r', '/x', '/scannow'].includes(value))) fail('Access denied. You must run this utility from an elevated prompt.');
      else if (command === 'chkdsk' && (!args.length || (args.length === 1 && lower[0] === 'c:'))) {
        print('The type of the file system is NTFS.', 'Windows has scanned the virtual file system and found no problems.');
      } else if (command === 'sfc' && lower.length === 1 && lower[0] === '/verifyonly') {
        print('Beginning virtual system verification.', 'Windows Resource Protection did not find any integrity violations.'); result.delay = 175;
      } else syntax();
      break;
    case 'shutdown': {
      if (lower.length === 1 && lower[0] === '/a') {
        if (system.power) { result.power = null; print('The scheduled shutdown was canceled.'); }
        else fail('Unable to abort the system shutdown because no shutdown was in progress. (1116)');
        break;
      }
      if (!['/s', '/r'].includes(lower[0]) || (lower.length !== 1 && (lower.length !== 3 || lower[1] !== '/t' || !/^\d+$/.test(args[2])))) { syntax(); break; }
      const seconds = lower.length === 3 ? Number(args[2]) : 30;
      if (seconds > 3600) { syntax(); break; }
      result.power = { mode: lower[0] === '/r' ? 'restart' : 'shutdown', seconds };
      print(`Virtual ${result.power.mode} scheduled in ${seconds} second(s).`);
      break;
    }
    case 'color': {
      const value = lower[0] ?? '07';
      if (args.length > 1 || !/^[0-9a-f]{1,2}$/.test(value)) { syntax(); break; }
      const color = value.padStart(2, '0');
      if (color[0] === color[1]) fail('The foreground and background colors cannot be the same.');
      else result.settings = { ...settings, color };
      break;
    }
    case 'title': result.settings = { ...settings, title: args.join(' ').slice(0, 96) || 'Command Prompt' }; break;
    case 'prompt': result.settings = { ...settings, prompt: args.join(' ').slice(0, 128) || '$P$G' }; break;
    case 'exit': result.close = 'terminal'; break;
    case 'cls': result.clear = true; break;
    case 'echo': print(args.join(' ') || 'ECHO is on.'); break;
  }
  return result;
}
