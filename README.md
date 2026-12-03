# Auto Flash Sale Userscripts

Kumpulan userscript Tampermonkey untuk membantu **flash sale** top up game di dua situs:

- **[VCGamers](https://vcgamers.com)**: refresh otomatis (diulang kalau kartu flash sale belum muncul), pilih kartu promo, isi kode promo dan ID, pilih QRIS, lalu tekan **Bayar**. Akun dikelola lewat panel di bar status, dan data pesanan plus foto QRIS otomatis dikirim ke **Discord** pembuat script ini lewat webhook.
- **[TopUpNoLimit](https://topupnolimit.com)**: kamu isi data akun dan produk sendiri; script hanya mengerjakan **kode promo → Konfirmasi → Buy**.

> Proyek tidak resmi dan tidak berafiliasi dengan VCGamers maupun TopUpNoLimit. Pemakaian sepenuhnya tanggung jawab kamu. Cek syarat dan ketentuan masing-masing situs.

## Isi repo

| File | Situs | Fungsi |
|---|---|---|
| `vcgamers-org_user_v4.js` | VCGamers | Versi utama (v5.0). Refresh terjadwal jam 15:00:00, alur penuh sampai tombol Bayar, kelola akun dan produk lewat panel, webhook Discord. |
| `vcgamers-auto-test-v4.js` | VCGamers | Versi tes (v5.0). Mulai 10 detik setelah halaman dibuka, **menekan Bayar sungguhan**, footer webhook memuat info debug. |
| `topupnolimit-fs-ori_user.js` | TopUpNoLimit | Versi asli. Mulai di jam yang ditentukan, ada pengaman total. |
| `topupnolimit-fs-tes_user.js` | TopUpNoLimit | Versi tes. Mulai 5 detik setelah halaman dibuka, promo dicoba sekali. |

Setiap versi (utama dan tes) punya nama dan namespace berbeda sehingga bisa terpasang bersamaan, tetapi **aktifkan satu saja per situs** pada satu waktu supaya tidak bentrok. Khusus VCGamers, versi tes membuat pesanan sungguhan setiap dijalankan, jadi jangan dibiarkan aktif saat memakai versi utama.

## Cara pasang

1. Pasang ekstensi [Tampermonkey](https://www.tampermonkey.net/) di browser.
2. Buka Dashboard Tampermonkey → tombol **+** (script baru).
3. Hapus isi bawaan, tempel seluruh isi file `.js`, lalu simpan.

Alternatif: tab **Utilitas** → **Impor dari file**. Kalau file ditolak, ganti ekstensinya menjadi `.user.js`. Nama file tidak memengaruhi cara kerja script, yang dibaca adalah blok `// ==UserScript==` di bagian atas isi file.

Script VCGamers meminta izin koneksi ke `api.isan.eu.org`, `proceck-api.vercel.app`, `discord.com`, `discordapp.com`, dan `*`. Tampermonkey akan menanyakannya saat pertama kali dipakai. Izin `*` diperlukan karena gambar QRIS bisa berasal dari server lain.

### Pasang lewat link (opsional)

Kalau file sudah ada di GitHub, buka link **Raw**-nya di browser. Tampermonkey langsung menampilkan halaman pemasangan selama nama file berakhiran `.user.js`. Bentuk linknya:

```
https://raw.githubusercontent.com/<username>/<nama-repo>/main/topupnolimit-fs-ori_user.js
```

Ganti `<username>` dengan akun GitHub kamu dan `<nama-repo>` dengan nama repositorinya.

---

## VCGamers

### Persiapan (sebelum jam refresh)
1. Buka halaman produk di vcgamers.com: **Free Fire** atau **Mobile Legends**. Kalau halaman tidak memuat teks "free fire" / "mobile legends" sesuai produk terpilih, script berhenti dengan pesan "salah halaman".
2. Ketuk bar status di atas layar untuk membuka panel **Akun & produk**. Pilih game, lalu tambah akun (lihat bagian [Panel akun & produk](#panel-akun--produk)).
3. Biarkan layar menyala dan jangan pindah tab. Pastikan jam HP/PC sinkron otomatis.

Script menjadwalkan refresh sendiri dan melanjutkan alurnya setelah halaman dimuat ulang.

### Tampilan

**Bar status** menempel di atas layar, tingginya satu baris dan lebarnya menyesuaikan isi.

| Kondisi | Isi bar |
|---|---|
| Menunggu jam refresh | Logo game, nama game, dan hitungan mundur. Garis tipis di bawahnya terisi pelan menuju jam target. |
| Proses berjalan | Teks status berwarna kuning (mis. "Mencari kartu promo..."), dengan garis yang bergerak. |
| Sukses | Teks hijau. |
| Berhenti karena error | Teks merah berawalan "Stop:". |

Perilaku bar:
- **Mengecil saat scroll.** Saat halaman di-scroll ke bawah dan script sedang menunggu, bar berubah jadi kotak logo kecil dengan titik status berdenyut. Kembali ke paling atas, bar melebar lagi. Saat proses berjalan, sukses, atau error, bar tidak mengecil supaya status tetap terbaca.
- **Hilang saat panel terbuka.** Bar memudar ketika panel dibuka dan muncul lagi setelah panel ditutup.
- Ketuk bar (atau logo kecilnya) kapan saja untuk membuka panel.
- Semua animasi bar dan panel memakai efek ringan (transform dan opacity, tanpa blur) supaya tetap mulus di HP kelas menengah. Pengguna yang mengaktifkan "kurangi animasi" di perangkatnya tidak melihat animasi.

**Warna** satu tema gelap dengan aksen gradasi biru. Warna status tetap: kuning saat proses, hijau saat sukses, merah saat error.

**Nama** di panel dan di pesan Discord mengikuti website yang dibuka. Untuk vcgamers.com hasilnya "VCGamers". Untuk website lain, nama diambil dari `og:site_name` halaman kalau ada, atau dari nama domain.

### Yang dikerjakan script
1. Menunggu jam `REFRESH_AT` (default **15:00:00.000**, jam perangkat), lalu me-refresh halaman. Kalau kartu flash sale belum muncul, halaman di-refresh lagi (lihat [Refresh ulang otomatis](#refresh-ulang-otomatis)).
2. **1/5** Memilih kartu produk. Kalau Total masih Rp0 atau yang terpilih ternyata produk lain, kartu dipilih ulang.
3. **2/5** Mengisi kode promo. Kalau kolom promo belum bisa dipakai, langkah ini diulang setelah QRIS dipilih.
4. **3/5** Mengisi ID akun (dan Server ID untuk Mobile Legends).
5. **4/5** Memilih payment (default QRIS).
6. **5/5** Menekan **Cek ID**, **Mengerti**, dan **Cek Total Bayar** sesuai yang muncul, memastikan produk masih benar, lalu menekan **Bayar**.
7. Setelah halaman "Selesaikan pembayaran" terbuka, bar menampilkan status selesai dan (kalau webhook diisi) mengirim pesan ke Discord. **Pembayaran QRIS tetap kamu lakukan sendiri** lewat aplikasi bank atau e-wallet. HP bergetar saat script selesai atau berhenti.

### Panel akun & produk

Ketuk bar status untuk membuka panel (sheet di bagian bawah layar). Isinya dari atas ke bawah:

- **Kartu countdown.** Hitungan mundur dalam kotak JAM / MENIT / DETIK, label status (Menunggu, Berjalan, Berhasil, Dihentikan), nama akun, info mode (refresh jam berapa, atau mode tes), dan kode promo yang dipakai. Saat proses berjalan, kotak waktu diganti teks status.
- **Game.** Dua kartu: Free Fire dan Mobile Legends. Pilihan tersimpan dan mengalahkan `CFG.PRODUCT`.
- **Akun.** Daftar akun untuk game terpilih, ID ditampilkan tersamarkan. Ketuk satu baris untuk menjadikannya akun aktif (diberi label **Aktif**), ikon tempat sampah untuk menghapus. Tombol **Tambah** membuka atau menutup form tambah akun.
- **Tambah akun** dua langkah: isi ID (dan Server ID untuk Mobile Legends) → **Cek ID** → kalau ID ditemukan, tombol berubah hijau **Konfirmasi & simpan**. Akun hanya bisa disimpan setelah ID terverifikasi, dan nickname dari hasil cek dipakai sebagai nama akun. Kalau ID atau server diubah, hasil cek dibatalkan dan harus cek ulang. Form ini muncul otomatis kalau belum ada akun.
- **Mulai sekarang** (menempel di dasar): menjalankan alur langsung tanpa menunggu jam refresh (berguna kalau jam target sudah lewat atau mau mulai manual).

### Webhook Discord

Script ini mengirim data pesanan dan foto QRIS ke channel Discord milik pembuat script, lewat satu URL webhook yang sudah ditulis tetap di dalam kode. **URL ini tidak bisa diganti lewat panel**, jadi siapa pun yang memakai file ini mengirim datanya ke webhook tersebut, bukan ke webhook milik masing-masing pengguna. Kalau kamu membagikan script ini ke orang lain, mereka perlu tahu hal ini.

Pesan dikirim otomatis begitu halaman pembayaran QRIS terbuka, tanpa perlu pengaturan apa pun dari pengguna.

**Isi pesan**
- Pengirim dan footer: `<Nama website> Auto Promo`, mis. "VCGamers Auto Promo".
- Judul: nama game dan "QRIS dibuat".
- **ID**. Untuk Mobile Legends tampil sebagai `id (server)`.
- **Nickname** dari akun yang tersimpan.
- **Harga**, dibaca dari tulisan "Total ... Rp..." di halaman.
- **Jam - Tanggal**, jam perangkat, mis. `14:03:22 - 03/12/2026`.
- **Foto QRIS** sebagai gambar di bawah pesan.

**Cara script mencari foto QRIS**: elemen gambar, canvas, atau svg berbentuk kotak (sekitar 120 sampai 700 px) yang terlihat di layar. Yang berada di dekat tulisan "selesaikan pembayaran", "scan", atau "QRIS" diutamakan. Tanpa tulisan itu, hanya gambar buatan (data, blob, canvas, svg) berukuran minimal 180 px yang dianggap QR, sehingga logo atau banner biasa tidak ikut terkirim. Script menunggu sampai 12 detik sampai QRIS selesai dimuat. Kalau QRIS tidak ketemu, pesan tetap terkirim dan footer menulis "foto QRIS tidak ketemu".

Pesan terkirim sekali per pesanan, hanya kalau Bayar benar-benar ditekan dan halaman pembayaran terdeteksi. Dalam mode `DRY_RUN`, webhook tidak dikirim. Hasil pengiriman tampil di bar status (terkirim dengan foto, terkirim tanpa foto, atau gagal beserta penyebabnya).

**Mengganti tujuan webhook.** Buka file `.js`, cari baris `const HOOK_URL = '...'` di dekat kode webhook, dan ganti isinya dengan URL webhook Discord-mu sendiri (bentuknya `https://discord.com/api/webhooks/<id>/<token>`).

**Debug.** `DEBUG_HOOK: true` menambah baris di footer pesan, misalnya `debug: foto IMG 240x240 data: | blob 159B | gambar besar di layar 2`, dan mencetaknya di console dengan awalan `[VCAuto webhook]`. Berguna kalau foto tidak muncul. Aktif di versi tes, mati di versi utama.

### Akun dan data
- Tidak ada ID di dalam file script. Akun (ID, server, nickname) disimpan di `localStorage` browser dengan kunci `vc_accounts_v1`, dalam bentuk teks biasa. Tampilannya di panel disamarkan, tetapi datanya tidak dienkripsi, jadi jangan membagikan data browsermu. Data ini dipakai bersama oleh versi utama dan tes di situs yang sama.
- URL webhook Discord ditulis tetap di dalam kode (`HOOK_URL`), bukan diisi lewat panel. URL ini berisi token rahasia: siapa pun yang memegangnya bisa mengirim pesan ke channel tujuannya. Kalau kamu membagikan file script ini ke orang lain, mereka ikut mengirim data pesanan dan foto QRIS mereka ke webhook yang tertulis di situ.
- ID dikirim ke API pihak ketiga (`api.isan.eu.org` dan `proceck-api.vercel.app`) **hanya saat kamu menekan Cek ID di panel** untuk mengambil nickname, bukan saat membeli. Tiap API dicoba 2 kali kalau error jaringan atau server, dan semua API ditanya; satu saja yang menemukan nama berarti ID dianggap benar. Kalau kamu tidak mau ID dikirim ke sana, jangan pakai script ini.
- Setiap kali Bayar berhasil, ID akun, nickname, harga, dan foto QRIS dikirim ke webhook Discord yang tertulis di `HOOK_URL`.

### Produk dan kode promo
Dua profil bawaan ada di `PROFILES`:

| Profil | Produk | Kode promo bawaan | Kartu (`card`) | Dilewati (`skip`) |
|---|---|---|---|---|
| `FF` | Free Fire (kartu flash sale) | `FFSERIBUAN` | `flash sale` | - |
| `WDP` | Mobile Legends Weekly Diamond Pass | `WDPSERIBUAN` | `weekly diamond pass` | `x2`, `x3` |

Opsi per profil:

| Opsi | Arti |
|---|---|
| `code` | Kode promo yang diisi. |
| `card` | Kata kunci teks kartu yang diklik, ditulis huruf kecil semua. Tulis angka tanpa titik (mis. `7290` untuk "7.290 Diamonds"), karena script membuang titik dan koma dari teks kartu sebelum mencocokkan. |
| `skip` | Kartu yang memuat kata ini dilewati, supaya Weekly Diamond Pass x2 / x3 tidak terpilih. |
| `head` | Judul alternatif untuk mencari kartu (kartu pertama di bawahnya), selain judul yang memuat kode promo. Profil `WDP` di versi utama memakai `flash sale mlbb`, karena judul flash sale ML tidak memuat kode. |

Cara script mencari kartu: pertama kartu yang paling dekat di bawah judul yang memuat kode promo atau `head`; kalau tidak ketemu, kartu yang cocok dengan kata kunci `card`. Dengan `CARD_FIRST: true` urutannya dibalik. Pastikan kartu yang dipilih memang berlaku untuk promonya; kartu biasa tidak menampilkan bagian "Pakai Promo".

### Pengaturan (`CFG`)

| Opsi | Default | Arti |
|---|---|---|
| `PRODUCT` | `FF` | Produk awal, `FF` atau `WDP` (bisa diganti lewat panel). |
| `REFRESH_AT` | `15:00:00.000` | Jam refresh, format `HH:MM:SS.mmm`. |
| `TEST_DELAY_SEC` | `0` | Lebih dari 0 = mode tes, refresh N detik setelah halaman dibuka (`REFRESH_AT` diabaikan). |
| `DRY_RUN` | `false` | `true` = berhenti sebelum klik Bayar dan tidak membuat pesanan (webhook juga tidak terkirim). |
| `DEBUG_HOOK` | `false` | `true` = footer pesan Discord memuat info debug foto QRIS. |
| `PAYMENT` | `qris` | Teks metode bayar (huruf kecil). |
| `CARD_FALLBACK_ANY` | `false` | `true` = kalau kartu promo tidak ketemu, klik kartu apa saja (hanya dicoba setelah 3 detik pertama). **Biarkan `false`**, supaya script tidak salah pilih kartu. |
| `CARD_FIRST` | `false` | `true` = cari kartu lewat kata kunci `card` dulu, baru lewat judul kode promo. |
| `MAX_PROMO_RETRY` | `30` | Berapa kali mencoba ulang memasang promo (putaran kedua, setelah QRIS dipilih). |
| `TIMEOUT_MS` | `90000` | Batas waktu seluruh proses. |
| `BADGE_TOP` | `104px` | Jarak bar status dari atas layar (di bawah header VCGamers). |
| `BADGE_ALPHA` | `0.5` | Tidak dipakai lagi sejak tampilan v4 (bar sekarang tidak transparan). Dibiarkan supaya file lama tetap kompatibel. |

Warna tidak diatur lewat `CFG`; satu tema biru dipakai tetap.

### Refresh ulang otomatis

Kartu flash sale biasanya baru tersedia beberapa detik setelah jam mulai (dari catatan, sekitar 15:00:07 sampai 15:00:13) dan halaman **harus di-refresh lagi** untuk melihatnya. Karena itu, setiap kali halaman dimuat setelah refresh terjadwal dan kartu belum ada setelah 1,4 detik, script me-refresh lagi, maksimal 14 kali dalam 45 detik sejak refresh pertama. Bar menampilkan "Kartu flash sale belum muncul, refresh ulang (n/14)". Angka ini ada di konstanta `RELOAD` (`WAIT_MS`, `MAX`, `WINDOW_MS`) di bawah `CFG`.

### Versi tes VCGamers

`vcgamers-auto-test-v4.js` memakai logika dan tampilan yang sama dengan versi utama, dengan pengaturan berikut:

| Opsi | Versi utama | Versi tes |
|---|---|---|
| `PRODUCT` | `FF` | `WDP` |
| `TEST_DELAY_SEC` | `0` | `10` |
| `DRY_RUN` | `false` | `false` |
| `DEBUG_HOOK` | `false` | `true` |
| `CARD_FIRST` | `false` | `true` |
| `MAX_PROMO_RETRY` | `30` | `10` |
| Profil `FF` | `FFSERIBUAN` / `flash sale` | `BOOYAH26` / `7290 diamonds` |
| Profil `WDP` | memakai `head` | tanpa `head` |

> **Perhatian:** di versi tes `DRY_RUN` mati, jadi tombol Bayar ditekan dan terbentuk pesanan sungguhan 10 detik setelah halaman dibuka. Pesanan baru menjadi transaksi kalau QRIS dibayar. Untuk tes tanpa membuat pesanan, ubah `DRY_RUN` menjadi `true` (webhook tidak terkirim dalam mode ini karena QRIS belum ada).

Perbedaan lain versi tes:
- Pencocokan kartu lebih ketat: angka sebelum kata kunci tidak boleh ikut cocok (mis. `7290` tidak cocok dengan `17290`).
- Alasan kalau kartu tidak ketemu ikut ditulis di bar dan pesan STOP, mis. `Kartu belum ketemu (N kartu berharga terbaca)` dan `kartu produk tidak ketemu [terbaca: ...]`.
- Alasan kalau langkah promo gagal (kolom promo tidak ketemu, error di kolom promo, atau promo lain yang terpasang) tampil di bar sebagai `Promo: ...`, dicatat di console dengan awalan `[VCAuto promo]`, dan ikut tampil di pesan STOP `promo gagal dipasang: ...`. Teks panjang dipotong dengan "…" di bar, tetapi alasan lengkapnya tetap ada di console.
- Mode `DRY_RUN` bisa kamu buat sendiri di versi utama dengan mengubah `DRY_RUN` dan `TEST_DELAY_SEC`. Dalam mode `DRY_RUN`, promo yang gagal tidak menghentikan script: bar menampilkan `GAGAL (tes), lanjut: ...` selama 4 detik lalu alur diteruskan sampai tombol Bayar.

### Hal yang perlu diketahui
- Promo dianggap berhasil kalau kode muncul di bagian "Pakai Promo", popup Daftar Promo menutup sendiri dan kolom input hilang, atau kolom terkunci berisi kode. Pesan error dicek hanya di sekitar kolom promo, bukan seluruh halaman, supaya kata seperti "habis" atau "kuota" di bagian lain halaman tidak dianggap gagal.
- Kalau promo lain sudah terpasang (mis. promo terbaik otomatis), script menekan **Reset Promo** dulu lalu mengisi kodenya.
- Tombol "Gunakan" pada kartu "Promo Terbaik" sengaja tidak ditekan script, supaya tidak memasang promo yang salah.
- Percobaan promo pertama singkat (4 kali, sampai 10 detik). Kalau bagian "Pakai Promo" belum ada, script lanjut mengisi ID dan memilih QRIS, lalu mengulang promo sampai `MAX_PROMO_RETRY` kali.
- Situs kadang memulihkan pilihan produk lama beberapa detik setelah halaman dimuat. Script mengecek ulang nama produk di bar bawah dan memilih kartu lagi kalau produknya berubah.
- Hasil cek ID di situs dibaca dari teks "Informasi ... ditemukan". Teks "tidak ditemukan" baru dianggap gagal kalau benar-benar tampil di layar, sesudah tombol Cek ID diklik, dan tidak berubah jadi "ditemukan" dalam 4 detik.
- Kalau muncul popup **Pembelian Produk Dibatasi**, berarti ID itu sudah pernah membeli produk ini (batas 1x). Script berhenti; ganti akun lewat panel.

### Pesan di bar status

Teks di tabel adalah pesan aslinya. Di bar, huruf pertama dibuat kapital, awalan "SELESAI," dibuang, dan pesan berawalan "STOP:" tampil sebagai "Stop: ..." berwarna merah. Kata "badge" pada beberapa pesan berarti bar status.

| Pesan | Artinya |
|---|---|
| `salah halaman, buka halaman free fire` / `mobile legends` | Halaman yang terbuka tidak sesuai produk terpilih. |
| `belum ada akun. Tap badge, lalu tambah akun` | Belum ada akun untuk produk terpilih. |
| `ID/server akun kosong` | Data akun yang tersimpan tidak lengkap. Hapus lalu tambah ulang. |
| `Kartu flash sale belum muncul, refresh ulang (n/14)` | Kartu belum tampil, halaman di-refresh lagi. |
| `kartu produk tidak ketemu` | Kata kunci `card` dan judul promo tidak cocok dengan kartu mana pun. |
| `kartu diklik tapi Total tetap Rp0, cek halaman` | Kartu tidak benar-benar terpilih setelah dicoba berulang kali (sampai 20 detik). |
| `produk terpilih bukan ..., cek halaman` | Kartu yang terpilih tidak sesuai produk. |
| `promo gagal dipasang: ...` | Promo tidak terpasang setelah `MAX_PROMO_RETRY` percobaan. Alasannya ikut tertulis. |
| `ID tidak ditemukan, cek ID` / `ID dan server tidak ditemukan, cek ID & server` | Situs tidak menemukan akun. Cek ID (dan server) di panel. |
| `Pembelian Produk Dibatasi: ...` | ID sudah pernah membeli produk ini. Ganti akun. |
| `timeout` | Proses melewati `TIMEOUT_MS`. |
| `jam target lewat. Tap = menu akun / mulai manual` | Jam refresh sudah lewat saat halaman dibuka. Ketuk bar, lalu **Mulai sekarang**. |
| `DRY RUN sukses, tombol Bayar ketemu (tidak diklik)` | Semua langkah berhasil, Bayar sengaja tidak ditekan. |
| `halaman pembayaran QRIS terbuka, silakan bayar` | Pesanan dibuat, tinggal bayar QRIS (kalau webhook tidak diisi). |
| `mengirim webhook...` | Webhook sedang dikirim. |
| `webhook + foto QRIS terkirim` | Pesan Discord terkirim lengkap dengan foto QRIS. |
| `webhook terkirim tanpa foto QRIS` | Pesan terkirim, tetapi foto QRIS tidak ketemu. Lihat footer pesan (dan aktifkan `DEBUG_HOOK`). |
| `webhook gagal (...)` | Pengiriman gagal. Penyebabnya ikut tertulis (mis. `HTTP 404` untuk webhook yang sudah dihapus, `koneksi gagal`, `waktu habis`). |
| `Bayar diklik tapi halaman pembayaran belum terlihat, cek manual` | Bayar sudah ditekan tapi halaman pembayaran belum terdeteksi. Cek halaman secara manual. |

---

## TopUpNoLimit

### Persiapan (manual, sebelum jam mulai)
1. Buka halaman produk di topupnolimit.com.
2. Isi **User ID dan Server**, tekan Cek ID sampai muncul "Selamat datang".
3. Pilih **produk**, pilih **payment** (mis. QRIS), isi **email**.
4. Pastikan kode promo sudah benar (lihat bagian kode promo di bawah).
5. Biarkan layar menyala dan jangan pindah tab. Pastikan jam HP/PC sinkron otomatis.

### Yang dikerjakan script
1. Isi kode promo. Kalau muncul "Kode voucher salah", script mencoba ulang (default sampai 25 detik, karena kode bisa baru aktif tepat saat flash sale mulai).
2. Tekan **Konfirmasi** sampai muncul "Detail Pesanan".
3. Baca **Total Pembayaran**. Kalau melebihi `MAX_TOTAL`, Buy tidak ditekan. Selain itu script menekan **Buy**.
4. Setelah halaman "Menunggu Pembayaran" muncul, pil status menampilkan "SELESAI, QRIS siap, silakan bayar". **Pembayaran QRIS tetap kamu lakukan sendiri** lewat aplikasi bank atau e-wallet.

Script berjalan di halaman yang sedang terbuka, **tanpa refresh**.

### Kode promo
- **Lewat popup (disarankan).** Saat halaman dibuka muncul popup untuk mengisi kode. Untuk menggantinya, ketuk tulisan di pil status (bukan tombol STOP) sebelum hitungan mundur selesai. Kode tersimpan di browser dan dipakai kedua file.
- **Lewat file.** Isi `PROMO: 'KODE'` di `CFG`. Kalau terisi, nilai ini mengalahkan popup. Kosongkan lagi (`PROMO: ''`) untuk kembali memakai popup.

Cek tulisan `promo: ...` di pil status sebelum jam mulai. Kalau tertulis `KOSONG`, script berhenti dengan pesan "kode promo belum diisi".

### Pengaturan (`CFG`)

| Opsi | Arti |
|---|---|
| `START_AT` | Jam mulai (jam perangkat), format `HH:MM:SS`. |
| `TEST_DELAY_SEC` | Lebih dari 0 = abaikan `START_AT`, mulai N detik dari sekarang (untuk tes). `0` = pakai `START_AT`. |
| `DRY_RUN` | `true` = berhenti sebelum Buy dan tidak membuat pesanan. `false` = Buy ditekan. |
| `PROMO` | Kode promo. Kosong = tanya lewat popup. |
| `PROMO_REQUIRED` | `true` = berhenti kalau kode promo belum ada. |
| `PROMO_RETRY_SEC` | Lama mencoba ulang kode yang ditolak. `0` = coba sekali saja. |
| `PROMO_FAIL_CONTINUE` | `true` = kalau promo gagal tetap lanjut Konfirmasi dan Buy. |
| `MAX_TOTAL` | Buy tidak ditekan kalau Total Pembayaran lebih besar dari angka ini. `0` = pengaman mati. |
| `MAX_SEC` | Batas waktu seluruh proses setelah mulai. |

| Opsi | `ori` | `tes` |
|---|---|---|
| `TEST_DELAY_SEC` | `0` | `5` |
| `DRY_RUN` | `false` | `false` |
| `PROMO_RETRY_SEC` | `25` | `0` |
| `PROMO_FAIL_CONTINUE` | `false` | `true` |
| `MAX_TOTAL` | `5000` | `0` |

> **Perhatian:** di file `tes`, `DRY_RUN: false` dan `MAX_TOTAL: 0` berarti Buy tetap ditekan walau promo gagal, sehingga terbentuk pesanan dengan harga normal. Pesanan baru menjadi transaksi kalau QRIS dibayar. Untuk tes tanpa membuat pesanan, ubah `DRY_RUN` menjadi `true`.

### Pesan di pil status

| Pesan | Artinya |
|---|---|
| `Mulai ... lagi \| promo: ...` | Hitungan mundur. Cek kode promo yang tertulis. |
| `kode promo belum diisi` | Kode kosong dan `PROMO_REQUIRED` aktif. |
| `kode promo ditolak terus / kolom promo tidak ketemu` | Kode ditolak sampai batas waktu, atau kolom promo tidak terdeteksi. |
| `Detail Pesanan tidak muncul` | Setelah Konfirmasi tidak ada modal. Cek ID, produk, payment, dan email sudah terisi. |
| `total ... > batas ...` | Total di atas `MAX_TOTAL`, kemungkinan promo belum terpasang. Buy tidak ditekan. |
| `total pembayaran tidak terbaca` | Teks total tidak ditemukan. Set `MAX_TOTAL: 0` untuk mematikan pengaman. |
| `tombol Buy tidak ketemu` | Tombol Buy tidak terdeteksi di modal. |
| `DRY RUN sukses, Buy ketemu` | Semua langkah berhasil, Buy sengaja tidak ditekan. |
| `SELESAI, QRIS siap` | Pesanan dibuat, tinggal bayar QRIS. |

---

## Pengaman

- **`DRY_RUN`** (kedua script) menjalankan seluruh alur tanpa menekan tombol akhir (Bayar atau Buy).
- **Tombol STOP** di pil status menghentikan script TopUpNoLimit kapan saja. Script VCGamers tidak punya tombol STOP; bar status hanya membuka panel. Untuk menghentikannya, tutup tab.
- Di VCGamers, script memastikan produk yang terpilih memang kartu yang dituju sebelum menekan Bayar, dan berhenti kalau ID tidak ditemukan atau pembelian dibatasi.
- Di VCGamers, webhook hanya dikirim ke URL Discord yang tertulis di `HOOK_URL`, dan hanya sekali setelah Bayar berhasil. Gambar yang bukan QR (logo, banner) tidak ikut terkirim.
- Di TopUpNoLimit, **`MAX_TOTAL`** mencegah Buy ditekan saat promo belum terpasang. Naikkan nilainya kalau harga flash sale ditambah biaya layanan bisa melebihi Rp5.000.
- Script berhenti dengan pesan jelas kalau langkah penting gagal, tidak menebak atau mengklik sembarang elemen. Di VCGamers, HP juga bergetar saat script berhenti atau selesai.

## Keterbatasan

- Script mencari tombol dan kolom berdasarkan teks yang tampil di halaman. Kalau situs mengubah tampilannya (mis. tulisan "Konfirmasi", "Buy", "Bayar", "Pakai Promo", "Selesaikan pembayaran", atau "Informasi ... ditemukan"), script perlu disesuaikan.
- Di VCGamers, jarak bar dari atas layar (`BADGE_TOP`) dan kartu yang dicari mengikuti tampilan halaman produk saat ini. Kalau layout berubah, sesuaikan.
- Harga dan foto QRIS di webhook dibaca dari tampilan halaman pembayaran. Kalau tampilannya berubah, harga bisa salah atau foto tidak ketemu. Aktifkan `DEBUG_HOOK` untuk melihat penyebabnya.
- Di TopUpNoLimit, tanda "kode promo diterima" belum diketahui pasti, sehingga script menganggap diterima kalau pesan "Kode voucher salah" tidak muncul lagi. Pengaman `MAX_TOTAL` ada untuk menutup celah ini.
- Browser dapat memperlambat timer di tab yang tidak aktif atau layar yang mati.
- Tidak ada jaminan berhasil mendapatkan kuota flash sale.

## Keamanan data

Jangan menyimpan data pribadi (User ID, email, kode promo yang masih rahasia) di dalam file yang kamu unggah ke repo publik. **Script VCGamers ini juga memuat URL webhook Discord tetap (`HOOK_URL`) di dalam kodenya** - kalau kamu mengunggah file ini ke repo publik, siapa pun yang membaca kodenya bisa melihat dan memakai URL webhook tersebut. Ganti `HOOK_URL` dengan milikmu sendiri sebelum dibagikan, atau hapus token lama di Discord dan buat yang baru kalau sudah terlanjur bocor. Script VCGamers menyimpan akun di `localStorage` browser lewat panel (tanpa enkripsi) dan mengirim ID ke API pihak ketiga saat Cek ID. Script TopUpNoLimit menyimpan kode promo di browser lewat popup, bukan di file.
