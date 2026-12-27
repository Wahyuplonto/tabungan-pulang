import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  xlmToStroops, stroopsToXlm, validateGoalInput, validateDepositInput,
  progressPercent, goalStatus, yenToRupiah, monthsToTarget, contractErrorKey, parseIdNumber,
  daysUntil, quickFillAmount, parseGoalId,
} from '../src/logic.js';
import { STRINGS } from '../src/i18n.js';

test('xlmToStroops: angka biasa, koma Indonesia, desimal', () => {
  assert.equal(xlmToStroops('100'), 1_000_000_000n);
  assert.equal(xlmToStroops('12,5'), 125_000_000n);
  assert.equal(xlmToStroops('0.0000001'), 1n);
  assert.equal(xlmToStroops(' 7 '), 70_000_000n);
});

test('xlmToStroops: input salah ditolak', () => {
  for (const bad of ['', 'abc', '-5', '0', '0.0', '1.12345678', '1..2', 'Rp100']) {
    assert.equal(xlmToStroops(bad), null, bad);
  }
});

test('stroopsToXlm: format ID dan JP', () => {
  assert.equal(stroopsToXlm(125_000_000n), '12,5');
  assert.equal(stroopsToXlm(10_000_000_000n), '1.000');
  assert.equal(stroopsToXlm(10_000_000_000n, 'ja'), '1,000');
  assert.equal(stroopsToXlm(0n), '0');
});

test('validateGoalInput: valid', () => {
  const v = validateGoalInput(
    { name: 'Modal pulang', targetText: '100', unlockDateText: '2027-05-01' },
    new Date('2026-12-19T09:00:00'),
  );
  assert.equal(v.ok, true);
  assert.equal(v.target, 1_000_000_000n);
  assert.ok(v.unlockTime > 0);
});

test('validateGoalInput: nama kosong, target salah, tanggal lewat', () => {
  const now = new Date('2026-12-19T09:00:00');
  assert.equal(validateGoalInput({ name: ' ', targetText: '100', unlockDateText: '2027-01-01' }, now).errors.name, 'nameEmpty');
  assert.equal(validateGoalInput({ name: 'x'.repeat(65), targetText: '100', unlockDateText: '2027-01-01' }, now).errors.name, 'nameTooLong');
  assert.equal(validateGoalInput({ name: 'A', targetText: '0', unlockDateText: '2027-01-01' }, now).errors.target, 'targetInvalid');
  assert.equal(validateGoalInput({ name: 'A', targetText: '10', unlockDateText: '2026-01-01' }, now).errors.unlock, 'unlockPast');
  assert.equal(validateGoalInput({ name: 'A', targetText: '10', unlockDateText: '' }, now).errors.unlock, 'unlockEmpty');
});

test('validateDepositInput: saldo kurang & sudah cair ditolak', () => {
  assert.equal(validateDepositInput({ amountText: '50', balanceStroops: 100_000_000n }).error, 'insufficientBalance');
  assert.equal(validateDepositInput({ amountText: '5', balanceStroops: 100_000_000n, withdrawn: true }).error, 'alreadyWithdrawn');
  assert.equal(validateDepositInput({ amountText: 'xyz', balanceStroops: 100n }).error, 'amountInvalid');
  assert.equal(validateDepositInput({ amountText: '5', balanceStroops: 100_000_000n }).ok, true);
});

test('progressPercent: sebagian, penuh, melewati target dibatasi 100', () => {
  assert.equal(progressPercent(30n, 200n), 15);
  assert.equal(progressPercent(50n, 50n), 100);
  assert.equal(progressPercent(150n, 100n), 100);
  assert.equal(progressPercent(1n, 3n), 33.33);
});

test('goalStatus: nabung, tercapai, terbuka, cair', () => {
  const base = { saved: 10n, target: 100n, unlock_time: 2000, withdrawn: false };
  assert.equal(goalStatus(base, 1000), 'saving');
  assert.equal(goalStatus({ ...base, saved: 100n }, 1000), 'reached');
  assert.equal(goalStatus(base, 3000), 'unlocked');
  assert.equal(goalStatus({ ...base, withdrawn: true }, 3000), 'withdrawn');
});

test('simulasi ¥→Rp dan bulan menabung', () => {
  assert.equal(yenToRupiah(50_000, 105), 5_250_000);
  assert.equal(yenToRupiah(-1, 105), null);
  assert.equal(yenToRupiah(1000, 0), null);
  assert.equal(monthsToTarget(30_000_000, 30_000, 105), 10); // 3,15jt/bln -> 10 bln
  assert.equal(monthsToTarget(0, 30_000, 105), null);
});

