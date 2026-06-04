# CLAUDE.md — System Catering Manufacturing

> Dokumen ini adalah sumber kebenaran tunggal untuk project ini. Setiap perubahan arsitektur, keputusan teknis, dan status progress wajib diperbarui di sini.

---

## 1. Overview Project

**Nama Aplikasi:** Tuang — Sistem Catering Terpadu Manufacturing
**Tipe:** Internal Web Application (Intranet / LAN-based, bisa diakses via browser)
**Owner:** Departemen Business Support
**Target User:** Karyawan, Business Support Admin, Security/Petugas Makan, Manajemen

---

## 2. Latar Belakang & Pain Points

| # | Pain Point | Dampak |
|---|---|---|
| 1 | Karyawan antrian akhir tidak kebagian catering | Komplain, produktivitas turun, demotivasi |
| 2 | Indikasi ambil catering double (satu orang dua porsi) | Pemborosan anggaran, kekurangan stok |
| 3 | Karyawan makan di luar jadwal shift kerja | Data pesanan tidak akurat, selisih stok |
| 4 | Tamu / outsourcing tidak tercatat, catering tidak disiapkan | Vendor tidak bisa menyiapkan porsi yang benar |
| 5 | Business Support tidak mendapat informasi pemesanan makan tepat waktu | Vendor dipesankan terlalu mendadak atau terlalu banyak |

---

## 3. Solusi yang Diusulkan

**Sistem catering berbasis digital dengan:**
- **QR Code unik per karyawan** untuk validasi pengambilan makan (1 QR = 1 porsi per sesi makan)
- **Quota control real-time** — sistem tahu berapa sisa porsi dan memblokir ambil ganda
- **Manajemen shift & jadwal kerja** — hanya karyawan yang masuk hari/shift itu yang bisa klaim makan
- **Portal tamu/outsourcing** — Business Support input tamu, sistem generate QR sementara
- **Dashboard Business Support** — rekap harian, mingguan, notifikasi anomali
- **Laporan vendor** — rekap total porsi per hari dikirim otomatis ke vendor

---

## 4. Role & Akses

| Role | Kemampuan |
|---|---|
| **Super Admin** | Full akses, konfigurasi sistem, manajemen user |
| **Business Support Admin** | Manajemen karyawan, shift, tamu, laporan, konfigurasi menu |
| **Petugas Makan (Scanner)** | Scan QR, validasi klaim, lihat antrian real-time |
| **Karyawan** | Lihat jadwal makan, status klaim, histori |
| **Tamu / Outsourcing** | Akses terbatas: lihat QR makan yang diassign Business Support |

---

## 5. Tech Stack

### Frontend
| Teknologi | Versi | Alasan |
|---|---|---|
| **Next.js** | 14 (App Router) | Full-stack framework, SSR untuk performa, API routes built-in |
| **TypeScript** | 5.x | Type safety, mengurangi runtime error di sistem produksi |
| **Tailwind CSS** | 3.x | Rapid UI development, utility-first |
| **shadcn/ui** | latest | Komponen aksesibel, mudah dikustomisasi, tidak opinionated |
| **TanStack Query** | v5 | Server state management, caching, real-time refetch |
| **React Hook Form + Zod** | latest | Form handling + validasi schema yang type-safe |

### Backend
| Teknologi | Versi | Alasan |
|---|---|---|
| **Next.js API Routes** | 14 | Co-located dengan frontend, tidak perlu server terpisah |
| **Prisma ORM** | 5.x | Type-safe database access, migrations, seeding mudah |
| **NextAuth.js** | v5 (Auth.js) | Autentikasi robust, support credentials + session |
| **Zod** | latest | Validasi input API yang konsisten |

### Database
| Teknologi | Alasan |
|---|---|
| **PostgreSQL** | Relational, ACID compliant, cocok untuk data terstruktur karyawan/transaksi |

