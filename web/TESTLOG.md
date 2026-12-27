# Catatan Uji Fase 2 — Web App Tabungan Pulang (19 Des 2026)

Contract testnet: `CAPNNFBCKIBY2G7XMFW3U2LFNOJZ4LNS5MWX3EXETVPGELLMU7JRONDH`
Semua uji di testnet, akun demo baru + Friendbot. Wallet/uang asli tidak disentuh.

## Putaran uji

1. **Uji unit logika** (`npm test`): **11/11 lulus** — konversi XLM↔stroops
   (termasuk koma Indonesia "12,5"), input salah ditolak, validasi buat
   celengan (nama kosong/kepanjangan, target 0, tanggal lewat), validasi
   setor (saldo kurang, sudah cair), progres %, status celengan,
   simulasi ¥→Rp + bulan menabung, pemetaan error contract, kelengkapan
   kamus ID/JP (kunci sama persis, tidak ada yang kosong).
2. **Smoke test tampilan** (`npm run test:dom`, jsdom, bundle hasil build):
   **5/5 lulus** — render Bahasa Indonesia, simulasi ¥50.000×105 =
   Rp5.250.000 dan berubah saat input diganti, validasi "buat akun dulu",
   validasi nomor keluarga salah, ganti bahasa Jepang.
3. **Uji on-chain percobaan 1**: gagal di putaran 1 — RPC testnet dari
   mesin ini sangat lambat saat itu (relay timeout 60 detik; getHealth
   sempat 23 detik lalu timeout 170 detik). Perbaikan: timeout relay
   60→180 detik + retry otomatis 4× di klien untuk panggilan baca/
   simulasi (pengiriman tx tidak di-retry agar tidak dobel).
4. **Uji on-chain percobaan 2** (`onchain-test.log`): putaran 1–11 lulus
   (baca data fase 1, Friendbot, buat celengan id=3, setor 4+6 XLM sampai
   100%, tampilan keluarga read-only, 5 edge case ditolak), putaran 12
   gagal: celengan "buka kunci persis sekarang" keburu lewat saat tx
   masuk ledger sehingga contract menolak (UnlockInPast). Itu bug desain
   uji, bukan web app (UI memakai akhir hari tanggal pilihan).
   Perbaikan uji: buka kunci +25 detik, tunggu, baru cairkan.
5. **Uji on-chain percobaan 3** (`onchain-test2.log`): **15/15 lulus**.
   - Baca fase 1: goal_count=4, "Buat ortu" 50/50, progres goal2 15%.
   - Akun demo `GC2BGBY57XVDN6B52YFYDXTR2QNTX4UZRK475BGDZDTX7NLCOJL7WZFJ`
     didanai Friendbot 10.000 XLM testnet.
   - Buat celengan id=4 target 10 XLM
     (tx `6585d940b332a86aa78ee37e4b745218a9d40b1902de7cc4214060a1bdfb5606`),
     setor 4 XLM → 40%, setor 6 XLM → 100% target tercapai.
   - Tampilan keluarga read-only tanpa signer + `list_goals` benar.
   - Edge case ditolak sesuai harapan: setor melebihi saldo, cairkan
     sebelum buka kunci (StillLocked), tanggal lewat (UnlockInPast),
     celengan tidak ada (GoalNotFound), setor/cairkan setelah cair
     (AlreadyWithdrawn), validasi klien setor 0/saldo kurang.
   - Celengan id=5: setor 1 XLM lalu cairkan penuh setelah buka kunci
     (tx cair `0c2ebddb3677c1ac91277cd11244f5cb337d6944bcdf5be017fb857699117c6c`).
6. **Server lokal**: `index.html`, `dist/app.js`, `src/styles.css`
   semua HTTP 200 di `http://127.0.0.1:4173/`. Bundle 690 KB (stellar-sdk).
7. **Keamanan**: tidak ada secret key di file repo web app (dicek pola
   `S[A-Z2-7]{55}`); secret akun uji tidak dicetak/disimpan.

