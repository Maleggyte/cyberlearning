'use client';

import React, { useState, useEffect, useRef } from 'react';
import { AppWindow, Skin, WindowId, NETWORK_STATUS, type NetworkMode } from '../store/windowStore';
import TaskbarPreview from './TaskbarPreview';
import { useMinuteClock } from '../hooks/useMinuteClock';
import ControlIcon from './ControlIcon';
import styles from './TaskbarOverflow.module.css';
import {
  AppIcon,
  BatterySvg,
  NotificationSvg,
  SearchSvg,
  VolumeSvg,
  WifiSvg,
  WindowsStartLogo,
} from './WinIcons';

interface Props {
  skin: Skin;
  enabledApps: readonly WindowId[];
  networkMode: NetworkMode;
  windows: Record<WindowId, AppWindow>;
  activeWindowId: WindowId | null;
  startMenuOpen: boolean;
  searchOpen: boolean;
  notificationOpen: boolean;
  quickSettingsOpen: boolean;
  scenarioTools?: { open: boolean; onToggle: () => void };
  onToggleStart: () => void;
  onToggleSearch: () => void;
  onToggleNotification: () => void;
  onToggleQuickSettings: () => void;
  onTaskbarClick: (id: WindowId) => void;
  onRestoreWindow: (id: WindowId) => void;
  onTaskView: () => void;
  onShowDesktop: () => void;
  onSkinChange: (s: Skin) => void;
}

const PINNED: WindowId[] = ['browser', 'mail', 'chat', 'explorer', 'terminal'];

function TrayOverflow({ settings, notifications, run }: { settings: () => void; notifications: () => void; run?: () => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    first.current?.focus();
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    window.addEventListener('pointerdown', outside);
    return () => window.removeEventListener('pointerdown', outside);
  }, [open]);

  return <div ref={root} className={styles.container} onKeyDown={event => {
    if (open && event.key === 'Escape') { event.stopPropagation(); setOpen(false); toggle.current?.focus(); }
  }}>
    <button ref={toggle} type="button" className={styles.toggle} aria-label="Pintasan sistem" title="Pintasan sistem" aria-expanded={open} onClick={() => setOpen(old => !old)}>
      <ControlIcon name="chevron" />
    </button>
    {open && <div className={styles.flyout} data-native-occlusion role="group" aria-label="Pintasan sistem">
      <button ref={first} type="button" onClick={() => { setOpen(false); toggle.current?.focus(); settings(); }}><ControlIcon name="filter" /> Pengaturan cepat</button>
      <button type="button" onClick={() => { setOpen(false); toggle.current?.focus(); notifications(); }}><ControlIcon name="bell" /> Notifikasi</button>
      {run && <button type="button" onClick={() => { setOpen(false); run(); }}><ControlIcon name="play" /> Run</button>}
    </div>}
  </div>;
}

function TrayClock({ skin }: { skin: Skin }) {
  const now = useMinuteClock();

  if (!now) {
    return <div style={{ width: 58, height: 28 }} />;
  }

  const time = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false });
  const date = now.toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric' });

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: skin === 'win11' ? 'flex-end' : 'center',
      justifyContent: 'center',
      lineHeight: 1.25,
      color: '#FFFFFF',
    }}>
      <span style={{ fontSize: 12, fontWeight: 400 }}>{time}</span>
      <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.85)' }}>{date}</span>
    </div>
  );
}

