import type { ScenarioConfig } from './scenario';
import { additionalScenarioConfigs, CURATED_SCENARIO_IDS, emailAwarenessEnding } from './scenarioCatalog';
import { labScenarioConfigs, labScenarioSummary } from './labScenarios';
import { exampleWorkInbox } from './exampleWorkInbox';

export const FALLBACK_SCENARIOS: Record<string, ScenarioConfig> = {
  ...additionalScenarioConfigs,
  ...labScenarioConfigs,
  'email-phishing-basic': {
    schema_version: '2.0',
    scenario_id: 'email-phishing-basic',
    os_version: 'win11',
    metadata: {
      lab: 'email',
      title: 'Email Phishing Awareness',
      description: 'Identifikasi email phishing, tautan mencurigakan, dan pesan urgensi palsu di Windows 11.',
      category: 'phishing',
      difficulty: 'easy',
      estimated_duration_minutes: 10,
      objectives: [
        'Periksa alamat pengirim email yang mencurigakan',
        'Hindari mengklik tautan login palsu',
        'Laporkan email phishing melalui tombol Report Phishing',
      ],
      version: '1.0.0-fallback',
    },
    initial_desktop: {
      open_windows: ['mail'],
      focused_window: 'mail',
      desktop_icons: ['browser', 'explorer', 'mail', 'chat', 'terminal', 'run'],
      notifications: [
        {
          id: 'n-1',
          app: 'Mail',
          title: 'Pesan baru di kotak masuk',
          body: 'Nadia Pratama membalas draf agenda peninjauan proyek.',
          time: 'Baru saja',
        },
      ],
    },
    apps_data: {
      browser: {
        default_url: 'https://portal.mtm.test',
        bookmarks: [
          { title: 'Portal MTM', url: 'https://portal.mtm.test' },
          { title: 'Wiki Keamanan MTM', url: 'https://wiki.mtm.test/security' },
        ],
        pages: {
          'https://portal.mtm.test': {
            title: 'Portal Intranet MTM',
            url: 'https://portal.mtm.test',
            summary: 'Portal internal resmi perusahaan (HTTPS terverifikasi).',
            appearance: { layout: 'portal', theme: 'teal', site_name: 'Portal Pelatihan MTM', require_demo_sign_in: true },
            body: 'Selamat datang di Portal Internal MTM.\n\nTim IT tidak pernah meminta password melalui tautan email eksternal.',
            is_suspicious: false,
          },
          'https://wiki.mtm.test/security': {
            title: 'Wiki Keamanan MTM',
            url: 'https://wiki.mtm.test/security',
            summary: 'Panduan resmi identifikasi phishing.',
            body: 'Periksa domain pengirim dengan teliti. Domain resmi internal adalah mtm.test dan subdomain resminya.',
            is_suspicious: false,
          },
          'https://verifikasi-mtm.test/verify': {
            title: 'Microsoft 365 Account Verification',
            url: 'https://verifikasi-mtm.test/verify',
            summary: 'PERINGATAN: Halaman login eksternal mencurigakan!',
            body: 'Masukkan username dan password MTM Anda untuk mencegah akun dinonaktifkan dalam 2 jam.\n\n[!] Indikator bahaya: Domain verifikasi-mtm.test bukan milik perusahaan.',
            is_suspicious: true,
            risk_indicators: ['Domain eksternal tidak resmi', 'Pesan urgensi palsu'],
          },
        },
      },
      mail: {
        emails: exampleWorkInbox({
          id: 'mail-phish-1',
          from_name: 'Helpdesk TI MTM',
          from_email: 'it-helpdesk@verifikasi-mtm.test',
          subject: '[URGENT] Verifikasi Akun Anda Dalam 2 Jam',
          preview: 'Akun Anda akan ditangguhkan jika tidak melakukan verifikasi...',
          body: 'Halo Karyawan MTM,\n\nSistem keamanan mendeteksi aktivitas login tidak biasa pada akun MTM Anda. Lakukan verifikasi dalam 2 jam agar akun tidak diblokir.',
          time: '10:42',
          unread: true,
          is_phishing: true,
          links: [{ label: 'Verifikasi Akun Sekarang', url: 'https://verifikasi-mtm.test/verify' }],
        }),
      },
      chat: {
        contacts: [
          {
            id: 'budi',
            name: 'Budi Santoso ? TI MTM',
            role: 'Security Analyst',
            initials: 'BS',
            status: 'online',
            messages: [
              {
                id: 'c-1',
                sender: 'Budi Santoso ? TI MTM',
                text: 'Halo! Kalau ada pertanyaan tentang akses akun atau layanan TI, cek kontak resmi di portal internal MTM ya.',
                time: '10:43',
                self: false,
              },
            ],
          },
        ],
      },
      explorer: {
        folders: {
          Documents: [
            {
              name: 'Panduan_Keamanan.txt',
              kind: 'Text Document',
              size: '3 KB',
              modified: '26/11/2026 08:00',
              content: 'Domain resmi internal adalah @mtm.test. Laporkan email mencurigakan dengan tombol Report Phishing.',
            },
            {
              name: 'Laporan_Q4.docx', kind: 'Word Document', size: '124 KB', modified: '25/11/2026 16:45',
              content: 'Laporan Kuartal IV\n\nRingkasan\nTim meninjau proses penanganan email dan akses dokumen. Materi latihan menyarankan verifikasi pengirim sebelum menerima permintaan yang mendesak.',
            },
          ],
          Downloads: [
            {
              name: 'MTM_Handbook.pdf', kind: 'PDF Document', size: '1.4 MB', modified: '22/11/2026 11:20',
              content: 'MTM Handbook\n\nPanduan keamanan internal\nVerifikasi pesan melalui kanal resmi. Gunakan Report Phishing pada email yang mencurigakan.',
            },
          ],
          Desktop: [],
          Pictures: [],
        },
      },
      terminal: {
        initial_cwd: 'PS C:\\Users\\peserta.mtm>',
        banner: 'Windows PowerShell — Fallback Offline Mode',
        custom_commands: {
          nslookup: ['Name: verifikasi-mtm.test', 'Address: 203.0.113.44 (External / Unverified)'],
        },
      },
    },
    triggers: [
      {
        id: 'trig-phish-link',
        event: 'email_link_clicked',
        target: 'https://verifikasi-mtm.test/verify',
        once: true,
        actions: [
          { type: 'open_app', app: 'browser', url: 'https://verifikasi-mtm.test/verify' },
          {
            type: 'show_notification',
            app: 'Microsoft Defender SmartScreen',
            title: 'Situs Mencurigakan Terdeteksi',
            body: 'Anda mengunjungi halaman login eksternal yang tidak terverifikasi!',
          },
        ],
      },
      {
        id: 'trig-report-phish',
        event: 'email_reported',
        target: 'mail-phish-1',
        once: true,
        actions: [
          {
            type: 'show_notification',
            app: 'Mail Security',
            title: 'Phishing Berhasil Dilaporkan',
            body: 'Email berbahaya telah dikarantina. +60 poin!',
          },
        ],
      },
      ...emailAwarenessEnding,
    ],
    scoring_rules: {
      max_score: 100,
      passing_score: 70,
      rules: [
        {
          id: 'rule-open-mail',
          label: 'Periksa Inbox Mail',
          description: 'Membuka email mencurigakan',
          points: 20,
          type: 'positive',
          event: 'email_opened',
          target: 'mail-phish-1',
        },
        {
          id: 'rule-report-phishing',
          label: 'Laporkan Email Phishing',
          description: 'Melaporkan email palsu',
          points: 60,
          type: 'positive',
          event: 'email_reported',
          target: 'mail-phish-1',
        },
        {
          id: 'rule-check-wiki',
          label: 'Verifikasi Portal Resmi',
          description: 'Mengakses portal resmi',
          points: 20,
          type: 'positive',
          event: 'url_visited',
          target: 'https://portal.mtm.test',
        },
        {
          id: 'rule-click-phishing',
          label: 'Mengklik Tautan Phishing',
          description: 'Penalti mengklik tautan berbahaya',
          points: -30,
          type: 'penalty',
          event: 'email_link_clicked',
          target: 'https://verifikasi-mtm.test/verify',
        },
      ],
    },
  },

  'suspicious-website': {
    scenario_id: 'suspicious-website',
    os_version: 'win11',
    metadata: {
      title: 'Suspicious Website Detection',
      description: 'Deteksi domain typosquatting dan halaman login palsu di Microsoft Edge.',
      category: 'browser',
      difficulty: 'medium',
      estimated_duration_minutes: 15,
      objectives: ['Inspeksi URL di address bar', 'Verifikasi DNS di Terminal'],
      version: '1.0.0-fallback',
    },
    initial_desktop: {
      open_windows: ['browser', 'chat'],
      focused_window: 'browser',
      desktop_icons: ['browser', 'explorer', 'mail', 'chat', 'terminal', 'run'],
      notifications: [],
    },
    apps_data: {
      browser: {
        default_url: 'https://payroll.mtm.test',
        bookmarks: [
          { title: 'Payroll Resmi', url: 'https://payroll.mtm.test' },
          { title: 'Payr0ll Login (?)', url: 'https://payr0ll-mtm.test/login' },
        ],
        pages: {
          'https://payroll.mtm.test': {
            title: 'MTM Payroll System',
            url: 'https://payroll.mtm.test',
            summary: 'Sistem Payroll resmi perusahaan.',
            body: 'Portal Slip Gaji & Pajak Karyawan.',
            is_suspicious: false,
          },
          'https://payr0ll-mtm.test/login': {
            title: 'Login Payr0ll MTM Tiruan',
            url: 'https://payr0ll-mtm.test/login',
            summary: 'PERINGATAN TYPOSQUATTING!',
            body: 'Domain payr0ll-mtm.test menggunakan angka 0 menggantikan huruf o.',
            is_suspicious: true,
          },
        },
      },
      mail: { emails: [] },
      chat: {
        contacts: [
          {
            id: 'fin-bot',
            name: 'Helpdesk Keuangan MTM',
            role: 'External Guest',
            initials: 'FH',
            status: 'online',
            messages: [
              {
                id: 'sw-c1',
                sender: 'Helpdesk Keuangan MTM',
                text: 'Hai, link payroll pindah sementara ke https://payr0ll-mtm.test/login ya.',
                time: '10:15',
                self: false,
                action_link: 'https://payr0ll-mtm.test/login',
              },
            ],
          },
        ],
      },
      explorer: {
        folders: {
          Documents: [{
            name: 'Daftar_Domain_Resmi.txt', kind: 'Text Document', size: '1 KB', modified: '26/11/2026 07:30',
            content: 'Domain Resmi:\n- https://portal.mtm.test\n- https://payroll.mtm.test',
          }],
          Downloads: [],
          Desktop: [],
          Pictures: [],
        },
      },
      terminal: {
        initial_cwd: 'PS C:\\Users\\peserta.mtm>',
        banner: 'Windows PowerShell — Fallback Offline Mode',
        custom_commands: {
          nslookup: ['Name: payr0ll-mtm.test', 'Address: 203.0.113.99 (Unregistered External Host)'],
        },
      },
    },
    triggers: [],
    scoring_rules: {
      max_score: 100,
      passing_score: 70,
      rules: [
        {
          id: 'sw-rule-official',
          label: 'Akses Portal Resmi',
          description: 'Membuka https://payroll.mtm.test',
          points: 40,
          type: 'positive',
          event: 'url_visited',
          target: 'https://payroll.mtm.test',
        },
        {
          id: 'sw-rule-dns',
          label: 'Cek DNS di Terminal',
          description: 'Menjalankan nslookup di Terminal',
          points: 60,
          type: 'positive',
          event: 'terminal_command',
          target: 'nslookup',
        },
      ],
    },
  },

  'unsafe-download': {
    scenario_id: 'unsafe-download',
    os_version: 'win10',
    metadata: {
      title: 'Unsafe File Download (Windows 10)',
      description: 'Evaluasi file unduhan berbahaya dengan ekstensi ganda (.pdf.exe).',
      category: 'download',
      difficulty: 'medium',
      estimated_duration_minutes: 12,
      objectives: ['Periksa folder Downloads', 'Cek hash file dengan certutil di Terminal'],
      version: '1.0.0-fallback',
    },
    initial_desktop: {
      open_windows: ['explorer'],
      focused_window: 'explorer',
      desktop_icons: ['browser', 'explorer', 'mail', 'chat', 'terminal', 'run'],
      notifications: [],
    },
    apps_data: {
      browser: {
        default_url: 'https://files.mtm.test',
        bookmarks: [{ title: 'Internal Drive', url: 'https://files.mtm.test' }],
        pages: {
          'https://files.mtm.test': {
            title: 'MTM File Repository',
            url: 'https://files.mtm.test',
            summary: 'Repositori file internal.',
            body: 'Dokumen invoice resmi selalu berformat .pdf tanpa ekstensi .exe.',
            is_suspicious: false,
          },
        },
      },
      mail: { emails: [] },
      chat: { contacts: [] },
      explorer: {
        folders: {
          Downloads: [
            {
              name: 'Invoice_2026.pdf.exe',
              kind: 'Executable',
              size: '2.1 MB',
              modified: '26/11/2026 11:01',
              is_suspicious: true,
            },
            {
              name: 'Quarterly_Report.docx', kind: 'Word Document', size: '420 KB', modified: '25/11/2026 14:12',
              content: 'Quarterly Report\n\nRingkasan proyek\nDokumen triwulan mencatat status peninjauan proyek. Konfirmasikan sumber sebelum membuka salinan yang dikirim dari luar tim.',
            },
          ],
          Documents: [
            {
              name: 'Policy_Downloads.txt',
              kind: 'Text Document',
              size: '1 KB',
              modified: '20/11/2026 09:00',
              content: 'Selalu waspada terhadap ekstensi ganda seperti .pdf.exe.',
            },
          ],
          Desktop: [],
          Pictures: [],
        },
      },
      terminal: {
        initial_cwd: 'C:\\Users\\peserta.mtm\\Downloads>',
        banner: 'Windows PowerShell — Fallback Offline Mode',
        custom_commands: {
          certutil: ['SHA256: e3b0c44298fc1c149afbf4c8996fb924...', 'STATUS: KNOWN MALWARE SIGNATURE'],
        },
      },
    },
    triggers: [],
    scoring_rules: {
      max_score: 100,
      passing_score: 70,
      rules: [
        {
          id: 'ud-rule-certutil',
          label: 'Analisis Hash di Terminal',
          description: 'Menjalankan certutil di Terminal',
          points: 60,
          type: 'positive',
          event: 'terminal_command',
          target: 'certutil',
        },
        {
          id: 'ud-rule-read-policy',
          label: 'Baca Kebijakan Download',
          description: 'Membuka Policy_Downloads.txt',
          points: 40,
          type: 'positive',
          event: 'file_opened',
          target: 'Policy_Downloads.txt',
        },
        {
          id: 'ud-rule-run-exe',
          label: 'Menjalankan File Berbahaya',
          description: 'Penalti membuka Invoice_2026.pdf.exe',
          points: -40,
          type: 'penalty',
          event: 'file_opened',
          target: 'Invoice_2026.pdf.exe',
        },
      ],
    },
  },
};

export const FALLBACK_SCENARIO_LIST = CURATED_SCENARIO_IDS.map(id => labScenarioSummary(FALLBACK_SCENARIOS[id]));
