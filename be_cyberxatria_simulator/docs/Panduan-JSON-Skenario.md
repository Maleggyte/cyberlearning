# Menyusun skenario dari JSON

Mulai dari [Template Skenario Umum Kosong](template-skenario-general.jsonc). Panduan pengisian dan contoh ada pada baris `//` di dalam file. Isi kolom wajib lalu impor file `.jsonc` melalui menu **Skenario → Impor JSON**.

Pilih **Contoh JSON** di panel skenario untuk mengunduh contoh yang bisa langsung diimpor. Dari **Panduan → Unduh Skema JSON**, simpan `scenario.schema.json` di folder yang sama dengan contoh supaya editor seperti VS Code bisa menampilkan saran properti dan nilai. Ubah `scenario_id` untuk membuat latihan baru. Mengimpor ulang ID lokal yang sama akan memperbarui latihan tersebut.

Gunakan **Impor JSON** untuk menjalankan hasil edit. Untuk mengambil kembali definisi lengkap dari latihan yang diimpor, pilih **Panduan → Unduh Skenario JSON**. **Unduh Evaluasi** menyimpan pengaturan evaluasi dan pemicu dari skenario aktif.

Contoh siap impor tersedia untuk [email phishing berpoin](skenario-coba-scoring.json) dan [email phishing tanpa poin](skenario-coba-nonscoring.json). Keduanya memakai sembilan email biasa, satu email latihan, dan pemicu yang sama. Email latihan dan halaman tujuannya memiliki `risk.id` yang sama sehingga laporan dari Mail atau Browser diproses melalui `risk_reported`. Mode berpoin memberi 30 poin saat membuka email latihan dan 70 poin saat melaporkan risiko. Mode tanpa poin menampilkan **Langkah Benar** saat tahap wajib selesai. Klik tautan dari Mail atau kunjungan ke URL yang sama di Browser memicu simulasi peringatan tanpa mengubah poin.

Kedua contoh memakai objek `evaluation`. Jika versi simulator menampilkan pesan **scoring_rules harus berupa objek JSON**, perbarui frontend dan backend ke versi yang mendukung `evaluation`, lalu muat ulang simulator. Gunakan satu format evaluasi per skenario.

## Bagian konfigurasi

| Bagian | Yang bisa diatur |
|---|---|
| `metadata` | Judul, konteks, kategori, tingkat kesulitan, estimasi waktu, tujuan, instruksi, dan pembahasan. `lab` menentukan jenis latihan dan mengaktifkan pencatatan langkah serta penilaian ulang di backend. |
| `os_version` dan `initial_desktop` | Tema Win 11 atau Win 10, aplikasi yang tersedia, jendela awal, fokus awal, ikon desktop, dan notifikasi. Isi `enabled_apps` dengan ID seperti `mail`, `browser`, `chat`, `explorer`, `terminal`, dan `run`. Jika `enabled_apps` dihilangkan, semua aplikasi tersedia. Isi `[]` jika latihan tidak memakai aplikasi desktop. |
| `apps_data.mail` | Pengirim, alamat email, subjek, isi, status baca, tautan, lampiran virtual, dan tombol latihan. |
| `apps_data.chat` | Kontak, status, pesan awal, tautan, file virtual, dan tombol per pesan. Pemicu dapat menambahkan pesan saat latihan berlangsung. |
| `apps_data.browser` | Halaman mock, URL, favorit, pengalihan, peringatan, unduhan virtual, tombol, dan formulir demo. `appearance` mengatur layout, tema, warna `#RRGGBB`, nama situs, teks login, serta bagian konten termasuk fragmen `html`. |
| `apps_data.explorer` | Folder, file virtual, dan pratinjau dokumen, lembar kerja, presentasi, atau gambar sesuai format. |
| `apps_data.terminal` dan `apps_data.security` | Direktori awal, teks Terminal, keluaran perintah virtual, pengaturan keamanan latihan, dan aktivitas yang dapat diperiksa. |
| `triggers` | Event, target, syarat, dan efek. Efek yang tersedia mencakup membuka aplikasi, menampilkan notifikasi, menambahkan pesan atau email, mengubah flag, memberi poin, dan menyelesaikan latihan. |
| `evaluation` | Pilih `mode: "scoring"` untuk latihan berpoin atau `mode: "non_scoring"` untuk latihan yang dinilai dari tindakan. Format lama `scoring_rules` tetap dapat diimpor. |

