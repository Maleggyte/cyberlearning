'use client';

import React, { useState } from 'react';
import { Skin, WindowId } from '../store/windowStore';
import { useAnimatedMount } from '../hooks/useAnimatedMount';
import { AppIcon, SearchSvg } from './WinIcons';

interface SearchEntry {
  id: WindowId;
  name: string;
  category: 'App' | 'Document' | 'Command';
  subtitle: string;
}

const SEARCH_ITEMS: SearchEntry[] = [
  { id: 'browser', name: 'Microsoft Edge', category: 'App', subtitle: 'Web Browser' },
  { id: 'explorer', name: 'File Explorer', category: 'App', subtitle: 'System App' },
  { id: 'mail', name: 'Mail', category: 'App', subtitle: 'Email & Calendar' },
  { id: 'chat', name: 'Microsoft Teams', category: 'App', subtitle: 'Chat & Meetings' },
  { id: 'terminal', name: 'Windows Terminal', category: 'App', subtitle: 'PowerShell & Command Prompt' },
  { id: 'run', name: 'Run', category: 'App', subtitle: 'System Command Dialog' },
  { id: 'explorer', name: 'Laporan_Q4.docx', category: 'Document', subtitle: 'Documents\\Laporan_Q4.docx' },
  { id: 'explorer', name: 'Presentasi.pptx', category: 'Document', subtitle: 'Documents\\Presentasi.pptx' },
  { id: 'terminal', name: 'ipconfig /all', category: 'Command', subtitle: 'Run network diagnostics in Terminal' },
];

interface Props {
  skin: Skin;
  enabledApps: readonly WindowId[];
  open: boolean;
  onClose: () => void;
  onOpenApp: (id: WindowId) => void;
}