test('contractErrorKey: kode contract 1..9 terpetakan', () => {
  assert.equal(contractErrorKey('Error(Contract, #1)'), 'errGoalNotFound');
  assert.equal(contractErrorKey('Error(Contract, #6)'), 'errStillLocked');
  assert.equal(contractErrorKey('insufficient balance'), 'insufficientBalance');
  assert.equal(contractErrorKey('sesuatu yang lain'), 'errGeneric');
});

test('i18n: kunci ID dan JP lengkap sama', () => {
  assert.deepEqual(Object.keys(STRINGS.ja).sort(), Object.keys(STRINGS.id).sort());
  for (const lang of ['id', 'ja']) {
    for (const [k, v] of Object.entries(STRINGS[lang])) {
      assert.ok(v && v.length > 0, `${lang}.${k} kosong`);
    }
  }
});

test('putaran 19 Des sore: tanggal mustahil, angka raksasa, format negatif', () => {
  const now = new Date('2026-12-19T09:00:00');
  // 30 Feb tidak boleh diam-diam jadi 2 Mar
  assert.equal(validateGoalInput({ name: 'A', targetText: '10', unlockDateText: '2027-02-30' }, now).errors.unlock, 'unlockInvalid');
  assert.equal(validateGoalInput({ name: 'A', targetText: '10', unlockDateText: '2027-02-28' }, now).ok, true);
  // target salah ketik raksasa ditolak di klien, bukan overflow on-chain
  assert.equal(xlmToStroops('999999999999999999999'), null);
  assert.equal(xlmToStroops('1000000000'), 10_000_000_000_000_000n);
  assert.equal(stroopsToXlm(-15_000_000n), '-1,5');
  assert.equal(stroopsToXlm(-15_000_000n, 'ja'), '-1.5');
});

test('putaran 19 Des sore: simulasi angka gaya Indonesia', () => {
  assert.equal(parseIdNumber('50.000'), 50_000);
  assert.equal(parseIdNumber('105,5'), 105.5);
  assert.equal(parseIdNumber('30.000.000'), 30_000_000);
  assert.equal(yenToRupiah('50.000', '105,5'), 5_275_000);
  assert.equal(monthsToTarget('30.000.000', '30.000', '105'), 10);
  assert.equal(contractErrorKey('try_again_later'), 'errBadSeq');
});

test('putaran pro 19 Des: ribuan gaya ID, sisa saldo minimum, hari kalender', () => {
  // "1.000" gaya Indonesia = seribu XLM, bukan 1 XLM
  assert.equal(xlmToStroops('1.000'), 10_000_000_000n);
  assert.equal(xlmToStroops('10.000,5'), 100_005_000_000n);
  assert.equal(xlmToStroops('12.5'), 125_000_000n); // desimal titik tetap jalan
  // setor seluruh saldo ditolak di klien (saldo minimum Stellar + fee)
  assert.equal(validateDepositInput({ amountText: '10', balanceStroops: 100_000_000n }).error, 'insufficientBalance');
  assert.equal(validateDepositInput({ amountText: '8,5', balanceStroops: 100_000_000n }).ok, true);
  // tercapai + sudah terbuka -> status yang bisa ditindaklanjuti
  const g = { saved: 100n, target: 100n, unlock_time: 2000, withdrawn: false };
  assert.equal(goalStatus(g, 3000), 'unlocked');
  assert.equal(goalStatus(g, 1000), 'reached');
  // buka kunci malam ini = 0 hari ("hari ini"), besok malam = 1
  const now = Math.floor(new Date('2026-12-19T15:00:00').getTime() / 1000);
  const tonight = Math.floor(new Date('2026-12-19T23:59:59').getTime() / 1000);
  const tomorrow = Math.floor(new Date('2026-12-20T23:59:59').getTime() / 1000);
  assert.equal(daysUntil(tonight, now), 0);
  assert.equal(daysUntil(tomorrow, now), 1);
});