### Infrastruktur & Tools
| Teknologi | Alasan |
|---|---|
| **Docker + Docker Compose** | Portabel, mudah di-deploy di server perusahaan |
| **qrcode** (npm) | Generate QR code |
| **jsQR / html5-qrcode** | Scan QR dari kamera browser |
| **date-fns** | Manipulasi tanggal/shift |
| **Recharts** | Grafik dashboard laporan |

---

## 6. Arsitektur Aplikasi

```
d:\Codingku\
├── CLAUDE.md                    ← Dokumen ini
├── docker-compose.yml
├── .env.example
└── apps/
    └── web/                     ← Next.js App
        ├── prisma/
        │   ├── schema.prisma    ← Database schema
        │   └── seed.ts
        ├── src/
        │   ├── app/             ← Next.js App Router
        │   │   ├── (auth)/      ← Login, register
        │   │   ├── (dashboard)/ ← Business Support dashboard
        │   │   ├── (scanner)/   ← Halaman scan QR petugas
        │   │   ├── (employee)/  ← Portal karyawan
        │   │   └── api/         ← API routes
        │   │       ├── auth/
        │   │       ├── meals/
        │   │       ├── employees/
        │   │       ├── shifts/
        │   │       ├── guests/
        │   │       └── reports/
        │   ├── components/
        │   │   ├── ui/          ← shadcn/ui components
        │   │   ├── scanner/     ← QR scanner component
        │   │   └── dashboard/   ← Dashboard widgets
        │   ├── lib/
        │   │   ├── db.ts        ← Prisma client singleton
        │   │   ├── auth.ts      ← Auth.js config
        │   │   └── utils.ts
        │   └── types/
└── docs/                        ← Screenshot, mockup, meeting notes
```

---

## 7. Database Schema (Draft)

### Core Entities

```prisma
// Karyawan
model Employee {
  id          String   @id @default(cuid())
  employeeId  String   @unique   // NIK / ID karyawan
  name        String
  department  String
  position    String
  isActive    Boolean  @default(true)
  qrCode      String   @unique   // QR code permanen
  shifts      ShiftAssignment[]
  mealClaims  MealClaim[]
  createdAt   DateTime @default(now())
}

// Sesi Makan (misal: Makan Siang Shift Pagi, Makan Malam Shift Malam)
model MealSession {
  id          String   @id @default(cuid())
  name        String   // "Makan Siang", "Makan Malam"
  startTime   String   // "11:30"
  endTime     String   // "13:00"
  shiftType   String   // "PAGI", "SIANG", "MALAM"
  claims      MealClaim[]
}

// Klaim Makan (log setiap pengambilan)
model MealClaim {
  id            String      @id @default(cuid())
  employee      Employee    @relation(...)
  employeeId    String
  mealSession   MealSession @relation(...)
  mealSessionId String
  claimedAt     DateTime    @default(now())
  date          DateTime    // tanggal klaim
  scannedBy     String      // ID petugas scanner
  isGuest       Boolean     @default(false)
  notes         String?
  // Constraint: 1 employee, 1 session, 1 date = unique
  @@unique([employeeId, mealSessionId, date])
}

// Tamu / Outsourcing
model GuestMeal {
  id          String   @id @default(cuid())
  name        String
  company     String?
  purpose     String?
  qrCode      String   @unique
  date        DateTime
  mealSession String
  createdBy   String   // Business Support yang input
  isUsed      Boolean  @default(false)
  usedAt      DateTime?
}

// Shift Kerja
model Shift {
  id          String   @id @default(cuid())
  name        String   // "Shift 1", "Shift 2", "Shift 3"
  startTime   String
  endTime     String
  mealSessions String[] // ID meal sessions yang berlaku
}
```

---

## 8. Fitur Per Modul

### Modul 1: Autentikasi & Manajemen User
- [ ] Login dengan username/password (credentials)
- [ ] Role-based access control (RBAC)
- [ ] Session management dengan NextAuth.js
- [ ] Halaman manajemen user (Super Admin)

