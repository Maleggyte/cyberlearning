'use client';

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { indexScenarioPages, parseScenarioUrl } from '../../../../shared/scenarioUrl';
import { browserPath, classifyBrowserUrl, parseBrowserInput, publicHistoryAddress, type NavigationClass } from '../../../../shared/browserNavigation';
import { commitBrowserHistory } from '../../../../shared/browserHistory';
import { BrowserRequestError, type BrowserSession } from '../../../services/browserSession';
import { scenarioApiBase } from '../../../services/scenarioApi';
import type { BrowserPageData, ScenarioAppsData, TriggerEventType } from '../../../types/scenario';
import { useNativeEdge, type NativeNavigation } from './useNativeEdge';
import { searchEngines, type SearchEngine } from './browserPreferences';

export type BrowserTab = {
  id: number;
  history: string[];
  liveHistory?: boolean[];
  native?: { revision: number; title: string; pendingHistory?: NavigateOptions; requestedUrl?: string };
  remote?: { revision: number; target: string; reload?: boolean; url?: string; title?: string };
  index: number;
  page?: BrowserPageData;
  pending?: string;
  status: 'idle' | 'loading' | 'loaded' | 'remote' | 'error' | 'blocked';
  error?: string;
  errorCode?: number;
  classification?: NavigationClass;
  warningAccepted?: boolean;
  submittedForm?: string;
  awaitingPortal?: string;
  pinned?: boolean;
  muted?: boolean;
  private?: boolean;
  zoom: number;
  scroll: number;
};

type Navigation = { url: string; trackVisit?: boolean };
export type BrowserVisit = { url: string; title: string; time: number; tabId: number; mode: 'web' | 'training' };
type Options = {
  data?: ScenarioAppsData['browser'];
  home: string;
  navigation?: Navigation | null;
  session?: BrowserSession | null;
  isOpen: boolean;
  searchEngine: SearchEngine;
  trainingUrls?: string[];
  lab?: boolean;
  localTraining?: boolean;
  onTriggerEvent?: (event: TriggerEventType, target?: string) => void;
};

const emptyTab = (id: number): BrowserTab => ({ id, history: [''], index: 0, status: 'idle', zoom: 100, scroll: 0 });
const offlineError = 'Sesi pembelajaran tidak tersedia. Muat ulang skenario untuk mencoba lagi.';
const NO_URLS: string[] = [];
const apiOrigin = parseScenarioUrl(scenarioApiBase)?.origin;

type NavigateOptions = { index?: number; reload?: boolean; emit?: boolean; proceed?: boolean; training?: boolean; live?: boolean };

