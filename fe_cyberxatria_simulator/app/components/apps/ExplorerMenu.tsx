import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEventHandler, type PointerEventHandler, type ReactNode } from 'react';
import ExplorerGlyph from './ExplorerGlyph';
import styles from './ExplorerApp.module.css';

export type ExplorerMenuAnchor = { x: number; y: number } | { element: HTMLElement; side: 'below' | 'beside' };

export default function ExplorerMenu({ anchor, label, children, onClose, compact, focus = false }: {
  anchor: ExplorerMenuAnchor; label: string; children: ReactNode; onClose: () => void; compact?: boolean; focus?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const popup = ref.current;
    const explorer = popup?.closest<HTMLElement>('[data-explorer-window]');
    if (!popup || !explorer) return;

    function position() {
      if (!popup || !explorer) return;
      const bounds = explorer.getBoundingClientRect();
      const inset = 5;
      const width = popup.offsetWidth;
      const height = Math.min(popup.scrollHeight + 2, Math.max(0, bounds.height - inset * 2));
      const button = 'element' in anchor ? anchor.element.getBoundingClientRect() : null;
      const beside = 'side' in anchor && anchor.side === 'beside';
      let left = button ? (beside ? button.right + 3 : button.left) : 'x' in anchor ? anchor.x : bounds.left;
      let top = button ? (beside ? button.top - 4 : button.bottom + 5) : 'y' in anchor ? anchor.y : bounds.top;
      if (beside && button && left + width > bounds.right - inset && button.left - width - 3 >= bounds.left + inset) left = button.left - width - 3;
      if (button && !beside && top + height > bounds.bottom - inset && button.top - height - 4 >= bounds.top + inset) top = button.top - height - 4;
      popup.style.left = Math.max(inset, Math.min(left - bounds.left, bounds.width - width - inset)) + 'px';
      popup.style.top = Math.max(inset, Math.min(top - bounds.top, bounds.height - height - inset)) + 'px';
      popup.style.maxHeight = Math.max(0, bounds.height - inset * 2) + 'px';
    }

    position();
    const resize = new ResizeObserver(position);
    resize.observe(explorer);
    resize.observe(popup);
    if ('element' in anchor) resize.observe(anchor.element);
    if (focus) popup.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    return () => resize.disconnect();
  }, [anchor, focus]);

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    const { key, currentTarget } = event;
    if (key === 'Escape' || key === 'ArrowLeft') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (key === 'ArrowRight' && (event.target as HTMLElement).closest('button[aria-haspopup]')) {
      event.preventDefault();
      (event.target as HTMLElement).closest('button')?.click();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return;
    event.preventDefault();
    event.stopPropagation();
    const choices = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    if (!choices.length) return;
    const current = choices.indexOf(document.activeElement as HTMLButtonElement);
    const next = key === 'Home' ? 0 : key === 'End' ? choices.length - 1 : key === 'ArrowDown' ?
      (current + 1) % choices.length : (current < 0 ? choices.length - 1 : (current - 1 + choices.length) % choices.length);
    choices[next].focus();
  }

  return <div ref={ref} data-explorer-menu className={compact ? styles.sortMenu : styles.commandMenu} role="group" aria-label={label} onKeyDown={keyDown}>{children}</div>;
}

export function ExplorerMenuItem({ label, icon, checked, disabled, submenu, shortcut, onClick, onPointerEnter }: {
  label: string; icon?: string; checked?: boolean; disabled?: boolean; submenu?: boolean; shortcut?: string;
  onClick: MouseEventHandler<HTMLButtonElement>;
  onPointerEnter?: PointerEventHandler<HTMLButtonElement>;
}) {
  return <button type="button" className={styles.menuItem} aria-label={label} disabled={disabled} aria-pressed={checked}
    aria-haspopup={submenu ? 'true' : undefined} onClick={onClick} onPointerEnter={onPointerEnter}>
    <span className={styles.menuMarker} aria-hidden="true">{checked && <span />}</span>
    {icon && <ExplorerGlyph name={icon} size={16} />}
    <span className={styles.menuLabel}>{label}</span>
    {submenu && <span className={styles.submenuArrow}><ExplorerGlyph name="chevron_down" size={12} /></span>}
    {shortcut && <kbd>{shortcut}</kbd>}
  </button>;
}
