# Kasiro — Aplikasi Kasir Digital (Web-based POS)

> Dokumen ini adalah spesifikasi teknis & fungsional untuk pengembangan aplikasi kasir "Kasiro". Ditulis agar bisa langsung dipakai sebagai brief pengembangan oleh AI coding agent (mis. Google Antigravity) maupun developer manusia.

---

## 1. Branding

| | |
|---|---|
| **Nama Aplikasi** | **Kasiro** |
| **Asal Nama** | Gabungan kata "Kasir" + akhiran "-o" yang memberi kesan produk/aplikasi digital modern (mirip pola nama Xero, Gojek, Kasiro terdengar seperti brand POS asli) |
| **Tagline** | *"Simple. Fast. Yours."* — mencerminkan aplikasi personal, ringan, tanpa ribet login |
| **Alternatif nama** (jika ingin ganti) | Kasirku, NotaKilat, TokoPintar |
| **Palet warna** | Indigo `#4f46e5` → Emerald `#10b981` (gradasi), Putih `#ffffff` sebagai aksen |
| **Font rekomendasi** | Inter atau Poppins (Google Fonts) |

### Konsep Logo

Logo berbentuk **nota/struk** dengan tepi bawah bergerigi (khas kertas struk kasir), dilengkapi **badge checklist** hijau di sudut kanan bawah yang melambangkan transaksi sukses. Latar belakang menggunakan gradasi indigo → emerald agar terasa modern dan trustworthy.

File logo: `kasiro-logo.svg` (disertakan terpisah, siap dipakai sebagai favicon/asset).

![Kasiro Logo](kasiro-logo.svg)

---

## 2. Ringkasan Proyek

Kasiro adalah aplikasi kasir (Point of Sale) berbasis web untuk penggunaan pribadi/single-user, **tanpa fitur login** karena aplikasi hanya digunakan oleh satu orang (pemilik). Aplikasi terdiri dari 3 halaman utama yang dapat diakses lewat navigasi melayang (floating navbar) di bagian atas layar:

1. **Dashboard** — halaman transaksi kasir (jual-beli)
2. **Data Produk** — manajemen master data produk & stok
3. **Rekapitulasi** — laporan penjualan & export PDF

---

## 3. Tech Stack

| Layer | Teknologi |
|---|---|
| Frontend | HTML5 + JavaScript (ES6 Modules, vanilla JS — tanpa framework berat agar ringan) |
| Styling | Tailwind CSS (CDN untuk prototyping cepat, atau build via CLI/PostCSS untuk produksi) |
| Backend & Database | Firebase — **Cloud Firestore** (database utama, realtime) |
| Hosting (opsional) | Firebase Hosting |
| Autentikasi | **Tidak ada** (single-user, personal use) |
| Export PDF | `jsPDF` + `jsPDF-AutoTable` |
| Grafik laporan | `Chart.js` |
| Notifikasi UI | `SweetAlert2` atau `Toastify.js` (untuk konfirmasi hapus produk, notif checkout sukses, dll) |
| Icon | `Lucide Icons` atau `Heroicons` (cocok dengan Tailwind) |
| Format tanggal | `Day.js` |

---

## 4. Navigasi — Floating Top Navbar

Desain navigasi menggunakan **navbar melayang** (floating pill navbar) yang menempel di bagian atas, terpisah dari tepi layar (ada jarak/margin), dengan efek *glassmorphism* ringan.

**Spesifikasi visual:**
- Posisi: `fixed`, `top-4`, horizontal center (`left-1/2 -translate-x-1/2`)
- Bentuk: rounded full (`rounded-full`), shadow lembut (`shadow-lg`)
- Background: putih semi-transparan + `backdrop-blur-md` (`bg-white/70 backdrop-blur-md`)
- Isi: Logo Kasiro (kiri) + 3 menu (Dashboard, Data Produk, Rekapitulasi) dengan ikon + label
- Menu aktif diberi highlight pill berwarna gradasi indigo–emerald
- Responsive: di layar kecil, label teks disembunyikan, hanya ikon yang tampil

Contoh referensi class Tailwind:
```html
<nav class="fixed top-4 left-1/2 -translate-x-1/2 z-50
            bg-white/70 backdrop-blur-md shadow-lg rounded-full
            px-4 py-2 flex items-center gap-2">
  <!-- logo + menu items -->
</nav>
```

