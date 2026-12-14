'use client';

import React, { useRef, useEffect, useState } from 'react';
import { AppWindow as AppWindowType, Skin, WindowId } from '../store/windowStore';
import { AppIcon } from './WinIcons';

interface Props {
  win: AppWindowType;
  skin: Skin;
  isActive: boolean;
  taskbarHeight: number;
  preserveContent?: boolean;
  onFocus: (id: WindowId) => void;
  onMinimize: (id: WindowId) => void;
  onMaximize: (id: WindowId) => void;
  onClose: (id: WindowId) => void;
  onMove: (id: WindowId, x: number, y: number) => void;
  onResize: (id: WindowId, bounds: Pick<AppWindowType, 'x' | 'y' | 'width' | 'height'>) => void;
  children: React.ReactNode;
}

const RESIZE_EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
type ResizeEdge = typeof RESIZE_EDGES[number];

interface WindowGesture {
  edge?: ResizeEdge;
  pointerId: number;
  pointerX: number;
  pointerY: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export default function AppWindow({
  win, skin, isActive, taskbarHeight, preserveContent, onFocus, onMinimize, onMaximize, onClose, onMove, onResize, children,
}: Props) {
  const gesture = useRef<WindowGesture | null>(null);
  const pendingUpdate = useRef<(() => void) | null>(null);
  const frameRequest = useRef<number | null>(null);
  const [interaction, setInteraction] = useState<'move' | 'resize' | null>(null);

  const visible = win.isOpen && !win.isMinimized;
  const [mounted, setMounted] = useState(visible);
  const [hasOpened, setHasOpened] = useState(win.isOpen);

  if (visible && !mounted) setMounted(true);
  if (win.isOpen && !hasOpened) setHasOpened(true);
  if (!visible && interaction) setInteraction(null);

  useEffect(() => {
    if (visible || !mounted) return;
    const timer = setTimeout(() => setMounted(false), 160);
    return () => clearTimeout(timer);
  }, [visible, mounted]);

  const isWin11 = skin === 'win11';

  useEffect(() => () => {
    if (frameRequest.current !== null) cancelAnimationFrame(frameRequest.current);
    frameRequest.current = null;
    pendingUpdate.current = null;
    gesture.current = null;
  }, [visible]);

  function startGesture(event: React.PointerEvent<HTMLDivElement>, edge?: ResizeEdge) {
    const frame = event.currentTarget.parentElement;
    if (event.button !== 0 || !event.isPrimary || gesture.current || !frame ||
      win.isMaximized || (event.target as Element).closest('button')) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      edge,
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      left: frame.offsetLeft,
      top: frame.offsetTop,
      right: frame.offsetLeft + frame.offsetWidth,
      bottom: frame.offsetTop + frame.offsetHeight,
    };
    onFocus(win.id);
    setInteraction(edge ? 'resize' : 'move');
  }

  function commitUpdate() {
    const update = pendingUpdate.current;
    pendingUpdate.current = null;
    frameRequest.current = null;
    update?.();
  }