export default function Taskbar({
  skin,
  enabledApps,
  networkMode,
  windows,
  activeWindowId,
  startMenuOpen,
  searchOpen,
  notificationOpen,
  quickSettingsOpen,
  scenarioTools,
  onToggleStart,
  onToggleSearch,
  onToggleNotification,
  onToggleQuickSettings,
  onTaskbarClick,
  onRestoreWindow,
  onTaskView,
  onShowDesktop,
  onSkinChange,
}: Props) {
  const isWin11 = skin === 'win11';
  const H = isWin11 ? 48 : 40;
  const extraOpen = Object.values(windows).filter(w => w.isOpen && !PINNED.includes(w.id));
  const [previewTarget, setPreviewTarget] = useState<{ id: WindowId; center: number } | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(previewTimer.current), []);

  function closePreview() {
    clearTimeout(previewTimer.current);
    setPreviewTarget(null);
  }

  function scheduleClose() {
    clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(closePreview, 180);
  }

  function renderAppButton(win: AppWindow) {
    const isActive = activeWindowId === win.id && win.isOpen && !win.isMinimized;
    const icon = <AppIcon id={win.id} skin={skin} size={isWin11 ? 22 : 20} />;
    const buttonProps = {
      onClick: () => onTaskbarClick(win.id),
      title: win.title,
      isOpen: win.isOpen,
    };

    return (
      <span
        key={win.id}
        style={{ display: 'flex', flexShrink: 0 }}
        onClick={closePreview}
        onMouseEnter={event => {
          if (!win.isOpen) {
            closePreview();
            return;
          }
          clearTimeout(previewTimer.current);
          const rect = event.currentTarget.getBoundingClientRect();
          const target = { id: win.id, center: rect.left + rect.width / 2 };
          previewTimer.current = setTimeout(() => setPreviewTarget(target), 300);
        }}
        onMouseLeave={scheduleClose}
      >
        {isWin11
          ? <Win11TaskBtn {...buttonProps} active={isActive}>{icon}</Win11TaskBtn>
          : <Win10AppBtn {...buttonProps} isActive={isActive}>{icon}</Win10AppBtn>}
      </span>
    );
  }

  const preview = previewTarget && windows[previewTarget.id].isOpen && (
    <TaskbarPreview
      key={`${skin}:${previewTarget.id}`}
      win={windows[previewTarget.id]}
      skin={skin}
      center={previewTarget.center}
      onMouseEnter={() => clearTimeout(previewTimer.current)}
      onMouseLeave={scheduleClose}
      onRestore={() => {
        closePreview();
        onRestoreWindow(previewTarget.id);
      }}
    />
  );

  const appButtons = [...PINNED.map(id => windows[id]), ...extraOpen].filter(win => enabledApps.includes(win.id)).map(renderAppButton);
  const openRun = enabledApps.includes('run') ? () => onRestoreWindow('run') : undefined;
  const scenarioButton = scenarioTools && (
    <button
      id="scenario-taskbar-toggle"
      type="button"
      className="win-btn-press"
      aria-expanded={scenarioTools.open}
      aria-controls="scenario-controls"
      onClick={() => { closePreview(); scenarioTools.onToggle(); }}
      style={{
        padding: '5px 8px',
        marginInlineStart: 4,
        flexShrink: 0,
        border: '1px solid rgba(255,255,255,0.16)',
        borderRadius: isWin11 ? 6 : 2,
        background: scenarioTools.open ? 'rgba(96,205,255,0.22)' : 'rgba(255,255,255,0.08)',
        color: '#FFFFFF',
        fontSize: 11.5,
        cursor: 'pointer',
      }}
    >
      Skenario
    </button>
  );

  if (isWin11) {
    return (
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: H,
          background: 'rgba(28, 28, 28, 0.82)',
          backdropFilter: 'blur(30px) saturate(1.5)',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 8px',
          zIndex: 30,
        }}
      >
        {/* Left: Skin Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 160 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            padding: 3,
            borderRadius: 6,
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.08)',
          }}>
            <SkinPill label="Win 11" active={true} onClick={() => onSkinChange('win11')} accent="#0078D4" />
            <SkinPill label="Win 10" active={false} onClick={() => onSkinChange('win10')} accent="#0078D4" />
          </div>
          {scenarioButton}
        </div>

        {/* Center: Start, Search, Pinned Apps */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <Win11TaskBtn onClick={onToggleStart} title="Start" active={startMenuOpen}>
            <WindowsStartLogo skin="win11" size={20} />
          </Win11TaskBtn>

          <Win11TaskBtn onClick={onTaskView} title="Tampilan tugas" active={false} opensDialog>
            <TaskViewIcon />
          </Win11TaskBtn>

          <button
            className="win-btn-press"
            onClick={onToggleSearch}
            title="Search"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              height: 32,
              width: 170,
              padding: '0 12px',
              borderRadius: 999,
              background: searchOpen ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.08)',
              border: searchOpen ? '1px solid rgba(96, 205, 255, 0.5)' : '1px solid rgba(255, 255, 255, 0.08)',
              color: 'rgba(255, 255, 255, 0.8)',
              fontSize: 12,
              cursor: 'pointer',
              marginRight: 2,
            }}
          >
            <SearchSvg size={14} />
            <span>Search</span>
          </button>

          {appButtons}
        </div>

        {/* Right: System Tray */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2, minWidth: 160, height: H }}>
          <TrayOverflow settings={onToggleQuickSettings} notifications={onToggleNotification} run={openRun} />

          <Win11TrayPill
            onClick={onToggleQuickSettings}
            active={quickSettingsOpen}
            title="Quick Settings (Wi-Fi, Volume, Battery)"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'rgba(255,255,255,0.9)' }}>
              <NetworkIndicator mode={networkMode} />
              <VolumeSvg size={14} />
              <BatterySvg size={15} />
            </div>
          </Win11TrayPill>

          <Win11TrayPill
            onClick={onToggleNotification}
            active={notificationOpen}
            title="Notifications & Calendar"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TrayClock skin="win11" />
              <span style={{ color: 'rgba(255,255,255,0.85)', display: 'flex' }}>
                <NotificationSvg skin="win11" size={14} />
              </span>
            </div>
          </Win11TrayPill>

          <button type="button" className={styles.showDesktop} aria-label="Show desktop"
            onClick={onShowDesktop}
            title="Show desktop"
            style={{
              width: 6,
              height: 36,
              borderRadius: 3,
              cursor: 'pointer',
              marginLeft: 2,
              borderLeft: '1px solid rgba(255,255,255,0.12)',
              transition: 'background-color 120ms ease',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.15)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          />
        </div>
        {preview}
      </div>
    );
  }

  // ===== WINDOWS 10 TASKBAR =====
  return (
    <div
      onClick={e => e.stopPropagation()}
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: H,
        background: 'rgba(16, 16, 16, 0.94)',
        borderTop: '1px solid rgba(255,255,255,0.06)',
        display: 'flex',
        alignItems: 'center',
        zIndex: 30,
      }}
    >
      {/* Start Button */}
      <Win10StartBtn onClick={onToggleStart} active={startMenuOpen} />
      {scenarioButton}

      <Win10AppBtn onClick={onTaskView} title="Tampilan tugas" isActive={false} isOpen={false} opensDialog>
        <TaskViewIcon />
      </Win10AppBtn>

      {/* Search Box */}
      <button
        onClick={onToggleSearch}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: 230,
          height: H,
          padding: '0 12px',
          background: searchOpen ? '#F2F2F2' : '#FFFFFF',
          border: 'none',
          borderTop: '1px solid #D9D9D9',
          color: '#333333',
          fontSize: 12,
          cursor: 'text',
          flexShrink: 0,
          textAlign: 'left',
        }}
      >
        <SearchSvg size={14} />
        <span style={{ color: '#555555' }}>Type here to search</span>
      </button>

      {/* Pinned & Open Apps */}
      <div style={{ display: 'flex', alignItems: 'center', flex: 1, height: H, overflow: 'hidden', paddingLeft: 2 }}>
        {appButtons}
      </div>

      {/* Skin Switcher */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '0 8px', height: H }}>
        <SkinPill label="Win 11" active={false} onClick={() => onSkinChange('win11')} accent="#0078D7" />
        <SkinPill label="Win 10" active={true} onClick={() => onSkinChange('win10')} accent="#0078D7" />
      </div>

      {/* System Tray */}
      <div style={{ display: 'flex', alignItems: 'center', height: H, borderLeft: '1px solid rgba(255,255,255,0.08)' }}>
        <TrayOverflow settings={onToggleQuickSettings} notifications={onToggleNotification} run={openRun} />
        <Win10TrayBtn onClick={onToggleQuickSettings} active={quickSettingsOpen} title="Network">
          <NetworkIndicator mode={networkMode} />
        </Win10TrayBtn>
        <Win10TrayBtn onClick={onToggleQuickSettings} active={quickSettingsOpen} title="Speakers">
          <VolumeSvg size={14} />
        </Win10TrayBtn>
        <Win10TrayBtn onClick={onToggleQuickSettings} active={quickSettingsOpen} title="Battery">
          <BatterySvg size={15} />
        </Win10TrayBtn>
        <Win10TrayBtn onClick={onToggleNotification} active={notificationOpen} title="Date and Time" wide>
          <TrayClock skin="win10" />
        </Win10TrayBtn>
        <Win10TrayBtn onClick={onToggleNotification} active={notificationOpen} title="Action Center">
          <NotificationSvg skin="win10" size={15} />
        </Win10TrayBtn>
        <button type="button" className={styles.showDesktop} aria-label="Show desktop"
          onClick={onShowDesktop}
          title="Show desktop"
          style={{
            width: 5,
            height: H,
            borderLeft: '1px solid rgba(255,255,255,0.2)',
            cursor: 'pointer',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.18)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
        />
      </div>
      {preview}
    </div>
  );
}

