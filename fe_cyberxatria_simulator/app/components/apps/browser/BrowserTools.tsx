import type { ScenarioDownload } from '../../../types/scenario';
import type { BrowserVisit } from './useBrowserTabs';
import type { NativeDownload } from './useNativeEdge';
import styles from './Browser.module.css';

export type Tool = 'history' | 'downloads' | 'favorites' | 'collections' | 'settings' | 'site' | 'print' | 'help' | 'profile' | 'extensions' | 'tabs';
export type Favorite = { url: string; title: string; folder: string };
export type Collection = { url: string; title: string; note: string };
export type Transfer = { file: ScenarioDownload; progress: number; status: 'running' | 'completed' | 'cancelled' | 'blocked' };

export const toolTitles: Record<Tool, string> = {
  history: 'Riwayat', downloads: 'Unduhan', favorites: 'Favorit', collections: 'Koleksi',
  settings: 'Pengaturan', site: 'Informasi situs', print: 'Pratinjau cetak', help: 'Bantuan dan umpan balik',
  profile: 'Profil latihan', extensions: 'Ekstensi', tabs: 'Daftar tab',
};

export function HistoryPanel({ visits, open, clear }: {
  visits: BrowserVisit[]; open: (url: string) => void; clear: () => void;
}) {
  return <>
    <button type="button" onClick={clear} disabled={!visits.length}>Hapus riwayat</button>
    {!visits.length && <p>Belum ada kunjungan.</p>}
    {visits.map((visit, index) => (
      <div className={styles.listItem} key={index}>
        <button type="button" title={visit.url} onClick={() => open(visit.url)}>{visit.title}</button>
        <small>{visit.url} · {visit.mode === 'web' ? 'Web' : 'Latihan SAT'} · Tab {visit.tabId} · {new Date(visit.time).toLocaleString('id-ID')}</small>
      </div>
    ))}
  </>;
}

const downloadStatus: Record<NativeDownload['status'], string> = {
  running: 'Mengunduh', completed: 'Selesai', cancelled: 'Dibatalkan', blocked: 'Diblokir', interrupted: 'Terputus',
};

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function WebDownloads({ items, cancel }: { items: NativeDownload[]; cancel: (id: number) => void }) {
  return <>
    <h4>Unduhan web</h4>
    {!items.length && <p>Belum ada unduhan web.</p>}
    {items.map(item => <div className={styles.listItem} key={item.id}>
      <strong>{item.name}</strong>
      <small>{downloadStatus[item.status]}{item.status !== 'blocked' && ` · ${fileSize(item.received)}${item.total !== null && item.status === 'running' ? ' / ' + fileSize(item.total) : ''}`}</small>
      {item.path && <small className={styles.downloadPath}>{item.path}</small>}
      {item.warning && <p role="status">{item.warning}</p>}
      {item.status === 'running' && <div className={styles.row}>
        <progress value={item.total ? Math.min(item.received, item.total) : undefined} max={item.total || 1}
          aria-label={`Progres unduhan ${item.name}`} />
        <button type="button" onClick={() => cancel(item.id)}>Batalkan</button>
      </div>}
    </div>)}
  </>;
}

export function DownloadsPanel({ transfers, installed, cancel, openFolder }: {
  transfers: Transfer[]; installed: ScenarioDownload[]; cancel: (file: ScenarioDownload) => void; openFolder?: () => void;
}) {
  const items = [...transfers, ...installed.filter(file => !transfers.some(item => item.file.name === file.name))
    .map(file => ({ file, progress: 100, status: 'completed' as const }))];
  return <>
    <h4>Unduhan latihan</h4>
    {openFolder && <button type="button" onClick={openFolder}>Tampilkan di folder Downloads</button>}
    {!items.length && <p>Belum ada unduhan.</p>}
    {items.map(({ file, progress, status }) => (
      <div className={styles.listItem} key={file.name}>
        <strong>{file.name}</strong>
        <small>{file.kind} · {file.size} · {status === 'running' ? `${progress}%` : downloadStatus[status]}</small>
        {status === 'running' && <div className={styles.row}>
          <progress value={progress} max={100} aria-label={`Progres unduhan ${file.name}`} />
          <button type="button" onClick={() => cancel(file)}>Batalkan</button>
        </div>}
      </div>
    ))}
  </>;
}

export function FavoritesPanel({ items, open, remove, move }: {
  items: Favorite[]; open: (url: string) => void; remove: (url: string) => void; move: (url: string, folder: string) => void;
}) {
  const folders = new Map<string, Favorite[]>();
  for (const item of items) {
    const members = folders.get(item.folder) ?? [];
    members.push(item);
    folders.set(item.folder, members);
  }
  return <>
    {!items.length && <p>Belum ada favorit. Tambahkan lewat ikon bintang.</p>}
    {Array.from(folders, ([folder, members]) => (
      <details key={folder} open>
        <summary>{folder}</summary>
        {members.map(item => (
          <div className={styles.listItem} key={item.url}>
            <div className={styles.row}>
              <button type="button" onClick={() => open(item.url)} title={item.url}>{item.title}</button>
              <button type="button" onClick={() => remove(item.url)}>Hapus</button>
            </div>
            <label>Pindahkan ke folder <input defaultValue={item.folder} placeholder="Favorit"
              onBlur={event => move(item.url, event.target.value.trim() || 'Favorit')} /></label>
          </div>
        ))}
      </details>
    ))}
  </>;
}