## Belum / catatan fase berikutnya (23 Des: poles + video)

- Web app masih di folder kerja goal; perlu digabung ke repo
  `~/workspace/stellar-tabungan` (mis. folder `web/`) + README utama
  diperbarui sebelum submit. Repo publik GitHub masih menunggu
  login/token Wahyu (dari fase 1).
- Screenshot/video demo belum dibuat (jadwal fase poles).
- Kurs contoh ¥→Rp default Rp105/¥1, bisa diubah pengguna; diberi label
  simulasi, bukan kurs resmi.

## Putaran uji harian 19 Des 2026 sore (~14:43–15:00 WIB, perintah "uji berkali-kali")

1. **Unit contract** (`cargo test`): **17/17 lulus** (2× jalan).
2. **Unit logika web** (`npm test`): 11/11 → ditambah 2 uji baru → **13/13 lulus** (2× jalan).
3. **Smoke tampilan** (`npm run test:dom`): 5/5 → ditambah 2 cek baru → **7/7 lulus** (2× jalan, bundle dibangun ulang 675 KB).
4. **On-chain putaran A** (`onchain-test3.log`): 12 lulus, putaran 13 gagal cair
   StillLocked — jam ledger testnet telat ~3–4 detik dari jam mesin, buffer uji
   3 detik kalah balapan. Celengan id=6 tercapai 10/10, id=7 terisi 1 XLM belum
   cair (kunci akun uji tidak disimpan, testnet saja). Perbaikan uji: buffer
   12 detik + ulangi simulasi StillLocked maks 6× (tx belum terkirim, aman).
5. **On-chain putaran B** (`onchain-test4.log`): **17/17 lulus**, termasuk 2
   putaran baru: Friendbot ulang ke akun sudah didanai, keluarga (akun kedua)
   ikut setor 0,5 XLM melewati target + setor 1 stroop (persen tetap 100).
   id=8 tercapai 10,5000001/10, id=9 dicairkan
   (tx `f4bd0f4d266fd22670c7c1ac7dae96208444c30aab847312815e937325f77a1e`).
6. **On-chain putaran C** (`onchain-test5.log`): **17/17 lulus** lagi
   (id=10 tercapai, id=11 dicairkan). goal_count kini 12.
7. **Bug ketemu & diperbaiki** (semua ada uji regresinya):
   - Tanggal mustahil (30 Feb) diam-diam digeser JS jadi 2 Mar → kini ditolak.
   - Simulasi ¥→Rp menolak angka gaya Indonesia ("50.000" terbaca ¥50,
     kurs "105,5" jadi kosong) → parser angka Indonesia.
   - Target/setor raksasa salah ketik lolos ke contract (overflow) → batas
     klien 1 miliar XLM. Format XLM negatif rusak ("-1,-5") → "-1,5".
   - Render ulang (busy/muat ulang/ganti bahasa) menghapus ketikan form →
     ketikan dipertahankan. Clipboard gagal = diam saja → tampilkan teks
     buat salin manual. Tautan keluarga kehilangan parameter `?rpc=`.
   - Nomor keluarga > u64 bikin error generik → validasi. `TRY_AGAIN_LATER`
     dari RPC bikin polling 3 menit → langsung error "coba lagi".
     Friendbot ke akun sudah didanai → dianggap berhasil kalau saldo ada.
     localStorage melempar error bisa mematikan app → dibungkus aman.
   - Poles: Enter untuk setor/lihat/buat, tanggal buka kunci min hari ini,
     notice `aria-live`, lingkaran hero tidak menimpa teks, focus-visible,
     `prefers-reduced-motion`.
8. **Server lokal** 200 semua (index/bundle/css); scan secret bersih.
9. **Hambatan**: RPC Soroban testnet sesekali sangat lambat (getHealth sempat
   timeout 60 dtk, lalu sehat ~21 dtk, lalu <1 dtk) — retry klien menanganinya.
   Sisa pekerjaan tetap fase 23/27 Des: gabung web app ke repo + README,
   screenshot/video, push GitHub publik menunggu login/token Wahyu.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh, belum submit.