function NetworkIndicator({ mode }: { mode: NetworkMode }) {
  return (
    <span role="img" aria-label={NETWORK_STATUS[mode]} title={NETWORK_STATUS[mode]} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 14, height: 14, fontSize: 13, lineHeight: 1 }}>
      {mode === 'connected' ? <WifiSvg size={14} /> : mode === 'airplane' ? '✈' : '⊘'}
    </span>
  );
}

function TaskViewIcon() {
  return <span aria-hidden="true" style={{
    width: 14,
    height: 11,
    margin: '3px 3px 0 0',
    border: '1px solid #e5edf8',
    borderRadius: 2,
    background: '#2c313c',
    boxShadow: '3px -3px 0 -1px #2c313c, 3px -3px 0 #e5edf8',
  }} />;
}

function Win11TaskBtn({
  onClick, title, active, isOpen, opensDialog, children,
}: {
  onClick: () => void; title: string; active: boolean; isOpen?: boolean; opensDialog?: boolean; children: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-taskbar-icon"
      onClick={onClick}
      aria-label={title}
      title={isOpen ? undefined : title}
      aria-haspopup={opensDialog ? 'dialog' : undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        width: 40,
        height: 40,
        borderRadius: 6,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: active
          ? 'rgba(255, 255, 255, 0.13)'
          : hover
            ? 'rgba(255, 255, 255, 0.08)'
            : 'transparent',
        border: active ? '1px solid rgba(255,255,255,0.08)' : '1px solid transparent',
        cursor: 'pointer',
      }}
    >
      {children}
      {isOpen && (
        <span style={{
          position: 'absolute',
          bottom: 2,
          width: active ? 16 : 6,
          height: 3,
          borderRadius: 99,
          background: active ? '#60CDFF' : 'rgba(255,255,255,0.55)',
          transition: 'width 180ms cubic-bezier(0.1, 0.9, 0.2, 1), background-color 150ms ease',
        }} />
      )}
    </button>
  );
}