### Modul 2: Manajemen Karyawan & Shift
- [ ] CRUD karyawan (import CSV/Excel)
- [ ] Assignment shift per karyawan / per hari
- [ ] Generate / regenerate QR code karyawan
- [ ] Print QR code (individual / bulk)

### Modul 3: Manajemen Sesi Makan
- [ ] CRUD sesi makan
- [ ] Konfigurasi jam makan per shift
- [ ] Setting kuota makan per hari

### Modul 4: Scanner & Validasi Makan
- [ ] Halaman scanner QR (kamera browser)
- [ ] Validasi: apakah karyawan eligible makan hari ini
- [ ] Validasi: apakah sudah klaim di sesi ini (cegah double)
- [ ] Validasi: apakah dalam jam makan yang benar
- [ ] Feedback real-time: hijau (ok), merah (ditolak) + alasan

### Modul 5: Portal Tamu / Outsourcing
- [ ] Business Support input data tamu + tanggal + sesi makan
- [ ] Generate QR sementara untuk tamu
- [ ] QR tamu kadaluarsa setelah tanggal
- [ ] Notifikasi ke vendor saat tamu ditambah

### Modul 6: Dashboard & Laporan
- [ ] Ringkasan harian (total klaim, sisa kuota, anomali)
- [ ] Grafik tren konsumsi mingguan/bulanan
- [ ] Export laporan ke Excel / PDF
- [ ] Log audit semua transaksi scan

### Modul 7: Notifikasi
- [ ] Alert ke Business Support jika kuota hampir habis (80%)
- [ ] Ringkasan harian otomatis via email (opsional)
- [ ] Notifikasi anomali (scan di luar jam, dll)

---

## 9. Roadmap Development

### Phase 1 — Foundation (Minggu 1-2)
- [x] CLAUDE.md dibuat
- [x] Setup Next.js 16 project + TypeScript + Tailwind CSS
- [x] Setup PostgreSQL + Prisma 7 (adapter-based) + schema lengkap
- [x] Setup Docker Compose
- [x] Implementasi autentikasi (NextAuth.js v5 credentials)
- [x] Root layout + halaman Login
- [x] Dashboard layout + Sidebar dengan RBAC
- [x] Dashboard homepage dengan stats real-time
- [x] Prisma seed script (admin, Business Support, scanner + 5 sample karyawan)
- [x] TypeScript bersih 0 error, build sukses

### Phase 2 — Core Features (Minggu 3-4)
- [ ] Modul Manajemen Karyawan (CRUD + import)
- [ ] Modul Manajemen Shift
- [ ] Modul Sesi Makan
- [x] QR Code harian berbasis NIK (HMAC-signed, expired per hari)

### Phase 3 — Scanner & Validasi (Minggu 5)
- [x] Halaman scanner QR (kamera + input manual NIK)
- [x] Logic validasi: double claim, luar jadwal, shift check, QR invalid/kadaluarsa
- [x] Real-time feedback scan (warna hijau/merah + pesan)
- [x] Log klaim per NIK (Business Support dashboard, deteksi anomali double scan)

### Phase 4 — Tamu & Laporan (Minggu 6)
- [ ] Modul Tamu/Outsourcing
- [ ] Dashboard laporan
- [ ] Export Excel/PDF

### Phase 5 — Polish & Deploy (Minggu 7-8)
- [ ] UAT (User Acceptance Testing) dengan Business Support
- [ ] Perbaikan bug & feedback
- [ ] Dokumentasi user manual
- [ ] Deploy ke server perusahaan (Docker)

---

## 10. Keputusan Teknis & Catatan