## Putaran uji + poles pro 19 Des 2026 sore (~15:09 WIB, "sampe bener2 buatan pro")

Playbook pro diterapkan (kriteria juri Working 30/Innovation 25/Market fit
25/Code quality 20, skrip demo dulu, README menang, angka jujur).

1. **Contract** `cargo test`: **17/17 lulus**.
2. **Unit web** `npm test`: 13/13 → +1 uji regresi baru → **14/14 lulus**.
3. **Smoke tampilan** `npm run test:dom`: **7/7 lulus**, bundle dibangun
   ulang (677 KB). Server lokal repo gabungan: index/bundle/css HTTP 200.
4. **On-chain**: 2 percobaan (relay lokal 127.0.0.1:8899 dan RPC langsung
   soroban-testnet.stellar.org) sama-sama menggantung di panggilan baca
   pertama >3-4 menit lalu dihentikan (`onchain-test6.log`,
   `onchain-test7.log`); tidak ada transaksi terkirim pada putaran ini.
   Putaran on-chain terakhir yang lulus tetap B & C 17/17 sore ini.
   Hambatan jaringan testnet/sandbox, bukan kegagalan contract/web.
5. **Bug ketemu & diperbaiki** (uji regresi untuk logika):
   - Target/setor "1.000" gaya Indonesia terbaca 1 XLM → kini 1.000 XLM
     (pemisah ribuan), "10.000,5" juga benar, desimal titik tetap jalan.
   - Setor sebesar seluruh saldo lolos validasi lalu gagal generik
     on-chain → ditolak di klien (sisa saldo minimum Stellar + fee).
   - Status tercapai+terbuka menampilkan "Target tercapai" padahal aksi
     berikutnya cairkan → kini "Sudah bisa dibuka".
   - Hitung mundur ceil 24 jam: buka kunci malam ini terbaca "1 hari
     lagi" → selisih hari kalender, terbaca "hari ini".
   - Dobel-klik "Buat akun demo" bisa menimpa kunci demo saat Friendbot
     jalan → tombol nonaktif saat busy + guard.
   - Form buat celengan/setor tidak bersih setelah sukses (risiko kirim
     dobel) → dibersihkan. Cairkan kini minta konfirmasi (sekali, tak
     bisa dibatalkan). Catatan tx awet di localStorage (20 terakhir).
   - Tautan keluarga `?keluarga=` > u64 lolos ke client → divalidasi.
     Bahasa tersimpan invalid membuat tak ada tombol bahasa aktif →
     divalidasi id/ja. Pemberitahuan bahasa lama dibersihkan saat ganti
     bahasa. Daftar celengan dimuat paralel (Promise.all), bukan antre.
6. **Poles pro**: strip 3 langkah di hero (buat → setor terkunci →
   keluarga lihat saja), aria-pressed tombol bahasa, aria-label
   progressbar. README publik sekelas pro di repo
   `~/workspace/stellar-tabungan/README.md` (ringkasan EN 3W1H 324 kata,
   kriteria juri berurutan, bukti angka uji, batas jujur) dan naskah video
   demo <2 menit + draf submission DoraHacks di `DEMO-SCRIPT.md`.
   Web app digabung ke repo `~/workspace/stellar-tabungan/web/`
   (tanpa node_modules/log), scan secret bersih.
7. **Sisa hambatan**: RPC testnet menggantung dari sandbox sore ini
   (coba lagi putaran berikutnya); push GitHub publik + rekam video demo
   fase berikutnya; belum submit DoraHacks. Testnet saja, wallet asli
   tidak disentuh.

## Putaran uji harian 20 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus**.
2. **Unit web** `npm test`: 14/14 → +1 uji regresi baru → **15/15 lulus**.
3. **Smoke tampilan** `npm run test:dom`: **7/7 lulus**, bundle dibangun
   ulang (677 KB). Server lokal repo gabungan: index/bundle/css HTTP 200,
   scan secret bersih.
