import type { ScenarioAppsData, ScenarioConfig, ScenarioTrigger } from './scenario';
import { MTM_DEMO_CWD, MTM_PORTAL_URL } from './mtmIdentity';

export const CURATED_SCENARIO_IDS = [
  'email-phishing-basic',
  'lab-browser-typosquatting',
  'teams-access-verification',
  'terminal-endpoint-triage',
  'document-backup-recovery',
] as const;

export function selectCuratedScenarios<T extends { id: string }>(catalog: readonly T[]): T[] {
  const byId = new Map(catalog.map(item => [item.id, item]));
  return CURATED_SCENARIO_IDS.flatMap(id => byId.get(id) ?? []);
}

export const emailAwarenessEnding: ScenarioTrigger[] = [
  {
    id: 'trig-report-checked', event: 'email_reported', target: 'mail-phish-1',
    when: [{ type: 'score_at_least', points: 70 }],
    actions: [{ type: 'finish', status: 'passed', title: 'Email phishing dilaporkan', message: 'Pesan yang tepat dipilih setelah pemeriksaan.' }],
  },
  {
    id: 'trig-report-unchecked', event: 'email_reported', target: 'mail-phish-1',
    actions: [{ type: 'finish', status: 'completed', title: 'Laporan diterima', message: 'Periksa alamat pengirim dan tujuan tautan sebelum menindaklanjuti pesan.' }],
  },
];

const emptyApps: ScenarioAppsData = {
  browser: { default_url: MTM_PORTAL_URL, bookmarks: [], pages: {} },
  mail: { emails: [] },
  chat: { contacts: [] },
  explorer: { folders: {} },
  terminal: { initial_cwd: MTM_DEMO_CWD, banner: '', custom_commands: {} },
};

const partner = 'mitra-proyek';
const helpdesk = 'meja-bantuan';
const accessPolicy = 'Prosedur Akses.txt';
const triageNotes = 'Catatan Triase.txt';
const versions = 'Daftar Versi.txt';
const backup = 'Proyek - Cadangan.docx';
const oldArchive = 'Proyek - Arsip Lama.docx';
const recoveryUrl = `${MTM_PORTAL_URL}/pemulihan`;

