# Deploy & Uji Testnet — Fase 1 (16 Des 2026)

Semua di **Stellar testnet** (uang bohongan dari Friendbot). Tidak ada
wallet/uang asli yang disentuh.

## Contract

- **Contract ID:** `CAPNNFBCKIBY2G7XMFW3U2LFNOJZ4LNS5MWX3EXETVPGELLMU7JRONDH`
- **Tx deploy:** `e7e5a8c65d4bb3dabe55cd4d87820cb114fcda50573d4d936795304db95870d7`
  (https://stellar.expert/explorer/testnet/tx/e7e5a8c65d4bb3dabe55cd4d87820cb114fcda50573d4d936795304db95870d7)
- **Token ditabung:** XLM native testnet (Stellar Asset Contract
  `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC`)
- **Akun demo pemilik/deployer:** `GCUDOVNGFGYLQDDDCP7W37F32PIOBEGMX7TQICN3QU6UYZLVTDEBJQBP`
- **Akun demo keluarga:** `GBI6KPSYQA65APQBLQHQB2NGFDVE5KGXKEKFSWMR74PXXP7NKSQHPCQG`
- Toolchain: soroban-sdk 30.0.0, Stellar CLI 30.1.0, WASM hasil build 11 KB.

## Putaran uji

### Putaran 1 — unit test lokal (`cargo test`)
17/17 lolos: buat/baca celengan, setor pemilik+keluarga, progres & persen
(termasuk pembulatan 1/3 → 3333 bps dan batas 100% saat setor melewati
target), cair setelah buka kunci, tolak cair sebelum waktunya / dua kali /
celengan kosong / target ≤ 0 / nama kosong & >64 byte / buka kunci masa
lalu / setor ≤ 0 / ID tidak ada, banyak celengan per pemilik, isolasi antar
celengan, setor sedikit-sedikit sampai penuh, dan tanpa otorisasi pemilik
tidak bisa setor/cairkan/buat atas nama orang.

### Putaran 2 — testnet jalur bahagia
- `create_goal` "Modal pulang" target 100 XLM → ID 0
  (tx `fa2c99939e0d9b0d745bee3acdffe022a974bc196f9043b76bd4f9db3239d3c2`)
- Setor pemilik 25 XLM → total 25
  (tx `1a77c0584b4771acbe9ebe33553b8b69f8898d5b5d3c4c47d38763d68a898b46`)
- Setor keluarga 15 XLM → total 40
  (tx `dd2d26f1b08e8c01c85b48c01b96283b0c5e690356180abc9217e2e556693934`)
- `get_progress` → saved 40 XLM, remaining 60 XLM, percent_bps 4000 (40%) ✔

### Putaran 3 — testnet edge case + pencairan
Ditolak dengan kode error yang benar: cair sebelum buka kunci (#6
StillLocked), setor 0 (#3 InvalidAmount), ID 99 (#1 GoalNotFound), target 0
(#2 InvalidTarget). Setelah buka kunci lewat: keluarga mencoba mencairkan
ditolak (bukan pemilik, tidak ada tanda tangan pemilik), pemilik mencairkan
40 XLM sukses
(tx `0fdb99043565ae5f6af567c714f02e7dec2113b9ca6e2d7558f7bcee81a7c0a3`),
cair kedua kali ditolak (#7 AlreadyWithdrawn), setor setelah cair ditolak
(#7). Riwayat celengan tetap terbaca: saved 40 XLM, withdrawn=true.

### Putaran 4 — data demo untuk fase web
- ID 1 "Buat ortu" target 50 XLM, terisi 50 XLM (100%)
  (tx buat `bfa3293110ea3f76b334cb9a3dec7433f4d82b13236540baed0545882d30c117`,
  tx setor `c4775e8e4ebdf00eac3fe1a82f04c30adca409781d67458f4d767d24b44caf23`)
- ID 2 "Modal usaha" target 200 XLM, terisi 30 XLM (15%)
  (tx buat `e2f8bddd58979d3fa0f2da45dafb1f174f3b92cb343bf7c14ca5cccda0bf030b`,
  tx setor `531b4363d3e425237c3a08f894fd90e29913d5935f32d2136873a8f34054bd52`)
- `list_goals(pemilik)` → [0, 1, 2], `goal_count` → 3 ✔

## Catatan teknis
Mesin pengembangan ini hanya bisa keluar lewat proxy HTTP; Stellar CLI tidak
memakai proxy sehingga koneksi RPC langsung gagal. Solusi yang dipakai:
relay lokal `127.0.0.1:8899` yang meneruskan JSON-RPC ke
`https://soroban-testnet.stellar.org`, dan CLI diarahkan dengan
`--rpc-url http://127.0.0.1:8899 --network-passphrase "Test SDF Network ; September 2015"`.
Deploy/invoke tetap dilakukan Stellar CLI; relay hanya pipa jaringan.
