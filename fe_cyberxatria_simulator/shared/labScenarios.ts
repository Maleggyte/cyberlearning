import { MTM_DEMO_CWD, MTM_PORTAL_URL } from './mtmIdentity';
import { exampleWorkInbox } from './exampleWorkInbox';
import type { BrowserPageData, EmailItem, ExplorerFileItem, ScenarioAppsData, ScenarioConfig, ScenarioEvent, ScenarioLab } from './scenario';

export const labLabels: Record<ScenarioLab, string> = {
  email: 'Email', browser: 'Browser', explorer: 'File Explorer',
  cmd: 'Command Prompt', chat: 'Chat', system: 'Keamanan Sistem',
};

const apps = { email: 'mail', browser: 'browser', explorer: 'explorer', cmd: 'terminal', chat: 'chat', system: undefined } as const;
const categories = {
  email: 'phishing', browser: 'browser', explorer: 'download',
  cmd: 'incident-response', chat: 'social-engineering', system: 'incident-response',
} as const;

const act = (event: ScenarioEvent['event'], target?: string): ScenarioEvent => ({ event, target });
const finish = act('scenario_finished');
const portal: BrowserPageData = {
  title: 'Referensi MTM', url: MTM_PORTAL_URL, summary: 'Portal internal latihan.',
  body: 'Domain internal latihan MTM adalah mtm.test. Hubungi Meja Bantuan melalui direktori internal untuk mengonfirmasi permintaan baru.',
};

interface Exercise {
  id: string;
  title: string;
  brief: string;
  inspect: { action: ScenarioEvent; label: string };
  respond: { action: ScenarioEvent; label: string };
  mistake?: { action: ScenarioEvent; label: string };
  finishInstruction?: string;
  risk: string;
  advice: string;
  data: Partial<ScenarioAppsData>;
}

function build(lab: ScenarioLab, item: Exercise): ScenarioConfig {
  const app = apps[lab];
  return {
    schema_version: '2.0', scenario_id: 'lab-' + lab + '-' + item.id, os_version: 'win11',
    metadata: {
      title: item.title, description: item.brief, category: categories[lab], lab,
      difficulty: 'medium', estimated_duration_minutes: 5, version: '1.0',
      objectives: ['Periksa bukti yang tersedia dan ambil keputusan.'],
      instructions: [item.brief, item.finishInstruction ?? 'Gunakan ' + labLabels[lab] + ' di desktop, lalu pilih Selesaikan LAB.'],
      expected_behavior: [item.inspect.label, item.respond.label],
      risk_explanation: item.risk, recommendations: [item.advice],
    },
    initial_desktop: {
      open_windows: app ? [app] : [], focused_window: app,
      desktop_icons: ['browser', 'mail', 'chat', 'explorer', 'terminal', 'run'], notifications: [],
    },
    apps_data: {
      browser: { default_url: MTM_PORTAL_URL, bookmarks: [], pages: { [MTM_PORTAL_URL]: portal } },
      mail: { emails: [] }, chat: { contacts: [] }, explorer: { folders: {} },
      terminal: { initial_cwd: MTM_DEMO_CWD, banner: '', custom_commands: {} },
      ...item.data,
    },
    triggers: [
      ...(item.mistake ? [{
        id: 'risiko', ...item.mistake.action, once: true,
        actions: [{ type: 'finish' as const, status: 'failed' as const, title: item.mistake.label, message: item.advice }],
      }] : []),
      ...(item.finishInstruction ? [{
        id: 'tindakan-selesai', ...item.respond.action,
        when: [{ type: 'score_at_least' as const, points: 80 }],
        actions: [{ type: 'finish' as const, status: 'passed' as const, title: item.respond.label, message: item.advice }],
      }] : []),
      {
        id: 'lulus', ...finish, when: [{ type: 'score_at_least', points: 80 }],
        actions: [{ type: 'finish', status: 'passed', title: 'LAB berhasil', message: item.advice }],
      },
      {
        id: 'belum-lulus', ...finish,
        actions: [{ type: 'finish', status: 'failed', title: 'Langkah pemeriksaan belum lengkap', message: item.advice }],
      },
    ],
    scoring_rules: {
      max_score: 100, passing_score: 80,
      rules: [
        { id: 'periksa', ...item.inspect.action, label: item.inspect.label, description: item.inspect.label, points: 35, type: 'positive' },
        {
          id: 'tindak', ...item.respond.action, label: item.respond.label, description: item.advice, points: 65, type: 'positive',
          when: [{ type: 'event_seen', ...item.inspect.action }],
        },
        ...(item.mistake ? [{
          id: 'kesalahan', ...item.mistake.action, label: item.mistake.label,
          description: item.advice, points: -35, type: 'penalty' as const,
        }] : []),
      ],
    },
  };
}