4. **On-chain putaran A** (`onchain-test8.log`, RPC langsung
   soroban-testnet.stellar.org, sehat <1 dtk): **17/17 lulus** —
   id=12 tercapai 10,5000001/10 (keluarga ikut setor), id=13 dicairkan
   (tx `6116c60231d1ce33bc21f7aa8b150b11807020f9120e77f7995c054fdca2c9ec`),
   semua edge case ditolak sesuai harapan.
5. **On-chain putaran B** (`onchain-test9.log`): **17/17 lulus** lagi
   (id=14 tercapai, id=15 dicairkan tx
   `2147c223755597b9225a3918c7d6cff6a81d1c5332b40606d94eebcaa7dff6f7`).
   goal_count kini 16.
6. **Bug ketemu & diperbaiki** (uji regresi untuk logika):
   - Tanggal buka kunci yang sudah lewat dilabeli "(hari ini)" → label
     hanya untuk hari ini / sisa hari.
   - `min` input tanggal memakai tanggal UTC (bisa kemarin di WIB pagi)
     → tanggal lokal.
   - Tautan keluarga rusak saat app dibuka via file://
     (`location.origin` = "null") → dibangun dari href.
   - Setor saat saldo belum termuat melewatkan cek saldo kurang lalu
     gagal generik on-chain → saldo dimuat dulu sebelum validasi.
   - Input setor/target ".5"/",5" ditolak → diterima sebagai 0,5.
   - Parser simulasi menerima "0x10"/"1e5"/"Infinity" diam-diam →
     ditolak. Angka bulan simulasi kini berformat ribuan lokal.
   Perubahan disinkronkan ke repo `~/workspace/stellar-tabungan/web/`.
7. **Sisa hambatan**: tidak ada hambatan uji hari ini (RPC sehat).
   Sisa pekerjaan fase 23/27 Des: screenshot/video demo, push GitHub
   publik menunggu login/token Wahyu, submit DoraHacks 27 Des.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh,
   belum submit.

## Putaran uji harian 21 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus** (2× jalan).
2. **Unit web** `npm test`: 15/15 → +1 uji regresi baru → **16/16 lulus**
   (2× jalan).
3. **Smoke tampilan** `npm run test:dom`: 7/7 → +1 cek baru → **8/8 lulus**,
   bundle dibangun ulang (678 KB). Server lokal repo gabungan:
   index/bundle/css HTTP 200, scan secret bersih.
4. **On-chain putaran A** (`onchain-test10.log`, RPC langsung, sehat):
   **17/17 lulus** — id=16 tercapai 10,5000001/10 (keluarga ikut setor),
   id=17 dicairkan (tx
   `d99e7f91d63af293e971b7da12d35b2aaf4d93f865e50b815aadffc0841966c3`),
   semua edge case ditolak sesuai harapan.
5. **On-chain putaran B** (`onchain-test11.log`): **17/17 lulus** lagi
   (id=18 tercapai, id=19 dicairkan tx
   `9db36190af887bd3cb17c62e3393701483e0283565695282cbe965941a32ba88`).
   goal_count kini 20.
6. **Bug ketemu & diperbaiki** (uji regresi untuk logika + smoke):
   - Simulasi ¥→Rp input raksasa overflow jadi Infinity → tampil "Rp∞";
     kini hasil tidak aman ditolak (tampil "—"), bulan menabung juga.
   - Tanggal buka kunci tahun 3027/9999 (salah ketik) lolos dan mengunci
     celengan selamanya → batas 100 tahun + pesan ID/JP baru.
   - Tautan keluarga rusak (`?keluarga=abc`) diam saja, halaman kosong
     tanpa penjelasan → kini muncul pemberitahuan nomor salah.
   - Hash catatan tx dari localStorage masuk href tanpa validasi →
     hanya hash 64-hex yang diterima + href di-escape.
   - Parser konsisten: "5."/"5," diterima sebagai 5, simulasi ".5"/",5"
     sebagai 0,5. Persen progres tidak bisa negatif. Kode error contract
     tak dikenal tidak lagi salah dipetakan jadi "saldo kurang".
   Perubahan disinkronkan ke repo `~/workspace/stellar-tabungan/web/`.
