'use client';

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  WindowStore, WindowId, Skin, createDefaultStore, type QuickSettings, type NetworkMode,
} from '../store/windowStore';
import type {
  ScenarioConfig,
  ScenarioDownload,
  ScenarioNotification,
  ScenarioOutcome,
  ScenarioSummary,
  TriggerEventType,
} from '../types/scenario';
import { FALLBACK_SCENARIOS, FALLBACK_SCENARIO_LIST } from '../../shared/fallbackScenarios';
import { fetchScenarioList, loadScenarioConfig } from '../services/scenarioLoader';
import { startBrowserSession, type BrowserSession } from '../services/browserSession';
import { deleteImportedScenario, parseScenarioJson, readImportedScenarios, saveImportedScenario, SCENARIO_PREVIEW_KEY, SCENARIO_STORAGE_KEY } from '../services/scenarioImport';
import { downloadJson } from '../services/scenarioExport';
import { useScenarioAudio } from '../services/scenarioAudio';
import { filesIn, type ExplorerEntry, type ExplorerFolders } from '../services/explorerFiles';
import { initializeTerminalFolders } from '../services/terminalFs';
import { buildTerminalNetwork } from '../services/terminalNetwork';
import type { TerminalPower } from '../services/terminalSystem';
import type { TerminalActivity } from '../../shared/terminalActivity';
import { ScenarioRun } from '../../shared/scenarioEngine';
import { getPointsEvaluation, SCENARIO_APPS } from '../../shared/scenario';
import { CURATED_SCENARIO_IDS } from '../../shared/scenarioCatalog';
import { labScenarioSummary } from '../../shared/labScenarios';
import { explorerFileKind } from '../../shared/scenarioFile';
import { parseScenarioUrl } from '../../shared/scenarioUrl';
import AppWindowComp from './AppWindow';
import DesktopPanel from './DesktopPanel';
import BrowserTemplateEditor from './BrowserTemplateEditor';
import { LabCatalog, LabPanel, SecurityExercise } from './LabPanel';
import Taskbar from './Taskbar';
import StartMenu from './StartMenu';
import SearchPanel from './SearchPanel';
import NotificationPanel from './NotificationPanel';
import ScenarioFeedback, { type ScenarioResult } from './ScenarioFeedback';
import { AppIcon } from './WinIcons';
import BrowserApp from './apps/BrowserApp';
import MailApp from './apps/MailApp';
import ChatApp from './apps/ChatApp';
import ExplorerApp from './apps/ExplorerApp';
import TerminalApp from './apps/TerminalApp';
import RunApp from './apps/RunApp';
import ControlIcon from './ControlIcon';
import controls from './Controls.module.css';
import styles from './DesktopControls.module.css';

const ICON_LABELS: Record<WindowId, string> = {
  browser: 'Microsoft Edge',
  explorer: 'File Explorer',
  mail: 'Mail',
  chat: 'Microsoft Teams',
  terminal: 'Terminal',
  run: 'Run',
};

const SCENARIO_SOURCES = {
  server: { label: 'Live API', title: 'Konfigurasi dari API server' },
  fallback: { label: 'Fallback', title: 'Konfigurasi cadangan bawaan' },
  imported: { label: 'Impor lokal', title: 'Konfigurasi dari file JSON di browser ini' },
};
const DEFAULT_SCENARIO_ID = CURATED_SCENARIO_IDS[0];
const BrowserContent = React.memo(BrowserApp);
const MailContent = React.memo(MailApp);
const ChatContent = React.memo(ChatApp);
const ExplorerContent = React.memo(ExplorerApp);
const TerminalContent = React.memo(TerminalApp);

function downloadKey(name: string) {
  return name.trim().toLowerCase();
}

function importedScenarioKey(config: ScenarioConfig) {
  return `import:${config.scenario_id}`;
}

function frontWindowId(windows: WindowStore['windows']): WindowId | null {
  let front: WindowStore['windows'][WindowId] | undefined;
  for (const win of Object.values(windows)) {
    if (win.isOpen && !win.isMinimized && (!front || win.zIndex > front.zIndex)) front = win;
  }
  return front?.id ?? null;
}