  function updateGesture(event: React.PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.pointerId !== event.pointerId || !visible || win.isMaximized) return;
    const dx = event.clientX - start.pointerX;
    const dy = event.clientY - start.pointerY;
    pendingUpdate.current = () => applyGesture(start, dx, dy);
    if (frameRequest.current === null) frameRequest.current = requestAnimationFrame(commitUpdate);
  }

  function applyGesture(start: WindowGesture, dx: number, dy: number) {
    const desktopWidth = window.innerWidth;
    const desktopHeight = Math.max(1, window.innerHeight - taskbarHeight);
    if (!start.edge) {
      const x = clamp(start.left + dx, -win.width + 160, Math.max(0, desktopWidth - 160));
      const y = clamp(start.top + dy, 0, Math.max(0, desktopHeight - 36));
      onMove(win.id, x, y);
      return;
    }
    const minWidth = Math.min(320, start.right - start.left);
    const minHeight = Math.min(220, start.bottom - start.top);
    let { left, top, right, bottom } = start;

    if (start.edge.includes('e')) {
      const rightLimit = Math.min(desktopWidth, left + desktopWidth);
      right = clamp(right + dx, left + minWidth, Math.max(right, rightLimit));
    }
    if (start.edge.includes('w')) {
      const leftLimit = Math.max(0, right - desktopWidth);
      left = clamp(left + dx, Math.min(left, leftLimit), right - minWidth);
    }
    if (start.edge.includes('s')) {
      const bottomLimit = Math.min(desktopHeight, top + desktopHeight);
      bottom = clamp(bottom + dy, top + minHeight, Math.max(bottom, bottomLimit));
    }
    if (start.edge.includes('n')) {
      const topLimit = Math.max(0, bottom - desktopHeight);
      top = clamp(top + dy, Math.min(top, topLimit), bottom - minHeight);
    }

    onResize(win.id, { x: left, y: top, width: right - left, height: bottom - top });
  }

  function stopGesture(event: React.PointerEvent<HTMLDivElement>) {
    if (gesture.current?.pointerId !== event.pointerId) return;
    if (frameRequest.current !== null) cancelAnimationFrame(frameRequest.current);
    commitUpdate();
    gesture.current = null;
    setInteraction(null);
  }

  if (!mounted && !win.isOpen && !(preserveContent && hasOpened)) return null;

  const isTerminal = win.id === 'terminal';
  const titleBarH = isTerminal ? 38 : isWin11 ? 32 : 30;
  const radius = isWin11 ? 8 : 0;
  const isRun = win.id === 'run';
  const exitMode = visible ? 'none' : win.isMinimized ? 'minimize' : 'close';

  const borderColor = isWin11
    ? (isActive ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)')
    : (isActive ? '#0078D7' : '#555555');

  const animation =
    exitMode === 'minimize'
      ? 'winMinimize 160ms cubic-bezier(0.4, 0, 1, 1) forwards'
      : exitMode === 'close'
        ? 'winClose11 150ms cubic-bezier(0.4, 0, 1, 1) forwards'
        : isWin11
          ? 'winOpen11 210ms cubic-bezier(0.1, 0.9, 0.2, 1)'
          : 'winOpen10 150ms cubic-bezier(0.1, 0.9, 0.2, 1)';

  const layoutTransition = interaction
    ? 'none'
    : 'top 200ms cubic-bezier(0.1, 0.9, 0.2, 1), left 200ms cubic-bezier(0.1, 0.9, 0.2, 1), width 200ms cubic-bezier(0.1, 0.9, 0.2, 1), height 200ms cubic-bezier(0.1, 0.9, 0.2, 1), border-radius 200ms ease';

  const containerStyle: React.CSSProperties = win.isMaximized
    ? {
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: `calc(100% - ${taskbarHeight}px)`,
        zIndex: win.zIndex,
        flexDirection: 'column',
        borderRadius: 0,
        border: 'none',
        overflow: 'hidden',
        animation,
        transition: layoutTransition,
      }
    : {
        position: 'absolute',
        top: win.dockBottomLeft ? undefined : win.y,
        bottom: win.dockBottomLeft ? taskbarHeight + 8 : undefined,
        left: win.dockBottomLeft ? 8 : win.x,
        width: win.width,
        height: win.height,
        maxWidth: '100vw',
        maxHeight: `calc(100vh - ${taskbarHeight}px)`,
        zIndex: win.zIndex,
        flexDirection: 'column',
        borderRadius: radius,
        boxShadow: isActive
          ? '0 24px 64px rgba(0,0,0,0.55), 0 4px 16px rgba(0,0,0,0.35)'
          : '0 10px 30px rgba(0,0,0,0.35)',
        border: `1px solid ${borderColor}`,
        overflow: 'hidden',
        animation,
        transition: layoutTransition,
      };

  const titleBarBg = isTerminal ? '#252833' : isWin11
    ? (isActive ? '#202020' : '#1B1B1B')
    : (isActive ? '#FFFFFF' : '#F2F2F2');

  const titleTextColor = isTerminal ? '#E2E8F4' : isWin11
    ? (isActive ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.55)')
    : (isActive ? '#111111' : '#777777');

  const captionStroke = isWin11 || isTerminal
    ? (isActive ? '#FFFFFF' : 'rgba(255,255,255,0.6)')
    : (isActive ? '#111111' : '#777777');

  return (
    <div
      id={`simulator-window-${win.id}`}
      inert={!visible}
      style={{
        ...containerStyle,
        display: mounted || win.isOpen ? 'flex' : 'none',
        visibility: mounted ? 'visible' : 'hidden',
        pointerEvents: visible ? 'auto' : 'none',
      }}
      onMouseDown={() => onFocus(win.id)}
    >
      {/* Title Bar */}
      <div
        onPointerDown={startGesture}
        onPointerMove={updateGesture}
        onPointerUp={stopGesture}
        onPointerCancel={stopGesture}
        onLostPointerCapture={stopGesture}
        onDoubleClick={() => { if (!isRun) onMaximize(win.id); }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: titleBarH,
          flexShrink: 0,
          background: titleBarBg,
          borderBottom: isTerminal ? '1px solid #353B4B' : isWin11 ? '1px solid rgba(255,255,255,0.06)' : '1px solid #E5E5E5',
          paddingLeft: 12,
          userSelect: 'none',
          touchAction: 'none',
          cursor: 'default',
          transition: 'background-color 140ms ease',
        }}
      >
        <div style={isTerminal ? {
          display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, overflow: 'hidden',
          marginRight: 8, padding: '4px 10px', borderRadius: 4,
          borderLeft: `2px solid ${isActive ? '#8DAFFF' : '#59647D'}`, background: '#171B24',
        } : { display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          <AppIcon id={win.id} skin={skin} size={15} />
          <span style={{
            color: titleTextColor,
            fontSize: 12,
            fontWeight: isTerminal ? 600 : 400,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {win.title}
          </span>
        </div>

        {/* Window Controls */}
        <div style={{ display: 'flex', alignItems: 'center', height: titleBarH, flexShrink: 0 }}>
          {!isRun && (
            <CaptionButton
              onClick={() => onMinimize(win.id)}
              title="Minimize"
              height={titleBarH}
              hoverBg={isWin11 || isTerminal ? 'rgba(255,255,255,0.08)' : '#E5E5E5'}
            >
              <svg width="10" height="10" viewBox="0 0 10 10">
                <line x1="0" y1="5.5" x2="10" y2="5.5" stroke={captionStroke} strokeWidth="1" />
              </svg>
            </CaptionButton>
          )}
          {!isRun && (
            <CaptionButton
              onClick={() => onMaximize(win.id)}
              title={win.isMaximized ? 'Restore Down' : 'Maximize'}
              height={titleBarH}
              hoverBg={isWin11 || isTerminal ? 'rgba(255,255,255,0.08)' : '#E5E5E5'}
            >
              {win.isMaximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke={captionStroke} strokeWidth="1">
                  <path d="M2.5 2.5V0.5H9.5V7.5H7.5" />
                  <rect x="0.5" y="2.5" width="7" height="7" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke={captionStroke} strokeWidth="1">
                  <rect x="0.5" y="0.5" width="9" height="9" />
                </svg>
              )}
            </CaptionButton>
          )}
          <CaptionButton
            onClick={() => onClose(win.id)}
            title="Close"
            height={titleBarH}
            hoverBg={isWin11 ? '#C42B1C' : '#E81123'}
          >
            {(hovered) => (
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke={hovered ? '#FFFFFF' : captionStroke} strokeWidth="1.15">
                <line x1="0.5" y1="0.5" x2="9.5" y2="9.5" />
                <line x1="9.5" y1="0.5" x2="0.5" y2="9.5" />
              </svg>
            )}
          </CaptionButton>
        </div>
      </div>

      {/* Content */}
      <div style={{
        flex: 1,
        background: isWin11 ? '#1E1E1E' : '#FFFFFF',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}>
        {children}
      </div>

      {((visible && !win.isMaximized && !isRun) || interaction === 'resize') && RESIZE_EDGES.map(edge => (
        <div
          key={edge}
          aria-hidden="true"
          className="window-resize-handle"
          data-resize-edge={edge}
          onPointerDown={event => startGesture(event, edge)}
          onPointerMove={updateGesture}
          onPointerUp={stopGesture}
          onPointerCancel={stopGesture}
          onLostPointerCapture={stopGesture}
        />
      ))}
    </div>
  );
}

function CaptionButton({
  onClick,
  title,
  height,
  hoverBg,
  children,
}: {
  onClick: () => void;
  title: string;
  height: number;
  hoverBg: string;
  children: React.ReactNode | ((hovered: boolean) => React.ReactNode);
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      title={title}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: 46,
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: hover ? hoverBg : 'transparent',
        border: 'none',
        cursor: 'default',
        transition: 'background-color 110ms ease',
      }}
    >
      {typeof children === 'function' ? children(hover) : children}
    </button>
  );
}
