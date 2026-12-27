// Uji on-chain Tabungan Pulang di Stellar TESTNET saja.
// Akun demo baru dibuat tiap jalan + didanai Friendbot. Tidak ada wallet/uang asli.
// Jalan: STELLAR_RPC_URL=http://127.0.0.1:8899 node test/onchain.mjs
// (relay lokal hanya untuk mesin ini yang RPC langsungnya lambat; di internet
//  biasa pakai https://soroban-testnet.stellar.org)
import assert from 'node:assert/strict';
import { TabunganClient, CONFIG, newDemoKeypair } from '../src/stellar.js';
import { validateDepositInput, progressPercent } from '../src/logic.js';

const rpcUrl = process.env.STELLAR_RPC_URL || CONFIG.rpcUrl;
const client = new TabunganClient({ rpcUrl });
let round = 0;
const log = (msg) => console.log(`[${new Date().toISOString()}] ${msg}`);
async function step(name, fn) {
  round += 1;
  const t = Date.now();
  const out = await fn();
  log(`PUTARAN ${round} LULUS (${((Date.now() - t) / 1000).toFixed(1)}s) ${name}${out ? ` — ${out}` : ''}`);
  return out;
}
async function expectFail(name, fn, pattern) {
  round += 1;
  const t = Date.now();
  try {
    await fn();
  } catch (e) {
    assert.match(String(e.message), pattern, `${name}: error tak terduga: ${e.message}`);
    log(`PUTARAN ${round} LULUS (${((Date.now() - t) / 1000).toFixed(1)}s) ${name} — ditolak sesuai harapan`);
    return;
  }
  throw new Error(`${name}: seharusnya gagal tapi berhasil`);
}

log(`RPC: ${rpcUrl}`);
log(`Contract: ${CONFIG.contractId}`);

// --- Baca data demo fase 1 (read-only, tanpa tanda tangan) ---
await step('baca goal_count + celengan lama fase 1', async () => {
  const count = await client.goalCount();
  const g1 = await client.getGoal(1);
  const p2 = await client.getProgress(2);
  const ids = await client.listGoals(CONFIG.readSource);
  assert.ok(Number(count) >= 3);
  assert.equal(g1.name, 'Buat ortu');
  assert.equal(Number(p2.percent_bps), 1500); // 30/200 = 15%
  return `goal_count=${count}, goal1=${g1.saved}/${g1.target}, goal2=${p2.percent_bps}bps, list=${ids}`;
});

// --- Akun demo baru + Friendbot ---
const kp = newDemoKeypair();
log(`Akun demo uji: ${kp.publicKey()} (secret tidak dicetak/disimpan)`);
await step('Friendbot + cek saldo', async () => {
  await client.fundWithFriendbot(kp.publicKey());
  const bal = await client.balanceStroops(kp.publicKey());
  assert.ok(bal > 9_000n * 10_000_000n, `saldo ${bal}`);
  return `saldo=${bal} stroops`;
});

// --- Buat celengan + setor sebagian ---
const unlock = Math.floor(Date.now() / 1000) + 86_400;
const created = await step('buat celengan target 10 XLM', async () => {
  const r = await client.createGoal(kp, {
    name: 'Uji web app', targetStroops: 100_000_000n, unlockTime: unlock,
  });
  return `id=${r.returnValue} tx=${r.hash}`;
});
const goalId = BigInt(created.match(/id=(\d+)/)[1]);

await step('setor 4 XLM, progres 40%', async () => {
  const r = await client.deposit(kp, goalId, 40_000_000n);
  assert.equal(r.returnValue, 40_000_000n);
  const p = await client.getProgress(goalId);
  assert.equal(Number(p.percent_bps), 4000);
  assert.equal(progressPercent(p.saved, p.target), 40);
  return `tx=${r.hash}`;
});

await step('setor 6 XLM lagi sampai target tercapai 100%', async () => {
  const r = await client.deposit(kp, goalId, 60_000_000n);
  assert.equal(r.returnValue, 100_000_000n);
  const p = await client.getProgress(goalId);
  assert.equal(Number(p.percent_bps), 10_000);
  assert.equal(p.remaining, 0n);
  return `tx=${r.hash}`;
});

await step('tampilan keluarga read-only (tanpa signer) + list_goals', async () => {
  const g = await client.getGoal(goalId);
  assert.equal(g.name, 'Uji web app');
  assert.equal(g.owner, kp.publicKey());
  const ids = await client.listGoals(kp.publicKey());
  assert.ok(ids.map(String).includes(String(goalId)));
  return `keluarga lihat ${g.saved}/${g.target}, list=${ids}`;
});

