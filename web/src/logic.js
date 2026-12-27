// Logika murni Tabungan Pulang — bisa diuji tanpa jaringan.
// Semua jumlah on-chain dalam stroops (1 XLM = 10.000.000 stroops).

export const STROOPS_PER_XLM = 10_000_000n;
export const MAX_NAME_BYTES = 64;
// Batas masuk akal testnet: target/setor di atas ini hampir pasti salah ketik
// (dan bisa overflow i128 di contract), jadi ditolak di klien.
export const MAX_XLM = 1_000_000_000n;

/**
 * Keyboard Jepang sering menghasilkan angka full-width ("１２，５");
 * normalkan ke ASCII supaya tidak ditolak parser. Juga koma/titik/minus
 * full-width. Karakter lain dibiarkan (tetap ditolak regex parser).
 */
export function normalizeFullWidth(text) {
  return String(text ?? '')
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/，/g, ',').replace(/．/g, '.').replace(/－/g, '-');
}

/** Ubah teks XLM ("12", "12.5", "12,5", "1.000"=seribu gaya ID) jadi stroops. */
export function xlmToStroops(text) {
  if (typeof text !== 'string') return null;
  let clean = normalizeFullWidth(text).trim().replace(/\s/g, '');
  // Tempelan ribuan digit jangan sampai dihitung BigInt raksasa (tab macet);
  // jumlah sah terpanjang jauh di bawah batas ini.
  if (clean.length > 32) return null;
  // Gaya Indonesia: titik = pemisah ribuan ("1.000", "10.000,5"), koma desimal.
  // Tanpa ini target "1.000" diam-diam jadi 1 XLM, bukan seribu.
  if (/^\d{1,3}(\.\d{3})+(,\d{1,7})?$/.test(clean)) {
    clean = clean.replace(/\./g, '').replace(',', '.');
  } else {
    clean = clean.replace(',', '.');
  }
  // ".5" / ",5" yang diketik cepat juga diterima sebagai 0,5,
  // dan "5." / "5," (pemisah tertinggal di akhir) sebagai 5.
  if (/^[.,]\d{1,7}$/.test(clean)) clean = `0${clean.replace(',', '.')}`;
  if (/^\d+[.,]$/.test(clean)) clean = clean.slice(0, -1);
  if (!/^\d+(\.\d{1,7})?$/.test(clean)) return null;
  const [whole, frac = ''] = clean.split('.');
  const stroops = BigInt(whole) * STROOPS_PER_XLM + BigInt(frac.padEnd(7, '0') || '0');
  return stroops > 0n && stroops <= MAX_XLM * STROOPS_PER_XLM ? stroops : null;
}

/** Stroops (BigInt/number/string) -> teks XLM rapi, mis. 125000000n -> "12,5". */
export function stroopsToXlm(value, lang = 'id') {
  const raw = BigInt(value);
  const sign = raw < 0n ? '-' : '';
  const v = raw < 0n ? -raw : raw;
  const whole = v / STROOPS_PER_XLM;
  const frac = (v % STROOPS_PER_XLM).toString().padStart(7, '0').replace(/0+$/, '');
  const sep = lang === 'ja' ? '.' : ',';
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'ja' ? ',' : '.');
  return frac ? `${sign}${grouped}${sep}${frac}` : `${sign}${grouped}`;
}

