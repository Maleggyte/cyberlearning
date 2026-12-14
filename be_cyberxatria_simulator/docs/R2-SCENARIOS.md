# Katalog LAB dari Cloudflare R2

Backend membaca objek `scenarios/catalog.json` jika Worker memiliki binding `SCENARIO_BUCKET`. Tambahkan bucket milik deployment ke konfigurasi Wrangler.

Lihat [Panduan JSON Skenario](Panduan-JSON-Skenario.md) untuk menyusun dan menguji definisi latihan.

```json
{
  "r2_buckets": [
    { "binding": "SCENARIO_BUCKET", "bucket_name": "nama-bucket-anda" }
  ]
}
```

Isi objek berupa array konfigurasi skenario lengkap. Ikuti komentar pengisian di [Template Skenario Umum](template-skenario-general.jsonc), lalu unggah konfigurasi sebagai JSON standar. Beri setiap skenario `scenario_id` unik dan isi `metadata.lab` dengan `email`, `browser`, `explorer`, `cmd`, `chat`, atau `system`. Untuk latihan Keamanan Sistem, isi `apps_data.security.settings` dan `apps_data.security.activities` serta hubungkan aksinya ke aturan penilaian.

Validasi setiap konfigurasi dengan `POST /api/scenarios/validate` sebelum mengunggah katalog melalui akun Cloudflare yang mengelola bucket. Worker membaca hingga 100 konfigurasi dengan batas 2 MiB per katalog. Skenario yang tidak lolos validasi atau memakai ID bawaan dilewati. Worker memperbarui cache setelah satu menit. `GET /api/scenarios` menampilkan lima skenario bawaan dan `GET /api/scenarios?source=custom` menampilkan skenario dari R2. Setiap sesi yang dimulai tetap menggunakan versi konfigurasi yang dibaca saat sesi itu dibuat.

R2 menyimpan konfigurasi skenario. Sesi, aktivitas, dan hasil penilaian memakai penyimpanan memori backend yang sudah ada.
