'use client';

export type WindowId = 'browser' | 'mail' | 'chat' | 'explorer' | 'terminal' | 'run';
export type Skin = 'win11' | 'win10';

export interface QuickSettings {
  brightness: number;
  volume: number;
  wifiEnabled: boolean;
  airplaneMode: boolean;
  nightLight: boolean;
  bluetooth: boolean;
  energySaver: boolean;
  focus: boolean;
}

export type NetworkMode = 'connected' | 'offline' | 'airplane';

export const NETWORK_STATUS: Record<NetworkMode, string> = {
  connected: 'Terhubung ke MTM.ID-5G',
  offline: 'Wi-Fi terputus',
  airplane: 'Mode pesawat aktif',
};

export interface AppWindow {
  id: WindowId;
  title: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  dockBottomLeft?: boolean;
}

export interface WindowStore {
  skin: Skin;
  windows: Record<WindowId, AppWindow>;
  activeWindowId: WindowId | null;
  startMenuOpen: boolean;
  searchOpen: boolean;
  notificationOpen: boolean;
  quickSettingsOpen: boolean;
  topZIndex: number;
}

const DEFAULT_WINDOWS: Record<WindowId, AppWindow> = {
  browser: {
    id: 'browser',
    title: 'Microsoft Edge',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 110,
    y: 44,
    width: 880,
    height: 540,
  },
  mail: {
    id: 'mail',
    title: 'Mail',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 150,
    y: 64,
    width: 820,
    height: 520,
  },
  chat: {
    id: 'chat',
    title: 'Microsoft Teams',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 190,
    y: 78,
    width: 780,
    height: 510,
  },
  explorer: {
    id: 'explorer',
    title: 'File Explorer',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 130,
    y: 54,
    width: 840,
    height: 520,
  },
  terminal: {
    id: 'terminal',
    title: 'Command Prompt',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 170,
    y: 90,
    width: 740,
    height: 460,
  },
  run: {
    id: 'run',
    title: 'Run',
    isOpen: false,
    isMinimized: false,
    isMaximized: false,
    zIndex: 10,
    x: 8,
    y: 0,
    dockBottomLeft: true,
    width: 400,
    height: 196,
  },
};

export function createDefaultStore(skin: Skin = 'win11'): WindowStore {
  return {
    skin,
    windows: JSON.parse(JSON.stringify(DEFAULT_WINDOWS)),
    activeWindowId: null,
    startMenuOpen: false,
    searchOpen: false,
    notificationOpen: false,
    quickSettingsOpen: false,
    topZIndex: 10,
  };
}
