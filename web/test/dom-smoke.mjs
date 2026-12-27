// Smoke test tampilan: muat bundle hasil build di jsdom (tanpa jaringan,
// fetch distub) lalu periksa render ID, ganti bahasa JP, simulasi, validasi.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  .replace('<script src="./dist/app.js"></script>', '');
const bundle = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');

const dom = new JSDOM(html, {
  url: 'http://localhost:4173/',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
});
const { window } = dom;
window.fetch = async () => { throw new Error('offline stub'); };
window.scrollIntoView = () => {};
window.HTMLElement.prototype.scrollIntoView = () => {};
window.eval(bundle);
await new Promise((r) => setTimeout(r, 300));

const text = () => window.document.body.textContent;
assert.match(text(), /Tabungan Pulang/);
assert.match(text(), /TESTNET/);
assert.match(text(), /Buat akun demo/);
assert.match(text(), /Tampilan keluarga/);
assert.match(text(), /Simulasi kirim pulang/);
console.log('render Bahasa Indonesia: LULUS');

// Simulasi awal: ¥50.000 x Rp105 = Rp5.250.000
assert.match(window.document.querySelector('#sim-result').textContent, /5\.250\.000/);
const yen = window.document.querySelector('#sim-yen');
yen.value = '100000';
yen.dispatchEvent(new window.Event('input', { bubbles: true }));
assert.match(window.document.querySelector('#sim-result').textContent, /10\.500\.000/);
console.log('simulasi ¥→Rp berubah sesuai input: LULUS');

// Validasi buat celengan tanpa akun -> pemberitahuan langkah 1
window.document.querySelector('[data-action="create-goal"]').click();
await new Promise((r) => setTimeout(r, 100));
assert.match(window.document.querySelector('#notice').textContent, /akun demo/i);
console.log('validasi perlu akun demo: LULUS');

// Nomor keluarga salah -> pesan error, bukan crash
window.document.querySelector('#family-id').value = 'abc';
window.document.querySelector('[data-action="family-view"]').click();
await new Promise((r) => setTimeout(r, 100));
assert.match(window.document.querySelector('#err-family').textContent, /Nomor celengan/);
console.log('validasi nomor keluarga: LULUS');

// Ganti bahasa Jepang
window.document.querySelector('[data-lang="ja"]').click();
await new Promise((r) => setTimeout(r, 100));
assert.match(text(), /デモアカウント/);
assert.match(text(), /家族用表示/);
assert.match(text(), /送金シミュレーション/);
console.log('ganti bahasa Jepang: LULUS');

// Ketikan form tidak hilang saat render ulang (ganti bahasa)
window.document.querySelector('#goal-name').value = 'Modal pulang';
window.document.querySelector('[data-lang="id"]').click();
await new Promise((r) => setTimeout(r, 100));
assert.equal(window.document.querySelector('#goal-name').value, 'Modal pulang');
console.log('ketikan form awet saat render ulang: LULUS');

// Simulasi menerima angka gaya Indonesia (50.000 = lima puluh ribu)
const yen2 = window.document.querySelector('#sim-yen');
yen2.value = '50.000';
yen2.dispatchEvent(new window.Event('input', { bubbles: true }));
assert.match(window.document.querySelector('#sim-result').textContent, /5\.250\.000/);
console.log('simulasi format Indonesia: LULUS');

// Tautan keluarga rusak + catatan tx storage rusak: pesan jelas, bukan
// diam / HTML suntikan (putaran 21 Des).
const dom2 = new JSDOM(html, {
  url: 'http://localhost:4173/?keluarga=abc',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
});
dom2.window.fetch = async () => { throw new Error('offline stub'); };
dom2.window.HTMLElement.prototype.scrollIntoView = () => {};
dom2.window.localStorage.setItem('tp-txs', JSON.stringify([
  { label: 'jahat', hash: '"><img src=x onerror=alert(1)>' },
]));
dom2.window.eval(bundle);
await new Promise((r) => setTimeout(r, 300));
assert.match(dom2.window.document.querySelector('#notice').textContent, /Nomor celengan/);
assert.equal(dom2.window.document.querySelector('#tx-log img'), null);
console.log('tautan keluarga rusak + tx storage divalidasi: LULUS');
console.log('SEMUA SMOKE TEST TAMPILAN LULUS');