export default function SearchPanel({ skin, enabledApps, open, onClose, onOpenApp }: Props) {
  const { rendered, isClosing } = useAnimatedMount(open, 160);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [previousOpen, setPreviousOpen] = useState(open);
  const isWin11 = skin === 'win11';

  if (open !== previousOpen) {
    setPreviousOpen(open);
    if (open) {
      setQuery('');
      setActiveIdx(0);
    }
  }

  if (!rendered) return null;

  const trimmed = query.trim().toLowerCase();
  const entries = SEARCH_ITEMS.filter(item => enabledApps.includes(item.id));
  const topApps = entries.filter(item => item.category === 'App');
  const results = trimmed
    ? entries.filter(
        item =>
          item.name.toLowerCase().includes(trimmed) ||
          item.subtitle.toLowerCase().includes(trimmed) ||
          item.category.toLowerCase().includes(trimmed)
      )
    : topApps;

  const launch = (id: WindowId) => {
    onOpenApp(id);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx(i => (results.length ? (i + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx(i => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (e.key === 'Enter' && results[activeIdx]) {
      e.preventDefault();
      launch(results[activeIdx].id);
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (isWin11) {
    return (
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'fixed',
          bottom: 58,
          left: '50%',
          width: 'min(640px, calc(100vw - 24px))',
          height: 'min(540px, calc(100vh - 80px))',
          borderRadius: 12,
          background: 'rgba(34, 34, 34, 0.92)',
          backdropFilter: 'blur(40px) saturate(1.4)',
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.58)',
          zIndex: 55,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: isClosing
            ? 'win11StartOut 160ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards'
            : 'win11StartIn 210ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards',
        }}
      >
        {/* Top Search Input */}
        <div style={{ padding: '20px 24px 14px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '9px 16px',
            borderRadius: 999,
            background: '#1C1C1C',
            border: '1px solid rgba(255,255,255,0.1)',
            borderBottom: '2px solid #60CDFF',
          }}>
            <span style={{ color: '#60CDFF', display: 'flex' }}><SearchSvg size={15} /></span>
            <input
              autoFocus
              value={query}
              onChange={e => { setQuery(e.target.value); setActiveIdx(0); }}
              onKeyDown={handleKeyDown}
              placeholder="Type here to search"
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#FFFFFF',
                fontSize: 13.5,
              }}
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14, background: 'transparent', border: 'none', cursor: 'pointer' }}
              >×</button>
            )}
          </div>
        </div>

        {/* Body */}
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Left: Best match / Recent */}
          <div style={{ flex: 1.2, padding: '14px 16px', overflowY: 'auto', borderRight: '1px solid rgba(255,255,255,0.06)' }}>
            <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: 600, marginBottom: 8, paddingLeft: 6 }}>
              {trimmed ? 'Best match & Results' : 'Recent'}
            </div>
            {results.length === 0 ? (
              <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12.5, padding: '24px 8px' }}>
                No results found for &ldquo;{query}&rdquo;
              </div>
            ) : (
              results.map((item, idx) => {
                const selected = idx === activeIdx;
                return (
                  <button
                    key={`${item.name}-${idx}`}
                    className="win-btn-press"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => launch(item.id)}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '9px 10px',
                      borderRadius: 6,
                      background: selected ? 'rgba(255,255,255,0.1)' : 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      textAlign: 'left',
                      marginBottom: 2,
                    }}
                  >
                    <AppIcon id={item.id} skin="win11" size={24} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: 500 }}>{item.name}</div>
                      <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11 }}>{item.category} · {item.subtitle}</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Top Apps Cards */}
          <div style={{ flex: 1, padding: '14px 16px', overflowY: 'auto' }}>
            <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12, fontWeight: 600, marginBottom: 10 }}>
              Top apps
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {topApps.map(app => (
                <button
                  key={app.id}
                  className="win-btn-press"
                  onClick={() => launch(app.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    padding: '14px 8px',
                    borderRadius: 8,
                    background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    cursor: 'pointer',
                  }}
                >
                  <AppIcon id={app.id} skin="win11" size={28} />
                  <span style={{ color: '#FFFFFF', fontSize: 11.5 }}>{app.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ===== WINDOWS 10 SEARCH FLYOUT =====
  return (
    <div
      onClick={e => e.stopPropagation()}
      style={{
        position: 'fixed',
        bottom: 40,
        left: 48,
        width: 'min(520px, calc(100vw - 56px))',
        height: 'min(480px, calc(100vh - 52px))',
        background: 'rgba(28, 28, 28, 0.96)',
        backdropFilter: 'blur(24px)',
        borderTop: '1px solid rgba(255,255,255,0.12)',
        borderRight: '1px solid rgba(255,255,255,0.12)',
        boxShadow: '0 12px 40px rgba(0,0,0,0.6)',
        zIndex: 55,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        animation: isClosing
          ? 'win10StartOut 140ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards'
          : 'win10StartIn 170ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards',
      }}
    >
      <div style={{ padding: '14px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ color: '#429CE3', display: 'flex' }}><SearchSvg size={15} /></span>
        <input
          autoFocus
          value={query}
          onChange={e => { setQuery(e.target.value); setActiveIdx(0); }}
          onKeyDown={handleKeyDown}
          placeholder="Type here to search..."
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: '#FFFFFF',
            fontSize: 13.5,
          }}
        />
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
        <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, padding: '4px 8px 8px' }}>
          {trimmed ? 'Best match' : 'Top apps'}
        </div>
        {results.map((item, idx) => {
          const selected = idx === activeIdx;
          return (
            <button
              key={`${item.name}-${idx}`}
              className="win-btn-press"
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => launch(item.id)}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '9px 10px',
                background: selected ? 'rgba(0, 120, 215, 0.35)' : 'transparent',
                border: 'none',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <AppIcon id={item.id} skin="win10" size={24} />
              <div>
                <div style={{ color: '#FFFFFF', fontSize: 13 }}>{item.name}</div>
                <div style={{ color: 'rgba(255,255,255,0.55)', fontSize: 11 }}>{item.category}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