---

## 5. Halaman & Fitur Detail

### 5.1 Dashboard (Halaman Kasir)

Halaman inti tempat transaksi jual-beli berlangsung, layaknya mesin kasir digital.

**Fitur:**
- **Pilih produk**: pencarian produk (by nama/kode) atau grid produk yang bisa diklik langsung, data diambil realtime dari Firestore (`onSnapshot`)
- **Keranjang belanja**: menampilkan item yang dipilih, qty dapat ditambah/dikurangi (dengan validasi tidak melebihi stok tersedia)
- **Kalkulator otomatis**: subtotal per item, total belanja dihitung otomatis saat keranjang berubah
- **Input pembayaran**: field "uang dibayar", kembalian dihitung otomatis (`kembalian = bayar - total`)
- **Validasi**: tombol checkout non-aktif jika uang bayar kurang dari total atau keranjang kosong
- **Proses checkout**, saat tombol "Bayar / Selesaikan Transaksi" ditekan:
  1. Validasi stok tiap produk masih cukup
  2. Kurangi `stok` produk terkait di collection `products` (pakai Firestore transaction agar aman dari race condition)
  3. Simpan record transaksi baru ke collection `transactions`, termasuk kode unik tiap produk yang terjual (untuk tracking)
  4. Generate **nota digital**
  5. Kosongkan keranjang, siap transaksi berikutnya
- **Nota digital**: muncul sebagai modal/pop-up berisi kode transaksi, tanggal & waktu, daftar item (nama, qty, harga, subtotal), total, uang bayar, kembalian, serta logo Kasiro di header. Dilengkapi tombol "Cetak / Print" (pakai `window.print()` dengan CSS khusus print) dan opsional "Download sebagai gambar/PDF"

**Layout yang disarankan:** dua kolom — kiri: grid/list pencarian produk, kanan: keranjang + panel pembayaran (sticky).

---

### 5.2 Data Produk

Halaman manajemen master data produk.

**Field data produk:**
| Field | Tipe | Keterangan |
|---|---|---|
| `kode` | string | Kode unik produk (bisa auto-generate atau input manual), dipakai untuk tracking di dashboard |
| `nama` | string | Nama produk |
| `harga` | number | Harga per satuan |
| `satuan` | string | Satuan (pcs, kg, liter, box, dll) |
| `stok` | number | Jumlah unit tersedia |

**Fitur:**
- **Tabel produk** realtime (Firestore `onSnapshot`), menampilkan semua kolom di atas
- **Form tambah produk** (nama, harga, satuan, stok, kode)
- **Hapus produk** dengan dialog konfirmasi (SweetAlert2) agar tidak terhapus tidak sengaja
- **Stok otomatis berkurang** setiap kali produk tersebut terjual lewat halaman Dashboard — sinkron realtime karena keduanya membaca/menulis ke collection `products` yang sama
- *(Saran tambahan, opsional)*: fitur edit produk (ubah harga/stok) — belum diminta eksplisit tapi umumnya dibutuhkan bersamaan dengan fitur hapus

---

### 5.3 Rekapitulasi

Halaman laporan/reporting penjualan, murni untuk membaca data — tidak ada input transaksi di sini.

**Fitur:**
- **Filter periode**: harian / mingguan / bulanan / rentang tanggal custom
- **Ringkasan (summary cards)**: total pendapatan, total transaksi, produk terlaris
- **Tabel produk terjual**: nama produk, total qty terjual, total pendapatan per produk
- **Grafik** (Chart.js): misalnya bar chart pendapatan per produk atau line chart tren penjualan harian
- **Download laporan PDF**: tombol export menggunakan `jsPDF` + `jsPDF-AutoTable`, menghasilkan PDF berisi header logo Kasiro, periode laporan, tabel rincian, dan total

---

## 6. Struktur Data Firestore

### Collection: `products`
```json
{
  "kode": "BRG-001",
  "nama": "Kopi Sachet",
  "harga": 3000,
  "satuan": "pcs",
  "stok": 120,
  "createdAt": "<timestamp>"
}
```