await step('Friendbot ulang ke akun yang sudah didanai tidak error', async () => {
  const r = await client.fundWithFriendbot(kp.publicKey());
  return JSON.stringify(r).slice(0, 60);
});

await step('keluarga (akun kedua) ikut setor 0,5 XLM + setor 1 stroop', async () => {
  const fam = newDemoKeypair();
  await client.fundWithFriendbot(fam.publicKey());
  const r = await client.deposit(fam, goalId, 5_000_000n);
  assert.equal(r.returnValue, 105_000_000n); // melewati target, tetap diterima
  const r2 = await client.deposit(kp, goalId, 1n);
  assert.equal(r2.returnValue, 105_000_001n);
  const p = await client.getProgress(goalId);
  assert.equal(Number(p.percent_bps), 10_000); // persen tetap dibatasi 100
  return `tx keluarga=${r.hash}`;
});

// --- Edge case yang harus ditolak ---
await step('validasi klien: setor 0 / saldo kurang ditolak sebelum kirim', async () => {
  assert.equal(validateDepositInput({ amountText: '0', balanceStroops: 1n }).ok, false);
  assert.equal(validateDepositInput({ amountText: '999999', balanceStroops: 100n }).error, 'insufficientBalance');
  return 'ok';
});
await expectFail('setor melebihi saldo ditolak on-chain',
  () => client.deposit(kp, goalId, 999_999n * 10_000_000n), /./);
await expectFail('cairkan sebelum buka kunci ditolak (StillLocked)',
  () => client.withdraw(kp, goalId), /#6|StillLocked|simulation/i);
await expectFail('buat celengan tanggal lewat ditolak (UnlockInPast)',
  () => client.createGoal(kp, {
    name: 'Lewat', targetStroops: 10_000_000n,
    unlockTime: Math.floor(Date.now() / 1000) - 3600,
  }), /#5|UnlockInPast|simulation/i);
await expectFail('baca celengan tidak ada ditolak (GoalNotFound)',
  () => client.getGoal(999_999), /#1|GoalNotFound|simulation/i);

// --- Celengan kedua: buka kunci sekarang, setor, cairkan ---
// +25 detik: unlock persis "sekarang" keburu lewat saat tx masuk ledger
// (contract menolak unlock_time < waktu ledger), jadi beri jeda lalu tunggu.
const nowUnlock = Math.floor(Date.now() / 1000) + 25;
const created2 = await step('buat celengan kedua (buka kunci +25 detik)', async () => {
  const r = await client.createGoal(kp, {
    name: 'Uji cair', targetStroops: 10_000_000n, unlockTime: nowUnlock,
  });
  return `id=${r.returnValue} tx=${r.hash}`;
});
const goal2 = BigInt(created2.match(/id=(\d+)/)[1]);
await step('setor 1 XLM lalu cairkan penuh', async () => {
  await client.deposit(kp, goal2, 10_000_000n);
  // Jam ledger testnet bisa telat beberapa detik dari jam mesin (teramati
  // ~3-4 dtk 19 Des, buffer 3 dtk kalah balapan -> StillLocked). Buffer
  // 12 dtk + ulangi simulasi yang StillLocked (tx belum terkirim, aman).
  const waitMs = nowUnlock * 1000 - Date.now() + 12_000;
  if (waitMs > 0) await new Promise((res) => setTimeout(res, waitMs));
  let r;
  for (let attempt = 0; ; attempt += 1) {
    try { r = await client.withdraw(kp, goal2); break; }
    catch (e) {
      if (!/#6|StillLocked/.test(e.message) || attempt >= 6) throw e;
      log(`cairkan masih StillLocked (jam ledger telat), coba lagi 5 dtk…`);
      await new Promise((res) => setTimeout(res, 5000));
    }
  }
  assert.equal(r.returnValue, 10_000_000n);
  const g = await client.getGoal(goal2);
  assert.equal(g.withdrawn, true);
  return `tx cair=${r.hash}`;
});
await expectFail('setor setelah cair ditolak (AlreadyWithdrawn)',
  () => client.deposit(kp, goal2, 10_000_000n), /#7|AlreadyWithdrawn|simulation/i);
await expectFail('cairkan dua kali ditolak (AlreadyWithdrawn)',
  () => client.withdraw(kp, goal2), /#7|AlreadyWithdrawn|simulation/i);

log(`SEMUA ${round} PUTARAN ON-CHAIN LULUS`);
