# Tabungan Pulang

**Pekerja migran menabung jauh dari rumah, tapi keluarga di rumah tidak bisa
melihat progres tabungan pulangnya. Tabungan Pulang membuat progres itu
terlihat — tanpa memberi keluarga kuasa menarik uangnya.**

Celengan target untuk pekerja migran Indonesia (PMI), dibangun di atas
**Stellar / Soroban (testnet)** untuk hackathon **Stellar Hacks: Full Orbit**
(DoraHacks, deadline 29 Desember 2026). Antarmuka Bahasa Indonesia + Jepang,
dibuat gampang untuk orang awam.

> **Testnet saja.** Uang bohongan dari Friendbot. Tidak ada wallet asli,
> uang asli, atau transaksi mainnet yang disentuh.

---

## English summary (for judges)

**What.** Tabungan Pulang ("Savings to Come Home") is a goal-savings pot for
Indonesian migrant workers. A worker creates a named goal — e.g. "Modal
pulang" (capital to come home) — with a target amount and an unlock date.
Deposits of testnet XLM are recorded on-chain by a Soroban smart contract.
Family back home can open a read-only link and watch the progress, but
cannot withdraw. Only the owner can withdraw, and only after the unlock
date.

**Why.** A migrant worker saves far from home for years, yet the family the
money is for cannot see whether the savings are growing. That invisibility
breeds worry and mistrust on both sides. A shared, tamper-evident progress
view fixes the trust problem without handing over control of the money. The
time lock also protects the worker from spending the pot early.

**Who.** Indonesian migrant workers (PMI) — the builder is preparing to work
in agriculture in Japan from May 2027 — and their families at home. The UI
is in simple Indonesian, with a Japanese toggle, because that is the
language pair this user actually lives in.

**How.** A Soroban contract (Rust) holds the goals and enforces the rules:
owner-only withdrawal, no withdrawal before the unlock time, one withdrawal
only, family deposits allowed, read-only progress queries. A plain
JavaScript web app talks to it via `@stellar/stellar-sdk` (simulate →
assemble → sign with a demo account → submit → poll), creates a demo
account funded by Friendbot, shows progress and a family read-only view
(`?keluarga=<id>`), and includes a manual ¥→Rp remittance simulation. The
contract is live on testnet:
`CAPNNFBCKIBY2G7XMFW3U2LFNOJZ4LNS5MWX3EXETVPGELLMU7JRONDH`.

Verified 27 Dec 2026 (final rounds): contract unit tests 17/17, web logic tests 21/21,
UI smoke tests 8/8, and two on-chain rounds on testnet passed 17/17 each (repeated daily 19–27 Dec)
(create, deposit to 100%, family read-only view, edge cases rejected,
withdraw after unlock). Honest limits: testnet only, play money, demo keys
in browser `localStorage`, exchange rate typed in by hand, no mainnet,
no KYC, no real remittance.

---

## Masalahnya

Pekerja migran Indonesia menabung bertahun-tahun di negeri orang untuk
pulang: modal usaha, rumah, biaya anak. Selama itu keluarga di rumah hanya
mendengar cerita lewat telepon — tidak ada bukti tabungannya bertambah.
Sebaliknya, pekerja juga butuh perlindungan agar tabungan pulang tidak
kepakai duluan untuk kebutuhan sesaat.

Tabungan Pulang menjawab dua-duanya:

- **Progres terlihat keluarga.** Setiap setoran tercatat on-chain; keluarga
  membuka tautan read-only dan melihat persen, sisa target, dan tanggal
  buka kunci. Mereka bisa ikut menyetor, tapi tidak bisa menarik.
- **Terkunci sampai waktunya.** Isi celengan hanya bisa dicairkan pemilik,
  dan hanya setelah tanggal buka kunci yang ia tetapkan sendiri lewat.

## Untuk siapa

- **Pekerja migran Indonesia (PMI)**, termasuk yang sedang bersiap berangkat
  — pembuat proyek ini sendiri akan bekerja di pertanian di Jepang mulai
  Mei 2027, jadi bahasa antarmukanya Indonesia + Jepang.