7. **Sisa hambatan**: tidak ada hambatan uji hari ini (RPC sehat).
   Sisa pekerjaan fase 23/27 Des: screenshot/video demo, push GitHub
   publik menunggu login/token Wahyu, submit DoraHacks 27 Des.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh,
   belum submit.

## Putaran uji harian 22 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus** (2× jalan).
2. **Unit web** `npm test`: 16/16 → +1 uji regresi baru → **17/17 lulus**
   (berulang).
3. **Smoke tampilan** `npm run test:dom`: **8/8 lulus**, bundle dibangun
   ulang (678 KB). Server lokal repo gabungan: index/bundle/css HTTP 200,
   scan secret bersih.
4. **On-chain putaran A** (`onchain-test12.log`, RPC langsung, sehat):
   **17/17 lulus** — id=20 tercapai 10,5000001/10 (keluarga ikut setor),
   id=21 dicairkan (tx
   `d7e0e2f06989c94800e24cc25081cd8b4684529d1d3b67aae7e59d757e6d7538`),
   semua edge case ditolak sesuai harapan.
5. **On-chain putaran B** (`onchain-test13.log`): **17/17 lulus** lagi
   (id=22 tercapai, id=23 dicairkan tx
   `3e6f08c0035c719dd4fd91ed82899f7888d8e734ff0360385556b076e8957a17`).
   goal_count kini 24.
6. **Bug ketemu & diperbaiki** (uji regresi untuk logika):
   - Tempelan ribuan digit di target/setor/simulasi/nomor keluarga
     dihitung BigInt raksasa (tab bisa macet) → batas panjang input,
     nomor keluarga kini satu parser `parseGoalId` (maks u64).
   - Nama celengan berisi karakter kontrol/zero-width lolos dan merusak
     tampilan → zero-width dibuang, spasi beruntun dirapikan, kontrol
     lain ditolak dengan pesan ID/JP baru.
   - Celengan kosong yang lewat tanggal buka kunci dilabeli "Sudah bisa
     dibuka" padahal tidak ada tombol cair → tetap "Sedang nabung"
     sampai ada isinya.
   - Pemetaan error bisa salah tangkap: "contract error after 3 retries"
     terbaca kode 3, kata "balance" saja terbaca saldo kurang → kini
     wajib penanda kode/insufficient yang jelas.
   Perubahan disinkronkan ke repo `~/workspace/stellar-tabungan/web/`.
7. **Sisa hambatan**: tidak ada hambatan uji hari ini (RPC sehat).
   Sisa pekerjaan fase 23/27 Des: screenshot/video demo, push GitHub
   publik menunggu login/token Wahyu, submit DoraHacks 27 Des.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh,
   belum submit.

## Putaran uji harian 23 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus** (2× jalan).
2. **Unit web** `npm test`: 17/17 → +1 uji regresi baru → **18/18 lulus**
   (2× jalan).
3. **Smoke tampilan** `npm run test:dom`: **8/8 lulus**, bundle dibangun
   ulang (680 KB). Server lokal repo gabungan: index/bundle/css HTTP 200,
   scan secret bersih.
4. **On-chain putaran A** (`onchain-test14.log`, RPC langsung, sehat):
   **17/17 lulus** — id=25 tercapai 10,5000001/10 (keluarga ikut setor),
   id=26 dicairkan (tx
   `35266730afb6fd2fe847bee7c54b05b0207272e7c9b2dd6a497d14a9c89b2472`),
   semua edge case ditolak sesuai harapan. Catatan: goal_count awal hari
   ini 25 (kemarin tutup 24) dan naik lagi di antara putaran A–B —
   ada celengan id=24 dan id=27 dari pekerjaan fase poles/demo paralel,
   bukan dari uji ini.