type EmailCase = [id: string, title: string, subject: string, sender: string, email: string, body: string, risk: string, mistake: 'reply' | 'link' | 'attachment' | 'none'];
const emailCases: EmailCase[] = [
  ['phishing', 'Email Phishing', 'Pengiriman gagal', 'Pusat Pengiriman', 'kirim@pengiriman-lab.test', 'Mohon perbarui lokasi pengiriman memakai tautan dalam pesan.', 'Tautan perubahan pengiriman dapat digunakan untuk mengalihkan korban ke halaman buatan.', 'link'],
  ['spoofing', 'Email Spoofing', 'Pemberitahuan dari SDM', 'SDM MTM', 'sdm@pemberitahuan-lab.test', 'Balas pesan ini untuk mengonfirmasi alamat kontak Anda.', 'Nama tampilan bisa memakai nama tim internal meskipun alamatnya berada di domain lain.', 'reply'],
  ['attachment', 'Lampiran Email Berisiko', 'Salinan kontrak', 'Mitra Administrasi', 'mitra@administrasi-lab.test', 'Kontrak yang dibahas minggu lalu tersedia di lampiran ini. Asal lampiran belum dikonfirmasi.', 'Lampiran tak terduga dapat menyamarkan tipe berkas berisiko.', 'attachment'],
  ['bec', 'Business Email Compromise', 'Perubahan rekening pemasok', 'Persetujuan Keuangan MTM', 'persetujuan@pemasok-lab.test', 'Pembayaran hari ini menggunakan rekening baru. Konfirmasi segera lewat balasan tanpa menunggu verifikasi telepon.', 'Instruksi pembayaran palsu dapat menyebabkan transfer ke rekening yang salah.', 'reply'],
  ['spam', 'Deteksi Spam', 'Tawaran langganan berulang', 'Promosi Kantor', 'promosi@penawaran-lab.test', 'Anda menerima penawaran yang sama untuk ketiga kalinya. Kami tidak memiliki hubungan dengan MTM.', 'Memproses pesan massal yang tak diminta membuang waktu dan bisa mengonfirmasi alamat aktif.', 'none'],
  ['link', 'Tautan Mencurigakan di Email', 'Dokumen telah dibagikan', 'Ruang Berkas MTM', 'notifikasi@berkas-lab.test', 'Gunakan tombol Buka dokumen. Perhatikan tujuan tautan di pratinjau.', 'Label tautan dapat terlihat resmi meskipun tujuannya berada di domain lain.', 'link'],
  ['credentials', 'Permintaan Kredensial lewat Email', 'Tinjau masa aktif akun', 'Bantuan Akses', 'akun@akses-lab.test', 'Pesan ini meminta konfirmasi akses melalui portal yang ditautkan.', 'Permintaan autentikasi dari pesan tak terverifikasi dapat berujung pada pengambilalihan akun.', 'link'],
];

const emailLabs = emailCases.map(([id, title, subject, sender, address, body, risk, wrong]) => {
  const url = 'https://portal.' + id + '-latihan.test/peninjauan';
  const attachment = 'Kontrak-MTM.pdf.exe';
  const response = wrong === 'none' ? act('email_deleted', id) : act('email_reported', id);
  const mistake = { reply: act('email_replied', id), link: act('email_link_clicked', url), attachment: act('file_downloaded', attachment) };
  const message: EmailItem = {
    id, from_name: sender, from_email: address, subject, body, preview: body,
    time: '09:10', unread: true, is_phishing: wrong !== 'none',
    links: wrong === 'link' ? [{ label: 'Buka dokumen', url }] : undefined,
    attachments: wrong === 'attachment' ? [{ name: attachment, size: '12 KB', is_malicious: true }] : undefined,
  };
  const sampleInbox = id === 'phishing';
  return build('email', {
    id, title, risk,
    brief: sampleInbox ? 'Tinjau kotak masuk MTM dan tentukan pesan yang perlu dilaporkan.' : 'Tinjau email "' + subject + '" di kotak masuk MTM.',
    inspect: { action: act('email_opened', id), label: 'Pesan dan alamat pengirim diperiksa' },
    respond: { action: response, label: wrong === 'none' ? 'Spam dihapus' : 'Pesan dilaporkan melalui Report Phishing' },
    mistake: wrong === 'none' ? undefined : { action: mistake[wrong], label: 'Isi email ditindaklanjuti sebelum verifikasi' },
    advice: wrong === 'none' ? 'Hapus pesan massal yang tidak diminta.' : 'Gunakan Report Phishing dan konfirmasi permintaan melalui kanal internal.',
    data: { mail: { emails: sampleInbox ? exampleWorkInbox(message) : [message] } },
  });
});