export function useBrowserTabs({ data, home, navigation, session, isOpen, searchEngine, onTriggerEvent, trainingUrls = NO_URLS, lab, localTraining }: Options) {
  const [tabs, setTabs] = useState<BrowserTab[]>(() => [emptyTab(1)]);
  const [activeId, setActiveId] = useState(1);
  const [activityError, setActivityError] = useState(false);
  const [visits, setVisits] = useState<BrowserVisit[]>([]);
  const tabIds = useRef(1);
  const nativeRevision = useRef(0);
  const remoteRevision = useRef(0);
  const closed = useRef<BrowserTab[]>([]);
  const inFlight = useRef(new Map<number, AbortController>());
  const authorization = useRef(new Set<AbortController>());
  const portalAccess = useRef(new Set<string>());
  const latestNavigation = useRef<Navigation | null | undefined>(undefined);
  const initialLoad = useRef(false);
  const browserWasOpen = useRef(false);
  const pages = useMemo(() => indexScenarioPages(data?.pages), [data?.pages]);
  const liveUrls = useMemo(() => new Set((data?.live_urls ?? []).map(value => parseScenarioUrl(value)?.href)), [data?.live_urls]);
  const blockedUrls = useMemo(() => {
    const items = new Set(pages.keys());
    for (const value of [...trainingUrls, home, ...(data?.bookmarks ?? []).map(item => item.url)]) {
      const url = parseScenarioUrl(value);
      if (url && !liveUrls.has(url.href)) items.add(url.href);
    }
    return items;
  }, [data?.bookmarks, home, liveUrls, pages, trainingUrls]);
  const trainingPaths = useMemo(() => new Set([...blockedUrls].flatMap(value => {
    const url = parseScenarioUrl(value);
    return url ? [browserPath(url)] : [];
  })), [blockedUrls]);
  const nativePolicy = useMemo(() => ({ training: [...blockedUrls], api: apiOrigin }), [blockedUrls]);
  const appliedPolicy = useRef<typeof nativePolicy | null>(null);
  const active = tabs.find(tab => tab.id === activeId) ?? tabs[0];
  const address = active.history[active.index];
  const native = useNativeEdge(acceptLiveNavigation, (tabId, target, popupId) => {
    const source = tabs.find(item => item.id === tabId);
    if (source?.native && (target === 'about:blank' || classify(target).kind === 'GENERAL_PUBLIC_URL')) {
      addTab(target === 'about:blank' ? '' : target, source.private, false, popupId);
    }
  }, id => removeTabs([id]), (id, command) => {
    if (id !== active.id || !active.native || !isOpen) return;
    if (command === 'reload') void navigate(active, active.pending ?? address, { reload: true });
    else traverse(command === 'back' ? -1 : 1);
  });
  const { version, send } = native;

  useEffect(() => {
    if (version && appliedPolicy.current !== nativePolicy) {
      send('protect', nativePolicy);
      appliedPolicy.current = nativePolicy;
    }
  }, [nativePolicy, send, version]);

  function classify(value: string) {
    const origins = new Set([window.location.origin, ...(apiOrigin ? [apiOrigin] : [])]);
    return classifyBrowserUrl(value, { training: trainingPaths, protectedOrigins: origins });
  }

  function resolveInput(input: string) {
    const parsed = parseBrowserInput(input);
    if (parsed.type === 'empty') return { target: '' };
    const value = parsed.type === 'search' ? searchEngines[searchEngine].url + encodeURIComponent(parsed.value) : parsed.value;
    const { kind, url } = classify(value);
    if (url) return { target: url.href };
    return { message: kind === 'RESTRICTED_URL' ? 'Alamat diblokir oleh kebijakan browser.' :
      kind === 'UNSUPPORTED_PROTOCOL' ? 'Protokol ini tidak didukung. Gunakan HTTP atau HTTPS.' : 'Alamat URL tidak valid.' };
  }

  function track(event: string, tabId?: number, url?: string) {
    if (!session || !url) return;
    const target = classify(url);
    if (target.kind !== 'TRAINING_SCENARIO_URL') return;
    void session.record(event, tabId, target.url?.origin).catch(() => setActivityError(true));
  }

  function signal(event: TriggerEventType, target: string, id = active.id, url = address) {
    if (!lab) track(event, id, url);
    onTriggerEvent?.(event, target);
  }

  function patch(id: number, changes: Partial<BrowserTab>) {
    setTabs(current => current.map(tab => tab.id === id ? { ...tab, ...changes } : tab));
  }

  function remember(tab: BrowserTab, url: string, title: string, mode: BrowserVisit['mode']) {
    if (tab.private) return;
    const safeUrl = mode === 'web' ? publicHistoryAddress(url) : url;
    if (!safeUrl) return;
    const visit = { url: safeUrl, title: mode === 'web' ? historyTitle(url, safeUrl, title) : title || safeUrl, mode, tabId: tab.id, time: Date.now() };
    setVisits(current => [visit, ...current].slice(0, 100));
  }

  function visitTraining(tab: BrowserTab, url: string, page: BrowserPageData | undefined, emit: boolean) {
    if (page?.is_suspicious) track('suspicious_url_opened', tab.id, url);
    if (page?.form) track('login_form_viewed', tab.id, url);
    remember(tab, url, page?.title ?? url, 'training');
    if (emit) signal('url_visited', url, tab.id, url);
    else track('url_visited', tab.id, url);
  }

  function enterPortal() {
    const gate = active.awaitingPortal;
    const canEnter = session ? session.expiresAt > Date.now() : localTraining;
    if (!gate || active.status !== 'loaded' || !canEnter || portalAccess.current.has(gate)) return;
    portalAccess.current.add(gate);
    setTabs(current => current.map(tab => tab.awaitingPortal === gate ? { ...tab, awaitingPortal: undefined } : tab));
    visitTraining(active, address, active.page, true);
  }

  function historyTitle(url: string, safeUrl: string, title: string) {
    // Web pages can put account details or query text in the document title.
    return url !== safeUrl ? safeUrl : title || safeUrl;
  }

  async function recordLiveTraining(url: string, tabId: number) {
    if (!liveUrls.has(url)) return;
    if (!session) return;
    const request = new AbortController();
    authorization.current.add(request);
    try {
      await session.visitLive(url, tabId, request.signal);
      if (!request.signal.aborted) onTriggerEvent?.('url_visited', url);
    } catch {
      if (!request.signal.aborted) setActivityError(true);
    } finally {
      authorization.current.delete(request);
    }
  }

  function acceptLiveNavigation(event: NativeNavigation) {
    const tab = tabs.find(item => item.id === event.tab);
    if (!tab?.native || tab.native.revision !== event.revision) return;
    const url = parseScenarioUrl(event.url)?.href ?? tab.history[tab.index];
    if (event.status === 'loading') {
      patch(event.tab, { status: 'loading', pending: url });
      return;
    }
    if (event.status === 'title') {
      patch(tab.id, { native: { ...tab.native, title: event.title } });
      const safeUrl = publicHistoryAddress(url);
      if (!tab.private) setVisits(current => {
        const latest = current.findIndex(value => value.mode === 'web' && value.tabId === tab.id && value.url === safeUrl);
        return current.map((visit, index) => index === latest ? { ...visit, title: historyTitle(url, safeUrl, event.title) } : visit);
      });
      return;
    }
    const stoppedOnPage = event.status === 'stopped' && !!event.url && url !== tab.history[tab.index] &&
      classify(event.url).kind === 'GENERAL_PUBLIC_URL';
    if (event.status === 'download' || (event.status === 'stopped' && !stoppedOnPage)) {
      restoreCommittedPage(tab);
      return;
    }
    const status = event.status === 'stopped' ? 'loaded' : event.status;
    const options = tab.native.pendingHistory ?? { reload: event.replace };
    const next = status === 'loaded' ? commitBrowserHistory(tab, url, true, options) : {};
    patch(event.tab, {
      ...next,
      ...(status === 'loaded' ? { page: undefined, awaitingPortal: undefined } : {}),
      native: { revision: event.revision, title: event.title },
      pending: status === 'error' ? url : undefined,
      status, error: status === 'error' ? event.error : undefined, classification: event.classification ?? 'GENERAL_PUBLIC_URL',
    });
    if (event.status === 'loaded') {
      remember(tab, url, event.title, 'web');
      const requested = tab.native.requestedUrl;
      void recordLiveTraining(requested && liveUrls.has(requested) ? requested : url, tab.id);
    }
  }

  function restoreCommittedPage(tab: BrowserTab) {
    const live = tab.liveHistory?.[tab.index] === true;
    patch(tab.id, {
      native: live && tab.native ? { revision: tab.native.revision, title: tab.native.title } : undefined,
      pending: undefined, error: undefined,
      status: live && tab.remote ? 'remote' :
        tab.history[tab.index] ? tab.page?.warning && !tab.warningAccepted ? 'blocked' : 'loaded' : 'idle',
      classification: live ? 'GENERAL_PUBLIC_URL' : tab.page ? 'TRAINING_SCENARIO_URL' : undefined,
    });
  }

  function acceptRemotePage(id: number, revision: number, url: string, title: string) {
    const tab = tabs.find(item => item.id === id);
    const remote = tab?.remote;
    if (!tab || tab.status !== 'remote' || !remote || remote.revision !== revision ||
        classify(url).kind !== 'GENERAL_PUBLIC_URL' || (remote.url === url && remote.title === title)) return;
    const changed = remote.url !== url;
    patch(id, {
      ...(changed && commitBrowserHistory(tab, url, true, { reload: !remote.url })),
      remote: { ...remote, url, title },
    });
    if (changed) {
      remember(tab, url, title, 'web');
      void recordLiveTraining(!remote.url && liveUrls.has(remote.target) ? remote.target : url, id);
    }
  }

  async function navigate(tab: BrowserTab, target: string, options: NavigateOptions = {}) {
    inFlight.current.get(tab.id)?.abort();
    inFlight.current.delete(tab.id);
    const web = Boolean(target);
    const classification = web ? classify(target).kind : undefined;
    const publicNavigation = classification === 'GENERAL_PUBLIC_URL' && options.live !== false &&
      (!options.training || liveUrls.has(target));
    if (publicNavigation && native.isAvailable()) {
      if (!version) send('probe');
      if (appliedPolicy.current !== nativePolicy) {
        send('protect', nativePolicy);
        appliedPolicy.current = nativePolicy;
      }
      const revision = ++nativeRevision.current;
      patch(tab.id, {
        native: { revision, title: tab.native?.title ?? '', pendingHistory: options, requestedUrl: target }, status: 'loading', pending: target,
        error: undefined, errorCode: undefined, remote: undefined, classification,
      });
      const direction = tab.native && tab.status === 'loaded' && options.index !== undefined ? options.index - tab.index : 0;
      send('navigate', { tab: tab.id, revision, url: target, privateTab: !!tab.private, muted: !!tab.muted, reload: !!options.reload, direction });
      return;
    }
    if (tab.native) send('stop', { tab: tab.id });
    if (publicNavigation) {
      patch(tab.id, {
        ...commitBrowserHistory(tab, target, true, options),
        native: undefined, page: undefined, pending: undefined, status: 'remote', classification,
        remote: { revision: ++remoteRevision.current, target, reload: options.reload },
        error: undefined, errorCode: undefined, warningAccepted: undefined, submittedForm: undefined,
        awaitingPortal: undefined, scroll: 0,
      });
      return;
    }
    const request = new AbortController();
    inFlight.current.set(tab.id, request);
    patch(tab.id, { native: undefined, status: 'loading', pending: target, error: undefined, errorCode: undefined, classification });
    let result = { url: target, page: undefined as BrowserPageData | undefined };
    let status: BrowserTab['status'] = 'loaded';
    let error: string | undefined;
    let errorCode: number | undefined;
    try {
      if (web && classification !== 'TRAINING_SCENARIO_URL') throw new BrowserRequestError(classification === 'GENERAL_PUBLIC_URL' ? 501 : 422);
      if (web) {
        if (session) result = await session.navigate(target, request.signal);
        else if (localTraining) {
          const page = pages.get(target);
          if (!page) throw new BrowserRequestError(404);
          result = { url: target, page };
        } else throw new BrowserRequestError(401);
      }
      if (result.page?.warning === 'blocked' || (result.page?.warning && !options.proceed)) status = 'blocked';
    } catch (cause) {
      if (request.signal.aborted) return;
      const code = cause instanceof BrowserRequestError ? cause.status : 0;
      errorCode = code;
      status = [401, 403, 409, 410].includes(code) ? 'blocked' : 'error';
      error = code === 501 ? 'Alamat ini belum terdaftar untuk dibuka dari skenario.' :
        code === 422 ? 'Alamat diblokir oleh kebijakan browser.' : code === 404 ? 'Halaman tidak ditemukan di skenario.' :
        status === 'blocked' ? offlineError : 'Layanan halaman tidak dapat dihubungi.';
    } finally {
      if (inFlight.current.get(tab.id) === request) inFlight.current.delete(tab.id);
    }
    if (request.signal.aborted) return;

    const { page, url } = result;
    const siteOrigin = page?.appearance?.require_demo_sign_in ? parseScenarioUrl(url)?.origin : undefined;
    const gate = siteOrigin ? (tab.private ? `${tab.id}:${siteOrigin}` : siteOrigin) : undefined;
    const awaitingPortal = status === 'loaded' && gate && !portalAccess.current.has(gate) ? gate : undefined;
    patch(tab.id, {
      ...commitBrowserHistory(tab, url, false, options),
      page, status, error, errorCode, pending: undefined, remote: undefined, scroll: options.reload ? tab.scroll : 0, warningAccepted: options.proceed,
      submittedForm: undefined, awaitingPortal,
    });
    if (status === 'blocked') {
      track(page ? 'warning_displayed' : 'page_blocked', tab.id, url);
      if (lab && page?.warning && options.emit !== false) signal('url_visited', url, tab.id, url);
    }
    if (status === 'loaded' && web) {
      if (awaitingPortal) track('login_form_viewed', tab.id, url);
      else visitTraining(tab, url, page, options.emit !== false);
    }
  }

  function stop(tab = active) {
    if (tab.native) {
      send('stop', { tab: tab.id });
      return;
    }
    inFlight.current.get(tab.id)?.abort();
    inFlight.current.delete(tab.id);
    restoreCommittedPage(tab);
    track('loading_stopped', tab.id, tab.pending);
  }

  function addTab(target = '', privateTab = false, training = false, popupId?: number) {
    const tab = { ...emptyTab(++tabIds.current), private: privateTab };
    setTabs(current => [...current, tab]);
    setActiveId(tab.id);
    track('tab_created', tab.id, target || address);
    if (popupId !== undefined) {
      const revision = ++nativeRevision.current;
      patch(tab.id, { native: { revision, title: '', pendingHistory: { reload: true } }, status: 'loading', pending: target });
      send('attachPopup', { tab: tab.id, revision, popupId });
    } else if (target) void navigate(tab, target, { training });
  }

  function removeTabs(ids: number[]) {
    if (!ids.length) return;
    const remaining = tabs.filter(tab => !ids.includes(tab.id));
    const removed = tabs.filter(tab => ids.includes(tab.id));
    for (const tab of removed) {
      inFlight.current.get(tab.id)?.abort();
      inFlight.current.delete(tab.id);
      send('close', { tab: tab.id });
      if (!tab.private) {
        const history = tab.history.map((value, index) => tab.liveHistory?.[index] ? publicHistoryAddress(value) : value);
        closed.current = [...closed.current, { ...tab, history, pending: undefined, native: undefined, remote: undefined }].slice(-20);
      }
      track('tab_closed', tab.id, tab.history[tab.index]);
    }
    if (!remaining.length) remaining.push(emptyTab(++tabIds.current));
    setTabs(remaining);
    if (ids.includes(active.id)) select(remaining[Math.min(tabs.indexOf(active), remaining.length - 1)].id, remaining);
  }

  function resumeTab(tab: BrowserTab) {
    if (!tab.native && tab.status === 'loaded' && tab.liveHistory?.[tab.index]) {
      void navigate(tab, tab.history[tab.index], { reload: true });
    }
  }

  function select(id: number, available = tabs) {
    const tab = available.find(item => item.id === id);
    if (!tab) return;
    setActiveId(id);
    resumeTab(tab);
  }

  function toggleMute(tab: BrowserTab) {
    const muted = !tab.muted;
    patch(tab.id, { muted });
    if (tab.native) send('mute', { tab: tab.id, muted });
  }

  function reopen() {
    const old = closed.current.pop();
    if (!old) return false;
    const tab = { ...old, id: ++tabIds.current, page: undefined, status: 'idle' as const };
    setTabs(current => [...current, tab]);
    setActiveId(tab.id);
    void navigate(tab, tab.history[tab.index], { reload: true, emit: false, live: tab.liveHistory?.[tab.index] });
    track('tab_created', tab.id, tab.history[tab.index]);
    return true;
  }

  function duplicate(tab: BrowserTab) {
    const copy = { ...tab, id: ++tabIds.current, pinned: false, pending: undefined, page: undefined, native: undefined };
    setTabs(current => [...current, copy]);
    setActiveId(copy.id);
    track('tab_created', copy.id);
    void navigate(copy, copy.history[copy.index], { reload: true, emit: false, live: copy.liveHistory?.[copy.index] });
  }

  function move(id: number, target: number) {
    if (id === target) return;
    setTabs(current => {
      const source = current.find(tab => tab.id === id);
      const to = current.findIndex(tab => tab.id === target);
      if (!source || to < 0) return current;
      const next = current.filter(tab => tab !== source);
      next.splice(to, 0, source);
      return next;
    });
  }

  function traverse(offset: number) {
    const index = active.index + offset;
    const target = active.history[index];
    if (target === undefined) return;
    track(offset < 0 ? 'navigation_back' : 'navigation_forward', active.id, target);
    void navigate(active, target, { index, live: active.liveHistory?.[index] });
  }

  const acceptNavigation = useEffectEvent(() => {
    if (!isOpen) {
      if (browserWasOpen.current) {
        track('browser_closed', active.id, address);
        for (const request of inFlight.current.values()) request.abort();
        inFlight.current.clear();
        send('closeAllTabs');
        for (const tab of tabs) if (tab.native || tab.pending !== undefined) restoreCommittedPage({ ...tab, native: undefined });
      }
      browserWasOpen.current = false;
      return;
    }
    if (!browserWasOpen.current) track('browser_opened', active.id, address || navigation?.url || home);
    browserWasOpen.current = true;
    if (initialLoad.current && latestNavigation.current === navigation) {
      resumeTab(active);
      return;
    }
    const first = !initialLoad.current;
    initialLoad.current = true;
    latestNavigation.current = navigation;
    void navigate(active, navigation?.url ?? home, { reload: first, emit: navigation?.trackVisit === true, training: true });
  });

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) acceptNavigation(); });
    return () => { cancelled = true; };
  }, [isOpen, navigation, home]);

  useEffect(() => {
    const requests = inFlight.current;
    const checks = authorization.current;
    return () => {
      for (const request of requests.values()) request.abort();
      requests.clear();
      for (const request of checks) request.abort();
      checks.clear();
    };
  }, [session]);

  return {
    tabs, active, address, pages, visits, activityError, track, signal, patch, navigate, stop, native, resolveInput, enterPortal,
    acceptRemotePage,
    addTab, removeTabs, reopen, duplicate, move, traverse, select, toggleMute,
    clearHistory: () => setVisits([]),
  };
}