function Win11TrayPill({
  onClick, title, active, children,
}: {
  onClick?: () => void; title: string; active?: boolean; children: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      title={title}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        height: 38,
        padding: '0 8px',
        borderRadius: 6,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: active
          ? 'rgba(255,255,255,0.14)'
          : hover
            ? 'rgba(255,255,255,0.08)'
            : 'transparent',
        border: 'none',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

function Win10StartBtn({ onClick, active }: { onClick: () => void; active: boolean }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-taskbar-icon"
      onClick={onClick}
      title="Start"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: 48,
        height: 40,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: active ? '#252525' : hover ? '#252525' : 'transparent',
        color: hover || active ? '#429CE3' : '#FFFFFF',
        border: 'none',
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      <WindowsStartLogo skin="win10" size={16} />
    </button>
  );
}

function Win10AppBtn({
  onClick, title, isActive, isOpen, opensDialog, children,
}: {
  onClick: () => void; title: string; isActive: boolean; isOpen: boolean; opensDialog?: boolean; children: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-taskbar-icon"
      onClick={onClick}
      aria-label={title}
      title={isOpen ? undefined : title}
      aria-haspopup={opensDialog ? 'dialog' : undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        width: 46,
        height: 40,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: isActive
          ? 'rgba(255,255,255,0.16)'
          : hover
            ? 'rgba(255,255,255,0.1)'
            : isOpen
              ? 'rgba(255,255,255,0.06)'
              : 'transparent',
        border: 'none',
        cursor: 'pointer',
        flexShrink: 0,
      }}
    >
      {children}
      {isOpen && (
        <span style={{
          position: 'absolute',
          bottom: 0,
          left: isActive ? 0 : 6,
          right: isActive ? 0 : 6,
          height: 2,
          background: isActive ? '#4CC2FF' : '#76B9ED',
          transition: 'left 160ms ease, right 160ms ease',
        }} />
      )}
    </button>
  );
}

function Win10TrayBtn({
  onClick, title, active, wide, children,
}: {
  onClick?: () => void; title: string; active?: boolean; wide?: boolean; children: React.ReactNode;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      title={title}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        height: 40,
        padding: wide ? '0 10px' : '0 7px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: active
          ? 'rgba(255,255,255,0.14)'
          : hover
            ? 'rgba(255,255,255,0.1)'
            : 'transparent',
        color: 'rgba(255,255,255,0.9)',
        border: 'none',
        cursor: 'pointer',
      }}
    >
      {children}
    </button>
  );
}

function SkinPill({
  label, active, onClick, accent,
}: {
  label: string; active: boolean; onClick: () => void; accent: string;
}) {
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      style={{
        padding: '3px 8px',
        borderRadius: 4,
        fontSize: 11,
        fontWeight: active ? 600 : 400,
        background: active ? accent : 'transparent',
        color: active ? '#FFFFFF' : 'rgba(255,255,255,0.65)',
        border: 'none',
        cursor: 'pointer',
      }}
    >
      {label}
    </button>
  );
}