export default function DesktopShell() {
  const [store, setStore] = useState<WindowStore>(() => createDefaultStore('win11'));
  const [selectedIcon, setSelectedIcon] = useState<WindowId | null>(null);
  const [panel, setPanel] = useState<'windows' | 'brief' | 'labs' | 'security' | 'template' | null>(null);
  const [settings, setSettings] = useState<QuickSettings>({
    brightness: 100,
    volume: 75,
    wifiEnabled: true,
    airplaneMode: false,
    nightLight: false,
    bluetooth: true,
    energySaver: false,
    focus: false,
  });
  const playScenarioCue = useScenarioAudio(settings.volume);

  // Dynamic Scenario Loader State
  const [scenarioList, setScenarioList] = useState<ScenarioSummary[]>(FALLBACK_SCENARIO_LIST);
  const [importedScenarios, setImportedScenarios] = useState(readImportedScenarios);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const scenarioSelect = useRef<HTMLSelectElement>(null);
  const [scenarioToolsOpen, setScenarioToolsOpen] = useState(false);
  const [activeScenarioId, setActiveScenarioId] = useState<string>(DEFAULT_SCENARIO_ID);
  const currentScenarioKey = useRef<string>(DEFAULT_SCENARIO_ID);
  const [scenario, setScenario] = useState<ScenarioConfig>(() => FALLBACK_SCENARIOS[DEFAULT_SCENARIO_ID]);
  const enabledAppsRef = useRef<readonly WindowId[]>(FALLBACK_SCENARIOS[DEFAULT_SCENARIO_ID].initial_desktop.enabled_apps ?? SCENARIO_APPS);
  const [loadSource, setLoadSource] = useState<keyof typeof SCENARIO_SOURCES>('fallback');
  const [loadingScenario, setLoadingScenario] = useState<boolean>(true);
  const activeImportedScenario = importedScenarios.find(config => importedScenarioKey(config) === activeScenarioId);
  const scenarioRequest = useRef<AbortController | null>(null);
  const [notifications, setNotifications] = useState<ScenarioNotification[]>([]);
  const [browserNavigation, setBrowserNavigation] = useState<{ url: string; trackVisit?: boolean } | null>(null);
  const [browserSession, setBrowserSession] = useState<BrowserSession | null>(null);
  const [browserLinkActivityError, setBrowserLinkActivityError] = useState(false);
  const [terminalActivityError, setTerminalActivityError] = useState(false);
  const [terminalPower, setTerminalPower] = useState<TerminalPower>(null);
  const [poweredOff, setPoweredOff] = useState(false);
  const activeBrowserSession = useRef<BrowserSession | null>(null);
  const [downloadsNavigation, setDownloadsNavigation] = useState<{ folder: string } | null>(null);

  // Scoring & Trigger State
  const [score, setScore] = useState<number>(0);
  const [completedSteps, setCompletedSteps] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<ScenarioOutcome | null>(null);
  const [scenarioRunId, setScenarioRunId] = useState(0);
  const currentRunId = useRef(0);
  const scenarioRun = useRef<ScenarioRun | null>(null);
  const explorerFolders = useRef<ExplorerFolders>(scenario.apps_data.explorer.folders);
  const [feedback, setFeedback] = useState<ScenarioResult[]>([]);
  const feedbackId = useRef(0);
  const activeWarningId = useRef<number | null>(null);
  const effectId = useRef(0);

  const { skin, windows, activeWindowId, startMenuOpen, searchOpen, notificationOpen, quickSettingsOpen } = store;
  const isWin11 = skin === 'win11';
  const networkMode: NetworkMode = settings.airplaneMode ? 'airplane' : settings.wifiEnabled ? 'connected' : 'offline';
  const dim = `rgba(0,0,0,${(100 - settings.brightness) * 0.006})`;

  const dismissFeedback = useCallback((id: number) => {
    if (activeWarningId.current === id) activeWarningId.current = null;
    setFeedback(current => current.filter(item => item.id !== id));
  }, []);

  const updateStore = useCallback((updater: (s: WindowStore) => WindowStore) => {
    setStore(prev => updater(prev));
  }, []);

  useEffect(() => {
    if (scenarioToolsOpen) scenarioSelect.current?.focus({ preventScroll: true });
  }, [scenarioToolsOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const toggle = document.getElementById('scenario-taskbar-toggle');
        if (toggle?.getAttribute('aria-expanded') === 'true') toggle.focus();
        setScenarioToolsOpen(false);
        updateStore(s => ({
          ...s,
          startMenuOpen: false,
          searchOpen: false,
          notificationOpen: false,
          quickSettingsOpen: false,
        }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [updateStore]);

  const openWindow = useCallback((id: WindowId) => {
    if (!enabledAppsRef.current.includes(id)) return false;
    setScenarioToolsOpen(false);
    updateStore(s => {
      const topZ = s.topZIndex + 1;
      return {
        ...s,
        windows: {
          ...s.windows,
          [id]: {
            ...s.windows[id],
            ...(id === 'run' && !s.windows[id].isOpen ? { dockBottomLeft: true } : {}),
            isOpen: true,
            isMinimized: false,
            zIndex: topZ,
          },
        },
        activeWindowId: id,
        topZIndex: topZ,
        startMenuOpen: false,
        searchOpen: false,
        notificationOpen: false,
        quickSettingsOpen: false,
      };
    });
    return true;
  }, [updateStore]);

  const dispatchScenarioEvent = useCallback((run: ScenarioRun, event: TriggerEventType, target?: string, malware = false) => {
    const step = run.dispatch({ event, target });
    if (step.ignored) return;
    const currentSession = activeBrowserSession.current;
    if (run.tracksActions && currentSession && event !== 'terminal_command') {
      void currentSession.recordScenarioAction(event, run.trackedTarget({ event, target })).catch(() => {});
    }
    setScore(run.score);
    const steps = run.completedSteps;
    setCompletedSteps(previous => previous.length === steps.length ? previous : steps);
    setOutcome(run.outcome);
    const failure = run.outcome?.status === 'failed' ? run.outcome : null;
    const showIncident = malware || step.feedback?.type === 'penalty' || !!failure;
    if ((step.feedback || showIncident || run.outcome?.status === 'passed') && activeWarningId.current === null) {
      const result: ScenarioResult = {
        id: ++feedbackId.current,
        type: showIncident ? 'malware' : 'positive',
        label: step.feedback?.label ?? run.outcome?.title ?? 'Berkas mencurigakan dibuka',
        detail: step.feedback?.message ?? failure?.message,
        points: step.score_delta,
        stepOnly: !showIncident && run.evaluationMode === 'non_scoring',
      };
      if (showIncident) activeWarningId.current = result.id;
      setFeedback(current => {
        if (showIncident) return [result];
        const latest = current.at(-1);
        if (result.points === 0 && latest?.label === result.label) return current;
        return [...current.slice(-2), result];
      });
      if (event !== 'scenario_started') playScenarioCue(result.type);
    }

    for (const action of step.effects) {
      switch (action.type) {
        case 'open_app':
          if (!openWindow(action.app)) break;
          if (action.app === 'browser' && action.url) {
            const target = parseScenarioUrl(action.url)?.href;
            if (target) setBrowserNavigation(previous => target === previous?.url ? previous : { url: target });
          }
          break;
        case 'show_notification': {
          const notification = {
            app: action.app, title: action.title, body: action.body,
            id: `scenario-notification-${++effectId.current}`, time: 'Baru saja',
          };
          setNotifications(previous => [notification, ...previous]);
          break;
        }
        case 'add_chat_message': {
          const message = {
            id: action.message_id ?? `scenario-message-${++effectId.current}`,
            sender: action.sender,
            text: action.text,
            action_link: action.action_link,
            risk: action.risk,
            attachments: action.attachments,
            buttons: action.buttons,
            time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            self: false,
          };
          setScenario(previous => ({
            ...previous,
            apps_data: {
              ...previous.apps_data,
              chat: {
                contacts: previous.apps_data.chat.contacts.map(contact => contact.id === action.contact_id && !contact.messages.some(existing => existing.id === message.id)
                  ? { ...contact, messages: [...contact.messages, message] }
                  : contact),
              },
            },
          }));
          break;
        }
        case 'add_email':
          setScenario(previous => {
            const emails = previous.apps_data.mail.emails;
            if (emails.some(email => email.id === action.email.id)) return previous;
            return {
              ...previous,
              apps_data: { ...previous.apps_data, mail: { emails: [action.email, ...emails] } },
            };
          });
          break;
      }
    }
    if (run.outcome) {
      const session = activeBrowserSession.current;
      activeBrowserSession.current = null;
      setBrowserSession(null);
      if (session) void session.complete().catch(() => {});
    }
  }, [openWindow, playScenarioCue]);

  const applyScenarioConfig = useCallback((cfg: ScenarioConfig) => {
    enabledAppsRef.current = cfg.initial_desktop.enabled_apps ?? SCENARIO_APPS;
    const base = createDefaultStore(cfg.os_version);
    const { open_windows, focused_window, notifications: initialNotifications } = cfg.initial_desktop;
    for (const id of open_windows) {
      base.windows[id] = { ...base.windows[id], isOpen: true, zIndex: ++base.topZIndex };
    }
    base.activeWindowId = focused_window || open_windows[0] || null;
    if (base.activeWindowId) base.windows[base.activeWindowId].zIndex = ++base.topZIndex;
    setStore(base);
    const folders = initializeTerminalFolders(cfg.apps_data.explorer.folders);
    setScenario({ ...cfg, apps_data: { ...cfg.apps_data, explorer: { ...cfg.apps_data.explorer, folders } } });
    explorerFolders.current = folders;
    setTerminalActivityError(false);
    setTerminalPower(null);
    setPoweredOff(false);
    setNotifications(initialNotifications);
    setBrowserNavigation(cfg.apps_data.browser.default_url ? { url: cfg.apps_data.browser.default_url } : null);
    setDownloadsNavigation(null);
    setSelectedIcon(null);
    setScenarioRunId(++currentRunId.current);
    const run = new ScenarioRun(cfg);
    setCompletedSteps([]);
    scenarioRun.current = run;
    if (cfg.apps_data.security) setPanel('security');
    dispatchScenarioEvent(run, 'scenario_started');
  }, [dispatchScenarioEvent]);

  const loadScenario = useCallback(async (scenarioId: string, imported?: ScenarioConfig) => {
    scenarioRequest.current?.abort();
    const request = new AbortController();
    scenarioRequest.current = request;
    try {
      const result = await (imported
        ? { config: imported, source: 'imported' as const }
        : loadScenarioConfig(scenarioId, request.signal));
      if (request.signal.aborted) return;
      let session: BrowserSession | null = null;
      try {
        session = await startBrowserSession(result.config.scenario_id, request.signal, result.source === 'server' ? undefined : result.config);
      } catch {
        // Keep the desktop available if the browser cannot authorize SAT pages.
      }
      if (request.signal.aborted) return;
      const previousSession = activeBrowserSession.current;
      activeBrowserSession.current = session;
      setBrowserSession(session);
      setBrowserLinkActivityError(false);
      if (previousSession) void previousSession.complete(true).catch(() => {});
      setLoadSource(result.source);
      currentScenarioKey.current = scenarioId;
      applyScenarioConfig(result.config);
      setLoadingScenario(false);
    } catch (error) {
      if (!request.signal.aborted) {
        const previousKey = currentScenarioKey.current;
        setActiveScenarioId(previous => previous === scenarioId ? previousKey : previous);
        setImportError(error instanceof Error ? error.message : 'Skenario tidak dapat dimuat.');
        setLoadingScenario(false);
      }
    } finally {
      if (scenarioRequest.current === request) scenarioRequest.current = null;
    }
  }, [applyScenarioConfig]);

  const startScenario = useCallback((scenarioId: string, imported?: ScenarioConfig) => {
    setLoadingScenario(true);
    activeWarningId.current = null;
    setFeedback([]);
    setPanel(null);
    setScenarioToolsOpen(false);
    void loadScenario(scenarioId, imported);
  }, [loadScenario]);

  useEffect(() => {
    const listRequest = new AbortController();
    const params = new URLSearchParams(window.location.search);
    const syncImports = (event: StorageEvent) => {
      if ((event.key === SCENARIO_STORAGE_KEY || event.key === null) && !params.has('preview')) {
        setImportedScenarios(readImportedScenarios());
      }
    };
    window.addEventListener('storage', syncImports);
    void fetchScenarioList(listRequest.signal).then(({ scenarios }) => {
      if (!listRequest.signal.aborted) setScenarioList(scenarios);
    }).catch(error => {
      if (!listRequest.signal.aborted) throw error;
    });
    queueMicrotask(() => {
      if (listRequest.signal.aborted) return;
      let config = readImportedScenarios().find(item => item.scenario_id === params.get('scenario'));
      if (params.has('preview')) {
        try {
          const source = window.sessionStorage.getItem(SCENARIO_PREVIEW_KEY + ':' + params.get('preview'));
          if (source) config = parseScenarioJson(source);
        } catch { /* A missing preview can still open the default scenario. */ }
      }
      const id = config ? importedScenarioKey(config) : params.get('published') || DEFAULT_SCENARIO_ID;
      if (config) setImportedScenarios(previous => [...previous.filter(item => item.scenario_id !== config.scenario_id), config]);
      setActiveScenarioId(id);
      void loadScenario(id, config);
    });
    return () => {
      window.removeEventListener('storage', syncImports);
      listRequest.abort();
      scenarioRequest.current?.abort();
    };
  }, [loadScenario]);

  const handleTriggerEvent = useCallback((event: TriggerEventType, target?: string) => {
    if (!loadingScenario && scenarioRun.current) dispatchScenarioEvent(scenarioRun.current, event, target);
  }, [dispatchScenarioEvent, loadingScenario]);

  const recordTerminalActivity = useCallback((activity: TerminalActivity, duration: number, target?: string) => {
    if (currentRunId.current !== scenarioRunId) return false;
    const session = activeBrowserSession.current;
    const run = scenarioRun.current;
    const labAction = target && run?.tracksActions ? { target: run.trackedTarget({ event: 'terminal_command', target }) } : undefined;
    if (session) void session.recordTerminal(activity, duration, labAction).catch(() => {
      if (activeBrowserSession.current === session) setTerminalActivityError(true);
    });
    if (target) handleTriggerEvent('terminal_command', target);
    return session !== null;
  }, [handleTriggerEvent, scenarioRunId]);

  const handleOpenFile = useCallback((file: ExplorerEntry) => {
    if (loadingScenario || !scenarioRun.current) return;
    const malware = file.is_suspicious === true && explorerFileKind(file) === 'Executable';
    dispatchScenarioEvent(scenarioRun.current, 'file_opened', file.sourceName ?? file.name, malware);
  }, [dispatchScenarioEvent, loadingScenario]);

  const openScenarioLink = useCallback((event: 'email_link_clicked' | 'chat_link_clicked', target: string) => {
    const address = parseScenarioUrl(target);
    if (!address) return;
    if (openWindow('browser')) setBrowserNavigation({ url: address.href, trackVisit: true });
    const session = activeBrowserSession.current;
    if (session && !scenarioRun.current?.lab) void session.record(event, undefined, address.origin, event === 'email_link_clicked' ? 'mail' : 'chat')
      .catch(() => { if (activeBrowserSession.current === session) setBrowserLinkActivityError(true); });
    handleTriggerEvent(event, address.href);
  }, [handleTriggerEvent, openWindow]);

  const openMailLink = useCallback((url: string) => openScenarioLink('email_link_clicked', url), [openScenarioLink]);
  const openChatLink = useCallback((url: string) => openScenarioLink('chat_link_clicked', url), [openScenarioLink]);

  const editExplorerFolders = useCallback((edit: (folders: ExplorerFolders) => ExplorerFolders) => {
    if (loadingScenario || currentRunId.current !== scenarioRunId) return;
    const folders = edit(explorerFolders.current);
    if (folders === explorerFolders.current) return;
    explorerFolders.current = folders;
    setScenario(previous => {
      return {
        ...previous,
        apps_data: {
          ...previous.apps_data,
          explorer: { ...previous.apps_data.explorer, folders },
        },
      };
    });
  }, [loadingScenario, scenarioRunId]);

  const handleDownload = useCallback((file: ScenarioDownload) => {
    const key = downloadKey(file.name);
    const existing = filesIn(explorerFolders.current, 'Downloads');
    if (loadingScenario || currentRunId.current !== scenarioRunId || !key || existing.some(item => downloadKey(item.name) === key)) return;
    editExplorerFolders(folders => ({ ...folders, Downloads: [...existing, file] }));
    handleTriggerEvent('file_downloaded', file.name);
  }, [editExplorerFolders, handleTriggerEvent, loadingScenario, scenarioRunId]);

  const downloads = scenario.apps_data.explorer.folders.Downloads;
  const browserDownloads = useMemo(() => downloads?.filter((file): file is ScenarioDownload => file.kind !== 'Folder'), [downloads]);
  const openDownloads = useCallback(() => {
    if (openWindow('explorer')) setDownloadsNavigation({ folder: 'Downloads' });
  }, [openWindow]);
  const downloadKeys = useMemo(() => new Set(browserDownloads?.map(file => downloadKey(file.name))), [browserDownloads]);
  const isDownloaded = useCallback((name: string) => downloadKeys.has(downloadKey(name)), [downloadKeys]);
  const browserTrainingUrls = useMemo(() => [
    ...scenario.apps_data.mail.emails.flatMap(email => (email.links ?? []).map(link => link.url)),
    ...scenario.apps_data.chat.contacts.flatMap(contact => contact.messages.flatMap(message => message.action_link ? [message.action_link] : [])),
    ...Object.values(scenario.apps_data.browser.pages).flatMap(page => [
      ...(page.links ?? []).map(link => link.url),
      ...(page.popup ? [page.popup.url] : []),
      ...(page.redirect_to ? [page.redirect_to] : []),
    ]),
    ...scenario.triggers.flatMap(trigger => trigger.actions.flatMap(action =>
      action.type === 'open_app' && action.app === 'browser' && action.url ? [action.url] : [])),
  ], [scenario.apps_data.mail, scenario.apps_data.chat, scenario.apps_data.browser.pages, scenario.triggers]);
  const terminalLookup = scenario.apps_data.terminal.custom_commands.nslookup;
  const terminalPages = scenario.apps_data.browser.pages;
  const terminalDefaultUrl = scenario.apps_data.browser.default_url;
  const terminalDns = useMemo(() => buildTerminalNetwork([terminalDefaultUrl, ...Object.keys(terminalPages), ...browserTrainingUrls], terminalLookup),
    [terminalDefaultUrl, terminalPages, browserTrainingUrls, terminalLookup]);
  const terminalNetwork = useMemo(() => ({ mode: networkMode, dnsRecords: terminalDns, lookupFixture: terminalLookup, browserOpen: windows.browser.isOpen }),
    [networkMode, terminalDns, terminalLookup, windows.browser.isOpen]);
  const terminalProcesses = useMemo(() => Object.values(windows).filter(win => win.isOpen).map(win => win.id), [windows]);

  const openApp = useCallback((id: WindowId) => {
    if (openWindow(id) && !windows[id].isOpen) handleTriggerEvent('app_opened', id);
  }, [handleTriggerEvent, openWindow, windows]);

  useEffect(() => {
    function desktopShortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey ||
        !(event.metaKey || (event.altKey && event.shiftKey))) return;
      const key = event.key.toLowerCase();
      if (key === 'r' || key === 'e') {
        const app = key === 'r' ? 'run' : 'explorer';
        if (!enabledAppsRef.current.includes(app)) return;
        event.preventDefault();
        openApp(app);
      }
      if (key === 'a') {
        event.preventDefault();
        setScenarioToolsOpen(false);
        updateStore(current => ({ ...current, quickSettingsOpen: !current.quickSettingsOpen,
          startMenuOpen: false, searchOpen: false, notificationOpen: false }));
      }
    }
    window.addEventListener('keydown', desktopShortcut);
    return () => window.removeEventListener('keydown', desktopShortcut);
  }, [openApp, updateStore]);

  const focusWindow = useCallback((id: WindowId) => {
    setScenarioToolsOpen(false);
    updateStore(s => {
      if (s.activeWindowId === id && s.windows[id].zIndex === s.topZIndex &&
        !s.startMenuOpen && !s.searchOpen && !s.notificationOpen && !s.quickSettingsOpen) return s;
      const topZ = s.topZIndex + 1;
      return {
        ...s,
        windows: { ...s.windows, [id]: { ...s.windows[id], zIndex: topZ } },
        activeWindowId: id,
        topZIndex: topZ,
        startMenuOpen: false,
        searchOpen: false,
        notificationOpen: false,
        quickSettingsOpen: false,
      };
    });
  }, [updateStore]);

  const minimizeWindow = useCallback((id: WindowId) => {
    setScenarioToolsOpen(false);
    updateStore(s => {
      const windows = { ...s.windows, [id]: { ...s.windows[id], isMinimized: true } };
      return { ...s, windows, activeWindowId: s.activeWindowId === id ? frontWindowId(windows) : s.activeWindowId };
    });
  }, [updateStore]);

  const maximizeWindow = useCallback((id: WindowId) => {
    setScenarioToolsOpen(false);
    updateStore(s => ({
      ...s,
      windows: { ...s.windows, [id]: { ...s.windows[id], isMaximized: !s.windows[id].isMaximized } },
    }));
  }, [updateStore]);

  const closeWindow = useCallback((id: WindowId) => {
    setScenarioToolsOpen(false);
    updateStore(s => {
      const windows = {
        ...s.windows,
        [id]: { ...s.windows[id], ...(id === 'terminal' ? { title: 'Command Prompt' } : {}), isOpen: false, isMinimized: false, isMaximized: false },
      };
      return { ...s, windows, activeWindowId: s.activeWindowId === id ? frontWindowId(windows) : s.activeWindowId };
    });
  }, [updateStore]);

  const changeTerminalTitle = useCallback((title: string) => {
    updateStore(state => ({ ...state, windows: { ...state.windows, terminal: { ...state.windows.terminal, title } } }));
  }, [updateStore]);

  useEffect(() => {
    if (!terminalPower) return;
    const timer = setTimeout(() => {
      updateStore(state => createDefaultStore(state.skin));
      setPanel(null);
      setScenarioToolsOpen(false);
      setTerminalPower(null);
      setPoweredOff(terminalPower.mode === 'shutdown');
    }, terminalPower.seconds * 1000);
    return () => clearTimeout(timer);
  }, [terminalPower, updateStore]);

  const moveWindow = useCallback((id: WindowId, x: number, y: number) => {
    setStore(prev => {
      const win = prev.windows[id];
      if (!win.isOpen || win.isMinimized || win.isMaximized || (!win.dockBottomLeft && win.x === x && win.y === y)) return prev;
      return {
        ...prev,
        windows: {
          ...prev.windows,
          [id]: { ...win, ...(id === 'run' ? { dockBottomLeft: false } : {}), x, y },
        },
      };
    });
  }, []);

  const resizeWindow = useCallback((id: WindowId, bounds: Pick<WindowStore['windows'][WindowId], 'x' | 'y' | 'width' | 'height'>) => {
    setStore(prev => {
      const win = prev.windows[id];
      if (!win.isOpen || win.isMinimized || win.isMaximized ||
        (win.x === bounds.x && win.y === bounds.y && win.width === bounds.width && win.height === bounds.height)) return prev;
      return {
        ...prev,
        windows: { ...prev.windows, [id]: { ...win, ...bounds } },
      };
    });
  }, []);

  const handleTaskbarClick = useCallback((id: WindowId) => {
    const win = windows[id];
    if (win.isOpen && activeWindowId === id && !win.isMinimized) minimizeWindow(id);
    else openApp(id);
  }, [activeWindowId, minimizeWindow, openApp, windows]);

  const showDesktop = useCallback(() => {
    setScenarioToolsOpen(false);
    setStore(prev => {
      const openList = Object.values(prev.windows).filter(w => w.isOpen);
      if (openList.length === 0) return prev;
      const allMinimized = openList.every(w => w.isMinimized);
      const nextWindows = { ...prev.windows };
      for (const w of openList) {
        nextWindows[w.id] = { ...w, isMinimized: !allMinimized };
      }
      return {
        ...prev,
        windows: nextWindows,
        activeWindowId: frontWindowId(nextWindows),
        startMenuOpen: false,
        searchOpen: false,
        notificationOpen: false,
        quickSettingsOpen: false,
      };
    });
  }, []);

  const changeSkin = useCallback((s: Skin) => {
    updateStore(prev => ({
      ...prev,
      skin: s,
      startMenuOpen: false,
      searchOpen: false,
      notificationOpen: false,
      quickSettingsOpen: false,
    }));
  }, [updateStore]);

  const toggleStart = useCallback(() => {
    setScenarioToolsOpen(false);
    updateStore(s => ({
      ...s,
      startMenuOpen: !s.startMenuOpen,
      searchOpen: false,
      notificationOpen: false,
      quickSettingsOpen: false,
    }));
  }, [updateStore]);

  const toggleSearch = useCallback(() => {
    setScenarioToolsOpen(false);
    updateStore(s => ({
      ...s,
      searchOpen: !s.searchOpen,
      startMenuOpen: false,
      notificationOpen: false,
      quickSettingsOpen: false,
    }));
  }, [updateStore]);

  const toggleNotification = useCallback(() => {
    setScenarioToolsOpen(false);
    updateStore(s => ({
      ...s,
      notificationOpen: !s.notificationOpen,
      quickSettingsOpen: false,
      startMenuOpen: false,
      searchOpen: false,
    }));
  }, [updateStore]);

  const toggleQuickSettings = useCallback(() => {
    setScenarioToolsOpen(false);
    updateStore(s => ({
      ...s,
      quickSettingsOpen: !s.quickSettingsOpen,
      notificationOpen: false,
      startMenuOpen: false,
      searchOpen: false,
    }));
  }, [updateStore]);

  const toggleScenarioTools = useCallback(() => {
    setScenarioToolsOpen(open => !open);
    updateStore(s => {
      if (!s.startMenuOpen && !s.searchOpen && !s.notificationOpen && !s.quickSettingsOpen) return s;
      return { ...s, startMenuOpen: false, searchOpen: false, notificationOpen: false, quickSettingsOpen: false };
    });
  }, [updateStore]);

  const reset = useCallback(() => {
    startScenario(activeScenarioId, activeImportedScenario);
  }, [activeScenarioId, activeImportedScenario, startScenario]);

  const handleSelectScenario = (newId: string) => {
    setActiveScenarioId(newId);
    startScenario(newId, importedScenarios.find(config => importedScenarioKey(config) === newId));
  };

  function handleDeleteImportedScenario() {
    if (!activeImportedScenario) return;
    try {
      setImportedScenarios(deleteImportedScenario(activeImportedScenario.scenario_id));
      setImportError(null);
      handleSelectScenario(scenarioList[0]?.id ?? DEFAULT_SCENARIO_ID);
      scenarioSelect.current?.focus();
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Skenario gagal dihapus.');
    }
  }

  function saveAndRunLocalScenario(config: ScenarioConfig) {
    setImportedScenarios(saveImportedScenario(config));
    const key = importedScenarioKey(config);
    setActiveScenarioId(key);
    startScenario(key, config);
  }

  function saveBrowserTemplate(config: ScenarioConfig, newCopy: boolean) {
    if (newCopy) {
      const savedIds = new Set(readImportedScenarios().map(item => item.scenario_id));
      const base = `${config.scenario_id}-kustom`;
      let id = base;
      let copy = 2;
      while (savedIds.has(id)) id = `${base}-${copy++}`;
      config = { ...config, scenario_id: id, metadata: { ...config.metadata, title: `${config.metadata.title} (kustom)` } };
    }
    saveAndRunLocalScenario(config);
    setImportError(null);
  }

  async function handleImport(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setImporting(true);
    setImportError(null);

    try {
      saveAndRunLocalScenario(parseScenarioJson(await file.text()));
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'File JSON gagal diimpor.');
    } finally {
      setImporting(false);
    }
  }

  function downloadEvaluation() {
    const { scenario_id, schema_version, metadata, evaluation, scoring_rules, triggers } = scenario;
    const settings = evaluation ? { evaluation } : { scoring_rules };
    downloadJson({ scenario_id, schema_version, title: metadata.title, ...settings, triggers }, `${scenario_id}-evaluasi.json`);
  }

  const taskbarH = isWin11 ? 48 : 40;
  const enabledApps = scenario.initial_desktop.enabled_apps ?? SCENARIO_APPS;
  const desktopIcons = scenario.initial_desktop.desktop_icons || ['browser', 'explorer', 'mail', 'chat', 'terminal', 'run'];
  const scenarioResult = loadingScenario ? null : outcome;
  const completionNotice = scenarioResult?.status !== 'failed' ? scenarioResult : null;
  const security = scenario.apps_data.security;
  const lab = scenario.metadata.lab;
  const points = getPointsEvaluation(scenario);
  const requiredSteps = scenario.evaluation?.mode === 'non_scoring' ? scenario.evaluation.required_steps : undefined;
  const hasManualFinish = requiredSteps || (lab && !CURATED_SCENARIO_IDS.some(id => id === activeScenarioId));

  if (poweredOff) return <div role="region" aria-label="Daya simulator" style={{ position: 'absolute', inset: 0,
    background: '#111', color: '#eee', display: 'grid', placeContent: 'center', textAlign: 'center', gap: 16 }}>
    <p>Simulator dimatikan.</p>
    <button type="button" autoFocus onClick={() => setPoweredOff(false)} style={{ padding: '8px 14px', background: '#343434', borderRadius: 5 }}>Nyalakan simulator</button>
  </div>;

  return (
    <div
      className={styles.desktop}
      data-skin={skin}
      onClick={() => {
        setSelectedIcon(null);
        if (scenarioToolsOpen) setScenarioToolsOpen(false);
        if (startMenuOpen || searchOpen || notificationOpen || quickSettingsOpen) {
          updateStore(s => ({
            ...s,
            startMenuOpen: false,
            searchOpen: false,
            notificationOpen: false,
            quickSettingsOpen: false,
          }));
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'hidden',
        userSelect: 'none',
        background: isWin11
          ? 'radial-gradient(circle at 50% 45%, #163C8C 0%, #091B42 52%, #050C20 100%)'
          : 'linear-gradient(135deg, #001A3A 0%, #004E8C 48%, #00274D 100%)',
        transition: 'background 300ms ease',
      }}
    >
      {isWin11 ? <Win11BloomWallpaper /> : <Win10HeroWallpaper />}

      {/* Desktop Icons Grid */}
      <div
        style={{
          position: 'absolute',
          top: 14,
          left: 14,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          zIndex: 2,
        }}
      >
        {desktopIcons.map(id => (
          <DesktopIcon
            key={id}
            id={id}
            skin={skin}
            label={ICON_LABELS[id]}
            selected={selectedIcon === id}
            onSelect={(e) => {
              e.stopPropagation();
              setSelectedIcon(id);
            }}
            onOpen={() => openApp(id)}
          />
        ))}
      </div>

      {/* Scenario controls and feedback */}
      <div
        id="scenario-controls"
        aria-label="Kontrol skenario"
        role="region"
        hidden={!scenarioToolsOpen}
        onClick={e => e.stopPropagation()}
        style={{
          position: 'absolute',
          bottom: taskbarH + 8,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 'max-content',
          maxWidth: 'calc(100% - 24px)',
          zIndex: 15,
          display: scenarioToolsOpen ? 'grid' : 'none',
          gridTemplateColumns: 'minmax(0, 1fr)',
          justifyItems: 'center',
          gap: 6,
        }}
      >
        <div className={`${styles.toolbar} ${controls.theme}`}>
          <div className={styles.selection}>
            <select
              ref={scenarioSelect}
              aria-label="Pilih skenario"
              value={activeScenarioId}
              onChange={e => handleSelectScenario(e.target.value)}
            >
              {scenarioList.map(sc => (
                <option key={sc.id} value={sc.id}>
                  {sc.title}
                </option>
              ))}
              {importedScenarios.length > 0 && (
                <optgroup label="Impor lokal">
                  {importedScenarios.map(config => (
                    <option key={importedScenarioKey(config)} value={importedScenarioKey(config)}>
                      {config.metadata.title}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            {activeImportedScenario && (
              <button
                type="button"
                className={`${controls.button} ${controls.iconOnly} ${controls.danger}`}
                aria-label={`Hapus impor ${activeImportedScenario.metadata.title}`}
                title="Hapus skenario dari Impor lokal"
                onClick={handleDeleteImportedScenario}
              >
                <ControlIcon name="trash" />
              </button>
            )}
          </div>

          <div className={styles.status}>
            <span className={styles.source} data-source={loadingScenario ? 'loading' : loadSource}
              title={loadingScenario ? undefined : SCENARIO_SOURCES[loadSource].title}>
              {loadingScenario ? 'Loading...' : SCENARIO_SOURCES[loadSource].label}
            </span>
            {points && <span className={styles.score}>Score: <strong>{score}/{points.maximum}</strong></span>}
            {!!requiredSteps?.length && <span className={styles.score}>Tahap selesai <strong>{completedSteps.length}/{requiredSteps.length}</strong></span>}
          </div>
          <div className={styles.actions}>
            <button type="button" className={controls.button} aria-haspopup="dialog"
              onClick={() => { setScenarioToolsOpen(false); setPanel('labs'); }}>LAB</button>
            {!loadingScenario && security && !scenarioResult &&
              <button type="button" className={controls.button} onClick={() => setPanel('security')}>Keamanan Sistem</button>}
            {!loadingScenario && hasManualFinish && !scenarioResult && <button type="button" className={controls.button}
              disabled={!!requiredSteps && completedSteps.length < requiredSteps.length}
              onClick={() => handleTriggerEvent('scenario_finished')}>
              {requiredSteps ? 'Selesaikan latihan' : 'Selesaikan LAB'}
            </button>}
            <button
              type="button"
              className={controls.button}
              aria-haspopup="dialog"
              onClick={() => { setScenarioToolsOpen(false); setPanel('brief'); }}
              disabled={loadingScenario}
            >Panduan</button>

            <button
              type="button"
              className={controls.button}
              onClick={reset}
            >
              <ControlIcon name="reset" />
              <span>Reset Scenario</span>
            </button>

            <input ref={importInput} type="file" accept=".json,.jsonc,application/json" onChange={handleImport} hidden />
            <button
              type="button"
              className={controls.button}
              onClick={() => importInput.current?.click()}
              disabled={importing}
            >
              <ControlIcon name="upload" />
              {importing ? 'Mengimpor…' : 'Impor JSON'}
            </button>
            <a href="/scenario-template.json" download className={controls.button} title="Unduh contoh skenario yang bisa diimpor">
              <ControlIcon name="download" />
              Contoh JSON
            </a>
            <button type="button" className={controls.button} disabled={loadingScenario} onClick={downloadEvaluation}
              title="Unduh aturan penilaian skenario aktif dalam JSON">
              <ControlIcon name="download" />
              Unduh Evaluasi
            </button>
            <button type="button" className={controls.button} aria-haspopup="dialog" disabled={loadingScenario || importing}
              onClick={() => setPanel('template')}>
              <ControlIcon name="edit" />
              Edit Template
            </button>
          </div>
        </div>
        {(importError || completionNotice) && (
          <div className={styles.notice}>
            {importError && <p role="alert">{importError}</p>}
            {completionNotice && (
              <p role="status">
                <strong>{completionNotice.title}</strong>{completionNotice.message && <><br />{completionNotice.message}</>}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Windows */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none' }}>
        {Object.values(windows).map(win => (
          <AppWindowComp
            key={`${scenarioRunId}:${win.id}`}
            win={win}
            skin={skin}
            preserveContent={win.id === 'mail' || win.id === 'chat' || win.id === 'browser' || win.id === 'explorer'}
            isActive={activeWindowId === win.id}
            taskbarHeight={taskbarH}
            onFocus={focusWindow}
            onMinimize={minimizeWindow}
            onMaximize={maximizeWindow}
            onClose={closeWindow}
            onMove={moveWindow}
            onResize={resizeWindow}
          >
            {win.id === 'browser' && (
              <BrowserContent
                skin={skin}
                data={scenario.apps_data.browser}
                lab={lab === 'browser'}
                localTraining={!!lab && !scenarioResult && loadSource !== 'server'}
                navigation={browserNavigation}
                session={browserSession}
                linkActivityError={browserLinkActivityError}
                isOpen={win.isOpen}
                nativeForeground={win.isOpen && !win.isMinimized && activeWindowId === win.id &&
                  !startMenuOpen && !searchOpen && !notificationOpen && !quickSettingsOpen &&
                  !panel && !scenarioToolsOpen && !loadingScenario && !feedback.some(item => item.type === 'malware')}
                trainingUrls={browserTrainingUrls}
                allowSiteReport={Boolean(scenario.evaluation)}
                downloads={browserDownloads}
                onOpenDownloads={enabledApps.includes('explorer') ? openDownloads : undefined}
                onCloseBrowser={() => closeWindow('browser')}
                onWindowSize={() => maximizeWindow('browser')}
                isMaximized={win.isMaximized}
                onTriggerEvent={handleTriggerEvent}
                onDownload={handleDownload}
                isDownloaded={isDownloaded}
              />
            )}
            {win.id === 'mail' && (
              <MailContent
                skin={skin}
                emails={scenario.apps_data.mail.emails}
                onOpenLink={openMailLink}
                onTriggerEvent={handleTriggerEvent}
                onDownload={handleDownload}
                isDownloaded={isDownloaded}
              />
            )}
            {win.id === 'chat' && (
              <ChatContent
                skin={skin}
                contacts={scenario.apps_data.chat.contacts}
                onTriggerEvent={handleTriggerEvent}
                onOpenLink={openChatLink}
                onDownload={handleDownload}
                isDownloaded={isDownloaded}
              />
            )}
            {win.id === 'explorer' && (
              <ExplorerContent
                skin={skin}
                navigation={downloadsNavigation}
                folders={scenario.apps_data.explorer.folders}
                showHidden={scenario.apps_data.explorer.show_hidden}
                onOpenFile={handleOpenFile}
                onLabEvent={lab === 'explorer' || scenario.evaluation ||
                  Object.values(scenario.apps_data.explorer.folders).some(files => files.some(file => file.risk))
                  ? handleTriggerEvent : undefined}
                onEditFolders={editExplorerFolders}
              />
            )}
            {win.id === 'terminal' && (
              <TerminalContent
                skin={skin}
                isActive={activeWindowId === win.id && win.isOpen && !win.isMinimized}
                isOpen={win.isOpen}
                data={scenario.apps_data.terminal}
                folders={scenario.apps_data.explorer.folders}
                network={terminalNetwork}
                processes={terminalProcesses}
                power={terminalPower}
                editFolders={editExplorerFolders}
                activityError={terminalActivityError}
                onActivity={recordTerminalActivity}
                onTitle={changeTerminalTitle}
                onClose={closeWindow}
                onPower={setTerminalPower}
              />
            )}
            {win.id === 'run' && (
              <RunApp
                skin={skin}
                enabledApps={enabledApps}
                onClose={() => closeWindow('run')}
                onLaunchApp={openApp}
              />
            )}
          </AppWindowComp>
        ))}
      </div>

      {/* Taskbar */}
      <Taskbar
        skin={skin}
        enabledApps={enabledApps}
        networkMode={networkMode}
        windows={windows}
        activeWindowId={activeWindowId}
        startMenuOpen={startMenuOpen}
        searchOpen={searchOpen}
        notificationOpen={notificationOpen}
        quickSettingsOpen={quickSettingsOpen}
        scenarioTools={{ open: scenarioToolsOpen, onToggle: toggleScenarioTools }}
        onToggleStart={toggleStart}
        onToggleSearch={toggleSearch}
        onToggleNotification={toggleNotification}
        onToggleQuickSettings={toggleQuickSettings}
        onTaskbarClick={handleTaskbarClick}
        onRestoreWindow={openApp}
        onTaskView={() => { setScenarioToolsOpen(false); setPanel('windows'); }}
        onShowDesktop={showDesktop}
        onSkinChange={changeSkin}
      />

      {/* Start Menu */}
      <StartMenu
        skin={skin}
        enabledApps={enabledApps}
        open={startMenuOpen}
        onClose={() => updateStore(s => ({ ...s, startMenuOpen: false }))}
        onOpenApp={openApp}
        onReset={reset}
      />

      {/* Search Flyout */}
      <SearchPanel
        skin={skin}
        enabledApps={enabledApps}
        open={searchOpen}
        onClose={() => updateStore(s => ({ ...s, searchOpen: false }))}
        onOpenApp={openApp}
      />

      {/* Notification / Quick Settings / Action Center */}
      <NotificationPanel
        skin={skin}
        settings={settings}
        setSettings={setSettings}
        networkMode={networkMode}
        notificationOpen={notificationOpen}
        quickSettingsOpen={quickSettingsOpen}
        notifications={notifications}
        onClearNotifications={() => setNotifications([])}
      />

      {feedback.length > 0 && <ScenarioFeedback results={feedback} skin={skin} onDismiss={dismissFeedback} />}
      {panel === 'windows' && (
        <DesktopPanel
          view="windows"
          skin={skin}
          windows={Object.values(windows).filter(win => win.isOpen).sort((a, b) => b.zIndex - a.zIndex)}
          activeId={activeWindowId}
          onSelect={openApp}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === 'brief' && (
        <DesktopPanel view="brief" skin={skin} scenario={scenario} score={score} completedSteps={completedSteps} imported={activeImportedScenario} onClose={() => setPanel(null)} />
      )}
      {panel === 'template' && <BrowserTemplateEditor imported={activeImportedScenario} onSave={saveBrowserTemplate}
        onClose={() => setPanel(null)} />}
      {panel === 'labs' && <LabPanel title="Lab Keamanan Siber" close={() => setPanel(null)}>
        <LabCatalog scenarios={[
          ...scenarioList,
          ...importedScenarios.map(config => ({ ...labScenarioSummary(config), id: importedScenarioKey(config) })),
        ]} start={handleSelectScenario} />
      </LabPanel>}
      {!loadingScenario && security && <LabPanel key={scenarioRunId} open={panel === 'security'}
        title="Keamanan Sistem" close={() => setPanel(null)}>
        <SecurityExercise data={security} onAction={handleTriggerEvent} />
      </LabPanel>}
      <div
        aria-hidden="true"
        data-display-filter
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 1100,
          pointerEvents: 'none',
          background: `linear-gradient(${dim}, ${dim}), ${settings.nightLight ? 'rgba(255,153,64,0.16)' : 'transparent'}`,
        }}
      />
    </div>
  );
}

function DesktopIcon({
  id,
  skin,
  label,
  selected,
  onSelect,
  onOpen,
}: {
  id: WindowId;
  skin: Skin;
  label: string;
  selected: boolean;
  onSelect: (e: React.MouseEvent) => void;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.desktopIcon}
      data-selected={selected}
      onClick={event => {
        if (event.detail === 0) onOpen();
        else onSelect(event);
      }}
      onDoubleClick={onOpen}
    >
      <AppIcon id={id} skin={skin} size={32} />
      <span>{label}</span>
    </button>
  );
}

function Win11BloomWallpaper() {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <defs>
        <radialGradient id="bloom1" cx="50%" cy="48%" r="48%">
          <stop offset="0%" stopColor="#60CDFF" stopOpacity="0.65" />
          <stop offset="45%" stopColor="#2563EB" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#091B42" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bloom2" cx="58%" cy="42%" r="36%">
          <stop offset="0%" stopColor="#A5F3FC" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#091B42" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#bloom1)" />
      <path
        d="M520,540 C420,380 620,170 860,210 C1100,250 1180,520 960,650 C740,780 600,680 520,540 Z"
        fill="url(#bloom2)"
      />
      <path
        d="M640,480 C560,340 720,230 920,290 C1060,330 1050,560 880,620 C720,675 685,560 640,480 Z"
        fill="#38BDF8"
        opacity="0.22"
      />
      <path
        d="M440,620 C560,420 900,360 1120,520 C980,720 640,760 440,620 Z"
        fill="#1D4ED8"
        opacity="0.32"
      />
    </svg>
  );
}

function Win10HeroWallpaper() {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <defs>
        <linearGradient id="beam" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#004E8C" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points="780,260 1040,210 1040,435 780,445" fill="url(#beam)" />
      <polygon points="1065,205 1380,145 1380,430 1065,435" fill="url(#beam)" />
      <polygon points="780,465 1040,460 1040,685 780,635" fill="url(#beam)" />
      <polygon points="1065,460 1380,460 1380,750 1065,690" fill="url(#beam)" />
    </svg>
  );
}