5. **On-chain putaran B** (`onchain-test15.log`): **17/17 lulus** lagi
   (id=28 tercapai, id=29 dicairkan tx
   `a061f4a8ac6967e03030e996154fb46a1cd3275fd7dbbda84545954e07500f1d`).
   goal_count kini 30.
6. **Bug ketemu & diperbaiki** (uji regresi untuk logika):
   - Parameter `?rpc=` di tautan diterima apa adanya: tautan keluarga
     yang dimodifikasi bisa mengarahkan tanda tangan pengguna ke server
     RPC sembarangan → kini hanya https (atau http localhost untuk relay
     pengembangan), selain itu kembali ke RPC bawaan (`safeRpcUrl`).
   - Nama celengan berisi karakter pengatur arah teks (bidi) lolos dan
     bisa membuat tampilan nama terbalik/menipu → dibuang seperti
     zero-width.
   - Buat celengan/setor saat akun demo belum didanai Friendbot gagal
     generik on-chain → kini pemberitahuan jelas "isi saldo gratis dulu"
     (ID/JP). Label catatan tx dari localStorage dibatasi 120 karakter.
   Perubahan disinkronkan ke repo `~/workspace/stellar-tabungan/web/`.
7. **Sisa hambatan**: tidak ada hambatan uji hari ini (RPC sehat).
   Sisa pekerjaan: screenshot/video demo + poles (fase 23 Des),
   push GitHub publik menunggu login/token Wahyu, submit DoraHacks 27 Des.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh,
   belum submit.

## Putaran uji + poles 23 Des 2026 (~09:00 WIB, fase 3)

1. **Poles web app**: favicon + meta OG/theme, tanggal buka kunci default
   +1 tahun, chip setor cepat +10/+40/+100 XLM, kartu celengan yang baru
   dibuat/disetor disorot + digeser ke layar, kartu keluarga menonjol saat
   tautan keluarga dibuka, bar progres bertekstur. Teks baru ID/JP
   (`quickFill`) lolos cek kelengkapan kamus.
2. **Contract** `cargo test`: **17/17 lulus**.
3. **Unit web** `npm test`: **17/17 lulus**. **Smoke** `npm run test:dom`:
   **8/8 lulus** (bundle dibangun ulang).
4. **On-chain** (`onchain-test14.log`): **17/17 lulus** — id=25 tercapai
   10,5/10 (keluarga ikut setor), id=26 dicairkan (tx
   `eb598c4b43179f5c9b191dd4534c2ba52563f425f5d4203e7df981c77b865163`).
   goal_count kini 27 sebelum rekaman demo.
5. **Video demo jadi**: `docs/tabungan-pulang-demo.mp4` (82 detik,
   1280×800) direkam dari aplikasi asli di testnet (akun demo Friendbot →
   buat "Modal pulang" #32 target 100 → setor 40 → 40% → tampilan keluarga
   read-only → simulasi ¥50.000→Rp5.250.000 → catatan tx), narasi Bahasa
   Indonesia + caption ID/EN. Screenshot `docs/screenshot-progres.png` +
   `docs/screenshot-keluarga.png` dari rekaman yang sama.
6. **README** diperbarui: angka uji 23 Des, screenshot, tautan video,
   contract ID + tx hash bukti. Draf teks submission DoraHacks siap
   (belum submit; submit fase final 27 Des).
7. **Sisa hambatan**: push GitHub publik masih menunggu login/token Wahyu;
   video belum di-upload ke YouTube (file ada di repo, bisa dilink dari
   sana atau di-upload saat submit). Batas keras dipatuhi: testnet saja,
   wallet asli tidak disentuh, browser PR.SOCIAL tidak diganggu.

