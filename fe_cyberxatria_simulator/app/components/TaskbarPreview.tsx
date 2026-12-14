'use client';

import { useLayoutEffect, useRef } from 'react';
import type { AppWindow, Skin } from '../store/windowStore';
import { AppIcon } from './WinIcons';

interface Props {
  win: AppWindow;
  skin: Skin;
  center: number;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onRestore: () => void;
}

export default function TaskbarPreview({ win, skin, center, onMouseEnter, onMouseLeave, onRestore }: Props) {
  const thumbnailRef = useRef<HTMLDivElement>(null);
  const { id } = win;

  useLayoutEffect(() => {
    const thumbnail = thumbnailRef.current;
    const source = document.getElementById(`simulator-window-${id}`);
    if (!thumbnail || !source) return;
    const width = source.offsetWidth;
    const height = source.offsetHeight;
    if (!width || !height) return;
    const scale = Math.min(thumbnail.clientWidth / width, thumbnail.clientHeight / height, 1);

    // Use the current window DOM so the preview includes the actual app state.
    const snapshot = source.cloneNode(true) as HTMLElement;
    snapshot.removeAttribute('id');
    snapshot.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
    snapshot.inert = true;
    Object.assign(snapshot.style, {
      position: 'absolute',
      top: '50%',
      left: '50%',
      bottom: 'auto',
      width: `${width}px`,
      height: `${height}px`,
      maxWidth: 'none',
      maxHeight: 'none',
      zIndex: 'auto',
      visibility: 'visible',
      animation: 'none',
      transition: 'none',
      boxShadow: 'none',
      transformOrigin: 'center',
      transform: `translate(-50%, -50%) scale(${scale})`,
    });
    thumbnail.replaceChildren(snapshot);

    const originalElements = source.querySelectorAll('*');
    snapshot.querySelectorAll('*').forEach((copy, index) => {
      const original = originalElements[index];
      const { scrollLeft, scrollTop } = original;
      if (scrollLeft) copy.scrollLeft = scrollLeft;
      if (scrollTop) copy.scrollTop = scrollTop;
    });

    return () => snapshot.remove();
  }, [id]);

  return (
    <div
      className="taskbar-preview"
      data-skin={skin}
      style={{ '--preview-center': `${center}px` } as React.CSSProperties}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="taskbar-preview-card">
        <div className="taskbar-preview-title" aria-hidden="true">
          <AppIcon id={win.id} skin={skin} size={16} />
          <span>{win.title}</span>
        </div>
        <div className="taskbar-preview-thumbnail" ref={thumbnailRef} aria-hidden="true" />
        <button
          type="button"
          className="taskbar-preview-open"
          aria-label={`Tampilkan ${win.title}`}
          onClick={onRestore}
          onBlur={onMouseLeave}
        />
      </div>
    </div>
  );
}