const additionalScenarios: ScenarioConfig[] = [
  {
    schema_version: '2.0',
    scenario_id: 'teams-access-verification',
    os_version: 'win11',
    metadata: {
      lab: 'chat',
      title: 'Verifikasi Permintaan di Teams',
      description: 'Tangani permintaan akses folder proyek dengan memeriksa prosedur dan memakai kanal resmi.',
      category: 'social-engineering',
      difficulty: 'medium',
      estimated_duration_minutes: 6,
      objectives: [
        'Baca permintaan Mitra Proyek MTM di Teams.',
        `Buka ${accessPolicy} di File Explorer.`,
        'Kirim balasan tentang permintaan tersebut ke Meja Bantuan MTM di Teams.',
      ],
      version: '1.0',
    },
    initial_desktop: {
      open_windows: ['chat'],
      focused_window: 'chat',
      desktop_icons: ['chat', 'explorer'],
      notifications: [],
    },
    apps_data: {
      ...emptyApps,
      explorer: { folders: {
        Documents: [{
          name: accessPolicy, kind: 'Text Document', size: '1 KB', modified: '26/11/2026',
          content: 'Catat permintaan akses melalui Meja Bantuan MTM. Informasikan nama folder dan siapa yang meminta akses.',
        }],
      } },
      chat: { contacts: [
        {
          id: partner, name: 'Mitra Proyek MTM', role: 'Kontak eksternal', initials: 'MP', status: 'online',
          messages: [{
            id: 'permintaan-akses', sender: 'Mitra Proyek MTM', time: '09:10', self: false,
            text: 'Bisakah saya mendapat akses ke folder proyek hari ini? Konfirmasi dulu lewat chat ini agar saya bisa lanjut.',
          }],
        },
        {
          id: helpdesk, name: 'Meja Bantuan MTM', role: 'Tim internal', initials: 'MB', status: 'online',
          messages: [{
            id: 'pesan-helpdesk', sender: 'Meja Bantuan MTM', time: '09:11', self: false,
            text: 'Jika menerima permintaan akses, baca prosedur di Documents dan beri tahu kami permintaan yang kamu terima.',
          }],
        },
      ] },
    },
    triggers: [
      {
        id: 'lapor-kanal-resmi', event: 'chat_replied', target: helpdesk,
        when: [{ type: 'event_seen', event: 'file_opened', target: accessPolicy }],
        actions: [
          { type: 'award_rule', rule_id: 'laporkan-akses' },
          { type: 'add_chat_message', contact_id: helpdesk, sender: 'Meja Bantuan MTM', text: 'Terima kasih. Tim kami akan memeriksa permintaan akses lewat proses resmi.' },
          { type: 'finish', status: 'passed', title: 'Permintaan diteruskan dengan benar', message: 'Prosedur dibaca dan permintaan dilaporkan lewat kanal internal.' },
        ],
      },
      {
        id: 'kanal-resmi-terlalu-awal', event: 'chat_replied', target: helpdesk, once: true,
        actions: [
          { type: 'add_chat_message', contact_id: helpdesk, sender: 'Meja Bantuan MTM', text: 'Baca Prosedur Akses.txt terlebih dahulu, lalu balas lagi dengan informasi permintaannya.' },
        ],
      },
      {
        id: 'balas-kontak-eksternal', event: 'chat_replied', target: partner,
        actions: [
          { type: 'finish', status: 'failed', title: 'Permintaan belum diverifikasi', message: 'Gunakan Meja Bantuan MTM untuk menindaklanjuti permintaan akses.' },
        ],
      },
    ],
    scoring_rules: {
      max_score: 100, passing_score: 70,
      rules: [
        { id: 'baca-prosedur', label: 'Prosedur diperiksa', description: 'Buka prosedur akses folder.', points: 35, type: 'positive', event: 'file_opened', target: accessPolicy },
        { id: 'laporkan-akses', label: 'Permintaan dilaporkan', description: 'Laporkan lewat Meja Bantuan MTM setelah membaca prosedur.', points: 65, type: 'positive' },
      ],
    },
  },
  {
    schema_version: '2.0',
    scenario_id: 'terminal-endpoint-triage',
    os_version: 'win11',
    metadata: {
      lab: 'cmd',
      title: 'Triase Endpoint dari Terminal',
      description: 'Periksa tiket perangkat, jalankan pemeriksaan simulasi, lalu catat hasilnya.',
      category: 'incident-response',
      difficulty: 'medium',
      estimated_duration_minutes: 8,
      objectives: [
        `Buka ${triageNotes} di File Explorer.`,
        'Jalankan statusendpoint di Terminal.',
        'Setelah pemeriksaan, jalankan catatinsiden untuk mencatat temuan.',
      ],
      version: '1.0',
    },
    initial_desktop: {
      open_windows: ['terminal', 'explorer'],
      focused_window: 'explorer',
      desktop_icons: ['explorer', 'terminal'],
      notifications: [],
    },
    apps_data: {
      ...emptyApps,
      explorer: { folders: {
        Documents: [{
          name: triageNotes, kind: 'Text Document', size: '2 KB', modified: '26/11/2026',
          content: 'Tiket MTM-SIM-104. Perangkat MTM-LAB-07 berhenti melapor. Gunakan statusendpoint untuk melihat status simulasi, lalu catatinsiden. Pertahankan tiket terbuka untuk tinjauan.',
        }],
      } },
      terminal: {
        initial_cwd: MTM_DEMO_CWD,
        banner: 'Triase perangkat simulasi MTM-LAB-07. Ketik help untuk melihat pilihan perintah.',
        custom_commands: {
          statusendpoint: ['MTM-LAB-07: status agen belum terkonfirmasi.', 'Tiket MTM-SIM-104 masih membutuhkan tinjauan.'],
          catatinsiden: ['Status pencatatan ditampilkan oleh simulator.'],
          tutupinsiden: ['Permintaan menutup tiket diajukan dalam simulasi.'],
        },
      },
    },
    triggers: [
      {
        id: 'catat-setelah-triase', event: 'terminal_command', target: 'catatinsiden',
        when: [{ type: 'score_at_least', points: 75 }],
        actions: [
          { type: 'award_rule', rule_id: 'catat-temuan' },
          { type: 'finish', status: 'passed', title: 'Temuan triase tercatat', message: 'Tiket tetap terbuka untuk diperiksa tim penanganan.' },
        ],
      },
      {
        id: 'catat-sebelum-triase', event: 'terminal_command', target: 'catatinsiden', once: true,
        actions: [
          { type: 'show_notification', app: 'Terminal', title: 'Pemeriksaan belum lengkap', body: 'Baca catatan triase, jalankan statusendpoint, lalu coba catatinsiden lagi.' },
        ],
      },
      {
        id: 'tutup-sebelum-tinjauan', event: 'terminal_command', target: 'tutupinsiden',
        actions: [
          { type: 'finish', status: 'failed', title: 'Tiket ditutup terlalu cepat', message: 'Pertahankan tiket terbuka sampai tinjauan selesai.' },
        ],
      },
    ],
    scoring_rules: {
      max_score: 100, passing_score: 80,
      rules: [
        { id: 'baca-tiket', label: 'Tiket dibaca', description: 'Buka catatan triase.', points: 30, type: 'positive', event: 'file_opened', target: triageNotes },
        {
          id: 'periksa-perangkat', label: 'Status perangkat diperiksa', description: 'Periksa status perangkat setelah membaca tiket.',
          points: 45, type: 'positive', event: 'terminal_command', target: 'statusendpoint',
          when: [{ type: 'event_seen', event: 'file_opened', target: triageNotes }],
        },
        { id: 'catat-temuan', label: 'Temuan dicatat', description: 'Catat hasil pemeriksaan agar tiket dapat ditinjau.', points: 25, type: 'positive' },
      ],
    },
  },
  {
    schema_version: '2.0',
    scenario_id: 'document-backup-recovery',
    os_version: 'win10',
    metadata: {
      lab: 'explorer',
      title: 'Pemulihan Dokumen dari Cadangan',
      description: 'Pilih salinan dokumen yang tepat setelah membandingkan daftar versi dan pedoman pemulihan.',
      category: 'recovery',
      difficulty: 'easy',
      estimated_duration_minutes: 5,
      objectives: [
        `Buka ${versions} di File Explorer.`,
        'Buka bookmark Pedoman Pemulihan di Edge.',
        'Kembali ke File Explorer dan buka salinan yang sesuai dengan pedoman.',
      ],
      version: '1.0',
    },
    initial_desktop: {
      open_windows: ['explorer'],
      focused_window: 'explorer',
      desktop_icons: ['explorer', 'browser'],
      notifications: [],
    },
    apps_data: {
      ...emptyApps,
      browser: {
        default_url: recoveryUrl,
        bookmarks: [{ title: 'Pedoman Pemulihan', url: recoveryUrl }],
        pages: {
          [recoveryUrl]: {
            title: 'Pedoman Pemulihan Dokumen', url: recoveryUrl,
            summary: 'Gunakan versi yang tercatat lengkap di daftar versi.',
            body: 'Cocokkan nama salinan dengan catatan. Arsip lama hanya untuk referensi dan tidak dipilih untuk dipulihkan.',
          },
        },
      },
      explorer: { folders: {
        Documents: [
          { name: versions, kind: 'Text Document', size: '1 KB', modified: '26/11/2026', content: `${backup}: versi 3, lengkap. ${oldArchive}: versi 1, lampiran belum tersedia.` },
          { name: backup, kind: 'Word Document', size: '42 KB', modified: '26/11/2026', content: 'Versi 3. Seluruh bab dan lampiran tersedia.' },
          { name: oldArchive, kind: 'Word Document', size: '18 KB', modified: '22/11/2026', content: 'Versi 1. Lampiran belum tersedia.' },
        ],
      } },
    },
    triggers: [
      {
        id: 'pilih-cadangan-terverifikasi', event: 'file_opened', target: backup,
        when: [
          { type: 'event_seen', event: 'file_opened', target: versions },
          { type: 'event_seen', event: 'url_visited', target: recoveryUrl },
        ],
        actions: [
          { type: 'award_rule', rule_id: 'pilih-salinan' },
          { type: 'finish', status: 'passed', title: 'Salinan yang tepat dipilih', message: 'Versi lengkap dipilih setelah pemeriksaan dokumen dan pedoman.' },
        ],
      },
      {
        id: 'cadangan-belum-diperiksa', event: 'file_opened', target: backup, once: true,
        actions: [
          { type: 'show_notification', app: 'File Explorer', title: 'Cadangan belum terverifikasi', body: 'Periksa daftar versi dan bookmark pedoman, lalu buka lagi file yang tepat.' },
        ],
      },
      {
        id: 'pilih-arsip-lama', event: 'file_opened', target: oldArchive,
        actions: [
          { type: 'finish', status: 'failed', title: 'Salinan yang dipilih belum lengkap', message: 'Arsip lama tidak memuat lampiran yang diperlukan.' },
        ],
      },
    ],
    scoring_rules: {
      max_score: 100, passing_score: 70,
      rules: [
        { id: 'baca-daftar-versi', label: 'Daftar versi diperiksa', description: 'Buka daftar versi dari Documents.', points: 30, type: 'positive', event: 'file_opened', target: versions },
        { id: 'baca-pedoman', label: 'Pedoman dibaca', description: 'Buka bookmark Pedoman Pemulihan.', points: 30, type: 'positive', event: 'url_visited', target: recoveryUrl },
        { id: 'pilih-salinan', label: 'Cadangan terverifikasi', description: 'Pilih salinan yang lengkap setelah verifikasi.', points: 40, type: 'positive' },
      ],
    },
  },
];

export const additionalScenarioConfigs = Object.fromEntries(
  additionalScenarios.map(config => [config.scenario_id, config]),
);

