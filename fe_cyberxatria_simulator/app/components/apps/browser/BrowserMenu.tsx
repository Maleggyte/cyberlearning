import { useEffect, useRef, type ComponentProps, type RefObject } from 'react';
import ControlIcon from '../../ControlIcon';
import styles from './Browser.module.css';

export type BrowserMenuCommand = {
  name: string;
  icon: ComponentProps<typeof ControlIcon>['name'];
  shortcut?: string;
  activate: () => void;
};

export default function BrowserMenu({ groups, zoom, onZoom, onWindowSize, isMaximized, anchor, onDismiss }: {
  groups: BrowserMenuCommand[][];
  zoom: number;
  onZoom: (delta: number) => void;
  onWindowSize: () => void;
  isMaximized: boolean;
  anchor: RefObject<HTMLButtonElement | null>;
  onDismiss: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const dismiss = useRef(onDismiss);
  useEffect(() => { dismiss.current = onDismiss; }, [onDismiss]);
  useEffect(() => {
    menu.current?.querySelector('button')?.focus({ preventScroll: true });
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target) && !anchor.current?.contains(event.target)) dismiss.current();
    }
    window.addEventListener('pointerdown', outside);
    return () => window.removeEventListener('pointerdown', outside);
  }, [anchor]);

  return <div ref={menu} className={styles.menu} id="browser-options" role="menu" aria-label="Pengaturan dan lainnya" onKeyDown={event => {
    if (event.key === 'Escape') { event.stopPropagation(); event.preventDefault(); onDismiss(); anchor.current?.focus(); return; }
    if (event.key === 'Tab') { onDismiss(); anchor.current?.focus(); return; }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }}>
    {groups.map((group, index) => <div className={styles.menuGroup} role="group" key={index}>
      {index === 1 && <div className={styles.menuZoom}>
        <span><ControlIcon name="search" /> Zoom</span>
        <button type="button" role="menuitem" aria-label="Perkecil zoom" disabled={zoom <= 60} onClick={() => onZoom(-10)}>−</button>
        <button type="button" role="menuitem" aria-label="Reset zoom" onClick={() => onZoom(0)}>{zoom}%</button>
        <button type="button" role="menuitem" aria-label="Perbesar zoom" disabled={zoom >= 175} onClick={() => onZoom(10)}>+</button>
        <button type="button" role="menuitem" aria-label={isMaximized ? 'Pulihkan ukuran jendela' : 'Maksimalkan jendela Browser'}
          title={isMaximized ? 'Pulihkan ukuran jendela' : 'Maksimalkan jendela Browser'} onClick={() => { onDismiss(); onWindowSize(); }}><ControlIcon name="expand" /></button>
      </div>}
      {group.map(item => <button className={styles.menuItem} type="button" role="menuitem" key={item.name} aria-label={item.name}
        onClick={() => { onDismiss(); item.activate(); }}><ControlIcon name={item.icon} /><span>{item.name}</span>{item.shortcut && <kbd>{item.shortcut}</kbd>}</button>)}
    </div>)}
  </div>;
}