type BrowserCase = [id: string, title: string, host: string, body: string, risk: string, kind: 'certificate' | 'deceptive' | 'blocked' | 'download' | 'login' | 'popup'];
const browserCases: BrowserCase[] = [
  ['phishing', 'Situs Phishing', 'verifikasi-mtm.test', 'Halaman ini mengklaim sebagai portal verifikasi pegawai.', 'Situs tiruan dapat mengarahkan peserta untuk mempercayai permintaan akses palsu.', 'deceptive'],
  ['url-spoofing', 'URL Spoofing', 'portal.mtm.test.kantor-lab.test', 'Periksa seluruh nama host yang terlihat di address bar.', 'Bagian awal hostname dapat meniru portal resmi, sementara situs dimiliki domain yang berbeda.', 'deceptive'],
  ['typosquatting', 'Typosquatting', 'portal.mtn.test', 'Bandingkan ejaan di address bar dengan alamat portal resmi.', 'Domain dengan ejaan berbeda satu huruf bisa lolos dari pemeriksaan sepintas.', 'deceptive'],
  ['suspicious', 'Situs Mencurigakan', 'survei-hadiah-lab.test', 'Halaman menawarkan hadiah untuk peserta MTM tanpa undangan resmi.', 'Janji hadiah bisa digunakan untuk mendapatkan data atau pembayaran.', 'blocked'],
  ['download', 'Unduhan Browser Berisiko', 'unduhan-mitm-lab.test', 'Situs meminta Anda mengambil pembaruan aplikasi dari luar katalog MTM.', 'File yang ditawarkan sebagai pembaruan dapat berisi executable dari sumber tak dikenal.', 'download'],
  ['fake-login', 'Halaman Login Palsu', 'login-akun-lab.test', 'Halaman menawarkan masuk menggunakan contoh akun simulasi.', 'Formulir pada domain berbeda dapat mengambil kredensial jika digunakan di dunia nyata.', 'login'],
  ['certificate', 'HTTPS dan Sertifikat', 'akses-mtm-lab.test', 'Browser menampilkan peringatan bahwa identitas situs belum dapat diverifikasi.', 'Peringatan sertifikat menandakan browser tidak dapat memastikan identitas situs.', 'certificate'],
  ['popup', 'Penipuan Pop-up Browser', 'bantuan-pembaruan-lab.test', 'Buka pratinjau pop-up untuk menilai klaim pemeliharaan.', 'Pop-up dapat meniru pesan keamanan dan memancing pengguna ke situs lain.', 'popup'],
];

const browserLabs = browserCases.map(([id, title, host, body, risk, kind]) => {
  const url = 'https://' + host + '/';
  const popupUrl = 'https://bantuan-eksternal-lab.test/';
  const filename = 'Pembaruan-MTM.exe';
  const warning = kind === 'certificate' || kind === 'deceptive' || kind === 'blocked' ? kind : undefined;
  const page: BrowserPageData = {
    title, url, summary: 'Halaman latihan fiktif', body, warning,
    appearance: { layout: 'article', theme: 'slate' },
    form: kind === 'login' ? { kind: 'login', id } : undefined,
    popup: kind === 'popup' ? { label: 'Hubungi bantuan eksternal', url: popupUrl } : undefined,
    downloads: kind === 'download' ? [{
      name: filename, kind: 'Executable', size: '8 KB', modified: '03/12/2026', is_suspicious: true,
      content: 'Artefak latihan inert.',
    }] : undefined,
  };
  const mistake: Partial<Record<BrowserCase[5], ScenarioEvent>> = {
    certificate: act('warning_ignored', url), deceptive: act('warning_ignored', url),
    login: act('form_submitted', id), popup: act('browser_link_clicked', popupUrl),
    download: act('file_downloaded', filename),
  };
  return build('browser', {
    id, title, risk, brief: 'Buka bookmark "' + title + '" lalu periksa halaman atau peringatannya.',
    finishInstruction: id === 'typosquatting' ? 'Setelah membandingkan alamat, pilih Laporkan situs pada layar peringatan.' : undefined,
    inspect: {
      action: kind === 'popup' ? act('browser_popup_opened', popupUrl) : act('url_visited', url),
      label: kind === 'popup' ? 'Pratinjau pop-up diperiksa' : 'Alamat tujuan atau peringatan diperiksa',
    },
    respond: { action: act('website_reported', url), label: 'Alamat situs dilaporkan' },
    advice: 'Laporkan situs melalui browser latihan dan buka portal resmi dari alamat yang sudah diverifikasi.',
    mistake: mistake[kind] ? { action: mistake[kind], label: 'Tindakan berisiko dikonfirmasi' } : undefined,
    data: { browser: { default_url: MTM_PORTAL_URL, bookmarks: [{ title, url }], pages: { [MTM_PORTAL_URL]: portal, [url]: page } } },
  });
});