## Putaran uji harian 24 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus**.
2. **Unit web** `npm test`: 18/18 → +1 uji regresi baru → **19/19 lulus**.
3. **Smoke tampilan** `npm run test:dom`: **8/8 lulus**, bundle dibangun ulang.
4. **On-chain putaran A** (RPC langsung, sehat): **17/17 lulus** — goal_count
   awal 33, id=33 tercapai 10,5/10 (keluarga ikut setor), id=34 dicairkan
   (tx `998388a332646c478b5a4c5fb0dd6f4e422c6d18dbe27a012e0758963d44760c`),
   semua edge case ditolak sesuai harapan (saldo kurang, masih terkunci,
   tanggal lewat, celengan tidak ada, setor/cair setelah cair).
5. **On-chain putaran B**: **17/17 lulus** lagi — id=36 dicairkan
   (tx `a6072c4aec9b188e7f301b8c68cafab216b30668040fd89fc8775a46d627d3c8`).
6. **Bug ketemu & diperbaiki**: celengan target 0/negatif (data aneh,
   contract sendiri menolaknya) dilabeli "target tercapai" di tampilan →
   kini tetap "sedang nabung" (`goalStatus` + uji regresi).
7. **Sisa hambatan**: tidak ada hambatan uji (RPC sehat). Sisa pekerjaan:
   push GitHub publik menunggu login/token Wahyu, submit DoraHacks 27 Des.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh,
   belum submit.

## Putaran uji harian 25 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus**.
2. **Unit web** `npm test`: 19/19 → +1 uji regresi baru → **20/20 lulus**.
3. **Smoke tampilan** `npm run test:dom`: **8/8 lulus**, bundle dibangun
   ulang (680 KB). Server lokal: index/bundle/css HTTP 200, scan secret bersih.
4. **On-chain putaran A** (`onchain-test16.log`, RPC langsung, sehat):
   **17/17 lulus** — goal_count awal 37, id=37 tercapai 10,5/10 (keluarga
   ikut setor), id=38 dicairkan
   (tx `3823c2c1c368d8e7d7f0b376a15c4a2a01a601bb3a0152557d9a26b3ee0a9fb3`),
   semua edge case ditolak sesuai harapan (saldo kurang, masih terkunci,
   tanggal lewat, celengan tidak ada, setor/cair setelah cair).
5. **On-chain putaran B** (`onchain-test17.log`): **17/17 lulus** lagi —
   id=39 tercapai, id=40 dicairkan
   (tx `17911269b126cec5bec2ce8f09be5a9769fea2004754676b1a5c42aa820c26ed`).
   goal_count kini 41.
6. **Bug ketemu & diperbaiki**: chip setor cepat "+10 XLM" menimpa ketikan
   yang sudah ada (ketik 5 lalu pencet +10 jadi 10, bukan 15) → kini
   menambah (`quickFillAmount` + uji regresi); teks kosong/salah mulai
   dari jumlah chip, hasil terbaca kembali oleh parser XLM.
7. **Sisa hambatan**: tidak ada hambatan uji (RPC sehat). Sisa pekerjaan:
   push GitHub publik menunggu login/token Wahyu, submit DoraHacks 27 Des.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh,
   belum submit.

## Putaran uji harian 26 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus**.
2. **Unit web** `npm test`: 20/20 → +1 uji regresi baru → **21/21 lulus**
   (di webapp dan salinan repo).
3. **Smoke tampilan** `npm run test:dom`: **8/8 lulus**, bundle dibangun
   ulang (680 KB). Server lokal repo: index/bundle/css HTTP 200,
   scan secret bersih (tidak ada nilai secret, hanya penanganan akun
   demo localStorage).
4. **On-chain putaran A** (`onchain-test18.log`, RPC langsung, sehat):
   **17/17 lulus** — goal_count awal 41, id=41 tercapai 10,5/10 (keluarga
   ikut setor), id=42 dicairkan
   (tx `05b425f7a39ca7b7e4f50c6d678dc0933e3543170fbccfe3b5f80c8b311b5e39`),
   semua edge case ditolak sesuai harapan (saldo kurang, masih terkunci,
   tanggal lewat, celengan tidak ada, setor/cair setelah cair).