export function validateGoalInput({ name, targetText, unlockDateText }, now = new Date()) {
  const errors = {};
  // Runtuhan spasi/tab/baris baru dari tempelan dirapikan; zero-width dan
  // pengatur arah teks (bidi, bisa menipu tampilan nama) dibuang;
  // karakter kontrol lain ditolak (tampilan rusak).
  // ZWJ (\u200D) pengecualian: di antara dua emoji ia perekat emoji
  // gabungan ("👨‍👩‍👧" keluarga) — membuangnya memecah emoji jadi
  // terpisah. Di tempat lain ia tak terlihat, jadi tetap dibuang.
  // Soft-hyphen/word-joiner juga tak terlihat, ikut dibuang.
  const nameChars = [...(name ?? '').trim()];
  const trimmed = nameChars.filter((c, i) => {
    if (c === '\u200D') {
      const pict = /\p{Extended_Pictographic}/u;
      return pict.test(nameChars[i - 1] ?? '') && pict.test(nameChars[i + 1] ?? '');
    }
    return !/[\u200B\u200C\uFEFF\u00AD\u2060\u202A-\u202E\u2066-\u2069]/.test(c);
  }).join('').replace(/\s+/g, ' ');
  if (!trimmed) errors.name = 'nameEmpty';
  else if (/[\u0000-\u001F\u007F]/.test(trimmed)) errors.name = 'nameInvalid';
  else if (new TextEncoder().encode(trimmed).length > MAX_NAME_BYTES) errors.name = 'nameTooLong';

  const target = xlmToStroops(targetText ?? '');
  if (target === null) errors.target = 'targetInvalid';

  let unlockTime = null;
  if (!unlockDateText) errors.unlock = 'unlockEmpty';
  else {
    const d = new Date(`${unlockDateText}T23:59:59`);
    // Tanggal mustahil (mis. 30 Feb) diam-diam digeser JS ke bulan berikut;
    // cocokkan komponennya supaya ditolak, bukan berubah diam-diam.
    const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(unlockDateText);
    const realDate = parts && !Number.isNaN(d.getTime())
      && d.getFullYear() === Number(parts[1])
      && d.getMonth() + 1 === Number(parts[2])
      && d.getDate() === Number(parts[3]);
    if (!realDate) errors.unlock = 'unlockInvalid';
    else if (d.getTime() < now.getTime()) errors.unlock = 'unlockPast';
    // Salah ketik tahun (3027, 9999) mengunci celengan selamanya;
    // target menabung manusia tidak ada yang lewat 100 tahun.
    else if (d.getTime() > now.getTime() + 100 * 365.25 * 86_400_000) errors.unlock = 'unlockTooFar';
    else unlockTime = Math.floor(d.getTime() / 1000);
  }
  return { ok: Object.keys(errors).length === 0, errors, name: trimmed, target, unlockTime };
}

export function validateDepositInput({ amountText, balanceStroops, withdrawn }) {
  const amount = xlmToStroops(amountText ?? '');
  if (withdrawn) return { ok: false, error: 'alreadyWithdrawn', amount: null };
  if (amount === null) return { ok: false, error: 'amountInvalid', amount: null };
  // Akun Stellar wajib menyisakan saldo minimum (~1 XLM) + fee; setor
  // sebesar seluruh saldo pasti gagal on-chain dengan error generik.
  const RESERVE = 11_000_000n; // 1,1 XLM
  if (balanceStroops !== null && balanceStroops !== undefined
      && amount > BigInt(balanceStroops) - RESERVE) {
    return { ok: false, error: 'insufficientBalance', amount };
  }
  return { ok: true, error: null, amount };
}

/** Persen progres 0..100 (satu desimal), dibatasi 100. */
export function progressPercent(saved, target) {
  const s = BigInt(saved); const t = BigInt(target);
  if (t <= 0n || s <= 0n) return 0;
  const bps = s >= t ? 10_000n : (s * 10_000n) / t;
  return Number(bps) / 100;
}

export function goalStatus(goal, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (goal.withdrawn) return 'withdrawn';
  // Tercapai DAN sudah lewat buka kunci: yang paling berguna buat pengguna
  // adalah "sudah bisa dibuka" (ada aksi cairkan), bukan "target tercapai".
  // Kosong + lewat tanggal belum ada yang bisa dibuka (tombol cair pun
  // tidak muncul) — statusnya tetap sedang nabung.
  if (nowSeconds >= Number(goal.unlock_time) && BigInt(goal.saved) > 0n) return 'unlocked';
  // Target 0/negatif tidak sah (contract menolaknya); jangan dilabeli
  // "target tercapai" kalau data aneh sampai ke tampilan.
  if (BigInt(goal.target) > 0n && BigInt(goal.saved) >= BigInt(goal.target)) return 'reached';
  return 'saving';
}

/** Angka gaya Indonesia: "50.000" = 50000, "105,5" = 105.5. NaN kalau salah. */
export function parseIdNumber(value) {
  if (typeof value === 'number') return value;
  const clean = normalizeFullWidth(value).trim().replace(/\s/g, '');
  if (!clean || clean.length > 32) return NaN;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(clean)) {
    return Number(clean.replace(/\./g, '').replace(',', '.'));
  }
  // Tolak bentuk aneh yang diam-diam diterima Number(): "0x10", "1e5", "Infinity".
  // ".5" / ",5" / "5." / "5," diterima, sama seperti parser XLM.
  if (!/^-?(\d+([.,]\d*)?|[.,]\d+)$/.test(clean)) return NaN;
  return Number(clean.replace(',', '.'));
}

/** Simulasi ¥ -> Rp. Kurs manual dari pengguna, bukan kurs resmi. */
export function yenToRupiah(yen, rateRpPerYen) {
  const y = parseIdNumber(yen); const r = parseIdNumber(rateRpPerYen);
  if (!Number.isFinite(y) || !Number.isFinite(r) || y < 0 || r <= 0) return null;
  // Input raksasa salah ketik bisa overflow jadi Infinity -> tampil "Rp∞".
  const result = Math.round(y * r);
  return Number.isSafeInteger(result) ? result : null;
}

