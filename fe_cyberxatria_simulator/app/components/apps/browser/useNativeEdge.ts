'use client';

import { useCallback, useEffect, useEffectEvent, useId, useState, type RefObject } from 'react';
import type { NavigationClass } from '../../../../shared/browserNavigation';

export type NativeNavigation = {
  tab: number;
  revision: number;
  status: 'loading' | 'loaded' | 'error' | 'title' | 'download' | 'stopped';
  url: string;
  title: string;
  replace: boolean;
  error?: string;
  classification?: NavigationClass;
};

export type NativeDownload = {
  id: number;
  name: string;
  path?: string;
  received: number;
  total: number | null;
  status: 'running' | 'completed' | 'cancelled' | 'blocked' | 'interrupted';
  warning?: string;
};

type Bridge = {
  postMessage: (message: object) => void;
  addEventListener: (name: 'message', handler: (event: MessageEvent) => void) => void;
  removeEventListener: (name: 'message', handler: (event: MessageEvent) => void) => void;
};

function hostBridge() {
  return (window as Window & { chrome?: { webview?: Bridge } }).chrome?.webview;
}

export function useNativeEdge(
  onNavigation: (event: NativeNavigation) => void,
  onPopup: (tab: number, url: string, popupId: number) => void,
  onCloseTab: (tab: number) => void,
  onCommand: (tab: number, command: 'back' | 'forward' | 'reload') => void,
) {
  const scope = useId();
  const [version, setVersion] = useState('');
  const [downloads, setDownloads] = useState<NativeDownload[]>([]);
  const send = useCallback((type: string, values: object = {}) => hostBridge()?.postMessage({
    ...values, type: 'sat.edge.embedded.' + type, scope,
  }), [scope]);

  const receive = useEffectEvent(({ data }: MessageEvent) => {
    if (!data || data.scope !== scope) return;
    if (data.type === 'sat.edge.embedded.ready' && typeof data.version === 'string') setVersion(data.version);
    if (data.type === 'sat.edge.embedded.navigation' && Number.isSafeInteger(data.tab) &&
      Number.isSafeInteger(data.revision) && ['loading', 'loaded', 'error', 'title', 'download', 'stopped'].includes(data.status) &&
      typeof data.url === 'string' && typeof data.title === 'string') onNavigation(data);
    if (data.type === 'sat.edge.embedded.popup' && Number.isSafeInteger(data.tab) &&
      Number.isSafeInteger(data.popupId) && typeof data.url === 'string') {
      onPopup(data.tab, data.url, data.popupId);
    }
    if (data.type === 'sat.edge.embedded.closeTab' && Number.isSafeInteger(data.tab)) onCloseTab(data.tab);
    if (data.type === 'sat.edge.embedded.command' && Number.isSafeInteger(data.tab) &&
      ['back', 'forward', 'reload'].includes(data.command)) onCommand(data.tab, data.command);
    if (data.type === 'sat.edge.embedded.download' && Number.isSafeInteger(data.id) && typeof data.name === 'string') {
      setDownloads(current => {
        const existing = current.some(item => item.id === data.id);
        return existing ? current.map(item => item.id === data.id ? data : item) : [data, ...current].slice(0, 100);
      });
    }
  });

  useEffect(() => {
    const bridge = hostBridge();
    if (!bridge) return;
    const listener = (event: MessageEvent) => receive(event);
    bridge.addEventListener('message', listener);
    send('probe');
    return () => {
      send('release');
      bridge.removeEventListener('message', listener);
    };
  }, [send]);

  return { version, send, downloads, isAvailable: () => !!hostBridge() };
}

export function useNativeViewport(
  element: RefObject<HTMLDivElement | null>,
  tab: number | null,
  zoom: number,
  back: boolean,
  forward: boolean,
  send: (type: string, values?: object) => void,
) {
  useEffect(() => {
    if (tab === null) {
      send('present', { tab: 0 });
      return;
    }
    const node = element.current;
    if (!node) return;
    const browserWindow = node.closest('#simulator-window-browser');
    let frame = 0;
    let last = '';
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    function update() {
      frame = 0;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      const resizeInset = browserWindow?.querySelector('.window-resize-handle') ? 6 : 0;
      const left = Math.max(0, rect.left + resizeInset);
      const top = Math.max(0, rect.top);
      const right = Math.min(window.innerWidth, rect.right - resizeInset);
      const bottom = Math.min(window.innerHeight, rect.bottom);
      const covered = Array.from(document.querySelectorAll('[data-native-occlusion]')).some(overlay => {
        const bounds = overlay.getBoundingClientRect();
        return bounds.left < right && bounds.right > left && bounds.top < bottom && bounds.bottom > top;
      });
      // Native controls are above the simulator's DOM, including HTML dialogs.
      const visible = right - left > 8 && bottom - top > 8 && !covered &&
        getComputedStyle(node).visibility === 'visible' && !document.querySelector('dialog[open]') &&
        [[left + 3, top + 3], [right - 3, top + 3], [left + 3, bottom - 3], [right - 3, bottom - 3],
          [(left + right) / 2, (top + bottom) / 2]].every(([x, y]) => node.contains(document.elementFromPoint(x, y)));
      const layout = visible ? {
        tab, zoom, back, forward, x: Math.round(left), y: Math.round(top), width: Math.round(right - left),
        height: Math.round(bottom - top), viewportWidth: window.innerWidth, viewportHeight: window.innerHeight,
      } : { tab: 0 };
      const key = JSON.stringify(layout);
      if (key !== last) {
        last = key;
        send('present', layout);
      }
      if (browserWindow?.getAnimations().some(animation => animation.playState === 'running')) schedule();
    }
    const resize = new ResizeObserver(schedule);
    resize.observe(node);
    const changes = new MutationObserver(schedule);
    changes.observe(document.body, {
      subtree: true, childList: true, attributes: true,
      attributeFilter: ['style', 'class', 'hidden', 'open', 'data-native-occlusion'],
    });
    const layoutEvents = ['scroll', 'resize', 'animationstart', 'transitionrun'] as const;
    for (const type of layoutEvents) window.addEventListener(type, schedule, { capture: true, passive: true });
    update();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      changes.disconnect();
      for (const type of layoutEvents) window.removeEventListener(type, schedule, true);
    };
  }, [element, tab, zoom, back, forward, send]);
}