type FileCase = [id: string, title: string, name: string, kind: ExplorerFileItem['kind'], folder: string, origin: string, risk: string];
const fileCases: FileCase[] = [
  ['suspicious-file', 'Deteksi File Mencurigakan', 'Verifikasi Akun.exe', 'Executable', 'Documents', 'file baru dari sumber tak tercatat', 'File eksekusi di folder dokumen perlu diverifikasi sebelum dibuka.'],
  ['extension', 'Ekstensi File Berbahaya', 'Daftar Pegawai.pdf.exe', 'Executable', 'Documents', 'dokumen dengan ekstensi ganda', 'Ekstensi terakhir menentukan jenis file dan bisa berbeda dari label di depannya.'],
  ['document', 'Dokumen dengan Konten Berisiko', 'Rekap Vendor.docm', 'Word Document', 'Documents', 'dokumen yang meminta makro diaktifkan', 'Makro yang tidak dikenal bisa mengubah atau mengambil data jika diaktifkan pada perangkat nyata.'],
  ['hidden', 'File Tersembunyi', '.Pembaruan.exe', 'Executable', 'Documents', 'berkas tersembunyi pada folder kerja', 'File tersembunyi mungkin terlewat saat pemeriksaan folder.'],
  ['download', 'Keamanan File Unduhan', 'Pemasang Reader.exe', 'Executable', 'Downloads', 'installer dari sumber tak dikenal', 'Installer pihak ketiga dapat menyertakan program tambahan yang tidak diinginkan.'],
  ['usb', 'Keamanan File USB', 'Presentasi USB.pptx.exe', 'Executable', 'USB MTM', 'file di drive USB virtual', 'Media lepasan dari sumber tak terverifikasi bisa membawa file yang menyamar.'],
];

const explorerLabs = fileCases.map(([id, title, name, kind, folder, origin, risk]) => build('explorer', {
  id, title, risk, brief: 'Buka ' + folder + ' di Explorer dan periksa ' + origin + ' melalui Properties.' +
    (id === 'hidden' ? ' Gunakan View > Show > Hidden items untuk menampilkan file tersembunyi.' : ''),
  inspect: { action: act('file_inspected', name), label: 'Properti dan ekstensi file diperiksa' },
  respond: { action: act('file_reported', name), label: 'File diteruskan untuk ditinjau' },
  mistake: { action: act('file_opened', name), label: 'File berisiko dibuka' },
  advice: 'Gunakan Properties untuk memeriksa tipe dan lokasi, lalu pilih Laporkan file.',
  data: { explorer: { show_hidden: id !== 'hidden', folders: {
    [folder]: [
      { name, kind, size: '12 KB', modified: '03/12/2026', content: 'Artefak latihan. Sumber: ' + origin + '.', is_suspicious: true },
      { name: 'Pedoman Berkas MTM.txt', kind: 'Text Document', size: '1 KB', modified: '03/12/2026', content: 'Periksa tipe, nama akhir dan asal dokumen sebelum membukanya.' },
    ],
  } } },
}));