### Collection: `transactions`
```json
{
  "kodeTransaksi": "TRX-20260826-0001",
  "tanggal": "<timestamp>",
  "items": [
    {
      "kodeProduk": "BRG-001",
      "namaProduk": "Kopi Sachet",
      "hargaSatuan": 3000,
      "qty": 2,
      "subtotal": 6000
    }
  ],
  "totalBelanja": 6000,
  "bayar": 10000,
  "kembalian": 4000
}
```

> `kodeProduk` pada setiap item transaksi inilah yang membuat penjualan tiap produk bisa **ditracking kembali** di Dashboard/Rekapitulasi.

---

## 7. Firestore Security Rules — Catatan Penting

Karena aplikasi **tidak memakai autentikasi**, perlu diperhatikan:
- Jika Firestore rules dibiarkan `allow read, write: if true`, data bisa diakses siapa saja yang tahu konfigurasi Firebase-nya — berisiko jika aplikasi di-hosting publik.
- Rekomendasi mitigasi (pilih salah satu, sesuai kebutuhan):
  - Hosting aplikasi secara privat (tidak di-share publik / pakai Firebase Hosting dengan akses terbatas)
  - Menambahkan **App Check** di Firebase untuk membatasi request hanya dari aplikasi resmi
  - Tetap membuat rules dasar (misalnya membatasi ukuran/field data yang boleh ditulis) walau tanpa auth pengguna

Contoh rules minimal:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /products/{docId} {
      allow read, write: if true; // catatan: tanpa auth, gunakan dengan hati-hati
    }
    match /transactions/{docId} {
      allow read, write: if true;
    }
  }
}
```

---

## 8. Struktur Folder Proyek (Disarankan)

```
kasiro/
├─ index.html          # redirect otomatis ke dashboard.html
├─ dashboard.html
├─ produk.html
├─ rekapitulasi.html
├─ /assets
│   ├─ kasiro-logo.svg
│   └─ favicon.ico
├─ /css
│   └─ style.css       # custom style tambahan di luar Tailwind
├─ /js
│   ├─ firebase-config.js   # inisialisasi Firebase app & Firestore
│   ├─ navbar.js            # komponen navbar melayang (reusable)
│   ├─ dashboard.js         # logic kasir, keranjang, checkout, nota
│   ├─ produk.js            # CRUD produk + realtime listener
│   ├─ rekapitulasi.js      # query laporan, chart, export PDF
│   └─ utils.js             # helper format rupiah, tanggal, generate kode transaksi
└─ package.json         # jika pakai build tool (Tailwind CLI, dsb.)
```

---

## 9. Alur Kerja Pengembangan (untuk AI Agent)

1. **Setup project**: inisialisasi Firebase project, aktifkan Firestore, siapkan Tailwind CSS
2. **Bangun navbar melayang** reusable di ketiga halaman, dengan highlight menu aktif
3. **Halaman Data Produk**: form tambah produk, tabel realtime, fitur hapus dengan konfirmasi
4. **Halaman Dashboard**: pencarian/pilih produk → keranjang → kalkulasi otomatis → checkout (kurangi stok + simpan transaksi) → generate nota digital
5. **Halaman Rekapitulasi**: query agregasi dari `transactions`, tampilkan tabel & grafik, tombol export PDF
6. **Polishing**: responsive design, animasi transisi halus, testing alur transaksi end-to-end (termasuk skenario stok habis)

---

## 10. Roadmap / Milestone

- [ ] **M1** — Setup Firebase + Tailwind + struktur folder
- [ ] **M2** — Navbar melayang + routing antar 3 halaman
- [ ] **M3** — Halaman Data Produk (CRUD dasar, realtime, hapus)
- [ ] **M4** — Halaman Dashboard (kasir, kalkulator, checkout, nota digital)
- [ ] **M5** — Halaman Rekapitulasi (laporan, grafik, export PDF)
- [ ] **M6** — Polishing UI/UX, responsive, testing menyeluruh

---

## 11. Catatan Tambahan

- Karena tanpa login, pastikan aplikasi tidak di-deploy di URL publik yang mudah ditemukan tanpa proteksi tambahan (lihat bagian 7).
- Kode transaksi (`kodeTransaksi`) sebaiknya digenerate otomatis dari kombinasi tanggal + nomor urut, contoh: `TRX-20260826-0001`.
- Kode produk (`kode`) sebaiknya unik dan divalidasi saat input agar tidak ada duplikat.