- **Keluarga di rumah** yang ingin melihat progres tanpa perlu akun,
  wallet, atau paham kripto: cukup nomor celengan atau tautan.

## Fitur

1. **Akun demo sekali klik** — dibuat di browser, diisi gratis 10.000 XLM
   testnet lewat Friendbot. Tidak perlu wallet asli untuk mencoba.
2. **Buat celengan** — nama target (mis. "Modal pulang", "Buat ortu"),
   jumlah target (XLM), tanggal buka kunci.
3. **Setor XLM testnet** lewat smart contract, lengkap dengan bukti tx hash
   dan tautan "Lihat bukti on-chain" ke stellar.expert testnet.
4. **Progres jelas** — persen tercapai, sisa target, hitung mundur buka
   kunci, status (sedang nabung / target tercapai / sudah bisa dibuka /
   sudah dicairkan).
5. **Tampilan keluarga (read-only)** — masukkan nomor celengan atau buka
   tautan `?keluarga=<id>`; keluarga melihat progres, tidak ada tombol
   tarik di sana.
6. **Simulasi kirim pulang ¥ → Rp** — kurs diisi manual dan bisa diubah,
   jelas-jelas perkiraan, plus hitungan berapa bulan menabung untuk
   mencapai target rupiah.
7. **Cairkan setelah buka kunci** — hanya pemilik, sekali saja; contract
   menolak pencairan lebih awal, pencairan kedua, dan setoran setelah cair.

## Tampilan

Video demo 82 detik (aplikasi asli di testnet, narasi Bahasa Indonesia +
subtitle Inggris): [`docs/tabungan-pulang-demo.mp4`](docs/tabungan-pulang-demo.mp4)

![Progres celengan Modal pulang 40 dari 100 XLM testnet](docs/screenshot-progres.png)

![Tampilan keluarga read-only: progres terlihat, tidak ada tombol tarik](docs/screenshot-keluarga.png)

## Arsitektur

```
┌──────────────────────────── Browser pengguna ────────────────────────────┐
│  Web app (JavaScript polos, esbuild)                                     │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────┐  ┌──────────────┐  │
│  │ Akun demo   │  │ Buat celengan│  │ Setor/cairkan │  │ Keluarga     │  │
│  │ + Friendbot │  │ + progres    │  │ + bukti tx    │  │ read-only    │  │
│  └──────┬──────┘  └──────┬───────┘  └───────┬───────┘  └──────┬───────┘  │
│         │  simulasi ¥→Rp (lokal, manual)     │                 │          │
│         └────────────────┬───────────────────┘                 │          │
│                  @stellar/stellar-sdk                          │          │
│         simulasi → rakit tx → tanda tangan → kirim → polling   │          │
└──────────────────────────┬─────────────────────────────────────┘          │
                           │ Soroban RPC (testnet)                          │
                           ▼                                                │
┌──────────────── Stellar testnet ────────────────────────────────────────┐ │
│  Smart contract Tabungan Pulang (Soroban, Rust)                         │ │
│  create_goal · deposit · withdraw · get_goal · get_progress             │ │
│  list_goals · goal_count · token                                        │ │
│         │                                                               │ │
│         ▼                                                               │ │
│  Stellar Asset Contract XLM native (token yang ditabung)                │ │
└─────────────────────────────────────────────────────────────────────────┘ │
                                                                            │
  Keluarga membuka tautan ?keluarga=<id> ── baca saja, tanpa signer ───────┘
```

Aturan uang ditegakkan **di contract**, bukan di tampilan: siapa pemiliknya,
kapan boleh cair, dan bahwa pencairan hanya sekali — semua dicek on-chain.
Web app hanya perantara yang ramah; tampilan keluarga bahkan tidak punya
signer sama sekali.

## Teknologi Stellar / Soroban di jalur inti

Stellar bukan tempelan di proyek ini — seluruh tabungannya hidup di sana:

- **Smart contract Soroban (Rust, soroban-sdk)** menyimpan setiap celengan
  (pemilik, nama, target, terkumpul, tanggal buka kunci, status cair) dan
  menegakkan aturannya dengan otorisasi pemilik (`require_auth`).
