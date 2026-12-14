'use client';

import { useState, useRef, useEffect, type CSSProperties, type KeyboardEvent } from 'react';
import type { Skin } from '../../store/windowStore';
import type { ScenarioAppsData } from '../../types/scenario';
import type { ExplorerFolders } from '../../services/explorerFiles';
import type { TerminalActivity } from '../../../shared/terminalActivity';
import { directory, terminalHome } from '../../services/terminalFs';
import { availableTerminalCommands, completeTerminal, executeTerminalSegment, parseTerminalLine, rejectedTerminalCommand, terminalCwd, type TerminalResult } from '../../services/terminalInterpreter';
import type { TerminalNetwork } from '../../services/terminalNetwork';
import { defaultTerminalSettings, formatTerminalPrompt, terminalColors, terminalVersion, type TerminalProcess, type TerminalPower } from '../../services/terminalSystem';
import ControlIcon from '../ControlIcon';
import styles from './TerminalApp.module.css';

type Line = { text: string; kind: 'cmd' | 'out' | 'err' };
const maxLines = 1000;

interface Props {
  skin: Skin;
  isActive: boolean;
  isOpen: boolean;
  data?: ScenarioAppsData['terminal'];
  folders: ExplorerFolders;
  network: TerminalNetwork;
  processes: TerminalProcess[];
  power: TerminalPower;
  activityError: boolean;
  editFolders: (edit: (folders: ExplorerFolders) => ExplorerFolders) => void;
  onActivity: (activity: TerminalActivity, durationMs: number, target?: string) => boolean;
  onTitle: (title: string) => void;
  onClose: (id: TerminalProcess) => void;
  onPower: (power: TerminalPower) => void;
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<boolean>(resolve => {
    const finish = (completed: boolean) => { clearTimeout(timer); signal.removeEventListener('abort', cancel); resolve(completed); };
    const cancel = () => finish(false);
    const timer = setTimeout(() => finish(true), ms);
    if (signal.aborted) cancel(); else signal.addEventListener('abort', cancel, { once: true });
  });
}

