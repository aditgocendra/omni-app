# Product Requirements Document (PRD)

## Omni Dashboard Web Application

**Target Audience:** AI Agent / Full-Stack Engineer\
**Project Name:** `omni-app`\
**Version:** 1.1.0\
**Status:** Ready for Implementation\
**Created Date:** 2026-10-18\
**Updated Date:** 2026-12-23

---

## 1. Executive Summary & Vision

Aplikasi **Omni Dashboard** adalah platform dashboard omni-channel modern yang dirancang untuk memantau, mengelola gudang dan pesanan, dan menganalisis pesanan dari berbagai kanal (seperti Marketplace Shopee, TikTok, Offline dan sistem CRM) dalam satu antarmuka terpadu.

Dokumen ini berfungsi sebagai panduan spesifikasi teknis dan implementasi utama bagi **AI Agent** yang bertugas membangun sistem dengan standar kode bersih (_Clean Code_), modular (_DRY - Don't Repeat Yourself_), berkinerja tinggi, dan menggunakan arsitektur **Backend-for-Frontend (BFF)** berbasis SvelteKit 3.

---

## 2. Tech Stack & Dependencies

| Layer                           | Teknologi                                          | Spesifikasi & Catatan                                                                                                                                                                                  |
| :------------------------------ | :------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Runtime & Package Manager**   | Bun                                                | Runtime JavaScript/TypeScript performa tinggi & package manager utama (`bun install`, `bun run dev`, `bun x`). Gunakan satu lockfile konsisten saat build Docker                                       |
| **Framework**                   | SvelteKit 3 (`@sveltejs/kit` `^3.0.0`)             | Target patch aman `>= 3.4.1` (terbaru `3.5.3`). Semua konfigurasi berada di `vite.config.ts` (tanpa `svelte.config.js`), **tanpa flag `experimental`**, dan **tanpa Remote Functions (`*.remote.ts`)** |
| **Production Adapter**          | `@sveltejs/adapter-node` / `@sveltejs/adapter-bun` | Ganti `@sveltejs/adapter-auto` sebelum deploy Docker (rilis terbaru: `adapter-node@6.0.7` atau `adapter-bun@1.0.3`)                                                                                    |
| **Build Tool**                  | Vite 8 (`^8.3.0`)                                  | Dengan `@sveltejs/vite-plugin-svelte` `^7.2.0`                                                                                                                                                         |
| **Language**                    | TypeScript 6 (`^6.0.3`)                            | Strict type checking (`strict: true`), Zero `any`                                                                                                                                                      |
| **CSS & Styling**               | Tailwind CSS 4 (`^4.3.0`)                          | Terintegrasi lewat `@tailwindcss/vite` `^4.3.0` (CSS-first config, tanpa `tailwind.config.ts`)                                                                                                         |
| **UI Component Library**        | `shadcn-svelte` (`bits-ui` `^2.20.2`)              | Berbasis Bits UI & `tailwind-variants` (`^3.3.1`). Dashboard Shell menggunakan template resmi **`sidebar-07`**                                                                                         |
| **Icons**                       | `@lucide/svelte` (`^1.69.0`)                       | Icon pack tunggal (jangan duplikasi dengan `lucide-svelte`)                                                                                                                                            |
| **Date Utilities**              | `@internationalized/date` (`^3.12.4`)              | Untuk komponen tanggal/filter                                                                                                                                                                          |
| **Theming**                     | `mode-watcher`                                     | Light/Dark mode detection & toggle tanpa layout shift                                                                                                                                                  |
| **Internationalization (i18n)** | Custom Svelte 5 Runes State                        | Tipe-aman (typesafe), Default: **English (`en`)**, Sekunder: **Indonesian (`id`)**                                                                                                                     |
| **State Management**            | Svelte 5 Runes (`^5.57.1`)                         | Wajib dibungkus dalam `class` + `setContext`/`getContext` di `src/lib/state/` (aman SSR)                                                                                                               |
| **Fonts**                       | Poppins & Geist Sans                               | **Poppins** (Headlines) & **Geist Sans** (Body & Labels). Izinkan di CSP `font-src` / `style-src` atau self-host                                                                                       |

---

## 3. Design System & Theming

### 3.1 Color Palette

Aplikasi memiliki tema Light Mode dan Dark Mode dengan palet warna khusus sesuai spesifikasi berikut:

- **Light Mode:**
  - `background`: `#F8FAFD` (Soft Cool White / Canvas)
  - `foreground`: `#0F172A` (Slate 900)
  - `card`: `#FFFFFF`
  - `card-foreground`: `#0F172A`
  - `border`: `#E2E8F0` (Slate 200)
  - `muted`: `#F1F5F9`
  - `muted-foreground`: `#64748B` (Slate 500)
  - `primary`: `#2563EB` (Blue 600)
  - `primary-foreground`: `#FFFFFF`

- **Dark Mode:**
  - `background`: `#0F172A` (Deep Slate / Navy)
  - `foreground`: `#F8FAFC` (Slate 50)
  - `card`: `#1E293B` (Slate 800)
  - `card-foreground`: `#F8FAFC`
  - `border`: `#334155` (Slate 700)
  - `muted`: `#1E293B`
  - `muted-foreground`: `#94A3B8` (Slate 400)
  - `primary`: `#3B82F6` (Blue 500)
  - `primary-foreground`: `#0F172A`

### 3.2 Typography Tokens

- **Headline Font (`font-heading`):** `Poppins, sans-serif`
  - Digunakan untuk: H1-H6, Card Titles, Dialog Titles, Modal Headings, KPI Metric Numbers.
  - Weights: `500` (Medium), `600` (SemiBold), `700` (Bold).
- **Body & Label Font (`font-sans`):** `Geist, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
  - Digunakan untuk: Paragraph text, Table cells, Input fields, Badges, Tooltips, Navigation links, Button labels.
  - Weights: `400` (Regular), `500` (Medium).

### 3.3 Responsive Breakpoints

Desain harus adaptif secara fluid pada:

- **Mobile (< 768px):** Hamburger drawer navigation, single-column dashboard cards, horizontal scrollable tables, swipeable tabs.
- **Tablet (768px - 1023px):** Collapsible compact sidebar / bottom bar, 2-column grid layout.
- **Desktop (>= 1024px):** Fixed or expandable full sidebar, multi-column dashboard grid (3-4 columns), full data tables.

---

## 4. Internationalization (i18n) Architecture

- **Default Language:** English (`en`)
- **Secondary Language:** Indonesian (`id`)
- **Struktur File Lokalisasi:**
  - `src/lib/i18n/locales/en.json` (Sumber utama string bahasa Inggris)
  - `src/lib/i18n/locales/id.json` (Terjemahan bahasa Indonesia)
- **Persistensi:** Bahasa tersimpan di `localStorage` dan Cookie agar konsisten saat refresh dan SSR.
- **Fitur Pengalih Bahasa:** Dropdown Switcher (Icon Globe) di header dengan bendera/kode `EN` dan `ID`.

---

## 5. Reusable Component Guidelines (DRY & Clean Code)

Untuk mematuhi prinsip **DRY (Don't Repeat Yourself)** dan **Clean Architecture**, patuhi aturan komponen berikut:

1. **Atomic & Reusable Core Components (`src/lib/components/ui/`):**
   - Komponen dasar diambil/di-generate melalui `shadcn-svelte` (Button, Input, Card, Badge, Dialog, DropdownMenu, Avatar, Table, Tooltip, Sheet, Skeleton).
   - Jangan menduplikasi styling tombol atau input di berbagai halaman. Selalu bungkus dalam variant shadcn.

2. **Composite / Shared Components (`src/lib/components/` & `src/lib/components/common/`):**
   - **Dashboard Shell Foundation (`sidebar-07`):**
     - Diinstal menggunakan perintah instalasi resmi:

       ```bash
       bun x shadcn-svelte@latest add sidebar-07
       ```

     - Terdiri dari komponen block modular:
       - `app-sidebar.svelte`: Sidebar utama yang menampung application brand header (`Sidebar.Header` dengan icon `GalleryVerticalEnd`, nama brand, dan versi), grup menu navigasi kanal, serta profil pengguna. (Catatan: `team-switcher` ditiadakan demi arsitektur dashboard yang ringkas dan terfokus).
       - `nav-main.svelte`: Navigasi link hirarkis dengan icon dan state aktif.
       - `nav-user.svelte`: Profil pengguna di bagian bawah sidebar dengan dropdown menu.

   - `Header.svelte`: Navigasi atas yang menyatukan `SidebarTrigger`, `Breadcrumb`, Global Search bar, Theme Toggle (Light/Dark), dan Language Switcher (EN/ID).
   - `MetricCard.svelte`: Komponen kartu statistik seragam (Title, Value, Change %, Icon, Trend Chart Sparkline).
   - `DataTable.svelte`: Wrapper tabel dengan pagination, sorting, search filter, dan empty state terpadu.
   - `EmptyState.svelte`: Tampilan konsisten saat tidak ada data.

3. **Clean Code, Strict TypeScript & Svelte 5 Conventions:**
   - **Aturan Ketat TypeScript (Zero `any` & Dilarang Mematikan Linter):**
     - **Dilarang keras menggunakan tipe data `any`** di seluruh berkas proyek (`.ts`, `.svelte`).
     - Gunakan `Component` (dari `svelte`) untuk props Icon atau Komponen dinamis: `icon?: Component` atau `icon?: Component<{ class?: string }>`.
     - Gunakan `unknown` atau generic types yang aman bila menangani data dinamis/bercabang (seperti dictionary i18n atau generic record), disertai type narrowing dan casting aman (`(current as Record<string, unknown>)[key]`).
     - Pada snippet props (seperti child snippet Bits UI / shadcn-svelte), gunakan inferensi alami Svelte 5 `{#snippet child({ props })}` tanpa memaksakan anotasi `Record<string, any>`.
     - **Dilarang keras mematikan linter atau compiler warning menggunakan komentar `eslint-disable`** (seperti `// eslint-disable-next-line @typescript-eslint/no-explicit-any`). Semua isu tipe data harus diselesaikan secara arsitektural dan tepat guna.
   - **Gunakan Svelte 5 Runes:**
     - Gantilah `let x` reaktif dengan `$state(initialValue)`.
     - Gantilah `$:` dengan `$derived(expression)`.
     - Gunakan `$props()` untuk deklarasi props komponen dengan type TypeScript yang ketat.
   - Ekstraksi helper logika ke `src/lib/utils/` (formatting angka, mata uang, tanggal, channel mapper).
   - Gunakan subpath import SvelteKit 3 `#lib/*` dengan ekstensi file eksplisit (deklarasikan `"imports": { "#lib/*": "./src/lib/*" }` di `package.json`).
   - Dilarang memanggil `fetch('/api/v1/...')` langsung dari file `.svelte` atau `+page.svelte` — ikuti pola BFF pada Bagian 8.
   - Hindari inline style dan magic strings; gunakan typed constants.

---

## 6. Functional Specifications & Modules

Aplikasi Omni Dashboard mencakup modul-modul berikut:

### 6.1 Layout & Navigation Shell (Berbasis `sidebar-07`)

Pondasi layout dashboard dibangun di atas blok **`sidebar-07`** dari `shadcn-svelte` dan disesuaikan seiring perkembangan aplikasi:

- **Sidebar Header (Branding Header):**
  - Menggunakan komponen header branding resmi dengan icon container (`GalleryVerticalEndIcon`), nama aplikasi (**Cronsyst**), dan badge versi (**v1.0.0**) yang terhubung langsung ke root dashboard (`/`).
- **Sidebar Navigation (`nav-main` & nav groups):**
  - Navigasi menu utama:
    - _Overview_ (`/`)
    - _E-Commerce_ (Orders: `/ecommerce/orders`, Copy Product: `/ecommerce/copy`, Integration: `/ecommerce/integration`, Setting: `/ecommerce/setting`)
    - _Data_ (Performance: `/data/performance`, Cost: `/data/cost`, Asset: `/data/asset`)
    - _Product_ (Manage Product: `/product/manage`, Categories: `/product/categories`, Merk: `/product/merk`)
    - _Inventory_ (Warehouse: `/inventory/warehouse`, Stock Transfer: `/inventory/stock-transfer`, Stock Opname: `/inventory/stock-opname`)
    - _Point Of Sale_ (Transaction: `/pos/transaction`, Setting: `/pos/setting`, Cashier Register: `/cashier`)
    - _User_ (Manage User: `/user/manage`, Role: `/user/role`, Access: `/user/access`)
    - _Settings_ (General: `/settings/general`, Account: `/settings/account`, Notification: `/settings/notifications`)
  - Fitur collapsible sub-menu dan status link aktif berbasis URL SvelteKit.
- **Sidebar Footer (`nav-user`):**
  - Info pengguna (Avatar, Nama, Email/Role).
  - Popover / Dropdown Menu: Profil, Pengaturan Akun, dan Logout.
- **Top Header Bar:**
  - `SidebarTrigger` (tombol expand/collapse sidebar desktop & mobile).
  - Separator & Dynamic breadcrumbs berdasarkan rute aktif (`/inventory/*`, `/settings/*`, dll).
  - Global Search bar (shortcut `Cmd+K` / `Ctrl+K`).
  - Language Switcher (EN / ID dropdown).
  - Theme Toggle (Light `#F8FAFD` / Dark `#0F172A`).
  - Notification Bell popover dengan unread counter.

### 6.2 Module 1: Overview (Dashboard Utama)

- **KPI Summary Grid (4 Kartu Utama):**
  - Revenue (dengan trend perbandingan minggu lalu).
  - Orders (misal: "1,450 Orders", trend performa).
  - Products Sold (jumlah unit produk yang berhasil terjual).
  - Cancelled (jumlah atau persentase pesanan yang dibatalkan).
- **Omni Activity Chart:**
  - Visualisasi grafik pesanan (offline & online) masuk dalam rentang waktu (7 hari / 30 hari).
- **Recent Omnichannel Transaction Table:**
  - Daftar transaction terbaru: Invoice Number, Channel Icon, Amount, Timestamp, Status (Selesai, Pending, Cancelled).
- **Quick Action Bar:**
  - "Broadcast Message", "Connect New Channel", "Export Report".

### 6.3 Module 2: Settings & Localization

- Preferensi Bahasa: Radio selection atau select option \[English (Default), Bahasa Indonesia\].
- Preferensi Tema: Light Mode, Dark Mode, atau System.
- Notifikasi: Email, Sound, Desktop Push toggle.

### 6.4 Module 3: Warehouse Management System (WMS)

Modul Warehouse mengelola infrastruktur pergudangan, pergerakan barang antar fasilitas, serta audit kesesuaian stok fisik secara berkala. Terdiri dari 3 sub-halaman mandiri (_dedicated pages_):

#### 6.4.1 Sub-Module: Warehouse (`/inventory/warehouse`)

- **Tujuan:** Manajemen data induk fasilitas penyimpanan, inventarisasi kapasitas produk terdaftar, dan penugasan manajer operasional gudang.
- **Header & Action Bar:**
  - Layout: `justify-between items-center`
  - Konten: Judul modul (_Manage Warehouse / Kelola Gudang_) dan Sub-judul (_kegunaan/deskripsi operasional_).
  - Tombol Utama: `+ Create Warehouse / Tambah Gudang` (Membuka modal input data gudang baru).
- **Search Bar:**
  - Ukuran: Full width (`w-full`).
  - Parameter Pencarian: Live filter berdasarkan nama Gudang atau nama Manager.
- **Spesifikasi Tabel Data:**
  - `Warehouse`: Nama gudang fasilitas dan lokasi hub (contoh: _Gudang A - Jakarta Pusat_).
  - `Products`: Total kuantitas produk SKU terdaftar (contoh: _12_).
  - `Manager`: Nama penanggung jawab operasional (contoh: _Yono_).
  - `CreatedAt`: Tanggal registrasi/pembuatan gudang (format `DD/MM/YYYY`, contoh: _18/02/2026_). Kolom ini memiliki indikator sortable (Ascending / Descending) pada table header.
  - `Actions`: Tombol ikon aksi more (`EllipsisVerticalIcon`) dengan dropdown menu: **Detail**, **Copy**, **Edit**, **Delete**.

#### 6.4.2 Sub-Module: Stock Transfer (`/inventory/stock-transfer`)

- **Tujuan:** Pelacakan, otorisasi, dan pencatatan perpindahan/mutasi stok barang antar lokasi fasilitas gudang.
- **Header & Action Bar:**
  - Layout: `justify-between items-center`
  - Konten: Judul modul (_Stock Transfer / Transfer Stok_) dan Sub-judul.
  - Tombol Utama: `+ Create Transfer / Buat Transfer` (Membuka modal formulir transfer stok baru).
- **Search & Filter Controls:**
  - Search input, filter dropdown Gudang, filter dropdown Status (_All Status / Success / Pending / Cancelled_), dan tombol Reset.
- **Spesifikasi Tabel Data:**
  - `Code Transfer`, `Date` (sortable), `Origin`, `Destination`, `Products`, `Status` (`Success`, `Pending`, `Cancelled`), dan `Actions` (**Detail**, **Accept**, **Reject**, **Edit**, **Delete**).

#### 6.4.3 Sub-Module: Stock Opname (`/inventory/stock-opname`)

- **Tujuan:** Verifikasi dan rekonsiliasi berkala kesesuaian fisik stok barang di gudang dengan catatan digital pada sistem.
- **Header & Action Bar:**
  - Judul modul (_Stock Opname / Stok Opname_) dan tombol `+ Create Stock Opname / Buat Stok Opname`.
- **Search & Filter Controls:**
  - Search input, filter dropdown Gudang, filter dropdown Status (_All Status / Completed / Draft_), dan tombol Reset.
- **Spesifikasi Tabel Data:**
  - `Code`, `Date` (sortable), `Warehouse`, `Products` (wajib menggunakan Badge, contoh: _120 Variant_), `Recorder`, `Status`, dan `Actions` (**Detail**, **Edit**, **Delete**).

### 6.5 Module 4: User Management System (`/user/manage`)

Modul User Management bertugas mengelola hak akses akun pengguna, penetapan peran (role), serta aktivasi/deaktivasi akun operasional dalam sistem.

#### 6.5.1 Sub-Module: Manage User (`/user/manage`)

- **Header & Action Bar:** Judul, sub-judul, dan tombol `+ Create User / Tambah Pengguna`.
- **Search & Filter Controls:** Full width responsif; pencarian berdasarkan `name`, filter dropdown `role`, dan tombol Reset.
- **Spesifikasi Tabel Data:** `name` (sortable), `email`, `role` (badge), `status` (Switch Button interaktif), `CreatedAt` (sortable), `Actions` (**Detail**, **Edit**, **Reset Password**, **Delete**).
- **Pagination:** Minimum `perPage = 10` (`10, 20, 50, 100`).

#### 6.5.2 Sub-Module: Role (`/user/role`)

- **Header & Action Bar:** Judul, sub-judul, dan tombol `+ Create Role`.
- **Search & Filter Controls:** Live search (`name`, `key`, `description`), filter status (_All Status_, _Active_, _Disable_), dan tombol Reset.
- **Spesifikasi Tabel Data:** `Role Name` (badge _System_ vs _Custom_), `Key Identifier` (font mono), `Users`, `Status` (switch/badge), `CreatedAt`, dan `Actions` (**Manage Access** -> `/user/access?role={key}`, **Edit**, **Delete**).
- **Komponen Tabel & Pagination:** Menggunakan reusable composite component `DataTable` (`#lib/components/common/DataTable.svelte`). Minimum `perPage = 10` (`10, 20, 50, 100`).

#### 6.5.3 Sub-Module: Access (`/user/access`)

- **Header & Action Bar:** Judul, sub-judul, dan tombol **Save Permissions**.
- **Role Switcher & Overview Header:** Dropdown role berukuran tetap (`w-64`), quick pills role buttons, integrasi query URL (`/user/access?role={key}`), progress meter, dan alert proteksi Super Admin.
- **Search & Quick Action Toolbar:** Live search full-width (`h-10`), filter dropdown modul (`h-10`), serta tombol **Grant All Permissions**, **Revoke All**, dan **Reset to Defaults**.
- **Struktur Matriks Perizinan Berbasis Modul:** Header modul, toggle per modul, grid kartu hak akses granular dengan kode permission unik, badge aksi berwarna, dan switch interaktif.

### 6.6 Module 5: Product Management System (`/product`)

#### 6.6.1 Sub-Module: Manage Product (`/product/manage`)

- **Header & Action Bar:** Tombol `+ Create Product / Tambah Produk` mengarah ke halaman dedicated `/product/manage/create`.
- **Search & Filter Controls:** Pencarian `name` & `sku`, filter Category, Merk, Gudang, dan tombol Reset.
- **Spesifikasi Tabel Data:** `checkbox`, `product` (chevron expand/collapse, thumbnail, nama, SKU, badge varian), `stok`, `status` (Switch Button), `CreatedAt` (sortable), `Actions` (**Detail**, **Edit**, **Delete**).
- **Collapsible Rows:** Nested sub-table varian produk (Nama Varian, SKU Varian, Harga, Stok, Status).
- **Sorting & Pagination:** Sorting **Name** dan **CreatedAt**; minimum `perPage = 10` (`10, 20, 50, 100`).

#### 6.6.2 Dedicated Page: Create Product (`/product/manage/create`)

- Breadcrumb dinamis, Informasi Umum, Alokasi Gudang & Inventaris, Builder Varian Produk, Gambar Produk, dan Ringkasan Katalog.

#### 6.6.3 Sub-Module: Categories (`/product/categories`)

- Kolom: `checkbox`, `Code` (3 huruf kapital), `Category` (sortable), `Products`, `CreatedAt` (sortable), `Actions`. Minimum `perPage = 10`.

#### 6.6.4 Sub-Module: Merk (`/product/merk`)

- Kolom: `checkbox`, `Merk` (sortable), `Products`, `CreatedAt` (sortable), `Actions`. Minimum `perPage = 10`.

### 6.7 Module 6: Point of Sale (POS) System (`/pos`)

#### 6.7.1 Sub-Module: Transaction (`/pos/transaction`)

- Tombol utama `Cashier / Kasir` mengarah ke dedicated page `/cashier`.
- Search input (`Transaction ID`), filter dropdown Gudang, dan tombol Reset.
- Kolom: `checkbox`, `Transaction ID`, `Date` (sortable), `Qty`, `Total Payment`, `Actions` (**Detail**, **Edit**, **Delete**). Minimum `perPage = 10`.

#### 6.7.2 Sub-Module: Setting (`/pos/setting`)

- Format Transaction ID (Live preview, Prefix, Token tanggal, Panjang digit, Separator, Jadwal reset) serta preferensi register & kasir. Disimpan melalui **Form Actions**.

#### 6.7.3 Dedicated Standalone Page: Cashier (`/cashier`)

- Layar kasir mandiri di luar dashboard layout. Navigasi kembali ke `/pos/transaction`, area katalog produk di kiri, area keranjang & pembayaran di kanan (kirim JSON checkout lewat `routes/api/pos/cashier/+server.ts`), dan modal struk pembayaran sukses.

### 6.8 Modul E-Commerce

#### 6.8.1 Sub-Module: Orders (`/ecommerce/orders`)

- Tombol _Pengiriman Massal_ menuju `/ecommerce/orders/mass-shipping`.
- Search dropdown type (`Order Number` / `Product Name`), input, tombol **Cari** (eksekusi eksplisit), filter Shopee Account, filter Status, Date Range Picker (default hari ini), dan tombol Reset.
- Card-based Row Layout dengan header marketplace, copy order number, detail shipping, revenue, dan aksi (_Atur Pickup_, _Atur Pengiriman_, _Detail_, _Cetak Label_). Minimum `perPage = 10`.

#### 6.8.2 Sub-Module: Dedicated Mass Shipping (`/ecommerce/orders/mass-shipping`)

- Seleksi massal pesanan _Perlu Diproses_, pemilihan metode serah terima batch, dan cetak label resi massal (PDF).

#### 6.8.3 Sub-Module: Copy Product (`/ecommerce/copy`)

- Tabs: **Tab Product**, **Tab Draft**, dan **Tab Copied**.

#### 6.8.4 Sub-Module: Integration (`/ecommerce/integration`)

- Kartu ringkasan status kanal, dialog _Hubungkan Toko Baru_ (OAuth 2.0), tabel daftar toko, dan aksi **Sinkron Ulang** / **Putuskan / Hubungkan Kembali** (via Form Actions).

#### 6.8.5 Sub-Module: Setting (`/ecommerce/setting`)

- **Webhook & Event Push:**
  - **Callback URL** mengarah ke exact-match route di Nginx langsung ke container `b-app` (tanpa melewati SvelteKit) agar `rawBody` tetap utuh untuk verifikasi signature **HMAC-SHA256** (`${url}|${rawBody}`).
  - **Secret Key** wajib ditampilkan dalam bentuk _masked_ di UI (jangan kirim nilai mentah polos ke browser).
  - Tombol **Uji Ping Webhook** dieksekusi melalui **Form Action** sisi server.
  - Toggle aktivasi event push: `order.created`, `order.paid`, `order.cancelled`, `tracking.updated`, `inventory.updated`.
- **Aturan Pemotongan Stok Produk:** Waktu pemotongan stok, alokasi gudang otomatis, dan _Safety Buffer_.

### 6.9 Data Module (`/data`)

#### 6.9.1 Sub-Module: Performance (`/data/performance`)

- **Tab Orders:** 4 KPI cards dinamis, filter bar komprehensif (eksekusi via tombol Cari), tabel transaksi (`Order Date`, `Status`, `Revenue`, `Profit` sortable), minimum `perPage = 10`.
- **Tab Product:** Header dengan tombol **Export Data**, filter pencarian & date range, tabel performa produk (`Sold` sortable), dan dialog rincian kanal e-commerce.

#### 6.9.2 Sub-Module: Cost (`/data/cost`)

- 4 kartu ringkasan KPI dan 3 kategori pengaturan biaya (_Operasional Layanan Per Pesanan_, _Operasional Gaji_, _Operasional Tidak Terduga_), modal tambah/edit, dan switch status.

#### 6.9.3 Sub-Module: Asset (`/data/asset`)

- Header dengan tombol **Export Laporan Aset**, 3 kartu valuasi (_Total Asset_, _Total Product_, _Total Warehouse_), filter gudang, tabel valuasi aset (`Qty`, `Amount` sortable) dengan baris collapsible per SKU. Minimum `perPage = 10`.

### 6.10 Dedicated Standalone Pages: Startup & Authentication

#### 6.10.1 System Startup & Super Admin Setup (`/startup`)

- Halaman mandiri di luar layout `(dashboard)` untuk inisialisasi awal entitas bisnis dan akun master Super Admin.
- **Keamanan Penyimpanan:** Seluruh proses pembuatan akun Super Admin dan status inisialisasi sistem **wajib disimpan di PostgreSQL `b-app` melalui Form Action (`+page.server.ts`)** dan diverifikasi di `hooks.server.ts` — **dilarang** menyimpan flag inisialisasi atau kredensial di `localStorage`.

#### 6.10.2 User Sign-In (`/sign-in`)

- Halaman mandiri di luar layout `(dashboard)` dengan input Email, Password, _Remember Me_, modal _Forgot Password?_, dan tombol _Sign In_ via **Form Action**.
- **Aturan Keamanan Produksi:**
  - Checkbox _Remember Me_ (30 hari) diatur di sisi server melalui `maxAge` pada cookie refresh **`HttpOnly`**.
  - Bar **Quick Demo Logins** (`admin@cronsyst.com`, `budi.santoso@cronsyst.com`, `rina.cashier@cronsyst.com`) hanya boleh aktif pada mode _development_/mock dan **wajib dinonaktifkan/dihapus pada build produksi**.

---

## 7. Arsitektur & Struktur Folder (`omni-app`)

`omni-app` berperan sebagai **Backend-for-Frontend (BFF)** untuk `b-app` (Hono/Bun + Prisma + PostgreSQL) dengan arsitektur **layer-based murni**, **tanpa `src/lib/server/env.ts`**, dan **tanpa `src/lib/constants/`**.

```text
omni-app/
├── .clineignore                       # Abaikan node_modules/, .svelte-kit/, build/, scratch/, lockfiles
├── .clinerules
├── components.json                    # Cek aliases.utils sebelum merapikan src/lib/utils/
├── package.json                       # Wajib punya "imports": { "#lib/*": "./src/lib/*" }
├── tsconfig.json                      # Extends "$app/tsconfig"
├── vite.config.ts                     # Semua config SvelteKit 3 + Tailwind v4 (tanpa svelte.config.js & tailwind.config.ts)
└── src/
    ├── app.html                       # Tambahkan nonce="%sveltekit.nonce%" bila ada inline script/link manual
    ├── app.d.ts                       # App.Locals (user, session) & App.Error (wajib punya status)
    ├── app.css                        # Tailwind v4 (@import "tailwindcss"; + @theme + tokens #F8FAFD / #0F172A)
    ├── hooks.server.ts                # Auth guard, cek status /startup dari b-app, refresh sesi awal (@sveltejs/kit/hooks)
    ├── lib/
    │   ├── server/                    # STRICT server-only — tidak pernah masuk bundle client
    │   │   ├── cookies.ts             # Helper set/apply/clear HttpOnly cookie (env via $env/dynamic/private)
    │   │   ├── hono-client.ts         # Factory per-request bAppRequest<T>(event, path, init) + refresh 1x
    │   │   └── services/              # Layer bisnis BFF (dipanggil load, actions, dan +server.ts)
    │   │       ├── auth.service.ts        # /startup, /sign-in, logout, refresh, reset password
    │   │       ├── user.service.ts        # /user/manage, /user/role, /user/access
    │   │       ├── catalog.service.ts     # /product/manage, /product/categories, /product/merk
    │   │       ├── inventory.service.ts   # /inventory/warehouse, /inventory/stock-transfer
    │   │       ├── stock-opname.service.ts# /inventory/stock-opname
    │   │       ├── pos.service.ts         # /pos/transaction, /pos/setting, /cashier
    │   │       ├── integration.service.ts # /ecommerce/integration, /ecommerce/setting (Shopee OAuth, sync, ping)
    │   │       ├── ecommerce.service.ts   # /ecommerce/orders, mass-shipping, /ecommerce/copy
    │   │       └── data.service.ts        # /data/performance, /data/cost, /data/asset, export
    │   ├── contracts/                 # Tipe DTO request/response bersama ke b-app
    │   │   ├── api.ts                 # ApiEnvelope<T>, Paginated<T>
    │   │   ├── auth.ts
    │   │   ├── catalog.ts
    │   │   ├── inventory.ts
    │   │   ├── pos.ts
    │   │   ├── ecommerce.ts           # Orders, copy, integration, webhook setting
    │   │   ├── data.ts                # Performance, cost, asset
    │   │   └── user-role.ts
    │   ├── api/                       # Wrapper fetch tipis browser -> HANYA ke routes/api/**/+server.ts
    │   │   ├── http.ts                # Satu helper requestJson<T>() + ApiClientError
    │   │   └── pos.ts                 # Checkout / interaksi keranjang /cashier
    │   ├── state/                     # Class Svelte 5 Runes + setContext/getContext (aman SSR)
    │   │   ├── auth.svelte.ts         # Pindahan dari stores/auth.svelte.ts
    │   │   └── master-cache.svelte.ts # Cache categories, merk, warehouses dari layout
    │   ├── mocks/                     # STRICT fixture dummy sementara — hapus saat endpoint backend siap
    │   │   ├── ecommerce.ts
    │   │   ├── nested-categories.ts   # Sementara bila masih dipakai; hapus bila DB siap
    │   │   ├── performance-data.ts
    │   │   ├── pos.ts                 # Sisa dummy saja (tanpa helper formatTransactionId)
    │   │   └── role-access-data.ts
    │   ├── components/                # app-sidebar, nav-main, nav-user, ui/, layout/, common/
    │   ├── hooks/                     # Helper UI browser (mis. is-mobile), BUKAN server hooks
    │   ├── i18n/                      # index.ts, locales/en.json, locales/id.json
    │   ├── assets/
    │   └── utils/                     # Satu entry konsisten (sesuai aliases.utils di components.json)
    │       ├── index.ts
    │       └── format.ts              # formatRupiah, toNumber, round2, formatTransactionId
    └── routes/
        ├── +layout.server.ts          # Load user aktif, locale cookie, & master data awal
        ├── +layout.svelte             # Root layout (app.css, mode-watcher, hydrate state via setContext)
        ├── api/                       # MINIMAL — hanya payload JSON kompleks & file download/stream
        │   ├── pos/cashier/+server.ts # Checkout keranjang & kalkulasi kasir
        │   ├── ecommerce/labels/+server.ts # Streaming PDF label resi thermal A6 / mass shipping (opsional)
        │   └── data/export/+server.ts # Streaming export CSV/XLSX/PDF (performance & asset)
        ├── startup/                   # Standalone (+page.server.ts load & action init Super Admin -> b-app)
        ├── sign-in/                   # Standalone (+page.server.ts load & actions signIn, forgotPassword)
        ├── cashier/                   # Standalone POS register (+page.server.ts load + api/pos/cashier)
        └── (dashboard)/               # Semua route terproteksi (guard locals.user di +layout.server.ts)
            ├── +layout.server.ts
            ├── +layout.svelte
            ├── +page.server.ts        # Overview dashboard
            ├── settings/
            ├── ecommerce/             # orders (+ mass-shipping), copy, integration, setting
            ├── data/                  # performance, cost, asset
            ├── pos/                   # transaction, setting
            ├── product/               # manage (+ create), categories, merk
            ├── user/                  # manage, role, access
            └── inventory/             # warehouse, stock-transfer, stock-opname
```

### Status Folder Legacy (Deprecated — Wajib Dimigrasi)

- `src/lib/data/` — **dilarang menambah file baru**. API client aktif dipindah ke `src/lib/server/services/`, helper murni ke `src/lib/utils/format.ts`, dan dummy ke `src/lib/mocks/`.
- `src/lib/services/` — gabungkan duplikat `stock-opname.ts` ke `src/lib/server/services/stock-opname.service.ts` lalu hapus folder ini saat kosong.
- `src/lib/stores/` — pindahkan `auth.svelte.ts` ke `src/lib/state/auth.svelte.ts` sebagai class + context.
- File konfigurasi lama `svelte.config.js` dan `tailwind.config.ts` (bila masih ada) dipensiunkan menuju `vite.config.ts` dan `src/app.css`.

---

## 8. Design Tokens (Tailwind v4) & Pola Integrasi BFF

### 8.1 `src/app.css` (Tailwind CSS v4)

```css
@import "tailwindcss";
/* Pertahankan import @fontsource atau Google Fonts yang sudah jalan,
   serta sesuaikan CSP font-src/style-src di vite.config.ts */

@custom-variant dark (&:where(.dark, .dark *));

@theme inline {
  --font-heading: "Poppins", sans-serif;
  --font-sans:
    "Geist", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  --color-background: hsl(var(--background));
  --color-foreground: hsl(var(--foreground));
  --color-card: hsl(var(--card));
  --color-card-foreground: hsl(var(--card-foreground));
  --color-popover: hsl(var(--popover));
  --color-popover-foreground: hsl(var(--popover-foreground));
  --color-primary: hsl(var(--primary));
  --color-primary-foreground: hsl(var(--primary-foreground));
  --color-secondary: hsl(var(--secondary));
  --color-secondary-foreground: hsl(var(--secondary-foreground));
  --color-muted: hsl(var(--muted));
  --color-muted-foreground: hsl(var(--muted-foreground));
  --color-accent: hsl(var(--accent));
  --color-accent-foreground: hsl(var(--accent-foreground));
  --color-destructive: hsl(var(--destructive));
  --color-destructive-foreground: hsl(var(--destructive-foreground));
  --color-border: hsl(var(--border));
  --color-input: hsl(var(--input));
  --color-ring: hsl(var(--ring));
  --radius-md: var(--radius);
}

@layer base {
  :root {
    --background: 216 50% 98%; /* #F8FAFD */
    --foreground: 222 47% 11%; /* #0F172A */
    --card: 0 0% 100%; /* #FFFFFF */
    --card-foreground: 222 47% 11%; /* #0F172A */
    --popover: 0 0% 100%;
    --popover-foreground: 222 47% 11%;
    --primary: 221.2 83.2% 53.3%;
    --primary-foreground: 210 40% 98%;
    --secondary: 210 40% 96.1%;
    --secondary-foreground: 222.2 47.4% 11.2%;
    --muted: 210 40% 96.1%;
    --muted-foreground: 215.4 16.3% 46.9%;
    --accent: 210 40% 96.1%;
    --accent-foreground: 222.2 47.4% 11.2%;
    --destructive: 0 84.2% 60.2%;
    --destructive-foreground: 210 40% 98%;
    --border: 214.3 31.8% 91.4%; /* #E2E8F0 */
    --input: 214.3 31.8% 91.4%;
    --ring: 221.2 83.2% 53.3%;
    --radius: 0.5rem;
  }

  .dark {
    --background: 222 47% 11%; /* #0F172A */
    --foreground: 210 40% 98%; /* #F8FAFC */
    --card: 217 33% 17%; /* #1E293B */
    --card-foreground: 210 40% 98%;
    --popover: 222 47% 11%;
    --popover-foreground: 210 40% 98%;
    --primary: 217.2 91.2% 59.8%;
    --primary-foreground: 222.2 47.4% 11.2%;
    --secondary: 217.2 32.6% 17.5%;
    --secondary-foreground: 210 40% 98%;
    --muted: 217.2 32.6% 17.5%;
    --muted-foreground: 215 20.2% 65.1%;
    --accent: 217.2 32.6% 17.5%;
    --accent-foreground: 210 40% 98%;
    --destructive: 0 62.8% 30.6%;
    --destructive-foreground: 210 40% 98%;
    --border: 217.2 32.6% 17.5%; /* #334155 */
    --input: 217.2 32.6% 17.5%;
    --ring: 224.3 76.3% 48%;
  }

  body {
    background-color: hsl(var(--background));
    color: hsl(var(--foreground));
    font-family: var(--font-sans);
  }

  h1,
  h2,
  h3,
  h4,
  h5,
  h6 {
    font-family: var(--font-heading);
  }
}
```

### 8.2 Pola Integrasi BFF (`Browser -> SvelteKit Server -> Hono b-app`)

| Kebutuhan UI                                 | Mekanisme SvelteKit 3 (Non-Experimental)                                 | Contoh pada Modul `omni-app`                                                                                                                                                                                                                                                 |
| :------------------------------------------- | :----------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render awal SSR & filter/sort/pagination URL | `+layout.server.ts` / `+page.server.ts` (`load`)                         | Semua tabel & tab (`/product/*`, `/inventory/*`, `/user/*`, `/pos/transaction`, `/ecommerce/orders`, `/data/*`)                                                                                                                                                              |
| Form CRUD & tombol aksi                      | `+page.server.ts` (`export const actions`) + `use:enhance`               | `/startup`, `/sign-in`, Create/Edit/Delete, Toggle Switch, `Accept/Reject` transfer, `Save Permissions`, `Reset Password`, `/pos/setting`, `/ecommerce/copy`, `/ecommerce/integration` (`authorize`/`sync`/`disconnect`), `/ecommerce/setting` (`save`/`ping`), `/data/cost` |
| Payload JSON kompleks / file stream          | `routes/api/**/+server.ts` (`Response.json` / `Response`) + `#lib/api/*` | Checkout `/cashier` (`api/pos/cashier`), export CSV/XLSX/PDF (`/data/performance`, `/data/asset`), dan streaming cetak resi thermal A6 / batch PDF                                                                                                                           |

**Aturan Inti BFF:**

1. **Zero `fetch('/api/v1/...')` di browser:** browser **tidak pernah** memanggil endpoint `b-app` secara langsung.
2. **Satu pintu service:** setiap `load`, `actions`, dan `+server.ts` memanggil `#lib/server/services/<domain>.service.ts`.
3. **Factory per-request (bukan singleton):** service memanggil `bAppRequest<T>(event, path, init)` di `src/lib/server/hono-client.ts` (dilarang menyimpan token di variabel global server agar tidak bocor antar-user).
4. **Environment runtime tanpa `env.ts`:** `hono-client.ts` dan `cookies.ts` membaca `B_APP_URL` serta `COOKIE_SECURE` langsung dari `$env/dynamic/private` di dalam fungsi.
5. **Refresh token otomatis:** jika `b-app` membalas `401` (di luar `/api/v1/auth/*`), `bAppRequest` memanggil endpoint refresh token `b-app` satu kali, menulis cookie baru ke browser lewat `event.cookies.set()` (`HttpOnly`, `path: '/'`), lalu mengulang request asli 1x. Pencegahan _race condition_ dilakukan via cek sesi awal di `hooks.server.ts` (dan/atau deduplication per refresh token).
6. **Penanganan error:**
   - Pada Form Actions: kembalikan `fail(status, { action, error, details })`.
   - Pada `+server.ts`: kembalikan `Response.json({ success: false, message, code }, { status })` (jangan pakai `json()` yang deprecated).
   - Khusus `401` setelah refresh gagal: panggil `redirect(303, '/sign-in')` **di luar** blok `try/catch` umum.
   - Error halaman SvelteKit 3: pastikan `App.Error` selalu menyertakan `status`.

### 8.3 Keamanan Produksi & Deployment (Docker + Nginx)

- **Isolasi Jaringan `b-app`:** container `b-app` berjalan di jaringan internal Docker tanpa IP/port publik. Satu-satunya pengecualian adalah **webhook Shopee** (`@congminh1254/shopee-sdk`) yang diekspos di Nginx lewat exact-match route langsung ke `b-app` agar `rawBody` tetap utuh untuk verifikasi `HMAC-SHA256` (`${url}|${rawBody}`).
- **CSRF & Origin:** mengandalkan proteksi CSRF bawaan SvelteKit (tanpa middleware CSRF/CORS tambahan di Hono untuk traffic browser). Konfigurasi `paths.origin` di `vite.config.ts` (atau header proxy terpercaya `PROTOCOL_HEADER` / `HOST_HEADER` di adapter produksi) agar request di belakang Nginx tidak ditolak `403`.
- **CSP (XSS Defense):** aktifkan `csp` dengan `mode: 'auto'` di `vite.config.ts` (uji lewat `reportOnly` terlebih dahulu untuk memastikan aset `shadcn-svelte`/`bits-ui` dan font Poppins/Geist tidak terblokir). Hindari `'unsafe-inline'` pada `script-src`, dan jangan mencampur `'unsafe-inline'` dengan nonce pada directive yang sama.
- **Adapter & Patch Versi:** ganti `@sveltejs/adapter-auto` ke `@sveltejs/adapter-node` atau `@sveltejs/adapter-bun`, dan pastikan `@sveltejs/kit` pada lockfile minimal `>= 3.4.1` (target terbaru `3.5.3`).

### 8.4 Konvensi SvelteKit 3 & Batas Mock

- **Zero Experimental:** dilarang mengaktifkan flag `experimental` di `vite.config.ts` dan dilarang membuat file `*.remote.ts`.
- **Konvensi SvelteKit 3:** seluruh konfigurasi framework berada di `vite.config.ts`; gunakan subpath `#lib/*` lengkap dengan ekstensi file; import tipe hooks dari `@sveltejs/kit/hooks`; gunakan `refreshAll` (pengganti `invalidateAll`); gunakan `Response.json(...)` pada `+server.ts`.
- **SSR State Safety:** seluruh file di `src/lib/state/` wajib membungkus `$state()` di dalam `class` dan didistribusikan lewat `setContext`/`getContext` dari `+layout.svelte`.
- **Mock Boundary:** `src/lib/mocks/` **hanya** boleh berisi array/object fixture sementara (tanpa business logic, formatter, atau helper pencarian). Segera hapus file mock dan seluruh import-nya begitu endpoint `b-app` selesai diintegrasikan.

---

## 9. Step-by-Step AI Agent Execution Plan

AI Agent harus mengeksekusi project ini secara bertahap dengan urutan logis berikut:

### Phase 1: Initial Setup & Environment Verification

1. Pastikan project `omni-app` menggunakan runtime Bun, `@sveltejs/kit` (`>= 3.4.1` / `3.5.3`), TypeScript 6, Vite 8, dan Tailwind CSS 4 (`@tailwindcss/vite`).
2. Siapkan subpath import `"imports": { "#lib/*": "./src/lib/*" }` di `package.json`.
3. Pasang font Poppins dan Geist Sans (via `@fontsource` atau Google Fonts yang diizinkan di CSP).
4. Setup `shadcn-svelte` CLI (`bun x shadcn-svelte@latest init`) dan dependencies utama via Bun (`@lucide/svelte`, `mode-watcher`, `clsx`, `tailwind-merge`).

### Phase 2: Design Tokens & Base Theme Verification

1. Implementasikan nilai CSS variables Light Mode (`#F8FAFD`) dan Dark Mode (`#0F172A`) di `src/app.css` dengan sintaks Tailwind CSS v4 (`@import "tailwindcss";`, `@custom-variant dark`, `@theme inline`).
2. Verifikasi toggle theme berjalan tanpa glitch.

### Phase 3: Core Reusable UI Components

1. Tambahkan komponen dasar shadcn-svelte yang dibutuhkan (`button`, `card`, `badge`, `input`, `avatar`, `dropdown-menu`, `sheet`, `table`, `tabs`, `tooltip`, `switch`, `dialog`).
2. Buat composite components: `MetricCard.svelte`, `DataTable.svelte`, `LanguageSwitcher.svelte`, `ThemeToggle.svelte`.

### Phase 4: Localization (i18n) Implementation

1. Buat kamus bahasa `en.json` (default) dan `id.json`.
2. Implementasikan state/context bahasa yang responsif dan menyimpan pilihan ke `localStorage` & Cookie.
3. Pastikan seluruh label menggunakan translation key (contoh: `t('dashboard.totalRevenue')`).

### Phase 5: Shell & Responsive Layout (Integrasi `sidebar-07`)

1. Pasang block `sidebar-07` (`bun x shadcn-svelte@latest add sidebar-07`).
2. Sesuaikan `nav-main.svelte`, branding header **Cronsyst v1.0.0**, `nav-user.svelte`, dan `Header.svelte`.

### Phase 6: Modules & Views Implementation (Terintegrasi BFF)

1. **Startup & Auth (`/startup`, `/sign-in`):** Inisialisasi Super Admin ke database `b-app` via Form Action, login dengan cookie refresh `HttpOnly` + _Remember Me_, dan nonaktifkan _Quick Demo Logins_ pada build produksi.
2. **Overview Page (`/`):** 4 KPI cards, Omni Activity Chart, Recent Omnichannel Transaction Table.
3. **Settings Page (`/settings/*`):** Preferensi bahasa, tema, profil, dan notifikasi.
4. **Inventory Module (`/inventory/*`):** Warehouse, Stock Transfer, dan Stock Opname.
5. **Product Module (`/product/*`):** Manage Product (+ dedicated `/product/manage/create`), Categories, dan Merk.
6. **User Management Module (`/user/*`):** Manage User, Role, dan Access Matrix.
7. **Point of Sale Module (`/pos/*` & `/cashier`):** POS Transactions, POS Setting, dan standalone Cashier Register.
8. **E-Commerce Module (`/ecommerce/*`):** Orders (+ Mass Shipping), Copy Product, Integration, dan Setting (Webhook HMAC-SHA256 & Stock Deduction).
9. **Data Module (`/data/*`):** Performance (Tabs: Orders & Product), Cost, dan Asset Valuation.

### Phase 7: Code Review, Cleanliness & Verification

1. Jalankan `bun run check` (`svelte-check`) untuk memastikan nol type error.
2. Jalankan `bun run build` dengan adapter produksi (`@sveltejs/adapter-node` atau `@sveltejs/adapter-bun`).
3. Verifikasi nol sisa `fetch('/api/v1/` di file `.svelte`, nol sisa folder `src/lib/data/`, dan nol flag `experimental` / `*.remote.ts`.
4. Tes visual di mode Light (`#F8FAFD`) dan Dark (`#0F172A`), peralihan bahasa EN -> ID, serta pastikan `/startup` dan `/sign-in` terhubung penuh ke `b-app`.

---

## 10. Acceptance Criteria

Project dinyatakan selesai dan memenuhi standar apabila:

1. **Tech Stack & Runtime Match:** Menggunakan Bun + SvelteKit 3 (`>= 3.4.1`) + TypeScript 6 + Tailwind CSS 4 + `shadcn-svelte` (`@lucide/svelte` tunggal) tanpa flag `experimental` dan tanpa `*.remote.ts`.
2. **BFF & Keamanan Produksi:** Seluruh akses ke `b-app` melewati server SvelteKit (`load`, Form Actions, dan `+server.ts` minimal); `b-app` terisolasi di jaringan internal Docker kecuali exact-match route webhook Shopee; CSRF/Origin (`paths.origin`/header proxy) dan CSP `mode: 'auto'` aktif di `vite.config.ts`.
3. **Auth & Startup Aman:** `/startup` & `/sign-in` terhubung penuh ke PostgreSQL `b-app` (tanpa `localStorage` untuk flag inisialisasi/kredensial) dan _Quick Demo Logins_ nonaktif di produksi.
4. **Clean Code, DRY & Mock Boundary:** Nol penggunaan `any`, nol `src/lib/data/` tersisa, seluruh dummy terisolasi di `src/lib/mocks/` tanpa helper/business logic, dan state client aman SSR (`class` + context).
5. **Visual, Responsiveness & Bilingual:** Background Light `#F8FAFD`, Dark `#0F172A`, font Poppins & Geist, responsif penuh, serta EN (default) <-> ID bekerja mulus tanpa merusak layout.