- **Token yang ditabung adalah XLM native** lewat Stellar Asset Contract,
  dipasang saat deploy; setoran dan pencairan adalah perpindahan token
  sungguhan di testnet, bukan angka di database.
- **Web app** memakai `@stellar/stellar-sdk` ke Soroban RPC testnet
  (`https://soroban-testnet.stellar.org`, bisa diganti lewat `?rpc=<url>`):
  simulasi dulu, rakit transaksi, tanda tangan akun demo, kirim, lalu
  polling sampai hasil final. Panggilan baca/simulasi di-retry otomatis;
  pengiriman tx tidak di-retry agar tidak dobel.
- **Friendbot** mendanai akun demo, jadi juri/pengguna bisa mencoba tanpa
  wallet dan tanpa uang asli.

**Contract testnet:**
`CAPNNFBCKIBY2G7XMFW3U2LFNOJZ4LNS5MWX3EXETVPGELLMU7JRONDH`

Tx deploy:
[`e7e5a8c6…5870d7`](https://stellar.expert/explorer/testnet/tx/e7e5a8c65d4bb3dabe55cd4d87820cb114fcda50573d4d936795304db95870d7)

Detail deploy dan catatan putaran uji fase 1 ada di `docs/deploy-testnet.md`.

### Fungsi contract

| Fungsi | Keterangan |
|---|---|
| `create_goal(owner, name, target, unlock_time)` | Buat celengan, kembalikan ID |
| `deposit(from, goal_id, amount)` | Setor (pemilik/keluarga boleh), kembalikan total |
| `withdraw(goal_id)` | Cairkan ke pemilik setelah buka kunci, sekali saja |
| `get_goal(goal_id)` / `get_progress(goal_id)` | Baca celengan & progres (read-only, buat keluarga) |
| `list_goals(owner)` / `goal_count()` / `token()` | Daftar celengan & info contract |

Semua jumlah dalam stroops (1 XLM = 10.000.000 stroops).

## Cara menjalankan

### Smart contract (uji lokal)

```bash
cargo test            # 17 uji unit contract
stellar contract build
```

### Web app

Web app ada di folder `web/` repo ini. Jalankan dari folder itu:

```bash
cd web
npm install
npm run build         # bundle src/main.js -> dist/app.js (esbuild)
npm run serve         # buka http://localhost:4173
```

Lalu di browser: klik **Buat akun demo** → **Isi saldo gratis
(Friendbot)** → buat celengan "Modal pulang" → setor → salin **Tautan buat
keluarga** dan buka di tab lain untuk melihat tampilan read-only.

Uji web app:

```bash
npm test              # uji unit logika + kelengkapan kamus ID/JP
npm run test:dom      # smoke test tampilan (jsdom, bundle hasil build)
npm run test:onchain  # uji on-chain testnet ujung-ke-ujung
```

## Bukti jalan (angka uji nyata)

Semua di testnet, akun demo baru + Friendbot, wallet/uang asli tidak
disentuh. Putaran terakhir: **27 Desember 2026** (final, 2× on-chain).

| Uji | Hasil |
|---|---|
| Unit contract (`cargo test`) | **17/17 lulus** (2× jalan) |
| Unit logika web (`npm test`) | **21/21 lulus** |
| Smoke tampilan (`npm run test:dom`) | **8/8 lulus** |
| On-chain testnet (`npm run test:onchain`) | **2× 17/17 lulus** 27 Des, diulang tiap hari uji 19–27 Des |

Yang dibuktikan putaran on-chain: buat celengan → setor sampai 100% target
→ tampilan keluarga read-only tanpa signer → keluarga ikut menyetor
melewati target (persen tetap 100) → edge case ditolak contract (cairkan
sebelum buka kunci `StillLocked`, tanggal lewat `UnlockInPast`, celengan
tidak ada `GoalNotFound`, setor/cairkan setelah cair `AlreadyWithdrawn`,
setor melebihi saldo) → cairkan penuh setelah buka kunci.

Contoh bukti on-chain dari putaran 23 Des 2026: celengan id=25 dibuat
(tx `1ff1556173c5c659265a3998dc26af3181c8b2083b580bc89cb378f07c42aa63`),
disetor sampai 100% lalu keluarga ikut menyetor; pencairan celengan id=26
setelah buka kunci, tx
`eb598c4b43179f5c9b191dd4534c2ba52563f425f5d4203e7df981c77b865163`
([lihat di stellar.expert](https://stellar.expert/explorer/testnet/tx/eb598c4b43179f5c9b191dd4534c2ba52563f425f5d4203e7df981c77b865163)).
Putaran final 27 Des 2026: celengan id=48 dicairkan, tx `0d32408e655be92cb298bacf56bd371243bdf9d0b042f158ae1f736cd5fad60d` ([lihat di stellar.expert](https://stellar.expert/explorer/testnet/tx/0d32408e655be92cb298bacf56bd371243bdf9d0b042f158ae1f736cd5fad60d)); goal_count kini 49.
Data demo yang bisa dibaca siapa saja di contract: celengan "Buat ortu"
50/50 XLM (100%) dan "Modal usaha" 30/200 XLM (15%).

## Batas jujur — di mana ia berhenti

- **Testnet, uang bohongan.** Semua XLM dari Friendbot. Belum mainnet,
  belum ada uang asli, belum KYC, belum bisa kirim uang sungguhan ke
  keluarga. Ini prototipe hackathon, bukan produk keuangan.
- **Kunci demo di `localStorage`.** Akun demo dibuat dan disimpan di
  browser itu saja demi kemudahan mencoba. Itu **tidak aman** untuk uang
  asli; versi produksi harus memakai wallet sungguhan (mis. Freighter)
  dan tidak pernah menyimpan secret key di browser.
- **Kurs ¥→Rp simulasi manual.** Kurs contoh diisi pengguna sendiri
  (default Rp105/¥1), bukan kurs resmi dan bukan janji jumlah diterima.
- **Satu token, satu jaringan.** Hanya XLM native testnet; belum ada
  stablecoin, on/off-ramp rupiah/yen, atau integrasi bank/e-wallet.
- **RPC testnet kadang lambat.** Klien sudah retry untuk panggilan baca;
  pengiriman tx yang gagal harus dicoba lagi manual agar tidak dobel.
- Yang belum ada: notifikasi ke keluarga, target bersama multi-pemilik,
  dan audit keamanan contract.

## Menjawab kriteria juri

- **Working product (30)** — contract live di testnet dengan ID di atas,
  web app menjalankan jalur penuh buat → setor → keluarga melihat →
  cairkan, dan angka uji 17/17 + 21/21 + 8/8 + putaran on-chain 2×17/17
  (27 Des 2026) bisa diulang dari perintah di bagian Cara menjalankan.
- **Innovation (25)** — bukan dompet atau dashboard generik: celengan
  terkunci waktu yang progresnya bisa diawasi keluarga secara read-only
  tanpa kuasa menarik. Kepercayaan dibangun dari bukti on-chain, bukan
  dari tangkapan layar.
- **Market fit (25)** — satu pengguna nyata (pekerja migran Indonesia,
  termasuk pembuatnya yang berangkat ke Jepang Mei 2027), satu masalah
  nyata (keluarga tak bisa melihat progres tabungan pulang), bahasa
  Indonesia + Jepang, dan simulasi ¥→Rp yang memang dipakai pekerja untuk
  menghitung kiriman pulang.
- **Code quality (20)** — contract Rust kecil dan teruji (17 uji unit,
  termasuk penolakan tanpa otorisasi pemilik), logika web terpisah dari
  tampilan dan teruji (17 uji unit + 8 smoke), kamus ID/JP dicek
  kelengkapannya oleh test, error contract dipetakan ke pesan bahasa
  manusia, dan batas-batasnya ditulis jujur di atas.

## Struktur repo

```
contracts/tabungan-pulang/   Smart contract Soroban (Rust) + unit test
docs/                        Catatan deploy & putaran uji testnet
web/                         Web app (JavaScript polos + esbuild)
```

## Langkah berikutnya

Submit sebelum deadline 29 Desember 2026. Setelah hackathon: wallet sungguhan,
stablecoin, kurs dari sumber resmi, dan notifikasi keluarga — dengan
audit sebelum menyentuh uang asli apa pun.
