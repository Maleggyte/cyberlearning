import type { ScenarioConfig } from '../../shared/scenario';
import { isObject } from '../../shared/scenarioValidation';
import { scenarioApiBase } from '../services/scenarioApi';

export type Draft = Record<string, unknown>;
export type DraftRecord = { key: string; config: Draft; updatedAt: number; invalid?: boolean };
export type Activity = { action: string; title: string; time: number };

export function newScenario(): ScenarioConfig {
  return {
    schema_version: '2.0', scenario_id: '', os_version: 'win11',
    metadata: { title: '', description: '', category: 'phishing', difficulty: 'easy',
      estimated_duration_minutes: 10, objectives: [], version: '1.0.0' },
    initial_desktop: { enabled_apps: ['mail'], open_windows: ['mail'], focused_window: 'mail',
      desktop_icons: ['mail'], notifications: [] },
    apps_data: {
      browser: { default_url: '', bookmarks: [], pages: {} }, mail: { emails: [] },
      chat: { contacts: [] }, explorer: { folders: {} },
      terminal: { initial_cwd: 'C:\\Users\\peserta', banner: '', custom_commands: {} },
    },
    triggers: [], evaluation: { mode: 'scoring', maximum: 100, threshold: 70, rules: [] },
  };
}

export function asObject(value: unknown): Draft {
  return isObject(value) ? value : {};
}

export function displayTitle(config: Draft) {
  return String(asObject(config.metadata).title || config.scenario_id || 'Skenario tanpa judul');
}

export function assessmentMode(config: Draft): 'scoring' | 'non_scoring' {
  return asObject(config.evaluation).mode === 'non_scoring' ? 'non_scoring' : 'scoring';
}

export const assessmentLabels = { scoring: 'Scoring', non_scoring: 'Non-scoring' } as const;

export function readList<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function saveList(key: string, value: unknown[]) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export async function api<T>(path: string, init: RequestInit = {}) {
  const response = await fetch(scenarioApiBase + '/api/scenarios' + path, {
    ...init, headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    cache: 'no-store', signal: init.signal ?? AbortSignal.timeout(12_000),
  });
  let body;
  try { body = await response.json(); } catch { throw new Error('Respons API skenario tidak dapat dibaca.'); }
  if (!response.ok) {
    throw new Error(Array.isArray(body.errors) ? body.errors.join('\n') : body.message || `API mengembalikan HTTP ${response.status}.`);
  }
  return body as T;
}

export function exportJson(value: unknown, name: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const labels: Record<string, string> = {
  metadata: 'Metadata', initial_desktop: 'Desktop awal', evaluation: 'Evaluasi', security: 'Keamanan', triggers: 'Pemicu',
  scenario_id: 'ID skenario', schema_version: 'Versi skema', os_version: 'Versi Windows', title: 'Judul',
  description: 'Deskripsi', category: 'Kategori', difficulty: 'Tingkat', lab: 'Lab', version: 'Versi skenario',
  estimated_duration_minutes: 'Durasi (menit)', objectives: 'Tujuan belajar', instructions: 'Instruksi',
  expected_behavior: 'Perilaku yang diharapkan', risk_explanation: 'Penjelasan risiko', recommendations: 'Rekomendasi',
  enabled_apps: 'Aplikasi tersedia', open_windows: 'Jendela awal', focused_window: 'Jendela fokus',
  desktop_icons: 'Ikon desktop', notifications: 'Notifikasi awal', pages: 'Halaman simulasi',
  default_url: 'Alamat awal', live_urls: 'URL publik yang diizinkan', bookmarks: 'Bookmark',
  appearance: 'Tampilan halaman', html: 'Konten HTML', emails: 'Daftar email', contacts: 'Kontak',
  messages: 'Pesan', folders: 'Folder', custom_commands: 'Perintah kustom', risk: 'Penanda risiko',
  from_name: 'Nama pengirim', from_email: 'Alamat pengirim', subject: 'Subjek', preview: 'Pratinjau',
  body: 'Isi', id: 'ID', url: 'URL', required_steps: 'Tahap wajib', rules: 'Aturan poin',
  app: 'Aplikasi', presentation: 'Tampilan notifikasi', status: 'Status', message: 'Pesan', kind: 'Jenis',
  maximum: 'Skor maksimum', threshold: 'Ambang lulus', when: 'Kondisi', actions: 'Aksi',
  easy: 'Dasar', medium: 'Menengah', hard: 'Lanjutan', scoring: 'Scoring', non_scoring: 'Non-scoring',
  phishing: 'Phishing', browser: 'Browser', download: 'Unduhan', 'social-engineering': 'Rekayasa sosial',
  'incident-response': 'Respons insiden', recovery: 'Pemulihan', mail: 'Mail', explorer: 'File Explorer',
  chat: 'Teams', terminal: 'Terminal', run: 'Run', win11: 'Windows 11', win10: 'Windows 10',
};

export function label(key: string) {
  return labels[key] ?? key.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase());
}
