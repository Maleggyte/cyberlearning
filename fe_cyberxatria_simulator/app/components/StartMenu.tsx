'use client';

import React, { useState, useCallback } from 'react';
import { Skin, WindowId } from '../store/windowStore';
import { useAnimatedMount } from '../hooks/useAnimatedMount';
import { AppIcon, PowerSvg, SearchSvg } from './WinIcons';

interface StartApp {
  id: WindowId;
  name: string;
  subtitle: string;
  tileColor: string;
}

const APPS: StartApp[] = [
  { id: 'browser', name: 'Microsoft Edge', subtitle: 'Web Browser', tileColor: '#0078D7' },
  { id: 'mail', name: 'Mail', subtitle: 'Email & Calendar', tileColor: '#0063B1' },
  { id: 'chat', name: 'Microsoft Teams', subtitle: 'Chat & Meetings', tileColor: '#5059C9' },
  { id: 'explorer', name: 'File Explorer', subtitle: 'Files & Folders', tileColor: '#CA8A04' },
  { id: 'terminal', name: 'Terminal', subtitle: 'PowerShell & CMD', tileColor: '#2B2B2B' },
  { id: 'run', name: 'Run', subtitle: 'Execute Command', tileColor: '#107C10' },
];

interface Props {
  skin: Skin;
  enabledApps: readonly WindowId[];
  open: boolean;
  onClose: () => void;
  onOpenApp: (id: WindowId) => void;
  onReset: () => void;
}