Gunakan `schema_version` bernilai `2.0` untuk skenario baru. Pertahankan bagian `browser`, `mail`, `chat`, `explorer`, dan `terminal` di `apps_data`. Aplikasi yang tidak dipakai dapat memakai data kosong seperti `"emails": []` atau `"contacts": []`.

## Interaksi yang bisa dipakai dalam latihan

| Aplikasi | Tindakan peserta | Target aturan dan pemicu |
|---|---|---|
| Mail | Baca, balas, hapus, laporkan email, buka tautan, dan unduh lampiran virtual. | `email_opened`, `email_replied`, `email_deleted`, dan `email_reported` memakai ID email. `email_link_clicked` memakai URL. |
| Browser | Navigasi tab, buka halaman latihan, ikuti pengalihan, pilih tombol, isi formulir demo, tanggapi peringatan, dan unduh file virtual. | `url_visited`, `browser_link_clicked`, `browser_popup_opened`, `warning_back`, `warning_ignored`, dan `website_reported` memakai URL. `form_submitted` memakai ID form. |
| Chat | Buka percakapan, balas, tandai, laporkan pesan, buka tautan, dan unduh lampiran virtual. | `chat_opened` dan `chat_replied` memakai ID kontak. `chat_flagged` dan `chat_reported` memakai ID pesan. `chat_link_clicked` memakai URL. |
| Explorer | Akses Downloads, buka dan periksa properti file, lihat pratinjau, serta laporkan file. | `file_downloaded`, `file_opened`, `file_inspected`, dan `file_reported` memakai nama file. |
| Terminal dan Run | Jalankan perintah virtual atau keluaran kustom dalam Terminal. Buka aplikasi simulator lewat Run. | `terminal_command` memakai ID perintah, misalnya `statusendpoint`. `app_opened` memakai ID aplikasi yang baru dibuka. |
| Keamanan Sistem | Periksa aktivitas, ubah pengaturan simulasi, dan laporkan aktivitas. | `security_checked` dan `security_reported` memakai ID item. `security_changed` memakai ID pengaturan dengan akhiran `:on` atau `:off`. |

Tombol yang dibuat di Mail, Chat, atau Browser memakai event `button_clicked` dengan ID tombol. Gunakan tindakan tersebut untuk latihan seperti verifikasi permintaan Chat, penanganan unduhan, triase endpoint, atau pemulihan file. Pilih media sesuai tujuan belajar dan gunakan alur yang sama untuk mode berpoin atau berdasarkan tahap.

### Tautan yang menghasilkan unduhan virtual

1. Masukkan URL halaman latihan ke `links[].url` di Mail atau `action_link` di Chat. Daftarkan alamat yang sama di `apps_data.browser.pages`.
2. Di halaman tujuan, isi `downloads` dengan metadata file seperti `name`, `kind`, `size`, dan `modified`. Untuk latihan file mencurigakan, gunakan contoh virtual `Pembaruan-Latihan.exe` dengan `kind: "Executable"` dan `is_suspicious: true`.
3. Setel `auto_download: true` untuk memulai unduhan saat halaman latihan berhasil dibuka. Jika peserta perlu memutuskan sendiri, gunakan tombol unduh bawaan dengan menghilangkan `auto_download` atau mengisinya dengan `false`.
4. Browser menyimpan hasil virtual ke `Downloads` di Explorer dan menghasilkan `file_downloaded`. Gunakan `file_inspected` atau `file_reported` untuk menilai respons aman. Membuka executable virtual yang ditandai mencurigakan memicu efek insiden simulator.

Unduhan latihan menambahkan entri file di desktop virtual. Sistem operasi peserta tidak menjalankan executable dari skenario.

### Risiko lintas aplikasi

Tambahkan `"risk": { "id": "verifikasi-palsu", "category": "phishing" }` ke email, pesan Chat, halaman Browser, file Explorer, atau metadata unduhan. Untuk lampiran Mail, taruh `risk` di objek `download`. Gunakan ID dan kategori yang sama jika beberapa benda mewakili satu risiko. Jenis lain yang tersedia adalah `malware`, `social-engineering`, dan `data-exposure`.

Saat peserta melaporkan item itu, simulator juga memproses `risk_reported` dengan target `verifikasi-palsu`. Satu aturan berpoin, tahap wajib, atau pemicu bisa dipakai lintas aplikasi. Gunakan `warning`, `is_suspicious`, atau pemicu khusus jika peserta perlu melihat peringatan saat membuka situs atau berkas virtual.

