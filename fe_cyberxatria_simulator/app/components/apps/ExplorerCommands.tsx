import { useEffect, useRef, useState } from 'react';
import ExplorerGlyph from './ExplorerGlyph';
import ExplorerMenu, { ExplorerMenuItem, type ExplorerMenuAnchor } from './ExplorerMenu';
import styles from './ExplorerApp.module.css';

export const sortLabels = { name: 'Name', modified: 'Date modified', kind: 'Type', size: 'Size', extension: 'File extension' } as const;
export const viewLabels = { extra: 'Extra large icons', large: 'Large icons', medium: 'Medium icons', small: 'Small icons',
  list: 'List', details: 'Details', tiles: 'Tiles', content: 'Content' } as const;
export const groupLabels = { none: 'None', name: 'Name', date: 'Date modified', kind: 'Type', size: 'Size' } as const;
export type SortColumn = keyof typeof sortLabels;
export type ExplorerView = keyof typeof viewLabels;
export type ExplorerGroup = keyof typeof groupLabels;
export type ExplorerPane = 'preview' | 'details' | 'none';
export type ExplorerAction = 'folder' | 'text' | 'open' | 'cut' | 'copy' | 'paste' | 'rename' | 'share' | 'delete' |
  'zip' | 'favorite' | 'path' | 'all' | 'none' | 'invert' | 'properties' | 'options';

interface Props {
  selected: number;
  count: number;
  canPaste: boolean;
  sort: { column: SortColumn; ascending: boolean };
  view: ExplorerView;
  group: ExplorerGroup;
  pane: ExplorerPane;
  extensions: boolean;
  hidden: boolean;
  action: (action: ExplorerAction) => void;
  setSort: (sort: Props['sort']) => void;
  setGroup: (group: ExplorerGroup) => void;
  setView: (view: ExplorerView) => void;
  setPane: (pane: ExplorerPane) => void;
  toggleExtensions: () => void;
  toggleHidden: () => void;
}

type Menu = 'new' | 'sort' | 'view' | 'more';
type Submenu = 'sortMore' | 'group' | 'show';
type Popup<T> = { id: T; anchor: Extract<ExplorerMenuAnchor, { element: HTMLElement }>; focus: boolean };

const viewIcons: Record<ExplorerView, string> = {
  extra: 'desktop', large: 'window_header_horizontal', medium: 'app_generic', small: 'grid',
  list: 'list', details: 'table', tiles: 'board', content: 'document_text',
};

