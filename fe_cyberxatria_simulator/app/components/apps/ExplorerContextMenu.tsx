import { useEffect, useRef, useState } from 'react';
import type { ExplorerEntry } from '../../services/explorerFiles';
import type { ExplorerAction } from './ExplorerCommands';
import ExplorerFileIcon from './ExplorerFileIcon';
import ExplorerGlyph from './ExplorerGlyph';
import ExplorerMenu, { ExplorerMenuItem, type ExplorerMenuAnchor } from './ExplorerMenu';
import styles from './ExplorerApp.module.css';

const quickActions = [
  ['cut', 'Cut', 'cut'], ['copy', 'Copy', 'copy'], ['rename', 'Rename', 'rename'],
  ['share', 'Share', 'share'], ['delete', 'Delete', 'delete'],
] as const;

export default function ExplorerContextMenu({ anchor, selected, count, canPaste, dismiss, action, preview }: {
  anchor: Extract<ExplorerMenuAnchor, { x: number }>; selected: ExplorerEntry[]; count: number; canPaste: boolean;
  dismiss: (restore?: boolean) => void; action: (action: ExplorerAction) => void; preview: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [submenu, setSubmenu] = useState<{ id: 'open' | 'share' | 'zip'; anchor: Extract<ExplorerMenuAnchor, { element: HTMLElement }>; focus: boolean } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const single = selected.length === 1 ? selected[0] : null;

  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) dismiss();
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [dismiss]);

  function run(value: ExplorerAction) { dismiss(true); action(value); }

  function item(label: string, icon: string, value: ExplorerAction, shortcut?: string, disabled = false) {
    return <ExplorerMenuItem label={label} icon={icon} shortcut={shortcut} disabled={disabled} onClick={() => run(value)} />;
  }

  function subitem(id: 'open' | 'share' | 'zip', label: string, icon: string) {
    function show(element: HTMLElement, focus: boolean) { setSubmenu({ id, anchor: { element, side: 'beside' }, focus }); }
    return <ExplorerMenuItem label={label} icon={icon} submenu onClick={event => show(event.currentTarget, event.detail === 0)}
      onPointerEnter={event => { if (event.pointerType === 'mouse' && submenu?.id !== id) show(event.currentTarget, false); }} />;
  }

  return <div ref={root} className={styles.contextLayer}>
    <ExplorerMenu anchor={anchor} label="Menu konteks Explorer" focus onClose={() => dismiss(true)}>
      {selected.length ? <>
        <div className={styles.quickActions} aria-label="Aksi file">
          {quickActions.map(([value, label, icon]) => <button key={value} type="button" disabled={value === 'rename' && !single}
            onClick={() => run(value)}><ExplorerGlyph name={icon} /><span>{label}</span></button>)}
        </div>
        {single && <button type="button" aria-label="Open" className={styles.menuItem} onClick={() => run('open')}>
          <ExplorerFileIcon file={single} /><span className={styles.menuLabel}>Open</span><kbd>Enter</kbd>
        </button>}
        {single?.kind !== 'Folder' && single && subitem('open', 'Open with', 'app_generic')}
        {subitem('share', 'Share with', 'share')}
        {item('Add to favorites', 'star', 'favorite')}
        {subitem('zip', 'Compress to', 'archive')}
        {item('Copy as path', 'link', 'path', 'Ctrl+Shift+C')}
        {item('Properties', 'info', 'properties', 'Alt+Enter')}
        <hr />
        <ExplorerMenuItem label={expanded ? 'Show fewer options' : 'Show more options'} icon="list" checked={expanded}
          onClick={() => { setSubmenu(null); setExpanded(value => !value); }} />
        {expanded && <>{item('Paste', 'clipboard_paste', 'paste', 'Ctrl+V', !canPaste)}
          {item('Select none', 'checkbox_unchecked', 'none')}{item('Invert selection', 'select_object', 'invert')}</>}
      </> : <>
        {item('New folder', 'folder', 'folder')}
        {item('New text document', 'document_text', 'text')}
        {item('Paste', 'clipboard_paste', 'paste', 'Ctrl+V', !canPaste)}
        <hr />
        {item('Select all', 'checkbox_checked', 'all', 'Ctrl+A', !count)}
        {item('Properties', 'info', 'properties')}
      </>}
    </ExplorerMenu>
    {submenu && <ExplorerMenu anchor={submenu.anchor} label={submenu.id === 'zip' ? 'Compress to' : submenu.id === 'share' ? 'Share with' : 'Open with'}
      focus={submenu.focus} onClose={() => { submenu.anchor.element.focus({ preventScroll: true }); setSubmenu(null); }}>
      {submenu.id === 'zip' ? item('ZIP file', 'archive', 'zip') : submenu.id === 'share' ? <>
        {item('Bagikan lokasi virtual', 'share', 'share')}{item('Copy as path', 'link', 'path')}
      </> : <>
        {item('Penampil dokumen', 'document', 'open')}
        <ExplorerMenuItem label="Preview pane" icon="panel_right" onClick={() => { dismiss(true); preview(); }} />
      </>}
    </ExplorerMenu>}
  </div>;
}
