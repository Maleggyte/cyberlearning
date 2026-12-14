'use client';

import React, { useState, type Dispatch, type SetStateAction } from 'react';
import { NETWORK_STATUS, type NetworkMode, type QuickSettings, type Skin } from '../store/windowStore';
import type { ScenarioNotification } from '../types/scenario';
import { useAnimatedMount } from '../hooks/useAnimatedMount';
import { useMinuteClock } from '../hooks/useMinuteClock';
import { BatterySvg, VolumeSvg, WifiSvg } from './WinIcons';

interface Props {
  skin: Skin;
  settings: QuickSettings;
  setSettings: Dispatch<SetStateAction<QuickSettings>>;
  networkMode: NetworkMode;
  notificationOpen: boolean;
  quickSettingsOpen: boolean;
  notifications: ScenarioNotification[];
  onClearNotifications: () => void;
}

const SETTING_TILES = [
  { key: 'wifiEnabled', label: 'Wi-Fi', win10Label: 'Network', icon: <WifiSvg size={15} /> },
  { key: 'bluetooth', label: 'Bluetooth', icon: 'ᛒ' },
  { key: 'airplaneMode', label: 'Airplane', icon: '✈' },
  { key: 'energySaver', label: 'Energy saver', win10Label: 'Battery', icon: <BatterySvg size={15} /> },
  { key: 'nightLight', label: 'Night light', icon: '◐' },
  { key: 'focus', label: 'Focus', icon: '☾' },
] as const;