export default function TerminalApp({ skin, isActive, isOpen, data, folders, network, processes, power, activityError, editFolders, onActivity, onTitle, onClose, onPower }: Props) {
  const banner = data?.banner.replace(/^Windows PowerShell(?:\s*[—–-]\s*)?/i, '');
  const [lines, setLines] = useState<Line[]>([]);
  const [settings, setSettings] = useState(defaultTerminalSettings);
  const [cwd, setCwd] = useState(() => terminalCwd(data?.initial_cwd, folders));
  const [code, setCode] = useState(0);
  const [showBanner, setShowBanner] = useState(true);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number | null>(null);
  const [palette, setPalette] = useState(false);
  const [busy, setBusy] = useState(false);
  const [activityUnavailable, setActivityUnavailable] = useState(false);
  const buffered = useRef<{ candidates: string[]; index: number } | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const historyDraft = useRef('');
  const consoleRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  let activeCwd = cwd;
  try { directory(folders, cwd); } catch { activeCwd = terminalHome; }
  const prompt = formatTerminalPrompt(settings, activeCwd, code);
  const foreground = terminalColors[parseInt(settings.color[1], 16)];
  const background = terminalColors[parseInt(settings.color[0], 16)];

  useEffect(() => {
    if (isActive) inputRef.current?.focus({ preventScroll: true });
  }, [isActive]);

  useEffect(() => {
    if (!isOpen) inFlight.current?.abort();
    return () => { inFlight.current?.abort(); };
  }, [isOpen]);

  useEffect(() => {
    const viewport = consoleRef.current;
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [lines, busy]);

  function append(output: string[], kind: Line['kind']) {
    setLines(previous => [...previous, ...output.map(text => ({ text: text.slice(0, 4096), kind }))].slice(-maxLines));
  }

  function clear() { setShowBanner(false); setLines([]); }

  function report(activity: TerminalActivity, started: number, target?: string) {
    if (!onActivity(activity, Math.round(performance.now() - started), target)) setActivityUnavailable(true);
  }

  async function execute(raw: string) {
    if (inFlight.current) return;
    append([prompt + raw], 'cmd');
    if (!raw.trim()) return;
    let segments;
    try { segments = parseTerminalLine(raw); }
    catch (error) {
      append([error instanceof Error ? error.message : 'The syntax of the command is incorrect.'], 'err');
      report(rejectedTerminalCommand(raw), performance.now());
      setCode(1);
      return;
    }

    const controller = new AbortController();
    inFlight.current = controller;
    let path = activeCwd, shell = settings, last = code, activeProcesses = processes, scheduled = power;
    setBusy(true);
    try {
      for (const segment of segments) {
        if (controller.signal.aborted) break;
        if ((segment.gate === '&&' && last !== 0) || (segment.gate === '||' && last === 0)) continue;
        const now = new Date();
        const started = performance.now();
        const evaluate = (current: ExplorerFolders) => executeTerminalSegment(segment, { folders: current, cwd: path,
          settings: shell, system: { skin, processes: activeProcesses, power: scheduled, now }, network: { ...network, browserOpen: activeProcesses.includes('browser') },
          custom: data?.custom_commands, errorLevel: last });
        const command: { result?: TerminalResult } = {};
        editFolders(current => { command.result = evaluate(current); return command.result.folders; });
        if (!command.result) { append(['Skenario sedang dimuat.'], 'err'); break; }
        const result = command.result;

        if (result.delay) {
          append(result.lines.slice(0, 1), 'out');
          const completed = await pause(result.delay * Math.min(result.lines.length, 8), controller.signal);
          if (!completed) {
            append(['^C'], 'out');
            report({ ...result.activity, result: 'cancelled' }, started);
            setCode(1);
            break;
          }
        }

        path = result.cwd;
        if (shell.title !== result.settings.title) onTitle(result.settings.title);
        shell = result.settings;
        last = result.code;
        setCwd(path); setSettings(shell); setCode(last);
        if (result.clear) clear();
        if (result.lines.length) append(result.delay ? result.lines.slice(1) : result.lines, last ? 'err' : 'out');
        report(result.activity, started, result.target);
        if (result.power !== undefined) { scheduled = result.power; onPower(scheduled); }
        if (result.close) {
          onClose(result.close);
          activeProcesses = activeProcesses.filter(id => id !== result.close);
          if (result.close === 'terminal') break;
        }
      }
    } finally {
      inFlight.current = null;
      setBusy(false);
    }
  }

  function inputKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Tab' && input.trim() && !inFlight.current && !event.ctrlKey && !event.altKey) {
      const candidates = buffered.current?.candidates ?? completeTerminal(input, folders, activeCwd, availableTerminalCommands(data?.custom_commands));
      if (!candidates.length) return;
      event.preventDefault();
      const previous = buffered.current?.index ?? (event.shiftKey ? 0 : -1);
      const index = (previous + (event.shiftKey ? -1 : 1) + candidates.length) % candidates.length;
      buffered.current = { candidates, index };
      setInput(candidates[index]);
      return;
    }
    if (!['ArrowUp', 'ArrowDown'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || busy) return;
    if (!history.length || (historyIndex === null && event.key === 'ArrowDown')) return;
    event.preventDefault();
    buffered.current = null;
    if (historyIndex === null) historyDraft.current = input;
    const index = Math.max(0, (historyIndex ?? history.length) + (event.key === 'ArrowUp' ? -1 : 1));
    setHistoryIndex(index === history.length ? null : index);
    setInput(index === history.length ? historyDraft.current : history[index]);
  }

  function closePalette() { setPalette(false); inputRef.current?.focus(); }

  return <section className={styles.terminal} style={{ '--console-bg': background, '--console-ink': foreground } as CSSProperties} onKeyDown={event => {
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && event.shiftKey && key === 'p') {
      event.preventDefault(); if (palette) closePalette(); else setPalette(true);
    } else if (palette && event.key === 'Escape') { event.stopPropagation(); closePalette(); }
    else if (event.ctrlKey && key === 'l') { event.preventDefault(); clear(); }
    else if (event.ctrlKey && key === 'c' && inFlight.current && !window.getSelection()?.toString() &&
      (inputRef.current?.selectionStart === inputRef.current?.selectionEnd)) { event.preventDefault(); inFlight.current.abort(); }
  }}>
    <header className={styles.tools}><span>Prompt perintah</span>
      <button type="button" aria-expanded={palette} aria-label="Palet perintah" title="Palet perintah (Ctrl+Shift+P)" onClick={() => {
        if (palette) closePalette(); else setPalette(true);
      }}><ControlIcon name="more" /></button>
    </header>
    {palette && <div className={styles.palette} role="group" aria-label="Palet perintah">
      <button type="button" autoFocus onClick={closePalette}>Fokus prompt</button>
      <button type="button" onClick={() => { void execute('help'); closePalette(); }}>Daftar perintah</button>
      <button type="button" onClick={() => { void execute('cls'); closePalette(); }}>Bersihkan layar</button>
      <button type="button" disabled={!history.length} onClick={() => { setInput(history.at(-1) ?? ''); setHistoryIndex(null); closePalette(); }}>Panggil perintah terakhir</button>
    </div>}
    {(activityUnavailable || activityError) && <div className={styles.activityStatus} role="status">Log latihan server tidak tersedia untuk sesi ini.</div>}
    <div ref={consoleRef} className={styles.console} onClick={event => {
      if (event.target === event.currentTarget) inputRef.current?.focus({ preventScroll: true });
    }}>
      {showBanner && <div className={styles.banner}>
        <div>Microsoft Windows [Version {terminalVersion(skin)}]</div>
        {banner && <div>{banner}</div>}
      </div>}
      {lines.map((line, index) => <div key={index} className={styles.line} data-kind={line.kind}>{line.text || '\u00A0'}</div>)}
      <form className={styles.prompt} onSubmit={event => {
        event.preventDefault();
        if (busy) return;
        if (input.trim()) setHistory(previous => previous.at(-1) === input ? previous : [...previous.slice(-99), input]);
        void execute(input);
        setInput(''); setHistoryIndex(null); buffered.current = null;
      }}>
        <label htmlFor="terminal-command" hidden={busy}>{prompt}</label>
        <input ref={inputRef} id="terminal-command" aria-label="Perintah terminal" className={busy ? styles.runningInput : undefined}
          autoComplete="off" autoCapitalize="off" spellCheck={false} value={input} maxLength={4096} readOnly={busy}
          onChange={event => { setInput(event.target.value); buffered.current = null; }}
          onPaste={event => {
            const text = event.clipboardData.getData('text');
            if (!/[\r\n]/.test(text) || busy) return;
            event.preventDefault();
            const field = event.currentTarget;
            setInput((input.slice(0, field.selectionStart ?? input.length) + text.replace(/[\r\n]+/g, ' ') + input.slice(field.selectionEnd ?? input.length)).slice(0, 4096));
            buffered.current = null;
          }} onKeyDown={inputKeys} />
      </form>
    </div>
  </section>;
}
