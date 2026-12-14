import { useState, type FormEvent } from 'react';
import Image from 'next/image';
import ControlIcon from '../../ControlIcon';
import type { Favorite, Tool } from './BrowserTools';
import styles from './BrowserStartPage.module.css';

const views = { overview: 'Ringkasan', training: 'Latihan', tools: 'Alat browser' } as const;

export default function BrowserStartPage({ privateTab, favorites, hasPortal, open, openFavorite, openPortal, show }: {
  privateTab?: boolean;
  favorites: Favorite[];
  hasPortal: boolean;
  open: (value: string) => void;
  openFavorite: (item: Favorite) => void;
  openPortal: () => void;
  show: (tool: Tool) => void;
}) {
  const [view, setView] = useState<keyof typeof views>('overview');

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('destination');
    if (typeof value === 'string' && value.trim()) open(value);
  }

  return <section className={styles.start} data-private={Boolean(privateTab)} aria-label={privateTab ? 'Tab InPrivate' : 'Tab baru'}>
    <div className={styles.entry}>
      <h2>{privateTab ? 'Tab InPrivate' : 'Tab baru'}</h2>
      <form className={styles.search} onSubmit={search}>
        <ControlIcon name="search" /><input name="destination" aria-label="Cari atau masukkan alamat" placeholder="Cari di web atau ketik alamat" autoComplete="off" />
        <button type="submit" aria-label="Buka atau cari" title="Buka atau cari"><ControlIcon name="next" /></button>
      </form>
      {!privateTab && favorites.length > 0 && <div className={styles.shortcuts} aria-label="Pintasan favorit">{favorites.slice(0, 7).map(item => (
        <button key={item.url} type="button" title={item.title} onClick={() => openFavorite(item)}>
          <span><ControlIcon name={item.folder === 'Favorit skenario' ? 'globe' : 'star'} /></span><small>{item.title}</small>
        </button>
      ))}</div>}
    </div>
    {!privateTab && <div className={styles.feed}>
      <div className={styles.feedNav}>
        <div role="group" aria-label="Konten tab baru">{Object.entries(views).map(([id, label]) => <button key={id} type="button" aria-pressed={view === id}
          onClick={() => setView(id as keyof typeof views)}>{label}</button>)}</div>
        <button type="button" title="Pengaturan browser" aria-label="Pengaturan browser" onClick={() => show('settings')}><ControlIcon name="settings" /></button>
      </div>
      <div className={styles.cards} data-view={view}>
        {view !== 'tools' && hasPortal && <button type="button" className={styles.feature} onClick={openPortal}>
          <Image src="/browser-workspace.png" alt="" fill sizes="(max-width: 600px) 100vw, 540px" />
          <span><strong>Portal latihan</strong><small>Buka materi dan aktivitas SAT.</small></span><ControlIcon name="next" />
        </button>}
        {view !== 'tools' && <button type="button" className={styles.card} onClick={() => show('help')}>
          <span className={styles.cardIcon}><ControlIcon name="help" /></span><strong>Bantuan browser</strong><small>Lihat pintasan untuk tab, pencarian, dan navigasi.</small>
        </button>}
        {view !== 'training' && <>
          <button type="button" className={styles.card} onClick={() => show('history')}>
            <span className={styles.cardIcon}><ControlIcon name="history" /></span><strong>Riwayat</strong><small>Buka kembali halaman yang pernah dikunjungi.</small>
          </button>
          <button type="button" className={styles.card} onClick={() => show('downloads')}>
            <span className={styles.cardIcon}><ControlIcon name="download" /></span><strong>Unduhan</strong><small>Periksa unduhan web dan berkas latihan.</small>
          </button>
          {view === 'tools' && <button type="button" className={styles.card} onClick={() => show('favorites')}>
            <span className={styles.cardIcon}><ControlIcon name="star" /></span><strong>Favorit</strong><small>Kelola situs tersimpan dan folder favorit.</small>
          </button>}
        </>}
      </div>
    </div>}
  </section>;
}