## Hubungkan tombol dengan tindakan

Tambahkan `buttons` pada halaman Browser, email, atau pesan Chat. ID tombol unik dalam satu skenario dan `target` merujuk pada ID yang sama. Label ditampilkan pada tombol. Varian yang tersedia adalah `primary` dan `secondary`.

```json
{
  "buttons": [
    { "id": "buka-tim-sat", "label": "Hubungi Tim SAT", "variant": "primary" }
  ]
}
```

Tambahkan pemicu berikut ke `triggers`. Jika memakai `enabled_apps`, pastikan `chat` ada di dalam daftar.

```json
{
  "id": "arahkan-ke-tim-sat",
  "event": "button_clicked",
  "target": "buka-tim-sat",
  "once": true,
  "actions": [
    { "type": "open_app", "app": "chat" },
    { "type": "set_flag", "key": "menghubungi_tim_sat", "value": true }
  ]
}
```

Tombol memakai aksi bawaan simulator. Halaman browser memakai komponen yang ditentukan di `appearance` dan formulir memakai akun demo.

## Kustomisasi HTML halaman Browser

Isi `apps_data.browser.pages[URL].appearance.html` dengan fragmen HTML untuk mengganti tampilan `body` dan `appearance.sections`. Gunakan tag struktural dan format teks tanpa atribut. Kontrol seperti tautan, tombol, dan formulir tetap berasal dari `links`, `buttons`, dan `form` di konfigurasi skenario, sehingga event dan poin tetap tercatat.

Warna diatur lewat `appearance.colors`. `appearance.copy` tetap mengatur teks login demo. Jika portal memerlukan login demo, isi HTML terlihat setelah peserta masuk.

## Urutan dan skor

- Pada `scoring`, isi `evaluation.maximum`, `evaluation.threshold`, dan `evaluation.rules`. `maximum` adalah batas poin dan `threshold` adalah ambang lulus.
- Pada `non_scoring`, cukup isi `mode` dan `required_steps` di dalam `evaluation`. Setiap tahap memakai `id`, `label`, `event`, dan `target` bila diperlukan. Semua tahap wajib diselesaikan dalam urutan bebas.
- Gunakan `triggers` untuk memberi umpan balik atau mengakhiri latihan secara otomatis. Pada `non_scoring`, aksi `finish` baru diproses setelah semua tahap wajib selesai. Peserta juga bisa memilih **Selesaikan latihan** setelah semua tahap terpenuhi.

- `when` menjalankan semua syarat yang tercantum sebagai satu rangkaian. Gunakan `event_seen` untuk langkah sebelumnya, `flag` untuk status, dan `score_at_least` atau `score_at_most` untuk batas skor.
- Aturan yang memakai `event` dinilai langsung. Aturan tanpa `event` dipanggil dengan aksi `award_rule` dari pemicu.
- `max_awards` menentukan berapa kali satu aturan dapat memengaruhi skor dalam satu sesi. Nilai bawaan adalah 1. Nilai yang dapat dipilih adalah 1 hingga 50.
- Pada `evaluation.mode: "scoring"`, atur poin langkah benar dengan `type: "positive"`. Untuk memberi umpan balik pada langkah salah, gunakan `type: "penalty"` dengan `points: 0`. Skor tidak berubah saat langkah salah.
- Skenario lama yang memakai `scoring_rules` tetap mengikuti nilai poin pada file asal.
- Aturan skor langsung berjalan sebelum pemicu pada event yang sama. Urutkan pemicu bersyarat sebelum pemicu cadangan karena aksi `finish` mengakhiri sesi. `event_seen` membaca tindakan yang sudah selesai sebelum event saat ini.

## Validasi sebelum dipakai

`GET /api/scenarios/schema` mengembalikan skema struktural yang sama dengan unduhan dari Panduan. `GET /api/scenarios/capabilities` memuat event, aksi, dan kondisi yang tersedia. Untuk memvalidasi melalui `POST /api/scenarios/validate`, kirim JSON standar. Impor template `.jsonc` di simulator, lalu gunakan **Unduh Skenario JSON** untuk memperoleh JSON tanpa komentar.

Kirim objek berisi `config` dan array `events` ke `POST /api/scenarios/preview` untuk mencoba urutan tindakan. Setiap entri `events` berisi `event` dan `target` jika diperlukan. Hasilnya memuat skor per langkah dan status akhir. Untuk katalog server, lihat [Skenario dari Cloudflare R2](R2-SCENARIOS.md).