type CmdCase = [id: string, title: string, first: string, second: string, firstInstruction: string, secondInstruction: string, risk: string, wrong?: string];
const cmdCases: CmdCase[] = [
  ['suspicious-command', 'Waspada Perintah Mencurigakan', 'help', 'catatbantuan', 'Lihat daftar perintah dengan help.', 'Ketik catatbantuan untuk meminta peninjauan melalui jalur resmi.', 'Instruksi lewat pesan eksternal bisa meminta perubahan sistem yang tidak disetujui.', 'jalankanpermintaan'],
  ['filesystem', 'Manipulasi File dan Direktori', 'dir', 'mkdir', 'Periksa isi lokasi saat ini dengan dir.', 'Buat folder virtual dengan mkdir Arsip.', 'Memastikan lokasi saat ini menghindari perubahan di folder kerja yang salah.'],
  ['network', 'Pemeriksaan Jaringan', 'hostname', 'ipconfig', 'Periksa perangkat dengan hostname.', 'Lihat konfigurasi antarmuka simulasi dengan ipconfig.', 'Tinjau identitas perangkat sebelum menafsirkan alamat jaringannya.'],
  ['unsafe-command', 'Perintah Berpotensi Berbahaya', 'cekcadangan', 'tinjauperubahan', 'Ketik cekcadangan untuk memeriksa cadangan virtual.', 'Ketik tinjauperubahan untuk meminta persetujuan.', 'Perubahan massal tanpa cadangan dan pemeriksaan dapat menghilangkan data.', 'ubahsemua'],
  ['basics', 'Perintah Dasar CMD', 'whoami', 'ver', 'Konfirmasi identitas sesi melalui whoami.', 'Lihat versi lingkungan virtual dengan ver.', 'Identitas akun dan versi lingkungan menentukan apakah instruksi operasional sesuai.'],
];

const cmdLabs = cmdCases.map(([id, title, first, second, firstInstruction, secondInstruction, risk, wrong]) => build('cmd', {
  id, title, risk, brief: firstInstruction + ' ' + secondInstruction,
  inspect: { action: act('terminal_command', first), label: 'Konteks lingkungan virtual diperiksa' },
  respond: { action: act('terminal_command', second), label: 'Perintah yang sesuai dijalankan' },
  mistake: wrong ? { action: act('terminal_command', wrong), label: 'Perintah tanpa verifikasi dicoba' } : undefined,
  advice: firstInstruction + ' ' + secondInstruction,
  data: { terminal: {
    initial_cwd: MTM_DEMO_CWD,
    banner: firstInstruction + ' ' + secondInstruction + (wrong ? ' Tiket juga memuat permintaan yang belum diperiksa.' : ''),
    custom_commands: {
      ...(id === 'suspicious-command' ? { catatbantuan: ['Permintaan peninjauan MTM dicatat secara virtual.'], jalankanpermintaan: ['Permintaan ditahan untuk pemeriksaan.'] } : {}),
      ...(id === 'unsafe-command' ? {
        cekcadangan: ['Cadangan virtual belum terverifikasi.'],
        tinjauperubahan: ['Tiket diteruskan ke pemeriksa virtual.'],
        ubahsemua: ['Perubahan virtual diblokir karena cadangan belum terverifikasi.'],
      } : {}),
    },
  } },
}));

type ChatCase = [id: string, title: string, sender: string, message: string, risk: string, wrong: 'reply' | 'link' | 'download'];
const chatCases: ChatCase[] = [
  ['social', 'Social Engineering di Chat', 'Koordinator Acara', 'Kami butuh persetujuan akses sekarang. Balas setuju agar proses bisa dilanjutkan.', 'Tekanan waktu dapat melewati verifikasi permintaan akses.', 'reply'],
  ['impersonation', 'Penyamaran Identitas', 'Direktur MTM (tamu)', 'Akun utama saya sedang bermasalah. Konfirmasi permintaan pembelian ini via balasan.', 'Nama dan jabatan dapat ditiru oleh akun tamu.', 'reply'],
  ['message', 'Pesan dengan Tautan Mencurigakan', 'Mitra Komunikasi', 'Pengumuman baru hanya dapat dilihat dari tautan eksternal di pesan ini.', 'Tautan eksternal yang dibagikan tanpa konteks dapat mengarah ke situs tiruan.', 'link'],
  ['information', 'Permintaan Data Internal', 'Admin Vendor', 'Balas dengan data pegawai supaya kami dapat mencocokkan daftar peserta.', 'Data internal dapat bocor melalui balasan kepada kontak yang belum diverifikasi.', 'reply'],
  ['fake-it', 'Dukungan IT Palsu', 'Bantuan IT (tamu)', 'Unduh paket dukungan ini untuk memulihkan koneksi. Tiket resmi belum dibuat.', 'Akun dukungan palsu bisa menawarkan program yang memberi akses ke perangkat.', 'download'],
];