test('putaran 20 Des: desimal tanpa nol depan, parser simulasi ketat', () => {
  assert.equal(xlmToStroops('.5'), 5_000_000n);
  assert.equal(xlmToStroops(',5'), 5_000_000n);
  assert.equal(xlmToStroops('.0000001'), 1n);
  assert.equal(xlmToStroops('.'), null);
  // Number() diam-diam menerima bentuk ini; simulasi tidak boleh
  assert.ok(Number.isNaN(parseIdNumber('0x10')));
  assert.ok(Number.isNaN(parseIdNumber('1e5')));
  assert.ok(Number.isNaN(parseIdNumber('Infinity')));
  assert.equal(parseIdNumber('-1.000'), -1000);
  assert.equal(yenToRupiah('0x10', '105'), null);
  // buka kunci kemarin = -1 hari (label "(hari ini)" tidak boleh muncul)
  const now = Math.floor(new Date('2026-12-20T09:00:00').getTime() / 1000);
  const yesterday = Math.floor(new Date('2026-12-19T23:59:59').getTime() / 1000);
  assert.equal(daysUntil(yesterday, now), -1);
});

test('putaran 21 Des: overflow simulasi, tanggal kejauhan, pemisah tertinggal', () => {
  // Hasil kali raksasa overflow jadi Infinity -> dulu tampil "Rp∞"
  assert.equal(yenToRupiah(`1${'0'.repeat(308)}`, '105'), null);
  assert.equal(monthsToTarget('9'.repeat(30), '1', '1'), null);
  assert.equal(yenToRupiah('50000', '105'), 5_250_000);
  // Salah ketik tahun mengunci celengan selamanya -> ditolak di klien
  const now = new Date('2026-12-21T09:00:00');
  assert.equal(validateGoalInput({ name: 'A', targetText: '10', unlockDateText: '9999-12-31' }, now).errors.unlock, 'unlockTooFar');
  assert.equal(validateGoalInput({ name: 'A', targetText: '10', unlockDateText: '3027-05-01' }, now).errors.unlock, 'unlockTooFar');
  assert.equal(validateGoalInput({ name: 'A', targetText: '10', unlockDateText: '2030-05-01' }, now).ok, true);
  // Pemisah tertinggal / tanpa nol depan konsisten di kedua parser
  assert.equal(xlmToStroops('5.'), 50_000_000n);
  assert.equal(xlmToStroops('5,'), 50_000_000n);
  assert.equal(parseIdNumber('.5'), 0.5);
  assert.equal(parseIdNumber(',5'), 0.5);
  assert.equal(parseIdNumber('5.'), 5);
  assert.equal(parseIdNumber('5,'), 5);
  assert.ok(Number.isNaN(parseIdNumber('.')));
  // Persen tidak boleh negatif, kode contract tak dikenal tidak salah petakan
  assert.equal(progressPercent(-50n, 100n), 0);
  assert.equal(contractErrorKey('Error(Contract, #10) balance'), 'errGeneric');
});

test('putaran 22 Des: input raksasa, nama aneh, kosong lewat tanggal', async () => {
  const { parseGoalId } = await import('../src/logic.js');
  // Tempelan ribuan digit ditolak cepat, bukan dihitung BigInt raksasa
  assert.equal(xlmToStroops('9'.repeat(5000)), null);
  assert.ok(Number.isNaN(parseIdNumber('9'.repeat(5000))));
  assert.equal(parseGoalId('0'), 0n);
  assert.equal(parseGoalId(' 42 '), 42n);
  assert.equal(parseGoalId('18446744073709551615'), 18446744073709551615n);
  assert.equal(parseGoalId('18446744073709551616'), null);
  assert.equal(parseGoalId('9'.repeat(5000)), null);
  assert.equal(parseGoalId('-1'), null);
  assert.equal(parseGoalId('1.5'), null);
  // Nama: spasi beruntun dirapikan, zero-width dibuang, kontrol ditolak
  const now = new Date('2026-12-22T09:00:00');
  const okName = validateGoalInput(
    { name: '  Modal\n\t pulang\u200B ', targetText: '10', unlockDateText: '2027-05-01' }, now);
  assert.equal(okName.ok, true);
  assert.equal(okName.name, 'Modal pulang');
  assert.equal(validateGoalInput(
    { name: 'Modal\u0007pulang', targetText: '10', unlockDateText: '2027-05-01' }, now).errors.name,
  'nameInvalid');
  // Celengan kosong lewat buka kunci: belum ada yang bisa dibuka
  const empty = { saved: 0n, target: 100n, unlock_time: 2000, withdrawn: false };
  assert.equal(goalStatus(empty, 3000), 'saving');
  assert.equal(goalStatus({ ...empty, saved: 1n }, 3000), 'unlocked');
  // Angka acak di pesan error bukan kode contract
  assert.equal(contractErrorKey('contract error after 3 retries'), 'errGeneric');
  assert.equal(contractErrorKey('contract error code 6'), 'errStillLocked');
  assert.equal(contractErrorKey('balance check timed out'), 'errGeneric');
});