export default function StartMenu({ skin, enabledApps, open, onClose, onOpenApp, onReset }: Props) {
  const { rendered, isClosing } = useAnimatedMount(open, 170);
  const [search, setSearch] = useState('');
  const [showAllApps, setShowAllApps] = useState(false);
  const [previousOpen, setPreviousOpen] = useState(open);
  const isWin11 = skin === 'win11';

  if (open !== previousOpen) {
    setPreviousOpen(open);
    if (!open) {
      setSearch('');
      setShowAllApps(false);
    }
  }

  const handleOpen = useCallback((id: WindowId) => {
    onOpenApp(id);
    onClose();
  }, [onOpenApp, onClose]);

  if (!rendered) return null;

  const apps = APPS.filter(app => enabledApps.includes(app.id));
  const filtered = apps.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase()) ||
    a.subtitle.toLowerCase().includes(search.toLowerCase())
  );

  if (isWin11) {
    return (
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'fixed',
          bottom: 58,
          left: '50%',
          width: 'min(620px, calc(100vw - 24px))',
          height: 'min(620px, calc(100vh - 78px))',
          borderRadius: 12,
          background: 'rgba(36, 36, 36, 0.90)',
          backdropFilter: 'blur(40px) saturate(1.4)',
          border: '1px solid rgba(255, 255, 255, 0.12)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
          zIndex: 50,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: isClosing
            ? 'win11StartOut 165ms cubic-bezier(0.4, 0, 1, 1) forwards'
            : 'win11StartIn 220ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards',
        }}
      >
        {/* Search Bar */}
        <div style={{ padding: '24px 32px 16px' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 14px',
            borderRadius: 999,
            background: '#1C1C1C',
            border: '1px solid rgba(255,255,255,0.1)',
            borderBottom: '2px solid #60CDFF',
          }}>
            <span style={{ color: 'rgba(255,255,255,0.7)', display: 'flex' }}>
              <SearchSvg size={14} />
            </span>
            <input
              autoFocus
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search for apps, settings, and documents"
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#FFFFFF',
                fontSize: 13,
              }}
            />
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 32px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 600 }}>
              {search ? 'Search results' : showAllApps ? 'All apps' : 'Pinned'}
            </span>
            {!search && (
              <button
                className="win-btn-press"
                onClick={() => setShowAllApps(v => !v)}
                style={{
                  padding: '4px 10px',
                  borderRadius: 4,
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: '#FFFFFF',
                  fontSize: 11,
                  cursor: 'pointer',
                }}
              >
                {showAllApps ? '‹ Back' : 'All apps ›'}
              </button>
            )}
          </div>

          {showAllApps || search ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {filtered.length === 0 ? (
                <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>
                  No apps found for &ldquo;{search}&rdquo;
                </div>
              ) : (
                filtered.map(app => (
                  <Win11ListRow key={app.id} app={app} onClick={() => handleOpen(app.id)} />
                ))
              )}
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
                {apps.map(app => (
                  <Win11PinnedTile key={app.id} app={app} onClick={() => handleOpen(app.id)} />
                ))}
              </div>

              {/* Recommended */}
              <div style={{ marginTop: 28 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 600 }}>Recommended</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
                  {enabledApps.includes('explorer') && <Win11RecItem
                    id="explorer"
                    title="Laporan_Q4.docx"
                    subtitle="Recently opened"
                    onClick={() => handleOpen('explorer')}
                  />}
                  {enabledApps.includes('mail') && <Win11RecItem
                    id="mail"
                    title="Inbox — Microsoft"
                    subtitle="10m ago"
                    onClick={() => handleOpen('mail')}
                  />}
                  {enabledApps.includes('chat') && <Win11RecItem
                    id="chat"
                    title="Budi Santoso"
                    subtitle="Teams message"
                    onClick={() => handleOpen('chat')}
                  />}
                  {enabledApps.includes('terminal') && <Win11RecItem
                    id="terminal"
                    title="PowerShell Session"
                    subtitle="Frequently used"
                    onClick={() => handleOpen('terminal')}
                  />}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div style={{
          height: 54,
          padding: '0 32px',
          background: 'rgba(0, 0, 0, 0.24)',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 30,
              height: 30,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #60CDFF, #0078D4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 600,
            }}>A</div>
            <span style={{ color: '#FFFFFF', fontSize: 12 }}>Admin</span>
          </div>
          <button
            className="win-btn-press"
            onClick={() => { onReset(); onClose(); }}
            title="Reset Scenario"
            style={{
              width: 34,
              height: 34,
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'rgba(255,255,255,0.85)',
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.1)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <PowerSvg size={15} />
          </button>
        </div>
      </div>
    );
  }

  // ===== WINDOWS 10 START MENU =====
  return (
    <div
      onClick={e => e.stopPropagation()}
      style={{
        position: 'fixed',
        bottom: 40,
        left: 0,
        width: 'min(580px, calc(100vw - 12px))',
        height: 'min(520px, calc(100vh - 52px))',
        background: 'rgba(26, 26, 26, 0.96)',
        backdropFilter: 'blur(24px)',
        borderTop: '1px solid rgba(255,255,255,0.12)',
        borderRight: '1px solid rgba(255,255,255,0.12)',
        boxShadow: '0 12px 40px rgba(0,0,0,0.6)',
        zIndex: 50,
        display: 'flex',
        overflow: 'hidden',
        animation: isClosing
          ? 'win10StartOut 140ms cubic-bezier(0.4, 0, 1, 1) forwards'
          : 'win10StartIn 170ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards',
      }}
    >
      {/* Left Rail */}
      <div style={{
        width: 48,
        background: '#141414',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '8px 0',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <div title="Start" style={{ width: 48, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFF', fontSize: 16 }}>☰</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <div
            title="Admin"
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: '#0078D7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFF',
              fontSize: 12,
              fontWeight: 600,
              marginBottom: 4,
            }}
          >A</div>
          {enabledApps.includes('explorer') && <button
            className="win-btn-press"
            onClick={() => handleOpen('explorer')}
            title="Documents"
            style={{ width: 48, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', cursor: 'pointer' }}
          >
            <AppIcon id="explorer" skin="win10" size={18} />
          </button>}
          <button
            className="win-btn-press"
            onClick={() => { onReset(); onClose(); }}
            title="Reset Scenario (Power)"
            style={{ width: 48, height: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: 'none', color: '#FFF', cursor: 'pointer' }}
          >
            <PowerSvg size={16} />
          </button>
        </div>
      </div>

      {/* Middle App List */}
      <div style={{
        width: 210,
        borderRight: '1px solid rgba(255,255,255,0.08)',
        display: 'flex',
        flexDirection: 'column',
        padding: '10px 8px',
        overflowY: 'auto',
        flexShrink: 0,
      }}>
        <div style={{ padding: '4px 8px 8px', color: 'rgba(255,255,255,0.55)', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5 }}>
          Most used
        </div>
        {apps.map(app => (
          <Win10AppRow key={app.id} app={app} onClick={() => handleOpen(app.id)} />
        ))}
      </div>

      {/* Right Live Tiles */}
      <div style={{ flex: 1, padding: '12px 16px', overflowY: 'auto' }}>
        <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: 500, marginBottom: 10 }}>
          Productivity
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
          {apps.map(app => (
            <Win10Tile key={app.id} app={app} onClick={() => handleOpen(app.id)} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Win11PinnedTile({ app, onClick }: { app: StartApp; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        padding: '10px 4px',
        borderRadius: 6,
        background: hover ? 'rgba(255,255,255,0.08)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
      }}
    >
      <AppIcon id={app.id} skin="win11" size={30} />
      <span style={{ color: 'rgba(255,255,255,0.9)', fontSize: 11, textAlign: 'center', lineHeight: 1.2 }}>
        {app.name}
      </span>
    </button>
  );
}

function Win11ListRow({ app, onClick }: { app: StartApp; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '8px 12px',
        borderRadius: 6,
        background: hover ? 'rgba(255,255,255,0.08)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <AppIcon id={app.id} skin="win11" size={24} />
      <div>
        <div style={{ color: '#FFFFFF', fontSize: 13 }}>{app.name}</div>
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>{app.subtitle}</div>
      </div>
    </button>
  );
}

function Win11RecItem({ id, title, subtitle, onClick }: { id: WindowId; title: string; subtitle: string; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 10px',
        borderRadius: 6,
        background: hover ? 'rgba(255,255,255,0.08)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <AppIcon id={id} skin="win11" size={24} />
      <div style={{ overflow: 'hidden' }}>
        <div style={{ color: '#FFFFFF', fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
        <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>{subtitle}</div>
      </div>
    </button>
  );
}

function Win10AppRow({ app, onClick }: { app: StartApp; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '7px 8px',
        background: hover ? 'rgba(255,255,255,0.12)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <AppIcon id={app.id} skin="win10" size={22} />
      <span style={{ color: '#FFFFFF', fontSize: 12 }}>{app.name}</span>
    </button>
  );
}

function Win10Tile({ app, onClick }: { app: StartApp; onClick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      className="win-btn-press"
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        height: 86,
        background: app.tileColor,
        border: hover ? '2px solid rgba(255,255,255,0.55)' : '2px solid transparent',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        cursor: 'pointer',
        padding: 8,
      }}
    >
      <AppIcon id={app.id} skin="win10" size={30} />
      <span style={{
        position: 'absolute',
        bottom: 6,
        left: 8,
        color: '#FFFFFF',
        fontSize: 11,
        fontWeight: 400,
      }}>
        {app.name}
      </span>
    </button>
  );
}