| Tanggal | Keputusan | Alasan |
|---|---|---|
| 2026-06-01 | Pilih Next.js (App Router) sebagai full-stack framework | Mengurangi kompleksitas, satu repo, deployment lebih mudah |
| 2026-06-01 | Database: PostgreSQL + Prisma | ACID compliance penting untuk data transaksi makan, Prisma memberikan type safety |
| 2026-06-01 | QR scan via browser camera (tidak perlu hardware scanner khusus) | Hemat biaya, semua device modern support |
| 2026-06-01 | Auth: NextAuth.js credentials (bukan SSO) | Simplicity, tidak bergantung pada infrastruktur AD perusahaan |
| 2026-06-01 | Prisma 7 breaking change: URL datasource di prisma.config.ts, bukan schema.prisma | Migration dari Prisma ≤6 — URL sekarang di prisma.config.ts, client menggunakan `@prisma/adapter-pg` |
| 2026-06-01 | Next.js 16: `next build` tidak otomatis lint, Turbopack default bundler | Tidak ada perubahan konvensi routing App Router |

---

## 11. Environment Variables

```env
# .env.example
DATABASE_URL="postgresql://user:password@localhost:5432/Tuang"
NEXTAUTH_SECRET="generate-random-32-char-string"
NEXTAUTH_URL="http://localhost:3000"
```

---

## 12. Perintah Development

```bash
# Install dependencies
npm install

# Setup database
npx prisma migrate dev

# Seed data awal
npx prisma db seed

# Jalankan development server
npm run dev

# Build production
npm run build

# Docker (production)
docker-compose up -d
```

### Repository (GitHub)

- **URL:** https://github.com/mamanR77/TuangProject (branch utama: `main`)
- **TIDAK ikut ke repo** (di-`.gitignore` root, demi keamanan & karena data lokal):
  - `apps/web/.env` — `NEXTAUTH_SECRET`, `DATABASE_URL` (rahasia)
  - `apps/web/prisma/dev.db` — SQLite lokal (user seed + PIN plain-text)
  - `node_modules/`, `.next/`, `.claude/`, Prisma client generated (`apps/web/src/generated/`)
- **Setup setelah clone di mesin baru:**
  ```bash
  cd apps/web
  npm install
  # buat .env manual (lihat variabel di bagian 11)
  npx prisma migrate dev   # atau: npx prisma db push
  npx prisma db seed
  npm run dev
  ```
- Catatan: Prisma client di-generate ke `apps/web/src/generated/` (di-ignore) — jalankan `npx prisma generate` bila belum ada setelah clone.

---

## 13. Progress Log