/** Berapa bulan menabung `perMonthYen` untuk mencapai `targetRp`. */
export function monthsToTarget(targetRp, perMonthYen, rateRpPerYen) {
  const monthly = yenToRupiah(perMonthYen, rateRpPerYen);
  const target = parseIdNumber(targetRp);
  if (!monthly || monthly <= 0 || !Number.isFinite(target) || target <= 0) return null;
  const months = Math.ceil(target / monthly);
  return Number.isSafeInteger(months) ? months : null;
}

export function formatRupiah(n, lang = 'id') {
  return new Intl.NumberFormat(lang === 'ja' ? 'ja-JP' : 'id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
  }).format(n);
}

export function formatYen(n) {
  return new Intl.NumberFormat('ja-JP', {
    style: 'currency', currency: 'JPY', maximumFractionDigits: 0,
  }).format(n);
}

/** Petakan error contract Soroban (kode 1..9) ke kunci pesan ramah. */
export function contractErrorKey(message) {
  const m = String(message ?? '');
  // Wajib ada penanda #/code: "contract error after 3 retries" bukan kode 3.
  const match = m.match(/Error\(Contract,\s*#(\d+)\)/)
    || m.match(/contract error\s*:?\s*#?(?:code\s*)?#(\d+)/i)
    || m.match(/contract error code\s*(\d+)/i);
  const byCode = {
    1: 'errGoalNotFound', 2: 'errInvalidTarget', 3: 'errInvalidAmount',
    4: 'errInvalidName', 5: 'errUnlockPast', 6: 'errStillLocked',
    7: 'errAlreadyWithdrawn', 8: 'errNothingToWithdraw', 9: 'errOverflow',
  };
  if (match) return byCode[match[1]] ?? 'errGeneric';
  if (/insufficient|underfunded/i.test(m)) return 'insufficientBalance';
  if (/tx_bad_seq|bad sequence|try_again_later|try again later/i.test(m)) return 'errBadSeq';
  return 'errGeneric';
}

export function shortAddress(addr) {
  if (!addr || addr.length < 12) return addr ?? '';
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function daysUntil(unlockSeconds, nowSeconds = Math.floor(Date.now() / 1000)) {
  // Selisih hari kalender lokal, bukan ceil 24 jam: buka kunci malam ini
  // harus terbaca "hari ini" (0), bukan "1 hari lagi".
  const startOfDay = (s) => { const d = new Date(s * 1000); d.setHours(0, 0, 0, 0); return d.getTime(); };
  return Math.round((startOfDay(Number(unlockSeconds)) - startOfDay(nowSeconds)) / 86_400_000);
}

/**
 * RPC dari parameter ?rpc= hanya diterima kalau https, atau http ke
 * localhost (relay lokal saat pengembangan). Tautan keluarga yang
 * dimodifikasi orang tidak boleh mengarahkan tanda tangan pengguna
 * ke server RPC sembarangan.
 */
export function safeRpcUrl(param, fallback) {
  if (!param) return fallback;
  try {
    const u = new URL(param);
    if (u.protocol === 'https:') return u.href.replace(/\/$/, '');
    if (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) {
      return u.href.replace(/\/$/, '');
    }
  } catch { /* bukan URL sah */ }
  return fallback;
}

/**
 * Chip setor cepat "+10 XLM" harus MENAMBAH ketikan yang sudah ada,
 * bukan menimpanya (ketik 5 lalu pencet +10 harus jadi 15, bukan 10).
 * Teks kosong/salah -> mulai dari jumlah chip. Hasil teks desimal polos
 * tanpa pemisah ribuan supaya parser XLM membacanya kembali dengan benar.
 */
export function quickFillAmount(currentText, addXlm) {
  const current = xlmToStroops(String(currentText ?? '')) ?? 0n;
  const total = current + BigInt(addXlm) * STROOPS_PER_XLM;
  const whole = total / STROOPS_PER_XLM;
  const frac = (total % STROOPS_PER_XLM).toString().padStart(7, '0').replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : `${whole}`;
}

/** Nomor celengan dari input/tautan keluarga -> BigInt u64, atau null. */
export function parseGoalId(text) {
  const clean = normalizeFullWidth(text).trim();
  // u64 terpanjang 20 digit; lebih dari itu pasti salah (dan jangan
  // sampai BigInt menghitung tempelan ribuan digit).
  if (!/^\d{1,20}$/.test(clean)) return null;
  const id = BigInt(clean);
  return id <= 18_446_744_073_709_551_615n ? id : null;
}
