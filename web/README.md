# Tabungan Pulang — Web App (Fase 2)

Celengan target untuk pekerja migran Indonesia (PMI) di atas
**Stellar / Soroban testnet**, untuk Stellar Hacks: Full Orbit (DoraHacks).
Antarmuka **Bahasa Indonesia + Jepang**, dibuat gampang untuk orang awam.

> **Testnet saja.** Uang bohongan dari Friendbot. Tidak ada wallet asli,
> uang asli, atau transaksi mainnet yang disentuh.

## Fitur

1. **Akun demo** dibuat di browser + diisi gratis lewat Friendbot
   (10.000 XLM testnet). Kunci demo hanya tersimpan di `localStorage`
   browser itu — jangan pernah pakai untuk uang asli.
2. **Buat celengan**: nama target, jumlah target (XLM), tanggal buka kunci.
3. **Setor XLM testnet** lewat smart contract, ada bukti tx hash
   (tautan ke stellar.expert testnet).
4. **Progres**: persen, sisa target, hitung mundur tanggal buka kunci,
   status (nabung / target tercapai / bisa dibuka / sudah dicairkan).
5. **Tampilan keluarga (read-only)**: cukup nomor celengan atau tautan
   `?keluarga=<id>`; keluarga bisa melihat, tidak bisa menarik.
6. **Simulasi ¥ → Rp**: kurs manual yang bisa diubah, jelas-jelas
   perkiraan, plus hitungan bulan menabung menuju target rupiah.
7. **Cairkan** setelah tanggal buka kunci lewat (hanya pemilik, sekali).

## Contract

- Contract ID (testnet): `CAPNNFBCKIBY2G7XMFW3U2LFNOJZ4LNS5MWX3EXETVPGELLMU7JRONDH`
- RPC: `https://soroban-testnet.stellar.org` (bisa diganti `?rpc=<url>`)
- SDK: `@stellar/stellar-sdk` — simulasi → rakit transaksi → tanda tangan
  akun demo → kirim → tunggu hasil.

## Menjalankan

```bash
npm install
npm run build     # bundle src/main.js -> dist/app.js (esbuild)
npm run serve     # http://localhost:4173
```

## Uji

```bash
npm test              # 14 uji unit logika + kelengkapan kamus ID/JP
npm run test:dom      # 7 smoke test tampilan (jsdom)
npm run test:onchain  # uji on-chain testnet: buat, setor, capai target,
                      # tampilan keluarga, edge case, cairkan
```

Catatan hasil uji: lihat `TESTLOG.md`.
