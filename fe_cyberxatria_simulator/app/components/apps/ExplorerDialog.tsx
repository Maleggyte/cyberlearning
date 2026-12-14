import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import ExplorerGlyph from './ExplorerGlyph';
import styles from './ExplorerApp.module.css';

export default function ExplorerDialog({ title, children, dismiss, submit, confirm }: {
  title: string; children: ReactNode; dismiss: () => void; submit?: (event: FormEvent<HTMLFormElement>) => void; confirm?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);

  return <dialog ref={dialog} aria-label={title} className={styles.dialog} onCancel={event => { event.preventDefault(); dismiss(); }}>
    <form onSubmit={event => { event.preventDefault(); submit?.(event); }}>
      <header><h2>{title}</h2><button type="button" aria-label="Tutup dialog" onClick={dismiss}><ExplorerGlyph name="dismiss" /></button></header>
      <div className={styles.dialogBody}>{children}</div>
      <footer>{confirm && <button type="submit" className={styles.primary}>{confirm}</button>}
        <button type="button" onClick={dismiss}>{confirm ? 'Batal' : 'Tutup'}</button></footer>
    </form>
  </dialog>;
}