| Tanggal | Update |
|---|---|
| 2026-06-01 | Project dimulai. CLAUDE.md dibuat. Tech stack ditetapkan. |
| 2026-06-01 | Phase 1 selesai: Next.js 16 + Prisma 7 + NextAuth v5 + Docker setup. Build production sukses. |
| 2026-06-02 | QR flow live: `/my-qr` (karyawan generate QR dari NIK), `/scan` (petugas scan kamera + manual), `/claims` (Business Support log per NIK + anomali detection). QR format: `Tuang:{NIK}:{YYYYMMDD}:{HMAC}`. |
| 2026-06-02 | Catering Order workflow live: Business Support buat pesanan → vendor konfirmasi penerimaan+edit qty → vendor konfirmasi kirim → checker verifikasi. Role VENDOR & CHECKER ditambahkan. |
| 2026-06-02 | Rebranding: SysCater → Tuang, HRGA → Business Support, role HRGA_ADMIN → BS_ADMIN. QR prefix SYSCATER → TUANG. |
| 2026-06-02 | Anti-fraud QR: NIK + PIN 6 digit. PIN disimpan plain text (admin bisa lihat di /employees). Rate limit 5x/10mnt. |
| 2026-06-02 | 3 tipe penerima: KARYAWAN, OUTSOURCING (NIK+PIN), TAMU (kode unik TAMU-XXXXXX dari /guests → /tamu). |
| 2026-06-02 | Phase 2 admin selesai: /employees (CRUD+PIN+QR), /shifts (kelola+assign), /meals, /users (Super Admin). |
| 2026-06-02 | FIX KRITIS: QR di-generate SERVER-SIDE (validate-employee/change-pin/scan return qrPayload). Sebelumnya client generate HMAC dgn secret fallback → "QR tidak autentik". Scanner manual mode pakai field manualNik (skip HMAC). |
| 2026-06-02 | FIX: layout.tsx hapus next/font/google (Geist) → font sistem. Google Fonts gagal fetch (no internet) bikin 500 di semua halaman setelah clear .next cache. |
| 2026-06-02 | E2E test PASS: generate QR (server-signed) → scan SUCCESS → scan kedua DOUBLE_CLAIM ditolak. Validasi shift + jam makan + anti-double semua berfungsi. |
| 2026-06-02 | SIMPLIFIKASI (per req owner): Shift dihapus dari alur scan. Karyawan terdaftar bebas ambil kapan saja. MealClaim.mealSessionId jadi opsional (auto-detect by jam, hanya label) + field `sequence` (pengambilan ke-N). Anti double-scan diganti guard 2 menit (TOO_SOON), pengambilan ke-2+ tetap dicatat & ditandai REPEAT. Menu Shift & Jadwal disembunyikan dari sidebar (page masih ada). |
| 2026-06-02 | Menu "Tamu & Outsourcing" → "Tamu". GuestMeal tambah picName & picDepartment (PIC tamu + dept). Outsourcing kini bagian data Employee (employeeType). |
| 2026-06-03 | Modul vendor dihapus (app internal-only). Alur order: BS buat → Finalisasi (SENT) → langsung antrian checker (tanpa vendor). Submit bisa Cetak PO (PDF, window.print) untuk dikirim manual ke vendor. |
| 2026-06-03 | Pesanan mingguan: modal Pesan/Edit Mingguan (grid sesi×hari×lokasi, prefill order existing utk edit, cell VERIFIED dikunci), Rekap Mingguan (monitoring + Finalisasi Semua draft sekaligus), Cetak PO Mingguan (PDF multi-hari). |
| 2026-06-03 | Edit pesanan: SENT & VERIFIED bisa diedit. Setiap EDIT_ORDER → status auto SENT (butuh verifikasi ulang). Tombol "Batalkan Finalisasi" (SENT→DRAFT). Edit VERIFIED pertahankan recvDetailJson sbg history → form checker prefill (tidak blank), badge "Perlu Cek Ulang". |
| 2026-06-03 | Model `AppSetting` (key-value) ditambah via `prisma db push`. Tab "Biaya" di /reports: harga flat per porsi (editable, key `cateringPricePerPortion`, API /api/settings GET/PUT), hitung biaya dari porsi diterima pesanan VERIFIED + export Excel sheet Biaya. |
| 2026-06-03 | Employee tambah field `entity` (default GMI; opsi GMI/GID/GAP/TG). Disesuaikan di /employees (kolom tabel, filter, form tambah & edit, import Excel + template) dan API employees (POST/PATCH/GET filter/bulk). |
| 2026-06-03 | Default PIN karyawan baru (tambah manual & import) = `123456` (sebelumnya random) agar tidak perlu informasikan satu per satu. `mustChangePin` tetap true (wajib ganti saat login pertama). |
| 2026-06-03 | FIX scanner: bug html5-qrcode `stop()` (throw sinkron "Cannot stop") & `AbortError` play() interrupted — diperbaiki dgn flag `started`/`cancelled` + `safeStop` (cek state, try/catch, .catch). |
| 2026-06-03 | Input NIK manual DIHAPUS dari scanner (rawan fraud: cukup tahu NIK orang lain). Hanya QR ber-HMAC diterima. Jalur `manualNik` di /api/scan juga dimatikan (tak bisa di-bypass via API). |
| 2026-06-03 | Modul Pos Security: role baru `SECURITY` (login security/security123) + model `GateCheck` (kedatangan catering di gerbang: jam auto, totalQty, sesi opsional, driverName, vehicleInfo, notes). Halaman `/gate` (grup `(security)`, input), API /api/gate-check GET/POST. Proxy routing SECURITY→/gate. |
| 2026-06-03 | Review kedatangan utk admin: halaman read-only `/arrivals` (grup dashboard, sidebar tetap) — filter rentang tanggal, ringkasan total porsi, tabel + export Excel. API gate-check GET dukung from/to. Menu sidebar "Kedatangan Catering" diarahkan ke /arrivals (BS/admin); security tetap input di /gate. |
| 2026-06-03 | Alur catering jadi 3 langkah: Pesanan BS → Pengecekan Security (gerbang) → Verifikasi Checker. Halaman checker kini fetch GateCheck per tanggal + tampilkan banner kedatangan gerbang (total + per sesi) dan kolom "Dibawa (Security)" di antara "BS Pesan" dan "Diterima (cek)". |
| 2026-06-03 | Gate page diubah: pilih shift dulu → muncul jumlah dipesan BS (fetch catering-orders) → input jumlah dibawa supir → status live Sesuai/Kurang/Lebih. GateCheck tambah `orderedQty` (snapshot pesanan saat dicatat, server-side). Status ditampilkan di riwayat /gate & review /arrivals (kolom Dipesan/Dibawa/Status + export Excel). |
| 2026-06-04 | FIX checker: API /api/gate-check GET izinkan role CHECKER (sebelumnya 403 → data security tak muncul di checker). Checker: label "Dibawa (Security)"→"Pengecekan Security"; tombol "Edit Verifikasi" utk pesanan VERIFIED (VERIFY backend izinkan status VERIFIED, prefill recvDetailJson lama); tombol "Cek & Verifikasi" dikunci + info "Security belum melakukan pengecekan" jika belum ada GateCheck utk sesi itu. |
| 2026-06-04 | Deteksi sesi makan saat scan diubah: ambil sesi dgn startTime terakhir yang sudah lewat (sesi sebelumnya), sampai jam mulai sesi berikutnya. Scan dini hari sebelum sesi pertama → ditarik ke sesi terakhir (shift malam) hari kemarin + tanggal operasional = kemarin. Ganti isWithinTimeRange/isAfterMidnightPortion di /api/scan. |
| 2026-06-04 | Snack untuk long-shift (12 jam): MealClaim tambah `claimType` (MEAL|SNACK), scanner punya toggle Makan/Snack (mode Kantin), anti-double & sequence per jenis. CateringOrder tambah `snackQty` (total per shift) — input di form harian, edit, mingguan (kolom Snack), tampil di kartu/rekap, ikut PO PDF harian & mingguan. Log Klaim tambah kolom Jenis (+ export). Klaim snack tidak dibatasi role (lenient, kontrol via jumlah pesanan). |
| 2026-06-04 | Security gate: input dipesan & dibawa dipisah Makan vs Snack (2 kotak besar + status masing-masing). GateCheck tambah mealQty/snackQty (dibawa) + orderedMeal/orderedSnack (snapshot). Checker: form verifikasi tambah input "Snack diterima" (vs snackQty dipesan, status Sesuai/Kurang/Lebih), CateringOrder tambah `recvSnack`; chip hasil cek VERIFIED tampilkan snack. Order snack-only bisa diverifikasi. |
| 2026-06-04 | Dashboard: snack masuk Rekap Porsi (sub-baris ↳ Snack per shift, tampil di semua shift bila ada snack hari itu; pengambilan snack dipisah dari makan via `claimType`), Hasil Pengecekan Penerimaan (snack diterima vs dipesan), dan feed Aktivitas (badge Makan/Snack berdasarkan sumber scan). |
| 2026-06-04 | Project di-push ke GitHub: https://github.com/mamanR77/TuangProject (branch `main`). `.gitignore` root dibuat — `.env`, `dev.db`, `node_modules`, `.next`, `.claude`, Prisma generated dikecualikan. Init git + commit awal (100 file). |

---

## 14. Kontak & Tim

| Role | Nama | Keterangan |
|---|---|---|
| Project Manager / Developer | Claude (AI) | Arsitektur, development, dokumentasi |
| Product Owner | Business Support Manager | Requirement, UAT, sign-off |
