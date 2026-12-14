# CyberXatria Simulator Backend

Repo ini berisi API skenario pada Cloudflare Workers dan layanan browser jarak jauh untuk membuka situs publik di dalam simulator. Antarmuka Next.js berada di [repo frontend](../fe_cyberxatria_simulator/).

`src/` berisi API skenario, `browser/` berisi layanan browser, `shared/` berisi kontrak skenario, dan `docs/` berisi template admin.

## Jalankan lokal

Gunakan Node.js 22 atau lebih baru. Dari root repo ini, jalankan:

```powershell
npm.cmd run install:app
npm.cmd run dev
```

Backend tersedia di `http://127.0.0.1:8790`. Setelah frontend dijalankan, buka simulator lewat `http://127.0.0.1:3000/`. Di Windows, layanan browser memakai Microsoft Edge yang terpasang di host. Untuk menjalankan tes API dan penilaian, gunakan `npm.cmd test`.

Jika port frontend berubah, sesuaikan `SIMULATOR_WEB_ORIGIN` di backend. Jika port backend berubah, atur `SIMULATOR_WEB_PORT` di sini dan `SIMULATOR_BACKEND_URL` di frontend.

## Deploy

Gunakan `npm run deploy:api` untuk menerbitkan API Worker. Jalankan layanan browser dengan `npm start` dari root repo ini di host browser. Atur `SIMULATOR_UPSTREAM` ke alamat Worker dan `SIMULATOR_WEB_ORIGIN` ke URL frontend yang dibuka peserta. Arahkan permintaan `/api/*` dari frontend ke gateway backend. [Panduan layanan browser](browser/README.md)

Untuk menyajikan hasil build statis frontend melalui gateway lokal, isi `SIMULATOR_FRONTEND_ASSETS` dengan path absolut ke folder `out-portable` dari checkout frontend sebelum menjalankan `npm run dev`, lalu buka port `8790`.

## Katalog bersama untuk Scenario Admin

Tambahkan binding R2 bernama `SCENARIO_BUCKET` pada Worker dan arahkan binding itu ke bucket skenario. Simpan token admin yang kuat sebagai secret Worker dengan `npx wrangler secret put SCENARIO_ADMIN_TOKEN`. Untuk pengembangan lokal, konfigurasi binding yang sama dan simpan token pengembangan dalam `.dev.vars`.

Panel `/admin/` di frontend meminta token saat admin membuka katalog. API katalog menyimpan hingga 100 skenario dalam `scenarios/catalog.json` dengan batas 2 MiB. Simpan lokal dan preview tetap bisa digunakan saat R2 belum dikonfigurasi.

Saat mengubah kontrak skenario di `shared/`, sinkronkan file terkait ke folder frontend. Skenario di `test/fixtures` mendukung tes regresi API. [Panduan JSON skenario](docs/Panduan-JSON-Skenario.md)

Untuk mengubah skenario bawaan **Email Phishing Awareness**, edit [email-phishing-basic.json](src/modules/scenarios/email-phishing-basic.json). Daftar email ada di `apps_data.mail.emails`.
