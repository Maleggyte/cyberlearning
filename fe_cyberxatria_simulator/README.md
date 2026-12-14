# CyberXatria Simulator Frontend

Antarmuka Next.js untuk simulator Security Awareness Training. Jalankan [repo backend](../be_cyberxatria_simulator/) agar daftar skenario, penilaian, dan Browser situs publik tersedia.

`app/` berisi antarmuka, `public/` berisi aset, dan `shared/` berisi kontrak skenario.

## Jalankan lokal

Gunakan Node.js 22 atau lebih baru. Setelah backend berjalan di `127.0.0.1:8790`, jalankan dari root repo ini:

```powershell
npm.cmd run install:app
npm.cmd run dev
```

Buka `http://127.0.0.1:3000/`. Next.js meneruskan `/api/*` ke backend. Jika alamat backend berbeda, atur `SIMULATOR_BACKEND_URL` sebelum menjalankan atau membangun frontend. Untuk menjalankan tes frontend, gunakan `npm.cmd test`.

## Scenario Admin

Buka `/admin/` pada alamat frontend yang sama dengan simulator. Isi **Judul & Konten** dengan memilih aplikasi dan menambahkan konten yang diperlukan. Susun kartu di **Event & Flow** dengan drag & drop atau tombol tambah dan urutkan. Lanjut ke **Uji & Simpan** untuk menguji alur, memilih penilaian, menjalankan preview desktop, atau menyimpan ke menu **Skenario** pada browser tersebut.

Editor impor membuka `public/template-skenario-kosong.json` secara bawaan. Isi konten, konfigurasi platform, dan penilaian sebelum mengimpor. **Opsi lanjutan** menyediakan contoh enam email yang siap diimpor dan `public/template-skenario-general.jsonc` yang berisi panduan lengkap. Saat template lengkap di `docs/` repo backend berubah, salin versi terbaru ke `public/` repo ini agar isi keduanya sinkron.

Di **Judul & Konten**, gunakan **Platform simulator** dan **Pengaturan layar awal** untuk mengatur Windows serta menyertakan profil Android atau iOS. Profil menentukan aplikasi yang tersedia, ikon layar utama sesuai urutan `home_apps`, dan aplikasi awal melalui `start_app`. Urutan ikon bisa diubah di Editor JSON. Simulator Windows membaca `os_version` dan `initial_desktop`. Saat simulator mobile dikembangkan, gunakan ID aplikasi dan event yang sama agar `apps_data`, `triggers`, dan `evaluation` bisa dipakai bersama. Pratinjau di admin saat ini tersedia untuk Windows.

Gunakan **Katalog R2** untuk menerbitkan skenario kepada peserta di browser lain. Katalog membutuhkan binding bucket dan token admin pada backend. Skenario yang dipublikasikan masuk ke daftar skenario saat simulator dimuat ulang.

## Deploy

Pada hosting dengan server Next.js, isi `SIMULATOR_BACKEND_URL` dengan alamat layanan browser backend sebelum build. Konfigurasikan `SIMULATOR_WEB_ORIGIN` di backend dengan alamat yang dibuka peserta.

Untuk hosting statis, atur `SIMULATOR_STATIC_EXPORT=1` sebelum menjalankan build. Hasilnya tersedia di `out-portable/`. Pada domain yang menyajikan hasil build itu, arahkan `/api/*` ke layanan browser backend melalui reverse proxy.

Saat mengubah kontrak skenario, sinkronkan file terkait di `shared/` frontend dan backend.

## Desktop opsional

Untuk membuat paket Windows, pasang dependensi frontend dan backend dari checkout ini. Jalankan `desktop/package.ps1` dari repo frontend. Gunakan `-BackendPath` untuk memberi path ke root repo backend dari checkout lain.
