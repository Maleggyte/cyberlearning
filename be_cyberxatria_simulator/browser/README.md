# Browser publik di Simulator SAT

Peserta membuka simulator lewat satu URL. Situs publik dirender di server dan tampil di tab Browser simulator. Browser meneruskan klik, ketikan, dan gulir ke halaman tersebut. Halaman latihan tetap dilayani oleh Worker skenario.

## Jalankan lokal di Windows

Ikuti [panduan backend](../README.md). Jalankan frontend dan backend dari repo masing-masing. Layanan browser lokal menggunakan Microsoft Edge yang sudah terpasang di Windows.

## Akses peserta dari jaringan

Deploy build dan API skenario seperti biasa. Jalankan layanan browser pada host Node dan pasang reverse proxy HTTPS dengan autentikasi peserta di depan layanan itu. Layanan mendengarkan di loopback. Ganti URL contoh dengan alamat simulator yang dibuka peserta (`SIMULATOR_WEB_ORIGIN`) dan alamat Worker yang melayani build dan API (`SIMULATOR_UPSTREAM`).

### Windows PowerShell

```powershell
$env:SIMULATOR_WEB_ORIGIN = 'https://simulator.example.org'
$env:SIMULATOR_UPSTREAM = 'https://worker.example.org'
npm.cmd start
```

### Linux

```sh
cd browser
npm ci
npx playwright install --with-deps chromium
SIMULATOR_WEB_ORIGIN=https://simulator.example.org SIMULATOR_UPSTREAM=https://worker.example.org npm start
```

Host Linux menggunakan Chromium dalam sandbox. Jalankan host browser dengan akun tanpa hak istimewa dan batasi akses jaringan host ke layanan privat. Gateway meneruskan halaman simulator serta API dari Worker, dan menangani `/api/public-browser` pada origin yang dibuka peserta.

Sesi situs publik terpisah per tab dan berakhir saat tab ditutup, setelah lima menit tanpa aktivitas, atau setelah satu jam. Mode ini mendukung situs publik HTTP/HTTPS di port standar yang memiliki alamat IPv4. Tautan atau tombol yang membuka situs publik lewat klik pengguna diteruskan ke tab simulator yang aktif. Pop-up otomatis, unduhan publik, serta unggah file diblokir. Unduhan simulasi SAT tetap ditangani oleh skenario.