export default function NotificationPanel({
  skin,
  settings,
  setSettings,
  networkMode,
  notificationOpen,
  quickSettingsOpen,
  notifications,
  onClearNotifications,
}: Props) {
  const isOpen = notificationOpen || quickSettingsOpen;
  const { rendered, isClosing } = useAnimatedMount(isOpen, 170);
  const [lastMode, setLastMode] = useState<'qs' | 'notif'>('notif');
  const now = useMinuteClock(notificationOpen && skin === 'win11');
  const isWin11 = skin === 'win11';
  const mode = quickSettingsOpen ? 'qs' : notificationOpen ? 'notif' : lastMode;
  if (mode !== lastMode) setLastMode(mode);

  if (!rendered) return null;

  const isTileActive = (key: typeof SETTING_TILES[number]['key']) => (
    key === 'wifiEnabled' ? networkMode === 'connected' : settings[key]
  );
  const toggleItem = (key: typeof SETTING_TILES[number]['key']) => {
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  };
  const changeBrightness = (brightness: number) => {
    setSettings(prev => ({ ...prev, brightness }));
  };

  const dateLabel = now
    ? now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  if (isWin11 && mode === 'qs') {
    return (
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'fixed',
          right: 12,
          bottom: 58,
          width: 'min(356px, calc(100vw - 24px))',
          maxHeight: 'calc(100dvh - 70px)',
          borderRadius: 12,
          background: 'rgba(36, 36, 36, 0.92)',
          backdropFilter: 'blur(40px) saturate(1.4)',
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
          zIndex: 50,
          overflowY: 'auto',
          animation: isClosing
            ? 'win11FlyoutUpOut 160ms cubic-bezier(0.4, 0, 1, 1) forwards'
            : 'win11FlyoutUpIn 200ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards',
        }}
      >
        <div style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {SETTING_TILES.map(item => {
            const active = isTileActive(item.key);
            return (
              <button
                key={item.key}
                className="win-btn-press"
                type="button"
                aria-pressed={active}
                disabled={item.key === 'wifiEnabled' && settings.airplaneMode}
                onClick={() => toggleItem(item.key)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  height: 62,
                  padding: '10px 12px',
                  borderRadius: 6,
                  background: active ? '#60CDFF' : 'rgba(255,255,255,0.07)',
                  color: active ? '#111111' : '#FFFFFF',
                  border: '1px solid rgba(255,255,255,0.06)',
                  cursor: 'pointer',
                  fontSize: 11,
                  fontWeight: 500,
                }}
              >
                <span aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div style={{ padding: '8px 18px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <BrightnessControl value={settings.brightness} onChange={changeBrightness} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: '#FFF' }}>
            <span style={{ width: 18, display: 'flex', justifyContent: 'center' }}><VolumeSvg size={15} /></span>
            <input
              type="range"
              min={0}
              max={100}
              aria-label="Volume"
              value={settings.volume}
              onChange={e => {
                const volume = Number(e.target.value);
                setSettings(prev => ({ ...prev, volume }));
              }}
              style={{ flex: 1, accentColor: '#60CDFF', cursor: 'pointer' }}
            />
          </div>
        </div>

        <div style={{
          padding: '10px 16px',
          background: 'rgba(0,0,0,0.22)',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: 'rgba(255,255,255,0.75)',
          fontSize: 11,
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <BatterySvg size={15} />
            <span>92%</span>
          </div>
          <span role="status">{NETWORK_STATUS[networkMode]}</span>
        </div>
      </div>
    );
  }

  if (isWin11) {
    return (
      <div
        onClick={e => e.stopPropagation()}
        style={{
          position: 'fixed',
          right: 12,
          bottom: 58,
          width: 360,
          maxHeight: 'calc(100vh - 80px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          zIndex: 50,
          animation: isClosing
            ? 'win11FlyoutUpOut 160ms cubic-bezier(0.4, 0, 1, 1) forwards'
            : 'win11FlyoutUpIn 200ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards',
        }}
      >
        <div style={{
          borderRadius: 12,
          background: 'rgba(36, 36, 36, 0.92)',
          backdropFilter: 'blur(40px) saturate(1.4)',
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          maxHeight: 340,
          overflowY: 'auto',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 600 }}>Notifications</span>
            <button
              className="win-btn-press"
              onClick={onClearNotifications}
              style={{
                padding: '3px 8px',
                borderRadius: 4,
                background: 'rgba(255,255,255,0.08)',
                color: 'rgba(255,255,255,0.8)',
                fontSize: 11,
                border: 'none',
                cursor: 'pointer',
              }}
            >Clear all</button>
          </div>

          {notifications.length === 0 ? (
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 12, padding: '24px 0', textAlign: 'center' }}>
              No new notifications
            </div>
          ) : (
            notifications.map(n => (
              <div key={n.id} style={{
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.06)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ color: 'rgba(255,255,255,0.65)', fontSize: 11 }}>{n.app}</span>
                  <span style={{ color: 'rgba(255,255,255,0.45)', fontSize: 11 }}>{n.time}</span>
                </div>
                <div style={{ color: '#FFFFFF', fontSize: 12, fontWeight: 600 }}>{n.title}</div>
                <div style={{ color: 'rgba(255,255,255,0.72)', fontSize: 12, marginTop: 2 }}>{n.body}</div>
              </div>
            ))
          )}
        </div>

        <div style={{
          borderRadius: 12,
          background: 'rgba(36, 36, 36, 0.92)',
          backdropFilter: 'blur(40px) saturate(1.4)',
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 20px 50px rgba(0,0,0,0.55)',
          padding: '14px 16px',
          color: '#FFFFFF',
          fontSize: 13,
          fontWeight: 500,
        }}>
          {dateLabel}
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={e => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: 0,
        right: 0,
        bottom: 40,
        width: 'min(360px, 100vw)',
        background: 'rgba(28, 28, 28, 0.96)',
        backdropFilter: 'blur(24px)',
        borderLeft: '1px solid rgba(255,255,255,0.1)',
        boxShadow: '-8px 0 32px rgba(0,0,0,0.5)',
        zIndex: 50,
        display: 'flex',
        flexDirection: 'column',
        animation: isClosing
          ? 'win10ActionOut 165ms cubic-bezier(0.4, 0, 1, 1) forwards'
          : 'win10ActionIn 210ms cubic-bezier(0.1, 0.9, 0.2, 1) forwards',
      }}
    >
      <div style={{
        padding: '14px 16px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid rgba(255,255,255,0.08)',
      }}>
        <span style={{ color: '#FFFFFF', fontSize: 13, fontWeight: 500 }}>Action Center</span>
        <button
          className="win-btn-press"
          onClick={onClearNotifications}
          style={{ color: '#60CDFF', fontSize: 12, background: 'transparent', border: 'none', cursor: 'pointer' }}
        >Clear all</button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {notifications.length === 0 ? (
          <div style={{ color: 'rgba(255,255,255,0.45)', fontSize: 12, textAlign: 'center', marginTop: 40 }}>
            No new notifications
          </div>
        ) : (
          notifications.map(n => (
            <div key={n.id} style={{
              padding: '10px 12px',
              background: 'rgba(255,255,255,0.06)',
              borderLeft: '3px solid #0078D7',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11 }}>{n.app}</span>
                <span style={{ color: 'rgba(255,255,255,0.45)', fontSize: 11 }}>{n.time}</span>
              </div>
              <div style={{ color: '#FFFFFF', fontSize: 12, fontWeight: 600 }}>{n.title}</div>
              <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 }}>{n.body}</div>
            </div>
          ))
        )}
      </div>

      <div style={{
        padding: 12,
        borderTop: '1px solid rgba(255,255,255,0.1)',
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 4,
      }}>
        {SETTING_TILES.map(item => {
          const active = isTileActive(item.key);
          return (
            <button
              key={item.key}
              className="win-btn-press"
              type="button"
              aria-pressed={active}
              disabled={item.key === 'wifiEnabled' && settings.airplaneMode}
              onClick={() => toggleItem(item.key)}
              style={{
                height: 54,
                padding: '6px 4px',
                background: active ? '#0078D7' : '#2D2D2D',
                color: '#FFFFFF',
                border: '1px solid rgba(255,255,255,0.08)',
                fontSize: 11,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'flex-start',
              }}
            >
              {'win10Label' in item ? item.win10Label : item.label}
            </button>
          );
        })}
      </div>
      <div style={{ padding: '2px 12px 12px' }}>
        <BrightnessControl value={settings.brightness} onChange={changeBrightness} />
        <p role="status" style={{ marginTop: 8, color: '#D4D4D4', fontSize: 11 }}>{NETWORK_STATUS[networkMode]}</p>
      </div>
    </div>
  );
}

function BrightnessControl({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#FFF', fontSize: 11 }}>
      <span aria-hidden="true" style={{ fontSize: 15 }}>☀</span>
      <input
        type="range"
        min={10}
        max={100}
        value={value}
        aria-valuetext={`${value}%`}
        onChange={event => onChange(Number(event.target.value))}
        style={{ flex: 1, minWidth: 0, accentColor: '#60CDFF', cursor: 'pointer' }}
      />
    </label>
  );
}
