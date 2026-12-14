'use client';

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import type { BrowserTab } from './useBrowserTabs';
import styles from './Browser.module.css';

type Input =
  | { type: 'move' | 'click'; x: number; y: number }
  | { type: 'wheel'; x: number; y: number; dx: number; dy: number }
  | { type: 'key'; key: string }
  | { type: 'text'; text: string };
type BrowserFrame = { id?: string; url?: string; title?: string; frame?: string; notice?: string; error?: string };

const endpoint = '/api/public-browser';
const keys = new Set(['Enter', 'Backspace', 'Delete', 'Escape', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft',
  'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

export default function PublicBrowserView({ request, visible, onPage }: {
  request: NonNullable<BrowserTab['remote']>;
  visible: boolean;
  onPage: (revision: number, url: string, title: string) => void;
}) {
  const view = useRef<HTMLDivElement>(null);
  const keyboard = useRef<HTMLTextAreaElement>(null);
  const inputs = useRef<Input[]>([]);
  const composing = useRef(false);
  const [rendered, setRendered] = useState<{ revision: number; frame?: string; notice?: string }>();
  const snapshot = useEffectEvent(() => ({ request, visible }));
  const report = useEffectEvent(onPage);
  const frame = rendered?.revision === request.revision ? rendered : undefined;

  function send(input: Input) {
    const queue = inputs.current;
    if (input.type === 'move' && queue.at(-1)?.type === 'move') queue[queue.length - 1] = input;
    else if (queue.length < 48) queue.push(input);
  }

  function coords(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * Math.min(1600, Math.max(280, Math.round(rect.width))) / rect.width,
      y: (event.clientY - rect.top) * Math.min(1000, Math.max(180, Math.round(rect.height))) / rect.height,
    };
  }

  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.currentTarget.blur();
      return;
    }
    const key = event.key.toLowerCase();
    if (event.altKey || event.metaKey || (event.ctrlKey && !['a', 'v'].includes(key))) return;
    event.stopPropagation();
    if (keys.has(event.key) || (event.ctrlKey && key === 'a')) {
      event.preventDefault();
      send({ type: 'key', key: event.ctrlKey ? 'Control+A' : event.shiftKey && key === 'tab' ? 'Shift+Tab' : event.key });
    }
  }

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let id: string | undefined;
    let acknowledged: number | undefined;
    let failed: number | undefined;
    const close = (token: string) => {
      void fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: token, close: true }),
        keepalive: true,
      }).catch(() => {});
    };

    async function update() {
      const current = snapshot();
      let delay = 350;
      if (current.visible && view.current && failed !== current.request.revision) {
        const { revision, target, reload } = current.request;
        const navigating = acknowledged !== revision;
        const size = { width: view.current.clientWidth, height: view.current.clientHeight };
        try {
          const response = await fetch(endpoint, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
            signal: AbortSignal.timeout(25_000),
            body: JSON.stringify({ id, size, ...(navigating && { url: target, reload }), inputs: inputs.current.splice(0) }),
          });
          if (!response.headers.get('content-type')?.includes('application/json')) throw new Error();
          const data = await response.json() as BrowserFrame;
          if (stopped) { if (data.id && data.id !== id) close(data.id); return; }
          if (response.status === 410) id = undefined;
          if (!response.ok || !data.id) {
            failed = revision;
            setRendered({ revision, notice: data.error || 'Layanan browser belum siap. Pilih Muat ulang.' });
          } else {
            id = data.id;
            acknowledged = revision;
            if (data.url && data.frame) report(revision, data.url, data.title ?? '');
            setRendered(previous => ({
              revision, frame: data.frame ?? (previous?.revision === revision ? previous.frame : undefined), notice: data.notice,
            }));
            delay = 160;
          }
        } catch {
          if (stopped) return;
          failed = revision;
          setRendered({ revision, notice: 'Layanan browser web belum tersedia. Pilih Muat ulang untuk mencoba lagi.' });
        }
      }
      if (!stopped) timer = setTimeout(update, delay);
    }

    void update();
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (id) close(id);
    };
  }, []);

  return <div ref={view} className={styles.publicView} hidden={!visible}
    onClick={event => {
      if (!frame?.frame) return;
      keyboard.current?.focus({ preventScroll: true });
      send({ type: 'click', ...coords(event) });
    }}
    onMouseMove={event => { if (frame?.frame) send({ type: 'move', ...coords(event) }); }}
    onWheel={event => { if (frame?.frame) send({ type: 'wheel', ...coords(event), dx: event.deltaX, dy: event.deltaY }); }}>
    {frame?.frame && <div className={styles.publicFrame} aria-hidden="true"
      style={{ backgroundImage: 'url(data:image/jpeg;base64,' + frame.frame + ')' }} />}
    {(!frame?.frame || frame.notice) && <div className={styles.publicNotice} role="status">
      {frame?.notice ?? 'Memuat situs publik…'}
    </div>}
    <textarea ref={keyboard} className={styles.publicKeyboard} aria-label="Masukan keyboard situs publik"
      disabled={!frame?.frame || !visible} autoComplete="off" spellCheck={false}
      onCompositionStart={() => { composing.current = true; }}
      onCompositionEnd={event => {
        composing.current = false;
        send({ type: 'text', text: event.currentTarget.value });
        event.currentTarget.value = '';
      }}
      onChange={event => {
        if (composing.current) return;
        send({ type: 'text', text: event.currentTarget.value });
        event.currentTarget.value = '';
      }}
      onKeyDown={keyDown} />
  </div>;
}
