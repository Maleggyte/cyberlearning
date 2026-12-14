import type { CSSProperties } from 'react';
import styles from './ExplorerApp.module.css';

export default function ExplorerGlyph({ name, size = 17 }: { name: string; size?: number }) {
  const asset = name === 'folder_filled' ? 'folder_20_filled.svg' : `${name}_20_regular.svg`;
  return <span aria-hidden="true" className={styles.glyph} style={{
    '--glyph': `url(/explorer-icons/${asset})`, '--glyph-size': `${size}px`,
  } as CSSProperties} />;
}
