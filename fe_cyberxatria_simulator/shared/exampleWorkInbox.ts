import { MTM_PORTAL_URL } from './mtmIdentity';
import type { EmailItem } from './scenario';

const workMessages: EmailItem[] = [
  {
    id: 'mail-work-review',
    from_name: 'Nadia Pratama',
    from_email: 'nadia.pratama@mtm.test',
    subject: 'Re: Draf agenda peninjauan proyek',
    preview: 'Saya geser pembahasan jadwal ke bagian awal agenda.',
    body: 'Halo,\n\nSaya geser pembahasan jadwal ke bagian awal agenda supaya tim Operasional bisa langsung memberi masukan. Ada waktu sekitar 15 menit di akhir untuk membahas hal lain.\n\nKalau ada yang perlu ditambahkan, kabari saya sebelum makan siang.\n\nNadia',
    time: '11:15',
    unread: true,
  },
  {
    id: 'mail-work-maintenance',
    from_name: 'Helpdesk TI MTM',
    from_email: 'it-helpdesk@mtm.test',
    subject: 'Pemeliharaan jaringan Jumat malam',
    preview: 'Wi-Fi kantor lantai 3 akan diperbarui mulai pukul 19.00 WIB.',
    body: 'Halo rekan-rekan,\n\nWi-Fi kantor lantai 3 akan diperbarui Jumat pukul 19.00–20.00 WIB. Koneksi bisa terputus beberapa menit selama pekerjaan berlangsung. Jaringan di lantai lain tetap tersedia.\n\nSalam,\nHelpdesk TI MTM',
    time: '10:55',
    unread: true,
  },
  {
    id: 'mail-work-expense',
    from_name: 'Finance MTM',
    from_email: 'finance@mtm.test',
    subject: 'Re: Klaim transportasi November',
    preview: 'Dokumen klaim sudah lengkap dan masuk jadwal pembayaran berikutnya.',
    body: 'Halo,\n\nDokumen klaim yang kamu kirim kemarin sudah lengkap. Finance memasukkannya ke jadwal pembayaran berikutnya. Saya akan kabari jika jadwalnya berubah.\n\nTerima kasih,\nRina',
    time: '10:28',
    unread: false,
  },
  {
    id: 'mail-work-meeting-room',
    from_name: 'Reservasi Ruang MTM',
    from_email: 'ruang.rapat@mtm.test',
    subject: 'Reservasi ruang Cendana dikonfirmasi',
    preview: 'Ruang Cendana tersedia pukul 13.30–14.00 untuk rapat Operasional.',
    body: 'Reservasi ruang Cendana untuk rapat Operasional sudah dikonfirmasi.\n\nWaktu: 13.30–14.00 WIB\nLokasi: Lantai 2, dekat lift timur\n\nMonitor ruangan sudah tersedia. Hubungi resepsionis bila perlu adaptor tambahan.',
    time: '10:04',
    unread: true,
  },
  {
    id: 'mail-work-notes',
    from_name: 'Rangga Putra',
    from_email: 'rangga.putra@mtm.test',
    subject: 'Catatan rapat koordinasi minggu ini',
    preview: 'Saya lampirkan rangkuman keputusan dan tindak lanjut rapat.',
    body: 'Halo tim,\n\nSaya lampirkan rangkuman rapat kemarin. Jadwal peninjauan draf tetap Jumat, dan daftar kebutuhan ruang diselesaikan hari Senin. Kalau ada catatan yang kurang, balas di utas ini ya.\n\nRangga',
    time: '09:47',
    unread: true,
    attachments: [{
      name: 'Catatan_Koordinasi.docx', size: '19 KB',
      download: {
        kind: 'Word Document', modified: '04/12/2026 09:40',
        preview: { pages: [[
          { type: 'heading', text: 'Catatan rapat koordinasi' },
          { type: 'paragraph', text: 'Ringkasan keputusan tim Operasional.' },
          { type: 'list', items: ['Peninjauan draf pada Jumat.', 'Daftar kebutuhan ruang diselesaikan hari Senin.'] },
        ]] },
      },
    }],
  },
  {
    id: 'mail-work-directory',
    from_name: 'Komunikasi Internal MTM',
    from_email: 'komunikasi@mtm.test',
    subject: 'Pembaruan direktori kantor',
    preview: 'Daftar kontak resepsionis dan fasilitas sudah diperbarui di intranet.',
    body: 'Pagi,\n\nDaftar kontak resepsionis dan fasilitas sudah diperbarui. Jika perlu nomor ruang atau sambungan telepon, direktori ada di portal internal MTM.\n\nTim Komunikasi Internal',
    time: '09:32',
    unread: false,
    links: [{ label: 'Buka portal internal MTM', url: MTM_PORTAL_URL }],
  },
  {
    id: 'mail-legit-1',
    from_name: 'HR MTM',
    from_email: 'hr@mtm.test',
    subject: 'Jadwal Townhall Q4 2026',
    preview: 'Townhall perusahaan berlangsung Jumat pukul 14.00 WIB.',
    body: 'Halo tim,\n\nTownhall Q4 2026 berlangsung Jumat pukul 14.00 WIB melalui Teams. Undangan sudah ada di kalender. Sesi tanya jawab dimulai setelah pembaruan dari tiap divisi.\n\nTerima kasih,\nHR MTM',
    time: '09:15',
    unread: false,
  },
  {
    id: 'mail-work-office-supplies',
    from_name: 'Layanan Kantor MTM',
    from_email: 'layanan.kantor@mtm.test',
    subject: 'Perlengkapan rapat sudah tersedia',
    preview: 'Spidol dan kertas catatan sudah diletakkan di lemari ruang rapat.',
    body: 'Halo tim,\n\nStok spidol, kertas catatan, dan map rapat sudah kami isi ulang di lemari ruang rapat lantai 2. Silakan ambil seperlunya.\n\nDewi, Layanan Kantor',
    time: '08:46',
    unread: true,
  },
  {
    id: 'mail-work-handover',
    from_name: 'Dimas Aditya',
    from_email: 'dimas.aditya@mtm.test',
    subject: 'Serah terima jadwal Jumat',
    preview: 'Saya di lokasi gudang sampai pukul 11.00 dan kembali setelahnya.',
    body: 'Pagi,\n\nSaya di lokasi gudang sampai pukul 11.00 untuk mengecek inventaris. Sari akan menangani permintaan yang masuk selama saya di sana. Kita bisa lanjut bahas draf setelah makan siang.\n\nDimas',
    time: '08:12',
    unread: false,
  },
];

export function exampleWorkInbox(scenarioEmail: EmailItem): EmailItem[] {
  const routineMail = workMessages.map(message => ({ ...message, is_phishing: false }));
  return [...routineMail, scenarioEmail].sort((a, b) => b.time.localeCompare(a.time));
}