export default function ExplorerCommands(props: Props) {
  const [menu, setMenu] = useState<Popup<Menu> | null>(null);
  const [submenu, setSubmenu] = useState<Popup<Submenu> | null>(null);
  const root = useRef<HTMLDivElement>(null);

  function dismiss(restore = false) {
    if (restore) menu?.anchor.element.focus({ preventScroll: true });
    setMenu(null);
    setSubmenu(null);
  }

  useEffect(() => {
    if (!menu) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) { setMenu(null); setSubmenu(null); }
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [menu]);

  function run(action: () => void) {
    dismiss(true);
    action();
  }

  function item(label: string, icon: string | undefined, action: () => void, options: { checked?: boolean; disabled?: boolean } = {}) {
    return <ExplorerMenuItem key={label} label={label} icon={icon} {...options} onClick={() => run(action)} />;
  }

  function subitem(id: Submenu, label: string) {
    function show(element: HTMLElement, focus: boolean) {
      setSubmenu({ id, focus, anchor: { element, side: 'beside' } });
    }
    return <ExplorerMenuItem label={label} submenu onClick={event => show(event.currentTarget, event.detail === 0)}
      onPointerEnter={event => { if (event.pointerType === 'mouse' && submenu?.id !== id) show(event.currentTarget, false); }} />;
  }

  function command(label: string, icon: string, action: ExplorerAction, disabled = false) {
    return <button type="button" className={styles.iconCommand} aria-label={label} title={label} disabled={disabled} onClick={() => run(() => props.action(action))}>
      <ExplorerGlyph name={icon} />
    </button>;
  }

  function dropdown(id: Menu, label: string, icon: string, children: React.ReactNode, compact = false) {
    const active = menu?.id === id ? menu : null;
    return <div className={styles.dropdown}>
      <button type="button" className={styles.commandTrigger} aria-label={label} title={label} aria-expanded={!!active} aria-haspopup="true"
        onClick={event => {
          setSubmenu(null);
          setMenu(active ? null : { id, anchor: { element: event.currentTarget, side: 'below' }, focus: true });
        }}
        onKeyDown={event => { if (event.key === 'ArrowDown' && !active) { event.preventDefault(); event.currentTarget.click(); } }}>
        <ExplorerGlyph name={icon} />{!compact && <><span>{label}</span><ExplorerGlyph name="chevron_down" size={12} /></>}
      </button>
      {active && <ExplorerMenu anchor={active.anchor} label={label + ' menu'} compact={id === 'sort'} focus={active.focus}
        onClose={() => dismiss(true)}>{children}</ExplorerMenu>}
    </div>;
  }

  const sortChoice = (column: SortColumn) => item(sortLabels[column], undefined, () => props.setSort({ ...props.sort, column }), { checked: props.sort.column === column });
  const togglePane = (pane: ExplorerPane) => props.setPane(props.pane === pane ? 'none' : pane);
  const action = (value: ExplorerAction) => () => props.action(value);

  return <div ref={root} className={styles.commands} aria-label="File commands">
    {dropdown('new', 'New', 'add_circle', <>
      {item('Folder', 'folder', action('folder'))}{item('Text document', 'document_text', action('text'))}
    </>)}
    <div className={styles.commandGroup}>
      {command('Cut', 'cut', 'cut', !props.selected)}
      {command('Copy', 'copy', 'copy', !props.selected)}
      {command('Paste', 'clipboard_paste', 'paste', !props.canPaste)}
      {command('Rename', 'rename', 'rename', props.selected !== 1)}
      {command('Share', 'share', 'share', !props.selected)}
      {command('Delete', 'delete', 'delete', !props.selected)}
    </div>
    {dropdown('sort', 'Sort', 'arrow_sort', <>
      {sortChoice('name')}{sortChoice('modified')}{sortChoice('kind')}{subitem('sortMore', 'More')}
      <hr />
      {item('Ascending', undefined, () => props.setSort({ ...props.sort, ascending: true }), { checked: props.sort.ascending })}
      {item('Descending', undefined, () => props.setSort({ ...props.sort, ascending: false }), { checked: !props.sort.ascending })}
      <hr />{subitem('group', 'Group by')}
    </>)}
    {dropdown('view', 'View', 'list', <>
      {(Object.keys(viewLabels) as ExplorerView[]).map(view => item(viewLabels[view], viewIcons[view],
        () => props.setView(view), { checked: props.view === view }))}
      <hr />
      {item('Details pane', 'info', () => togglePane('details'), { checked: props.pane === 'details' })}
      {item('Preview pane', 'panel_right', () => togglePane('preview'), { checked: props.pane === 'preview' })}
      <hr />{subitem('show', 'Show')}
    </>)}
    {dropdown('more', 'More options', 'more_horizontal', <>
      {item('Compress to ZIP file', 'archive', action('zip'), { disabled: !props.selected })}
      {item('Add to favorites', 'star', action('favorite'), { disabled: !props.selected })}
      {item('Copy path', 'link', action('path'), { disabled: !props.selected })}
      <hr />
      {item('Select all', 'checkbox_checked', action('all'), { disabled: !props.count })}
      {item('Select none', 'checkbox_unchecked', action('none'), { disabled: !props.selected })}
      {item('Invert selection', 'select_object', action('invert'), { disabled: !props.count })}
      <hr />
      {item('Properties', 'info', action('properties'))}{item('Options', 'settings', action('options'))}
    </>, true)}
    <button type="button" className={styles.previewCommand} aria-pressed={props.pane === 'preview'} aria-label="Preview"
      onClick={() => run(() => togglePane('preview'))}><ExplorerGlyph name="panel_right" /><span>Preview</span></button>
    {submenu && menu && <ExplorerMenu anchor={submenu.anchor} label={submenu.id === 'group' ? 'Group by' : submenu.id === 'show' ? 'Show' : 'More sort options'}
      focus={submenu.focus} onClose={() => { submenu.anchor.element.focus({ preventScroll: true }); setSubmenu(null); }}>
      {submenu.id === 'sortMore' ? <>{sortChoice('size')}{sortChoice('extension')}</> :
        submenu.id === 'group' ? (Object.keys(groupLabels) as ExplorerGroup[]).map(group =>
          item(groupLabels[group], undefined, () => props.setGroup(group), { checked: props.group === group })) : <>
          {item('File name extensions', 'document', props.toggleExtensions, { checked: props.extensions })}
          {item('Hidden items', 'folder', props.toggleHidden, { checked: props.hidden })}
        </>}
    </ExplorerMenu>}
  </div>;
}
