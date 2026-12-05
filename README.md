# Auto Flash Sale Userscripts

Kumpulan userscript Tampermonkey untuk membantu **flash sale** top up game di dua situs:

- **[VCGamers](https://vcgamers.com)**: refresh otomatis (diulang kalau kartu flash sale belum muncul), pilih kartu promo, isi kode promo dan ID, pilih QRIS, lalu tekan **Bayar**. Akun dikelola lewat panel di bar status. Setelah halaman pembayaran QRIS terbuka, data pesanan plus foto QRIS dikirim otomatis ke webhook Discord yang tertanam di script (`HOOK_URL`).
- **[TopUpNoLimit](https://topupnolimit.com)**: kamu isi data akun dan produk sendiri; script hanya mengerjakan **kode promo → Konfirmasi → Buy**.

> Proyek tidak resmi dan tidak berafiliasi dengan VCGamers maupun TopUpNoLimit. Pemakaian sepenuhnya tanggung jawab kamu. Cek syarat dan ketentuan masing-masing situs.

> ⚠️ **Catatan dari etmin:** script ini masih dalam tahap pengembangan, jadi **mungkin masih ada bug**. Etmin akan berusaha benerin satu per satu. Kalau nemu error atau perilaku aneh, kabarin lewat tab **Issues** di repo ini, lebih bagus kalau disertai pesan di bar status atau log console-nya. Jangan lupa tes dulu sebelum hari H, dan jangan 100% bergantung ke script.

## Isi repo

| File                          | Situs        | Fungsi                                                                                                                                      |
| ----------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `vcgamers-org_user_v4_9_2.js` | VCGamers     | Versi utama (v4.9.2). Refresh terjadwal jam 15:00:00, alur penuh sampai tombol Bayar, kelola akun dan produk lewat panel, laporan ke webhook Discord yang tertanam. |
| `vcgamers-auto-test-v4.js`    | VCGamers     | Versi tes. Mulai 10 detik setelah halaman dibuka dan **menekan Bayar sungguhan**.                                                           |
| `topupnolimit-fs-ori_user.js` | TopUpNoLimit | Versi asli. Mulai di jam yang ditentukan, ada pengaman total.                                                                               |
| `topupnolimit-fs-tes_user.js` | TopUpNoLimit | Versi tes. Mulai 5 detik setelah halaman dibuka, promo dicoba sekali.                                                                       |

Setiap versi (utama dan tes) punya nama dan namespace berbeda sehingga bisa terpasang bersamaan, tetapi **aktifkan satu saja per situs** pada satu waktu supaya tidak bentrok. Khusus VCGamers, versi tes membuat pesanan sungguhan setiap dijalankan, jadi jangan dibiarkan aktif saat memakai versi utama.

## Cara pasang

1. Pasang ekstensi [Tampermonkey](https://www.tampermonkey.net/) di browser.
2. Buka Dashboard Tampermonkey → tombol **+** (script baru).
3. Hapus isi bawaan, tempel seluruh isi file `.js`, lalu simpan.

Alternatif: tab **Utilitas** → **Impor dari file**. Kalau file ditolak, ganti ekstensinya menjadi `.user.js`. Nama file tidak memengaruhi cara kerja script, yang dibaca adalah blok `// ==UserScript==` di bagian atas isi file.

Script VCGamers meminta izin koneksi ke `api.isan.eu.org`, `proceck-api.vercel.app`, `discord.com`, `discordapp.com`, dan `*`. Tampermonkey akan menanyakannya saat pertama kali dipakai. Izin `*` diperlukan karena gambar QRIS bisa berasal dari server lain. Izin Discord dipakai untuk mengirim laporan ke webhook yang tertanam di script.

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

| Kondisi               | Isi bar                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| Menunggu jam refresh  | Logo game, nama game, dan hitungan mundur. Garis tipis di bawahnya terisi pelan menuju jam target. |
| Proses berjalan       | Teks status berwarna kuning (mis. "Mencari kartu promo..."), dengan garis yang bergerak.           |
| Sukses                | Teks hijau.                                                                                        |
| Berhenti karena error | Teks merah berawalan "Stop:".                                                                      |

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
7. Setelah halaman "Selesaikan pembayaran" terbuka, bar menampilkan status selesai dan, kalau webhook sudah kamu isi, mengirim pesan ke Discord milikmu. **Pembayaran QRIS tetap kamu lakukan sendiri** lewat aplikasi bank atau e-wallet. HP bergetar saat script selesai atau berhenti.

### Panel akun & produk

Ketuk bar status untuk membuka panel (sheet di bagian bawah layar). Isinya dari atas ke bawah:

- **Kartu countdown.** Hitungan mundur dalam kotak JAM / MENIT / DETIK, label status (Menunggu, Berjalan, Berhasil, Dihentikan), nama akun, info mode (refresh jam berapa, atau mode tes), dan kode promo yang dipakai. Saat proses berjalan, kotak waktu diganti teks status.
- **Game.** Dua kartu: Free Fire dan Mobile Legends. Pilihan tersimpan dan mengalahkan `CFG.PRODUCT`.
- **Akun.** Daftar akun untuk game terpilih, ID ditampilkan tersamarkan. Ketuk satu baris untuk menjadikannya akun aktif (diberi label **Aktif**), ikon tempat sampah untuk menghapus. Tombol **Tambah** membuka atau menutup form tambah akun.
- **Tambah akun** dua langkah: isi ID (dan Server ID untuk Mobile Legends) → **Cek ID** → kalau ID ditemukan, tombol berubah hijau **Konfirmasi & simpan**. Akun hanya bisa disimpan setelah ID terverifikasi, dan nickname dari hasil cek dipakai sebagai nama akun. Kalau ID atau server diubah, hasil cek dibatalkan dan harus cek ulang. Form ini muncul otomatis kalau belum ada akun.
- **Mulai sekarang** (menempel di dasar): menjalankan alur langsung tanpa menunggu jam refresh (berguna kalau jam target sudah lewat atau mau mulai manual).

### Webhook Discord

Mulai v4.9.2, URL webhook **tertanam di dalam script** (konstanta `HOOK_URL`) dan tidak bisa diubah lewat panel. Panel tidak lagi punya kolom webhook, tombol Simpan, atau Tes kirim. Setiap pesanan yang berhasil sampai halaman pembayaran QRIS otomatis dilaporkan ke webhook itu.

**Mengganti webhook**

1. Di Discord, buat webhook: **Pengaturan Channel → Integrasi → Webhook → Webhook Baru → Salin URL Webhook**.
2. Buka file script, cari baris `const HOOK_URL = '...'`, lalu ganti isinya dengan URL barumu. Script hanya menerima URL berbentuk `https://discord.com/api/webhooks/<id>/<token>` (termasuk `discordapp.com`, `ptb.`, dan `canary.`). Kalau bentuknya salah, tidak ada yang dikirim.
3. Simpan script di Tampermonkey.

> **Peringatan:** URL webhook berisi token rahasia, dan karena tertanam di file, **siapa pun yang memegang file script ini ikut memegang webhook-nya**. Jangan unggah file ini ke repo publik dengan webhook yang masih aktif. Siapa pun bisa mengirim pesan ke channelmu, dan semua pengguna script akan mengirim data pesanan (ID, nickname, harga, foto QRIS) ke webhook itu. Kalau URL bocor, hapus webhook di Discord lalu buat yang baru.

**Isi pesan**

- Pengirim dan footer: `<Nama website> Auto Promo`, mis. "VCGamers Auto Promo".
- Judul: nama game dan "QRIS dibuat".
- **ID**. Untuk Mobile Legends tampil sebagai `id (server)`.
- **Nickname** dari akun yang tersimpan.
- **Harga**, dibaca dari tulisan "Total ... Rp..." di halaman.
- **Jam - Tanggal**, jam perangkat, mis. `14:03:22 - 03/12/2026`.
- **Foto QRIS** sebagai gambar di bawah pesan.

**Cara script mencari foto QRIS**: elemen gambar, canvas, atau svg berbentuk kotak (sekitar 120 sampai 700 px) yang terlihat di layar. Yang berada di dekat tulisan "selesaikan pembayaran", "scan", atau "QRIS" diutamakan (petunjuk teks hanya dihitung dari pembungkus dekat gambar, bukan seluruh halaman), dan yang di luar layar hanya dipakai kalau jelas dekat tulisan itu. Tanpa tulisan itu, hanya gambar buatan (data, blob, canvas, svg) berukuran minimal 180 px yang dianggap QR, sehingga logo atau banner biasa tidak ikut terkirim. Script menunggu sampai 12 detik sampai QRIS selesai dimuat.

Kalau QRIS tidak ketemu, pesan tetap terkirim, footer menulis "foto QRIS tidak ketemu", dan ada tambahan kolom **Gambar di halaman** berisi daftar gambar yang terbaca di halaman. Kolom ini membantu etmin memperbaiki pencarian foto kalau tampilan situs berubah, jadi kalau kamu melapor soal foto QRIS yang tidak muncul, sertakan isinya.

Pesan terkirim sekali per pesanan, hanya kalau Bayar benar-benar ditekan dan halaman pembayaran terdeteksi. Dalam mode `DRY_RUN`, webhook tidak dikirim. Hasil pengiriman tampil di bar status (terkirim atau gagal beserta penyebabnya).

### Akun dan data

- Tidak ada ID di dalam file script. Akun (ID, server, nickname) disimpan di `localStorage` browser dengan kunci `vc_accounts_v1`, dalam bentuk teks biasa. Tampilannya di panel disamarkan, tetapi datanya tidak dienkripsi, jadi jangan membagikan data browsermu. Data ini dipakai bersama oleh versi utama dan tes di situs yang sama.
- URL webhook Discord **tertanam di file script** (`HOOK_URL`), tidak disimpan di browser. URL ini berisi token rahasia: siapa pun yang memegang file script bisa mengirim pesan ke channel itu. Jangan dibagikan, dan kalau bocor, hapus webhook-nya di Discord lalu buat yang baru.
- ID dikirim ke API pihak ketiga (`api.isan.eu.org` dan `proceck-api.vercel.app`) **hanya saat kamu menekan Cek ID di panel** untuk mengambil nickname, bukan saat membeli. Tiap API dicoba 2 kali kalau error jaringan atau server, dan semua API ditanya; satu saja yang menemukan nama berarti ID dianggap benar. Kalau kamu tidak mau ID dikirim ke sana, jangan pakai script ini.
- Setiap kali Bayar berhasil, ID akun, nickname, harga, dan foto QRIS dikirim ke webhook yang tertanam di script.

### Produk dan kode promo

Dua profil bawaan ada di `PROFILES`:

| Profil | Produk                             | Kode promo bawaan | Kartu (`card`)        | Dilewati (`skip`) | Judul (`head`)    |
| ------ | ---------------------------------- | ----------------- | --------------------- | ----------------- | ----------------- |
| `FF`   | Free Fire (kartu flash sale)       | `FFSERIBUAN`      | `flash sale`          | -                 | -                 |
| `WDP`  | Mobile Legends Weekly Diamond Pass | `WDPSERIBUAN`     | `weekly diamond pass` | `x2`, `x3`        | `flash sale mlbb` |

Opsi per profil:

| Opsi       | Arti                                                                                                                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `code`     | Kode promo yang diisi.                                                                                                                                                                                 |
| `card`     | Kata kunci teks kartu yang diklik, ditulis huruf kecil semua. Tulis angka tanpa titik (mis. `7290` untuk "7.290 Diamonds"), karena script membuang titik dan koma dari teks kartu sebelum mencocokkan. |
| `skip`     | Kartu yang memuat kata ini dilewati, supaya Weekly Diamond Pass x2 / x3 tidak terpilih.                                                                                                                |
| `head`     | Judul alternatif untuk mencari kartu (kartu pertama di bawahnya), selain judul yang memuat kode promo. Profil `WDP` memakai `flash sale mlbb`, karena judul flash sale ML tidak memuat kode.            |
| `needHead` | Khusus `WDP`, default aktif (hanya `false` yang mematikannya). Lihat penjelasan di bawah.                                                                                                              |

Cara script mencari kartu: pertama kartu yang paling dekat di bawah judul yang memuat kode promo atau `head`; kalau tidak ketemu, kartu yang cocok dengan kata kunci `card`. Dengan `CARD_FIRST: true` urutannya dibalik. Pastikan kartu yang dipilih memang berlaku untuk promonya; kartu biasa tidak menampilkan bagian "Pakai Promo".

**Pengaman khusus Mobile Legends (`needHead`).** Untuk profil `WDP`, script hanya membeli kartu yang berada tepat di bawah judul flash sale. Kalau judul itu belum muncul, kartu "Weekly Diamond Pass" biasa **sengaja tidak dibeli**, supaya kamu tidak tidak sengaja membeli kartu harga normal. Di mode ini `CARD_FIRST` dan pencarian lewat kata kunci `card` tidak dipakai. Pesan yang muncul kalau judulnya tidak ketemu: "kartu produk tidak ketemu (judul flash sale WDP tidak muncul, kartu WDP biasa sengaja tidak dibeli)". Mau mematikan pengaman ini? Tambahkan `needHead: false` di profil `WDP`.

### Pengaturan (`CFG`)

| Opsi                | Default        | Arti                                                                                                                                                              |
| ------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PRODUCT`           | `FF`           | Produk awal, `FF` atau `WDP` (bisa diganti lewat panel).                                                                                                          |
| `REFRESH_AT`        | `15:00:00.000` | Jam refresh, format `HH:MM:SS.mmm`.                                                                                                                               |
| `TEST_DELAY_SEC`    | `0`            | Lebih dari 0 = mode tes, refresh N detik setelah halaman dibuka (`REFRESH_AT` diabaikan).                                                                         |
| `DRY_RUN`           | `false`        | `true` = berhenti sebelum klik Bayar dan tidak membuat pesanan (webhook juga tidak terkirim).                                                                     |
| `PAYMENT`           | `qris`         | Teks metode bayar (huruf kecil).                                                                                                                                  |
| `CARD_FALLBACK_ANY` | `false`        | `true` = kalau kartu promo tidak ketemu, klik kartu apa saja (hanya dicoba setelah 3 detik pertama). **Biarkan `false`** , supaya script tidak salah pilih kartu. |
| `CARD_FIRST`        | `false`        | `true` = cari kartu lewat kata kunci `card` dulu, baru lewat judul kode promo.                                                                                    |
| `MAX_PROMO_RETRY`   | `30`           | Berapa kali mencoba ulang memasang promo (putaran kedua, setelah QRIS dipilih).                                                                                   |
| `TIMEOUT_MS`        | `90000`        | Batas waktu seluruh proses.                                                                                                                                       |
| `BADGE_TOP`         | `104px`        | Jarak bar status dari atas layar (di bawah header VCGamers).                                                                                                      |
| `BADGE_ALPHA`       | `0.5`          | Tidak dipakai lagi sejak tampilan v4 (bar sekarang tidak transparan). Dibiarkan supaya file lama tetap kompatibel.                                                |

Warna tidak diatur lewat `CFG`; satu tema biru dipakai tetap. Opsi `DEBUG_HOOK` yang ada di versi lama sudah dihapus dari versi utama; info debug foto QRIS sekarang otomatis ikut di pesan Discord kalau fotonya tidak ketemu.

### Refresh ulang otomatis

Kartu flash sale biasanya baru tersedia beberapa detik setelah jam mulai (dari catatan, sekitar 15:00:07 sampai 15:00:13) dan halaman **harus di-refresh lagi** untuk melihatnya. Karena itu, setiap kali halaman dimuat setelah refresh terjadwal dan kartu belum ada setelah 1,4 detik, script me-refresh lagi, maksimal 14 kali dalam 45 detik sejak refresh pertama. Bar menampilkan "Kartu flash sale belum muncul, refresh ulang (n/14)". Angka ini ada di konstanta `RELOAD` (`WAIT_MS`, `MAX`, `WINDOW_MS`) di bawah `CFG`.

### Versi tes VCGamers

`vcgamers-auto-test-v4.js` memakai logika dan tampilan yang mirip versi utama, dengan pengaturan berikut:

| Opsi              | Versi utama                 | Versi tes                    |
| ----------------- | --------------------------- | ---------------------------- |
| `PRODUCT`         | `FF`                        | `WDP`                        |
| `TEST_DELAY_SEC`  | `0`                         | `10`                         |
| `DRY_RUN`         | `false`                     | `false`                      |
| `CARD_FIRST`      | `false`                     | `true`                       |
| `MAX_PROMO_RETRY` | `30`                        | `10`                         |
| Profil `FF`       | `FFSERIBUAN` / `flash sale` | `BOOYAH26` / `7290 diamonds` |
| Profil `WDP`      | memakai `head`              | tanpa `head`                 |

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
- Situs kadang memulihkan pilihan produk lama beberapa detik setelah halaman dimuat. Script mengecek ulang nama produk di bar bawah (jeda cek 0,3 detik) dan memilih kartu lagi kalau produknya berubah.
- Hasil cek ID di situs dibaca dari teks "Informasi ... ditemukan". Teks "tidak ditemukan" baru dianggap gagal kalau benar-benar tampil di layar, sesudah tombol Cek ID diklik, dan tidak berubah jadi "ditemukan" dalam 4 detik.
- Kalau muncul popup **Pembelian Produk Dibatasi**, berarti ID itu sudah pernah membeli produk ini (batas 1x). Script berhenti; ganti akun lewat panel.

### Pesan di bar status

Teks di tabel adalah pesan aslinya. Di bar, huruf pertama dibuat kapital, awalan "SELESAI," dibuang, dan pesan berawalan "STOP:" tampil sebagai "Stop: ..." berwarna merah. Kata "badge" pada beberapa pesan berarti bar status.

| Pesan                                                                           | Artinya                                                                                                                         |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `salah halaman, buka halaman free fire` / `mobile legends`                      | Halaman yang terbuka tidak sesuai produk terpilih.                                                                              |
| `belum ada akun. Tap badge, lalu tambah akun`                                   | Belum ada akun untuk produk terpilih.                                                                                           |
| `ID/server akun kosong`                                                         | Data akun yang tersimpan tidak lengkap. Hapus lalu tambah ulang.                                                                |
| `kolom ID tidak ketemu`                                                         | Kolom input ID tidak muncul di halaman sampai batas waktu. Cek halaman produk, lalu coba lagi.                                  |
| `Kartu flash sale belum muncul, refresh ulang (n/14)`                           | Kartu belum tampil, halaman di-refresh lagi.                                                                                    |
| `kartu produk tidak ketemu`                                                     | Judul promo dan kata kunci `card` tidak cocok dengan kartu mana pun. Di ML ditambah keterangan soal judul flash sale (`needHead`). |
| `kartu diklik tapi Total tetap Rp0, cek halaman`                                | Kartu tidak benar-benar terpilih setelah dicoba berulang kali (sampai 20 detik).                                                |
| `produk terpilih bukan ..., cek halaman`                                        | Kartu yang terpilih tidak sesuai produk.                                                                                        |
| `promo gagal dipasang: ...`                                                     | Promo tidak terpasang setelah `MAX_PROMO_RETRY` percobaan. Alasannya ikut tertulis.                                             |
| `ID tidak ditemukan, cek ID` / `ID dan server tidak ditemukan, cek ID & server` | Situs tidak menemukan akun. Cek ID (dan server) di panel.                                                                       |
| `Pembelian Produk Dibatasi: ...`                                                | ID sudah pernah membeli produk ini. Ganti akun.                                                                                 |
| `timeout`                                                                       | Proses melewati `TIMEOUT_MS`.                                                                                                   |
| `ERROR: ...`                                                                    | Ada error tak terduga di script (kemungkinan bug). Alasannya tertulis dan tercatat di console dengan awalan `[VCAuto]`. Laporkan ke etmin lewat Issues. |
| `jam target lewat. Tap = menu akun / mulai manual`                              | Jam refresh sudah lewat saat halaman dibuka. Ketuk bar, lalu **Mulai sekarang**.                                                |
| `DRY RUN sukses, tombol Bayar ketemu (tidak diklik)`                            | Semua langkah berhasil, Bayar sengaja tidak ditekan.                                                                            |
| `halaman pembayaran QRIS terbuka, silakan bayar`                                | Pesanan dibuat, tinggal bayar QRIS (kalau webhook tidak diisi).                                                                 |
| `mengirim webhook...`                                                           | Webhook sedang dikirim.                                                                                                         |
| `webhook terkirim, silakan bayar`                                               | Pesan Discord terkirim ke webhook. Cek footer pesannya untuk tahu foto QRIS ikut terkirim atau tidak.                   |
| `webhook gagal (...), silakan bayar`                                            | Pengiriman gagal. Penyebabnya ikut tertulis (mis. `HTTP 404` untuk webhook yang sudah dihapus, `koneksi gagal`, `waktu habis`). Pesanan tetap dibuat, bayar manual. |
| `Bayar diklik tapi halaman pembayaran belum terlihat, cek manual`               | Bayar sudah ditekan tapi halaman pembayaran belum terdeteksi. Cek halaman secara manual.                                        |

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

| Opsi                  | Arti                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------- |
| `START_AT`            | Jam mulai (jam perangkat), format `HH:MM:SS`.                                                       |
| `TEST_DELAY_SEC`      | Lebih dari 0 = abaikan `START_AT`, mulai N detik dari sekarang (untuk tes). `0` = pakai `START_AT`. |
| `DRY_RUN`             | `true` = berhenti sebelum Buy dan tidak membuat pesanan. `false` = Buy ditekan.                     |
| `PROMO`               | Kode promo. Kosong = tanya lewat popup.                                                             |
| `PROMO_REQUIRED`      | `true` = berhenti kalau kode promo belum ada.                                                       |
| `PROMO_RETRY_SEC`     | Lama mencoba ulang kode yang ditolak. `0` = coba sekali saja.                                       |
| `PROMO_FAIL_CONTINUE` | `true` = kalau promo gagal tetap lanjut Konfirmasi dan Buy.                                         |
| `MAX_TOTAL`           | Buy tidak ditekan kalau Total Pembayaran lebih besar dari angka ini. `0` = pengaman mati.           |
| `MAX_SEC`             | Batas waktu seluruh proses setelah mulai.                                                           |

| Opsi                  | `ori`   | `tes`   |
| --------------------- | ------- | ------- |
| `TEST_DELAY_SEC`      | `0`     | `5`     |
| `DRY_RUN`             | `false` | `false` |
| `PROMO_RETRY_SEC`     | `25`    | `0`     |
| `PROMO_FAIL_CONTINUE` | `false` | `true`  |
| `MAX_TOTAL`           | `5000`  | `0`     |

> **Perhatian:** di file `tes`, `DRY_RUN: false` dan `MAX_TOTAL: 0` berarti Buy tetap ditekan walau promo gagal, sehingga terbentuk pesanan dengan harga normal. Pesanan baru menjadi transaksi kalau QRIS dibayar. Untuk tes tanpa membuat pesanan, ubah `DRY_RUN` menjadi `true`.

### Pesan di pil status

| Pesan                                                 | Artinya                                                                              |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `Mulai ... lagi \| promo: ...`                        | Hitungan mundur. Cek kode promo yang tertulis.                                       |
| `kode promo belum diisi`                              | Kode kosong dan `PROMO_REQUIRED` aktif.                                              |
| `kode promo ditolak terus / kolom promo tidak ketemu` | Kode ditolak sampai batas waktu, atau kolom promo tidak terdeteksi.                  |
| `Detail Pesanan tidak muncul`                         | Setelah Konfirmasi tidak ada modal. Cek ID, produk, payment, dan email sudah terisi. |
| `total ... > batas ...`                               | Total di atas `MAX_TOTAL`, kemungkinan promo belum terpasang. Buy tidak ditekan.     |
| `total pembayaran tidak terbaca`                      | Teks total tidak ditemukan. Set `MAX_TOTAL: 0` untuk mematikan pengaman.             |
| `tombol Buy tidak ketemu`                             | Tombol Buy tidak terdeteksi di modal.                                                |
| `DRY RUN sukses, Buy ketemu`                          | Semua langkah berhasil, Buy sengaja tidak ditekan.                                   |
| `SELESAI, QRIS siap`                                  | Pesanan dibuat, tinggal bayar QRIS.                                                  |

---

## Catatan perubahan

**v4.9.2**

- Webhook Discord tertanam di script (`HOOK_URL`), kolom webhook di panel dihapus. Webhook demo palsu dihapus.
- Pencarian foto QRIS diperbaiki: petunjuk teks "qris/scan" tidak lagi dihitung dari seluruh halaman (sebelumnya logo/banner bisa ikut terpilih), menunggu sampai 12 detik, dan gambar di luar layar dipakai kalau jelas dekat tulisan QRIS.
- Harga di webhook tidak lagi berakhiran titik (mis. `Rp14.200.`).
- Kalau kolom ID tidak muncul, script berhenti dengan pesan `kolom ID tidak ketemu`, bukan error teknis.

---

## Pengaman

- **`DRY_RUN`** (kedua script) menjalankan seluruh alur tanpa menekan tombol akhir (Bayar atau Buy).
- **Tombol STOP** di pil status menghentikan script TopUpNoLimit kapan saja. Script VCGamers tidak punya tombol STOP; bar status hanya membuka panel. Untuk menghentikannya, tutup tab.
- Di VCGamers, script memastikan produk yang terpilih memang kartu yang dituju sebelum menekan Bayar, dan berhenti kalau ID tidak ditemukan atau pembelian dibatasi.
- Di VCGamers (Mobile Legends), kartu Weekly Diamond Pass biasa tidak dibeli kalau judul flash sale belum muncul (`needHead`).
- Di VCGamers, webhook hanya dikirim ke URL Discord yang tertanam di script, dan hanya sekali setelah Bayar berhasil. Gambar yang bukan QR (logo, banner) tidak ikut terkirim.
- Di TopUpNoLimit, **`MAX_TOTAL`** mencegah Buy ditekan saat promo belum terpasang. Naikkan nilainya kalau harga flash sale ditambah biaya layanan bisa melebihi Rp5.000.
- Script berhenti dengan pesan jelas kalau langkah penting gagal, tidak menebak atau mengklik sembarang elemen. Di VCGamers, HP juga bergetar saat script berhenti atau selesai.

## Keterbatasan

- **Script masih bisa mengandung bug.** Etmin akan terus berusaha memperbaikinya, tapi belum ada jaminan semuanya mulus di setiap kondisi (HP, browser, koneksi, atau perubahan tampilan situs yang berbeda-beda).
- Script mencari tombol dan kolom berdasarkan teks yang tampil di halaman. Kalau situs mengubah tampilannya (mis. tulisan "Konfirmasi", "Buy", "Bayar", "Pakai Promo", "Selesaikan pembayaran", atau "Informasi ... ditemukan"), script perlu disesuaikan.
- Di VCGamers, jarak bar dari atas layar (`BADGE_TOP`) dan kartu yang dicari mengikuti tampilan halaman produk saat ini. Kalau layout berubah, sesuaikan.
- Harga dan foto QRIS di webhook dibaca dari tampilan halaman pembayaran. Kalau tampilannya berubah, harga bisa salah atau foto tidak ketemu. Lihat kolom **Gambar di halaman** di pesan Discord untuk melihat penyebabnya.
- Di TopUpNoLimit, tanda "kode promo diterima" belum diketahui pasti, sehingga script menganggap diterima kalau pesan "Kode voucher salah" tidak muncul lagi. Pengaman `MAX_TOTAL` ada untuk menutup celah ini.
- Browser dapat memperlambat timer di tab yang tidak aktif atau layar yang mati.
- Tidak ada jaminan berhasil mendapatkan kuota flash sale.

## Keamanan data

Jangan menyimpan data pribadi (User ID, email, kode promo yang masih rahasia) di dalam file yang kamu unggah ke repo publik. Khusus v4.9.2, URL webhook Discord **tertanam di dalam kode** (`HOOK_URL`). Kalau file ini kamu bagikan atau unggah ke repo publik, webhook ikut terlihat oleh semua orang: ganti `HOOK_URL` dengan string kosong atau URL contoh sebelum membagikan. Jaga URL webhook seperti password, karena siapa pun yang memegangnya bisa mengirim pesan ke channel Discord itu.

Script VCGamers menyimpan akun di `localStorage` browser lewat panel (tanpa enkripsi) dan mengirim ID ke API pihak ketiga saat Cek ID. Script TopUpNoLimit menyimpan kode promo di browser lewat popup, bukan di file.

Kalau webhook pernah terlanjur terlihat publik (mis. file ter-upload ke repo), hapus di Discord dan buat yang baru.