test('putaran 23 Des: rpc tautan tidak dipercaya, nama bidi, label tx', async () => {
  const { safeRpcUrl } = await import('../src/logic.js');
  const fb = 'https://soroban-testnet.stellar.org';
  assert.equal(safeRpcUrl(null, fb), fb);
  assert.equal(safeRpcUrl('https://soroban-testnet.stellar.org', fb), fb);
  assert.equal(safeRpcUrl('https://rpc.example.com/', fb), 'https://rpc.example.com');
  // http ke server asing / skema aneh / bukan URL -> kembali ke bawaan,
  // tautan keluarga modifikasi tidak bisa mengarahkan tanda tangan.
  assert.equal(safeRpcUrl('http://evil.example.com', fb), fb);
  assert.equal(safeRpcUrl('javascript:alert(1)', fb), fb);
  assert.equal(safeRpcUrl('bukan url', fb), fb);
  // Relay lokal pengembangan tetap boleh.
  assert.equal(safeRpcUrl('http://127.0.0.1:8899', fb), 'http://127.0.0.1:8899');
  assert.equal(safeRpcUrl('http://localhost:8899/', fb), 'http://localhost:8899');
  // Karakter bidi dibuang dari nama (tampilan tidak bisa dibalik menipu)
  const now = new Date('2026-12-23T09:00:00');
  const v = validateGoalInput(
    { name: 'Modal‮gnulup⁦ pulang', targetText: '10', unlockDateText: '2027-05-01' }, now);
  assert.equal(v.ok, true);
  assert.equal(v.name, 'Modalgnulup pulang');
});

test('putaran 24 Des: target nol/negatif tidak dilabeli tercapai', () => {
  const base = { saved: 0n, unlock_time: 9_999_999_999, withdrawn: false };
  assert.equal(goalStatus({ ...base, target: 0n }, 1000), 'saving');
  assert.equal(goalStatus({ ...base, target: -5n }, 1000), 'saving');
  assert.equal(goalStatus({ ...base, saved: 10n, target: 10n }, 1000), 'reached');
});

test('putaran 25 Des: chip +XLM menambah, bukan menimpa ketikan', () => {
  assert.equal(quickFillAmount('', 10), '10');
  assert.equal(quickFillAmount('5', 10), '15');
  assert.equal(quickFillAmount('12,5', 40), '52.5');
  assert.equal(quickFillAmount('abc', 100), '100');
  // Hasil harus terbaca kembali oleh parser XLM dengan nilai yang sama.
  assert.equal(xlmToStroops(quickFillAmount('1.000', 10)), 10_100_000_000n);
});

test('putaran 26 Des: angka full-width Jepang diterima parser', () => {
  // Keyboard JP: "１２，５" harus terbaca 12,5 XLM, bukan ditolak.
  assert.equal(xlmToStroops('１２，５'), 125_000_000n);
  assert.equal(xlmToStroops('１．０００'), 10_000_000_000n); // 1.000 gaya ID
  assert.equal(parseIdNumber('５０．０００'), 50000);
  assert.equal(parseIdNumber('１０５，５'), 105.5);
  assert.equal(parseGoalId('４１'), 41n);
  // Huruf full-width tetap ditolak, bukan diam-diam diterima.
  assert.equal(xlmToStroops('ａｂｃ'), null);
  assert.ok(Number.isNaN(parseIdNumber('ａｂｃ')));
});

test('putaran 27 Des: emoji gabungan di nama utuh, tak-terlihat dibuang', () => {
  const now = new Date('2026-12-27T09:00:00');
  const base = { targetText: '10', unlockDateText: '2027-12-27' };
  // ZWJ perekat emoji keluarga tidak boleh dibuang (emoji pecah).
  assert.equal(
    validateGoalInput({ name: 'Keluarga 👨‍👩‍👧 pulang', ...base }, now).name,
    'Keluarga 👨‍👩‍👧 pulang');
  // ZWJ di antara huruf + soft-hyphen/word-joiner tak terlihat: dibuang.
  assert.equal(
    validateGoalInput({ name: 'Modal\u200D\u00AD pulang\u2060', ...base }, now).name,
    'Modal pulang');
});