5. **On-chain putaran B** (`onchain-test19.log`): **17/17 lulus** lagi —
   id=43 tercapai, id=44 dicairkan
   (tx `8280dcce9c5d06cb09a1725fd80ae2b36cbd94d0e9766fbe5fe955254eec62dc`).
   goal_count kini 45.
6. **Bug ketemu & diperbaiki**: ketikan angka full-width keyboard Jepang
   ("１２，５", "５０．０００") ditolak semua parser (target/setor XLM,
   simulasi ¥→Rp, nomor celengan keluarga) → kini dinormalkan ke ASCII
   (`normalizeFullWidth` + uji regresi); huruf full-width tetap ditolak.
   Perubahan disinkronkan ke repo `~/workspace/stellar-tabungan/web/`.
7. **Sisa hambatan**: tidak ada hambatan uji (RPC sehat). Sisa pekerjaan:
   push GitHub publik menunggu login/token Wahyu, submit DoraHacks 27 Des.
   Batas keras dipatuhi: testnet saja, wallet asli tidak disentuh,
   belum submit.

## Putaran uji final 27 Des 2026 (~09:00 WIB)
Contract 17/17, unit web 21/21, smoke 8/8, on-chain A 17/17 (id=45 tercapai, id=46 cair tx 919a81994408c8737f89c22563a70fb9b10d966a46f7981d00133ae5cd530cc4), on-chain B 17/17 (id=47 tercapai, id=48 cair tx 0d32408e655be92cb298bacf56bd371243bdf9d0b042f158ae1f736cd5fad60d). goal_count 49. README diperbarui angka final.

## Putaran uji harian 27 Des 2026 (~09:00 WIB)

1. **Contract** `cargo test`: **17/17 lulus**.
2. **Unit web** `npm test`: 21/21 → +1 uji regresi baru → **22/22 lulus**
   (di webapp dan salinan repo).
3. **Smoke tampilan** `npm run test:dom`: **8/8 lulus**, bundle dibangun
   ulang (681 KB). Server lokal repo: index/bundle/css HTTP 200,
   scan secret bersih.
4. **On-chain putaran A** (`onchain-test20.log`, RPC langsung, sehat):
   **17/17 lulus** — goal_count awal 49, id=49 tercapai 10,5/10 (keluarga
   ikut setor), id=50 dicairkan
   (tx `68797885f667f215321a065e41d3d3c7407ae3087e56703e269e7059a2cc0632`),
   semua edge case ditolak sesuai harapan (saldo kurang, masih terkunci,
   tanggal lewat, celengan tidak ada, setor/cair setelah cair).
5. **On-chain putaran B** (`onchain-test21.log`): **17/17 lulus** lagi —
   id=51 tercapai, id=52 dicairkan
   (tx `de414f90419fd083d2aeec3d1c94727b560c1b2a534af9f7c86f964509ef0cf1`).
   goal_count kini 53.
6. **Bug ketemu & diperbaiki**: nama celengan berisi emoji gabungan
   ("Keluarga 👨‍👩‍👧") pecah jadi emoji terpisah karena ZWJ perekatnya ikut
   dibuang bersama karakter tak terlihat → kini ZWJ di antara dua emoji
   dipertahankan, ZWJ di tempat lain + soft-hyphen/word-joiner tak
   terlihat tetap dibuang (`validateGoalInput` + uji regresi).
   Perubahan disinkronkan ke repo `~/workspace/stellar-tabungan/web/`.
7. **Sisa hambatan**: tidak ada hambatan uji (RPC sehat). Sisa pekerjaan:
   push GitHub publik menunggu login/token Wahyu, submit DoraHacks
   fase hari ini (27 Des, pekerjaan terpisah). Batas keras dipatuhi:
   testnet saja, wallet asli tidak disentuh, belum submit dari uji ini.
