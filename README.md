# Auto Flash Sale Userscripts

Kumpulan userscript Tampermonkey untuk membantu **flash sale** top up game di dua situs:

- **[VCGamers](https://vcgamers.com)**: refresh otomatis (diulang kalau kartu flash sale belum muncul), pilih kartu promo, isi kode promo dan ID, pilih QRIS, lalu tekan **Bayar**. Akun dikelola lewat menu di pil status.
- **[TopUpNoLimit](https://topupnolimit.com)**: kamu isi data akun dan produk sendiri; script hanya mengerjakan **kode promo → Konfirmasi → Buy**.

> Proyek tidak resmi dan tidak berafiliasi dengan VCGamers maupun TopUpNoLimit. Pemakaian sepenuhnya tanggung jawab kamu. Cek syarat dan ketentuan masing-masing situs.

## Isi repo

| File | Situs | Fungsi |
|---|---|---|
| `vcgamers-org_user.js` | VCGamers | Versi asli (v3.6). Refresh terjadwal jam 15:00:00, alur penuh sampai tombol Bayar, kelola akun dan produk lewat menu. |
| `vcgamers-auto-test_user.js` | VCGamers | Versi tes. Mulai beberapa detik setelah halaman dibuka dan berhenti sebelum Bayar. |
| `topupnolimit-fs-ori_user.js` | TopUpNoLimit | Versi asli. Mulai di jam yang ditentukan, ada pengaman total. |
| `topupnolimit-fs-tes_user.js` | TopUpNoLimit | Versi tes. Mulai 5 detik setelah halaman dibuka, promo dicoba sekali. |

Setiap versi (asli dan tes) punya nama dan namespace berbeda sehingga bisa terpasang bersamaan, tetapi **aktifkan satu saja per situs** pada satu waktu supaya tidak bentrok.

## Cara pasang

1. Pasang ekstensi [Tampermonkey](https://www.tampermonkey.net/) di browser.
2. Buka Dashboard Tampermonkey → tombol **+** (script baru).
3. Hapus isi bawaan, tempel seluruh isi file `.js`, lalu simpan.

Alternatif: tab **Utilitas** → **Impor dari file**. Kalau file ditolak, ganti ekstensinya menjadi `.user.js`. Nama file tidak memengaruhi cara kerja script, yang dibaca adalah blok `// ==UserScript==` di bagian atas isi file.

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
2. Ketuk pil status di atas layar untuk membuka menu **Akun & produk**. Pilih produk, lalu tambah akun (lihat bagian [Menu akun & produk](#menu-akun--produk)).
3. Biarkan layar menyala dan jangan pindah tab. Pastikan jam HP/PC sinkron otomatis.

Script menjadwalkan refresh sendiri dan melanjutkan alurnya setelah halaman dimuat ulang. Selama menunggu, pil menampilkan nama produk, nama akun, dan hitungan mundur.

### Yang dikerjakan script
1. Menunggu jam `REFRESH_AT` (default **15:00:00.000**, jam perangkat), lalu me-refresh halaman. Kalau kartu flash sale belum muncul, halaman di-refresh lagi (lihat [Refresh ulang otomatis](#refresh-ulang-otomatis)).
2. **1/5** Memilih kartu produk. Kalau Total masih Rp0 atau yang terpilih ternyata produk lain, kartu dipilih ulang.
3. **2/5** Mengisi kode promo. Kalau kolom promo belum bisa dipakai, langkah ini diulang setelah QRIS dipilih.
4. **3/5** Mengisi ID akun (dan Server ID untuk Mobile Legends).
5. **4/5** Memilih payment (default QRIS).
6. **5/5** Menekan **Cek ID**, **Mengerti**, dan **Cek Total Bayar** sesuai yang muncul, memastikan produk masih benar, lalu menekan **Bayar**.
7. Setelah halaman "Selesaikan pembayaran" terbuka, pil menampilkan "halaman pembayaran QRIS terbuka, silakan bayar". **Pembayaran QRIS tetap kamu lakukan sendiri** lewat aplikasi bank atau e-wallet. HP bergetar saat script selesai atau berhenti.

Pil status menampilkan langkah yang sedang jalan (mis. `3/5`). Ketuk pil kapan saja untuk membuka atau menutup menu.

### Menu akun & produk

Ketuk pil status untuk membuka menu (sheet di bagian bawah layar):

- **Pilih produk**: tombol Free Fire / Mobile Legends. Pilihan tersimpan dan mengalahkan `CFG.PRODUCT`.
- **Akun aktif** ditampilkan dengan ID tersamarkan, plus info mode (refresh otomatis jam berapa, atau mode tes) dan kode promo yang dipakai.
- **Banyak akun per produk**: akun lain tampil di bawahnya, ketuk **Pilih** untuk mengganti akun aktif, ikon tempat sampah untuk menghapus.
- **Tambah akun** dua langkah: isi ID (dan Server ID untuk Mobile Legends) → **Cek ID** → kalau ID ditemukan, tombol berubah hijau **Konfirmasi & simpan**. Akun hanya bisa disimpan setelah ID terverifikasi, dan nickname dari hasil cek dipakai sebagai nama akun. Kalau ID atau server diubah, hasil cek dibatalkan dan harus cek ulang.
- **Mulai sekarang**: menjalankan alur langsung tanpa menunggu jam refresh (berguna kalau jam target sudah lewat atau mau mulai manual).

### Akun dan data
- Tidak ada ID di dalam file script. Akun (ID, server, nickname) disimpan di `localStorage` browser dengan kunci `vc_accounts_v1`, dalam bentuk teks biasa. Tampilannya di menu disamarkan, tetapi datanya tidak dienkripsi, jadi jangan membagikan data browsermu. Data ini dipakai bersama oleh versi asli dan tes di situs yang sama.
- ID dikirim ke API pihak ketiga (`api.isan.eu.org` dan `proceck-api.vercel.app`) **hanya saat kamu menekan Cek ID di menu** untuk mengambil nickname, bukan saat membeli. Tiap API dicoba 2 kali kalau error jaringan atau server, dan semua API ditanya; satu saja yang menemukan nama berarti ID dianggap benar. Kalau kamu tidak mau ID dikirim ke sana, jangan pakai script ini.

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
| `head` | Judul alternatif untuk mencari kartu (kartu pertama di bawahnya), selain judul yang memuat kode promo. Profil `WDP` memakai `flash sale mlbb`, karena judul flash sale ML tidak memuat kode. |

Cara script mencari kartu: pertama kartu yang paling dekat di bawah judul yang memuat kode promo atau `head`; kalau tidak ketemu, kartu yang cocok dengan kata kunci `card`. Dengan `CARD_FIRST: true` urutannya dibalik. Pastikan kartu yang dipilih memang berlaku untuk promonya; kartu biasa tidak menampilkan bagian "Pakai Promo".

### Pengaturan (`CFG`)

| Opsi | Default | Arti |
|---|---|---|
| `PRODUCT` | `FF` | Produk awal, `FF` atau `WDP` (bisa diganti lewat menu pil). |
| `REFRESH_AT` | `15:00:00.000` | Jam refresh, format `HH:MM:SS.mmm`. |
| `TEST_DELAY_SEC` | `0` | Lebih dari 0 = mode tes, refresh N detik setelah halaman dibuka (`REFRESH_AT` diabaikan). |
| `DRY_RUN` | `false` | `true` = berhenti sebelum klik Bayar dan tidak membuat pesanan. |
| `PAYMENT` | `qris` | Teks metode bayar (huruf kecil). |
| `CARD_FALLBACK_ANY` | `false` | `true` = kalau kartu promo tidak ketemu, klik kartu apa saja (hanya dicoba setelah 3 detik pertama). **Biarkan `false`**, supaya script tidak salah pilih kartu. |
| `CARD_FIRST` | `false` | `true` = cari kartu lewat kata kunci `card` dulu, baru lewat judul kode promo. |
| `MAX_PROMO_RETRY` | `30` | Berapa kali mencoba ulang memasang promo (putaran kedua, setelah QRIS dipilih). |
| `TIMEOUT_MS` | `90000` | Batas waktu seluruh proses. |
| `BADGE_ALPHA` | `0.5` | Keburaman latar pil status (`0.25` = kaca 75% transparan, `0.8` = hampir solid). |
| `BADGE_TOP` | `104px` | Jarak pil status dari atas layar (di bawah header VCGamers). |

### Refresh ulang otomatis

Kartu flash sale biasanya baru tersedia beberapa detik setelah jam mulai (dari catatan, sekitar 15:00:07 sampai 15:00:13) dan halaman **harus di-refresh lagi** untuk melihatnya. Karena itu, setiap kali halaman dimuat setelah refresh terjadwal dan kartu belum ada setelah 1,4 detik, script me-refresh lagi, maksimal 14 kali dalam 45 detik sejak refresh pertama. Pil menampilkan "Kartu flash sale belum muncul, refresh ulang (n/14)". Angka ini ada di konstanta `RELOAD` (`WAIT_MS`, `MAX`, `WINDOW_MS`) di bawah `CFG`.

### Versi tes VCGamers
- `DRY_RUN` aktif dan `TEST_DELAY_SEC` diisi, jadi script berhenti sebelum Bayar. Mode ini bisa kamu buat sendiri di versi asli dengan mengubah dua opsi tersebut.
- Alasan kalau langkah promo gagal (kolom promo tidak ketemu, error di kolom promo, atau promo lain yang terpasang) dicatat di console dengan awalan `[VCAuto promo]`, dan ikut tampil di pesan STOP `promo gagal dipasang: ...`. Dalam mode `DRY_RUN`, promo yang gagal tidak menghentikan script: pil menampilkan `GAGAL (tes), lanjut: ...` selama 4 detik lalu alur diteruskan sampai tombol Bayar.

### Hal yang perlu diketahui
- Promo dianggap berhasil kalau kode muncul di bagian "Pakai Promo", popup Daftar Promo menutup sendiri dan kolom input hilang, atau kolom terkunci berisi kode. Pesan error dicek hanya di sekitar kolom promo, bukan seluruh halaman, supaya kata seperti "habis" atau "kuota" di bagian lain halaman tidak dianggap gagal.
- Kalau promo lain sudah terpasang (mis. promo terbaik otomatis), script menekan **Reset Promo** dulu lalu mengisi kodenya.
- Tombol "Gunakan" pada kartu "Promo Terbaik" sengaja tidak ditekan script, supaya tidak memasang promo yang salah.
- Percobaan promo pertama singkat (4 kali, sampai 10 detik). Kalau bagian "Pakai Promo" belum ada, script lanjut mengisi ID dan memilih QRIS, lalu mengulang promo sampai `MAX_PROMO_RETRY` kali.
- Situs kadang memulihkan pilihan produk lama beberapa detik setelah halaman dimuat. Script mengecek ulang nama produk di bar bawah dan memilih kartu lagi kalau produknya berubah.
- Hasil cek ID di situs dibaca dari teks "Informasi ... ditemukan". Teks "tidak ditemukan" baru dianggap gagal kalau benar-benar tampil di layar, sesudah tombol Cek ID diklik, dan tidak berubah jadi "ditemukan" dalam 4 detik.
- Kalau muncul popup **Pembelian Produk Dibatasi**, berarti ID itu sudah pernah membeli produk ini (batas 1x). Script berhenti; ganti akun lewat menu.

### Pesan di pil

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
| `ID tidak ditemukan, cek ID` / `ID dan server tidak ditemukan, cek ID & server` | Situs tidak menemukan akun. Cek ID (dan server) di menu. |
| `Pembelian Produk Dibatasi: ...` | ID sudah pernah membeli produk ini. Ganti akun. |
| `timeout` | Proses melewati `TIMEOUT_MS`. |
| `jam target lewat. Tap = menu akun / mulai manual` | Jam refresh sudah lewat saat halaman dibuka. Ketuk pil, lalu **Mulai sekarang**. |
| `DRY RUN sukses, tombol Bayar ketemu (tidak diklik)` | Semua langkah berhasil, Bayar sengaja tidak ditekan. |
| `SELESAI, halaman pembayaran QRIS terbuka, silakan bayar` | Pesanan dibuat, tinggal bayar QRIS. |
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
- **Tombol STOP** di pil status menghentikan script TopUpNoLimit kapan saja. Script VCGamers tidak punya tombol STOP; pil hanya membuka menu. Untuk menghentikannya, tutup tab.
- Di VCGamers, script memastikan produk yang terpilih memang kartu yang dituju sebelum menekan Bayar, dan berhenti kalau ID tidak ditemukan atau pembelian dibatasi.
- Di TopUpNoLimit, **`MAX_TOTAL`** mencegah Buy ditekan saat promo belum terpasang. Naikkan nilainya kalau harga flash sale ditambah biaya layanan bisa melebihi Rp5.000.
- Script berhenti dengan pesan jelas kalau langkah penting gagal, tidak menebak atau mengklik sembarang elemen. Di VCGamers, HP juga bergetar saat script berhenti atau selesai.

## Keterbatasan

- Script mencari tombol dan kolom berdasarkan teks yang tampil di halaman. Kalau situs mengubah tampilannya (mis. tulisan "Konfirmasi", "Buy", "Bayar", "Pakai Promo", atau "Informasi ... ditemukan"), script perlu disesuaikan.
- Di VCGamers, jarak pil dari atas layar (`BADGE_TOP`) dan kartu yang dicari mengikuti tampilan halaman produk saat ini. Kalau layout berubah, sesuaikan.
- Di TopUpNoLimit, tanda "kode promo diterima" belum diketahui pasti, sehingga script menganggap diterima kalau pesan "Kode voucher salah" tidak muncul lagi. Pengaman `MAX_TOTAL` ada untuk menutup celah ini.
- Browser dapat memperlambat timer di tab yang tidak aktif atau layar yang mati.
- Tidak ada jaminan berhasil mendapatkan kuota flash sale.

## Keamanan data

Jangan menyimpan data pribadi (User ID, email, kode promo yang masih rahasia) di dalam file yang kamu unggah ke repo publik. Script VCGamers menyimpan akun di `localStorage` browser lewat menu (tanpa enkripsi) dan mengirim ID ke API pihak ketiga saat Cek ID, dan script TopUpNoLimit menyimpan kode promo di browser lewat popup, bukan di file.