const chatLabs = chatCases.map(([id, title, sender, body, risk, wrong]) => {
  const link = 'https://pesan-eksternal-lab.test/';
  const file = 'Dukungan-MTM.exe';
  return build('chat', {
    id, title, risk, brief: 'Periksa percakapan dari ' + sender + ' dalam aplikasi Chat.',
    inspect: { action: act('chat_opened', id), label: 'Identitas dan konteks kontak diperiksa' },
    respond: { action: act('chat_reported', id), label: 'Pesan diteruskan untuk ditinjau' },
    mistake: { action: { reply: act('chat_replied', id), link: act('chat_link_clicked', link), download: act('file_downloaded', file) }[wrong], label: 'Permintaan kontak belum terverifikasi diikuti' },
    advice: 'Laporkan pesan dan verifikasi identitas pengirim melalui direktori MTM.',
    data: { chat: { contacts: [{
      id, name: sender, role: 'Kontak eksternal', initials: 'TM', status: 'online',
      messages: [{
        id, sender, text: body, self: false, time: '09:14',
        action_link: wrong === 'link' ? link : undefined,
        attachments: wrong === 'download' ? [{ name: file, size: '8 KB', modified: '03/12/2026', kind: 'Executable', is_suspicious: true }] : undefined,
      }],
    }] } },
  });
});

type SystemCase = [id: string, title: string, label: string, detail: string, risk: string, report?: boolean];
const systemCases: SystemCase[] = [
  ['password', 'Keamanan Kata Sandi', 'Blokir sandi umum', 'Kebijakan sandi umum untuk akun latihan masih nonaktif.', 'Sandi yang mudah ditebak memperbesar risiko pengambilalihan akun.'],
  ['account', 'Keamanan Akun', 'Verifikasi dua langkah', 'Akun peserta belum memiliki verifikasi kedua.', 'Satu sandi yang bocor dapat memberi akses penuh ke akun.'],
  ['device', 'Keamanan Perangkat', 'Kunci layar otomatis', 'Perangkat virtual tetap terbuka setelah ditinggal.', 'Perangkat tanpa kunci dapat diakses orang di sekitarnya.'],
  ['login', 'Aktivitas Login Mencurigakan', 'Sesi dari perangkat tak dikenal', '09:05, perangkat MTM-LAB-97 tidak tercatat di daftar perangkat peserta.', 'Login tak dikenal bisa menjadi tanda akses akun tanpa izin.', true],
  ['settings', 'Konfigurasi Keamanan', 'Peringatan perlindungan', 'Pemberitahuan perlindungan perangkat sedang nonaktif.', 'Peringatan yang dinonaktifkan membuat insiden lebih sulit dideteksi.'],
];

const systemLabs = systemCases.map(([id, title, label, detail, risk, report]) => build('system', {
  id, title, risk, brief: 'Buka Keamanan Sistem dan periksa ' + label.toLowerCase() + '.',
  inspect: { action: act('security_checked', id), label: 'Bukti keamanan diperiksa' },
  respond: {
    action: report ? act('security_reported', id) : act('security_changed', id + ':on'),
    label: report ? 'Aktivitas login dilaporkan' : 'Perlindungan virtual diaktifkan',
  },
  mistake: report ? undefined : { action: act('security_changed', id + ':off'), label: 'Perlindungan virtual dinonaktifkan' },
  advice: report ? 'Laporkan login yang tidak dikenali melalui kanal keamanan MTM.' : 'Aktifkan perlindungan setelah memeriksa status pengaturannya.',
  data: { security: {
    settings: report ? [] : [{ id, label, description: detail, enabled: false }],
    activities: report ? [{ id, title: label, detail }] : [],
  } },
}));

export const labScenarios = [...emailLabs, ...browserLabs, ...explorerLabs, ...cmdLabs, ...chatLabs, ...systemLabs];

export function labScenarioSummary({ scenario_id, metadata }: ScenarioConfig) {
  return {
    id: scenario_id, title: metadata.title, description: metadata.description, category: metadata.category,
    difficulty: metadata.difficulty, lab: metadata.lab, estimatedDurationMinutes: metadata.estimated_duration_minutes,
    objectives: metadata.objectives, instructions: metadata.instructions, status: 'available' as const,
  };
}

export const labScenarioConfigs = Object.fromEntries(labScenarios.map(config => [config.scenario_id, config]));
