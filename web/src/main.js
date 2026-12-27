import { STRINGS, t } from './i18n.js';
import {
  validateGoalInput, validateDepositInput, progressPercent, goalStatus,
  stroopsToXlm, yenToRupiah, monthsToTarget, formatRupiah, formatYen,
  contractErrorKey, shortAddress, daysUntil, parseIdNumber, parseGoalId, safeRpcUrl, quickFillAmount,
} from './logic.js';
import {
  TabunganClient, CONFIG, newDemoKeypair, keypairFromSecret, explorerTxUrl,
} from './stellar.js';

const params = new URLSearchParams(location.search);
// ?rpc= dari tautan tidak dipercaya begitu saja (lihat safeRpcUrl).
const rpcUrl = safeRpcUrl(params.get('rpc'), CONFIG.rpcUrl);
const client = new TabunganClient({ rpcUrl });

// localStorage bisa melempar error (mode privat/file://) — jangan sampai
// aplikasi mati total hanya karena penyimpanan tidak tersedia.
const storage = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* abaikan */ } },
  remove(k) { try { localStorage.removeItem(k); } catch { /* abaikan */ } },
};

const storedLang = storage.get('tp-lang');
const state = {
  lang: params.get('lang') === 'ja' ? 'ja'
    : params.get('lang') === 'id' ? 'id'
    : (storedLang === 'ja' || storedLang === 'id' ? storedLang : 'id'),
  keypair: null,
  balance: null, // stroops BigInt | null (belum didanai / belum tahu)
  goals: [],
  goalsLoading: false,
  familyGoal: null,
  highlightId: null, // celengan yang baru dibuat/disetor: disorot + digeser ke layar
  busy: false,
  notice: null, // {kind, text}
  txs: (() => {
    try {
      const saved = JSON.parse(storage.get('tp-txs') || '[]');
      // Hash dari storage divalidasi bentuknya (64 hex) sebelum masuk href.
      return Array.isArray(saved)
        ? saved.filter((x) => x && /^[0-9a-f]{64}$/i.test(x.hash ?? '') && typeof x.label === 'string')
          .map((x) => ({ hash: x.hash, label: x.label.slice(0, 120) })).slice(0, 20)
        : [];
    } catch { return []; }
  })(),
  sim: { yen: '50000', rate: '105', perMonth: '30000', targetRp: '30000000' },
};

const savedSecret = storage.get('tp-demo-secret');
if (savedSecret) {
  try { state.keypair = keypairFromSecret(savedSecret); } catch { storage.remove('tp-demo-secret'); }
}

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const L = (key) => t(state.lang, key);

function setNotice(kind, text) {
  state.notice = text ? { kind, text } : null;
  const el = $('#notice');
  if (el) {
    el.className = `notice${text ? ` show ${kind}` : ''}`;
    el.textContent = text ?? '';
  }
}

function logTx(label, hash) {
  state.txs.unshift({ label, hash });
  state.txs = state.txs.slice(0, 20);
  storage.set('tp-txs', JSON.stringify(state.txs));
  renderTxLog();
}

function renderTxLog() {
  const el = $('#tx-log');
  if (!el) return;
  el.innerHTML = state.txs.length
    ? state.txs.map((tx) => `<li>${esc(tx.label)}<br><a href="${esc(explorerTxUrl(tx.hash))}" target="_blank" rel="noopener">${L('viewTx')}</a> <span class="mono">${esc(shortAddress(tx.hash))}</span></li>`).join('')
    : `<li class="empty">${L('txEmpty')}</li>`;
}

function goalCard(goal, { family = false } = {}) {
  const pct = progressPercent(goal.saved, goal.target);
  const status = goalStatus(goal);
  const remaining = BigInt(goal.target) > BigInt(goal.saved)
    ? BigInt(goal.target) - BigInt(goal.saved) : 0n;
  const unlockDate = new Date(Number(goal.unlock_time) * 1000);
  const days = daysUntil(goal.unlock_time);
  const dateText = unlockDate.toLocaleDateString(state.lang === 'ja' ? 'ja-JP' : 'id-ID', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
  // Tanggal buka kunci yang sudah lewat jangan dilabeli "(hari ini)".
  const daysText = status === 'withdrawn' || days < 0 ? ''
    : days > 0 ? ` (${days} ${L('daysLeft')})` : ` (${L('today')})`;
  const canWithdraw = !family && !goal.withdrawn && BigInt(goal.saved) > 0n
    && Math.floor(Date.now() / 1000) >= Number(goal.unlock_time);
  return `
  <article class="goal${!family && String(state.highlightId) === String(goal.id) ? ' highlight' : ''}" data-goal-card="${goal.id}">
    <div class="goal-head">
      <div><h3>${esc(goal.name)}</h3><div class="goal-id">#${goal.id}</div></div>
      <span class="status ${status}">${L(`status${status[0].toUpperCase()}${status.slice(1)}`)}</span>
    </div>
    <div class="bar" role="progressbar" aria-label="${esc(goal.name)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100">
      <div style="width:${pct}%"></div>
    </div>
    <div class="goal-nums">
      <span><b>${stroopsToXlm(goal.saved, state.lang)} XLM</b> ${L('savedOf')} ${stroopsToXlm(goal.target, state.lang)} XLM</span>
      <span class="pct">${pct.toLocaleString(state.lang === 'ja' ? 'ja-JP' : 'id-ID')}%</span>
    </div>
    <div class="meta">${L('remaining')}: ${stroopsToXlm(remaining, state.lang)} XLM · ${L('unlockOn')}: ${dateText}${daysText}</div>
    ${family ? `<div class="meta">${L('owner')}: <span class="mono">${esc(shortAddress(goal.owner))}</span><br>${L('readOnlyNote')}</div>` : ''}
    ${!family && !goal.withdrawn ? `
    <div class="deposit-row">
      <input inputmode="decimal" id="deposit-${goal.id}" placeholder="${L('depositPh')}" aria-label="${L('depositPh')}" />
      <button class="primary" data-action="deposit" data-id="${goal.id}" ${state.busy ? 'disabled' : ''}>${L('deposit')}</button>
    </div>
    <div class="chips" role="group" aria-label="${L('quickFill')}">
      ${[10, 40, 100].map((n) => `<button class="chip" data-action="quick-fill" data-id="${goal.id}" data-amount="${n}" ${state.busy ? 'disabled' : ''}>+${n} XLM</button>`).join('')}
    </div>
    <div class="field-error" id="deposit-err-${goal.id}"></div>` : ''}
    ${canWithdraw ? `<button class="primary" data-action="withdraw" data-id="${goal.id}" ${state.busy ? 'disabled' : ''}>${L('withdraw')}</button>` : ''}
    ${!family ? `<div class="meta"><button class="ghost" data-action="share" data-id="${goal.id}">${L('shareFamily')}</button></div>` : ''}
  </article>`;
}

function simResultHtml() {
  const { yen, rate, perMonth, targetRp } = state.sim;
  const rp = yenToRupiah(yen, rate);
  const months = monthsToTarget(targetRp, perMonth, rate);
  if (rp === null) return `<div class="sim-result"><div class="amount">—</div></div>`;
  return `<div class="sim-result">
    <div>${formatYen(parseIdNumber(yen) || 0)} → ${L('simResult')}</div>
    <div class="amount">${formatRupiah(rp, state.lang)}</div>
    ${months ? `<div>${L('perMonth')} ${formatYen(parseIdNumber(perMonth) || 0)} ≈ <b>${months.toLocaleString(state.lang === 'ja' ? 'ja-JP' : 'id-ID')}</b> ${L('simMonths')} (${formatRupiah(parseIdNumber(targetRp) || 0, state.lang)})</div>` : ''}
  </div>`;
}

function render() {
  document.documentElement.lang = state.lang;
  const pub = state.keypair?.publicKey();
  // Render ulang (busy/muat ulang/ganti bahasa) tidak boleh menghapus
  // ketikan pengguna di form.
  const keep = {};
  document.querySelectorAll('#app input[id]').forEach((el) => { keep[el.id] = el.value; });
  $('#app').innerHTML = `
  <div class="wrap">
    <header class="hero">
      <div class="hero-top">
        <span class="badge">${L('testnetBadge')}</span>
        <div class="lang-switch" role="group" aria-label="Bahasa / 言語">
          <button data-action="lang" data-lang="id" aria-pressed="${state.lang === 'id'}" class="${state.lang === 'id' ? 'active' : ''}">Indonesia</button>
          <button data-action="lang" data-lang="ja" aria-pressed="${state.lang === 'ja'}" class="${state.lang === 'ja' ? 'active' : ''}">日本語</button>
        </div>
      </div>
      <h1>🏠 ${L('appName')}</h1>
      <p>${L('tagline')}</p>
      <p class="hero-note">${L('testnetNote')}</p>
      <div class="how-row">
        <span>${L('how1')}</span><span>${L('how2')}</span><span>${L('how3')}</span>
      </div>
      <p class="contract-line">${L('contractLabel')}: ${CONFIG.contractId}</p>
    </header>

    <div id="notice" role="status" aria-live="polite" class="notice${state.notice ? ` show ${state.notice.kind}` : ''}">${state.notice ? esc(state.notice.text) : ''}</div>

    <main class="grid">
      <section class="card">
        <h2>${L('accountTitle')}</h2>
        <p class="help">${L('accountHelp')}</p>
        ${pub ? `
          <div>${L('balance')}</div>
          <div class="balance-big">${state.balance === null ? '—' : stroopsToXlm(state.balance, state.lang)} <small>XLM testnet</small></div>
          <div class="meta">${L('address')}: <span class="mono">${esc(pub)}</span></div>
          <div class="row" style="margin-top:12px">
            <button class="ghost" data-action="fund" ${state.busy ? 'disabled' : ''}>${L('fundAccount')}</button>
            <button class="ghost" data-action="copy-address">${L('copy')}</button>
          </div>`
        : `<p class="empty">${L('noAccount')}</p>
           <button class="primary" data-action="create-account" ${state.busy ? 'disabled' : ''}>${L('createAccount')}</button>`}
      </section>

      <section class="card">
        <h2>${L('createTitle')}</h2>
        <label for="goal-name">${L('goalName')}</label>
        <input id="goal-name" placeholder="${L('goalNamePh')}" maxlength="80" />
        <div class="field-error" id="err-name"></div>
        <div class="row">
          <div class="grow">
            <label for="goal-target">${L('targetXlm')}</label>
            <input id="goal-target" inputmode="decimal" placeholder="100" />
            <div class="field-error" id="err-target"></div>
          </div>
          <div class="grow">
            <label for="goal-unlock">${L('unlockDate')}</label>
            <input id="goal-unlock" type="date" min="${(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()}" value="${(() => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })()}" />
            <div class="field-error" id="err-unlock"></div>
          </div>
        </div>
        <p class="help">${L('unlockHelp')}</p>
        <button class="primary" data-action="create-goal" ${state.busy ? 'disabled' : ''}>${L('createGoal')}</button>
      </section>

      <section class="card wide">
        <div class="row" style="justify-content:space-between">
          <h2>${L('myGoalsTitle')}</h2>
          <button class="ghost" data-action="refresh" ${state.busy ? 'disabled' : ''}>${L('refresh')}</button>
        </div>
        <div id="my-goals">
          ${state.goalsLoading ? `<p class="empty">${L('loading')}</p>`
            : state.goals.length ? state.goals.map((g) => goalCard(g)).join('')
            : `<p class="empty">${L('noGoals')}</p>`}
        </div>
      </section>

      <section class="card${state.familyGoal ? ' family-active' : ''}">
        <h2>${L('familyTitle')}</h2>
        <p class="help">${L('familyHelp')}</p>
        <div class="row">
          <div class="grow"><input id="family-id" inputmode="numeric" placeholder="${L('goalIdPh')}" /></div>
          <button class="ghost" data-action="family-view" ${state.busy ? 'disabled' : ''}>${L('viewGoal')}</button>
        </div>
        <div class="field-error" id="err-family"></div>
        <div id="family-result">${state.familyGoal ? goalCard(state.familyGoal, { family: true }) : ''}</div>
      </section>

      <section class="card">
        <h2>${L('simTitle')}</h2>
        <p class="help">${L('simHelp')}</p>
        <div class="row">
          <div class="grow"><label for="sim-yen">${L('yenAmount')}</label>
            <input id="sim-yen" inputmode="numeric" value="${esc(state.sim.yen)}" /></div>
          <div class="grow"><label for="sim-rate">${L('rate')}</label>
            <input id="sim-rate" inputmode="decimal" value="${esc(state.sim.rate)}" /></div>
        </div>
        <div class="row">
          <div class="grow"><label for="sim-per-month">${L('perMonth')}</label>
            <input id="sim-per-month" inputmode="numeric" value="${esc(state.sim.perMonth)}" /></div>
          <div class="grow"><label for="sim-target">${L('targetRp')}</label>
            <input id="sim-target" inputmode="numeric" value="${esc(state.sim.targetRp)}" /></div>
        </div>
        <div id="sim-result">${simResultHtml()}</div>
      </section>

      <section class="card wide">
        <h2>${L('txTitle')}</h2>
        <ul class="tx-log" id="tx-log"></ul>
      </section>
    </main>
    <footer>${L('footer')}</footer>
  </div>`;
  for (const [id, value] of Object.entries(keep)) {
    const el = document.getElementById(id);
    if (el && value) el.value = value;
  }
  renderTxLog();
  for (const [id, key] of [['sim-yen', 'yen'], ['sim-rate', 'rate'], ['sim-per-month', 'perMonth'], ['sim-target', 'targetRp']]) {
    $(`#${id}`)?.addEventListener('input', (e) => {
      state.sim[key] = e.target.value;
      $('#sim-result').innerHTML = simResultHtml();
    });
  }
}

async function refreshBalance() {
  if (!state.keypair) return;
  try { state.balance = await client.balanceStroops(state.keypair.publicKey()); }
  catch { /* jaringan lambat: biarkan nilai lama */ }
}

async function refreshGoals() {
  if (!state.keypair) { state.goals = []; return; }
  state.goalsLoading = true; render();
  try {
    const ids = await client.listGoals(state.keypair.publicKey());
    // Paralel, bukan satu-satu: RPC testnet lambat, antrean berurutan
    // membuat daftar celengan terasa menggantung.
    state.goals = await Promise.all(ids.map((id) => client.getGoal(id)));
  } catch (e) {
    setNotice('err', L(contractErrorKey(e.message)));
  } finally {
    state.goalsLoading = false; render();
    // Celengan yang baru dibuat/disetor langsung digeser ke layar, jangan
    // biarkan pengguna mencari-cari kartunya sendiri.
    if (state.highlightId !== null) {
      document.querySelector(`[data-goal-card="${state.highlightId}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      state.highlightId = null; // sorotan tetap tampil, guliran hanya sekali
    }
  }
}

async function withBusy(fn) {
  if (state.busy) return;
  state.busy = true; render();
  try { await fn(); }
  catch (e) { setNotice('err', L(contractErrorKey(e.message))); }
  finally { state.busy = false; render(); }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    setNotice('ok', L('copied'));
  } catch {
    // Clipboard ditolak browser (izin/konteks tidak aman): tampilkan teksnya
    // supaya tetap bisa disalin manual, jangan gagal diam-diam.
    setNotice('info', `${L('copyFailed')} ${text}`);
  }
}

function requireAccount() {
  if (!state.keypair) { setNotice('info', L('needAccount')); return false; }
  return true;
}

document.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'quick-fill') {
    const el = document.getElementById(`deposit-${btn.dataset.id}`);
    if (el) { el.value = quickFillAmount(el.value, btn.dataset.amount); el.focus(); }
  } else if (action === 'lang') {
    state.lang = btn.dataset.lang;
    storage.set('tp-lang', state.lang);
    state.notice = null; // pemberitahuan lama masih bahasa sebelumnya
    render();
  } else if (action === 'create-account') {
    if (state.busy || state.keypair) return; // dobel-klik jangan timpa kunci
    state.keypair = newDemoKeypair();
    storage.set('tp-demo-secret', state.keypair.secret());
    render();
    await withBusy(async () => {
      setNotice('info', L('sending'));
      await client.fundWithFriendbot(state.keypair.publicKey());
      await refreshBalance();
      setNotice('ok', L('funded'));
    });
    refreshGoals();
  } else if (action === 'fund') {
    if (!requireAccount()) return;
    await withBusy(async () => {
      setNotice('info', L('sending'));
      await client.fundWithFriendbot(state.keypair.publicKey());
      await refreshBalance();
      setNotice('ok', L('funded'));
    });
  } else if (action === 'copy-address') {
    await copyText(state.keypair.publicKey());
  } else if (action === 'create-goal') {
    if (!requireAccount()) return;
    // Akun belum didanai Friendbot pasti gagal on-chain dengan error
    // generik — beri tahu langkah yang benar sebelum mencoba.
    if (state.balance === null) await refreshBalance();
    if (state.balance === null) { setNotice('info', L('needFund')); return; }
    const input = {
      name: $('#goal-name').value,
      targetText: $('#goal-target').value,
      unlockDateText: $('#goal-unlock').value,
    };
    const v = validateGoalInput(input);
    for (const field of ['name', 'target', 'unlock']) {
      const el = $(`#err-${field}`);
      if (el) el.textContent = v.errors[field] ? L(v.errors[field]) : '';
    }
    if (!v.ok) return;
    await withBusy(async () => {
      setNotice('info', L('sending'));
      const { hash, returnValue } = await client.createGoal(state.keypair, {
        name: v.name, targetStroops: v.target, unlockTime: v.unlockTime,
      });
      logTx(`${L('createGoal')}: ${v.name}`, hash);
      state.highlightId = returnValue;
      setNotice('ok', `${L('successCreate')} #${returnValue}`);
      // Form dibersihkan supaya tidak terkirim dobel tanpa sengaja.
      for (const id of ['goal-name', 'goal-target', 'goal-unlock']) {
        const el = document.getElementById(id); if (el) el.value = '';
      }
      await refreshBalance();
    });
    await refreshGoals();
  } else if (action === 'deposit') {
    if (!requireAccount()) return;
    // Saldo belum termuat (null) membuat cek saldo kurang terlewat dan
    // setor gagal generik on-chain — muat dulu sebelum validasi.
    if (state.balance === null) await refreshBalance();
    if (state.balance === null) { setNotice('info', L('needFund')); return; }
    const id = btn.dataset.id;
    const goal = state.goals.find((g) => String(g.id) === String(id));
    const v = validateDepositInput({
      amountText: $(`#deposit-${id}`).value,
      balanceStroops: state.balance,
      withdrawn: goal?.withdrawn,
    });
    const errEl = $(`#deposit-err-${id}`);
    if (!v.ok) { if (errEl) errEl.textContent = L(v.error); return; }
    await withBusy(async () => {
      setNotice('info', L('sending'));
      const { hash, returnValue } = await client.deposit(state.keypair, id, v.amount);
      state.highlightId = id;
      logTx(`${L('deposit')} #${id}`, hash);
      setNotice('ok', `${L('successDeposit')} ${stroopsToXlm(returnValue, state.lang)} XLM`);
      const depEl = document.getElementById(`deposit-${id}`);
      if (depEl) depEl.value = ''; // jangan sampai setor dobel karena Enter lagi
      await refreshBalance();
    });
    await refreshGoals();
  } else if (action === 'withdraw') {
    if (!requireAccount()) return;
    // Cairkan tidak bisa dibatalkan dan hanya sekali: minta konfirmasi.
    if (!window.confirm(L('confirmWithdraw'))) return;
    const id = btn.dataset.id;
    await withBusy(async () => {
      setNotice('info', L('sending'));
      const { hash, returnValue } = await client.withdraw(state.keypair, id);
      logTx(`${L('withdraw')} #${id}`, hash);
      setNotice('ok', `${L('successWithdraw')}: ${stroopsToXlm(returnValue, state.lang)} XLM`);
      await refreshBalance();
    });
    await refreshGoals();
  } else if (action === 'share') {
    const extra = params.get('rpc') ? `&rpc=${encodeURIComponent(params.get('rpc'))}` : '';
    // location.origin bernilai "null" saat dibuka via file:// — pakai href.
    const base = location.href.split(/[?#]/)[0];
    const url = `${base}?keluarga=${btn.dataset.id}&lang=${state.lang}${extra}`;
    await copyText(url);
  } else if (action === 'family-view') {
    const goalId = parseGoalId($('#family-id').value);
    const errEl = $('#err-family');
    if (goalId === null) {
      errEl.textContent = L('goalIdInvalid'); return;
    }
    errEl.textContent = '';
    await withBusy(async () => {
      state.familyGoal = await client.getGoal(goalId);
    });
  } else if (action === 'refresh') {
    await refreshBalance();
    await refreshGoals();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  const id = event.target?.id ?? '';
  const click = (sel) => document.querySelector(sel)?.click();
  if (id.startsWith('deposit-')) click(`[data-action="deposit"][data-id="${id.slice(8)}"]`);
  else if (id === 'family-id') click('[data-action="family-view"]');
  else if (['goal-name', 'goal-target', 'goal-unlock'].includes(id)) click('[data-action="create-goal"]');
});

render();
(async () => {
  await refreshBalance(); render();
  if (state.keypair) refreshGoals();
  const familyId = params.get('keluarga');
  // Tautan keluarga yang rusak jangan diam saja: keluarga yang membuka
  // tautan itu harus tahu nomornya yang salah, bukan halamannya kosong.
  const familyGoalId = familyId ? parseGoalId(familyId) : null;
  if (familyId && familyGoalId === null) {
    setNotice('err', L('goalIdInvalid'));
  } else if (familyGoalId !== null) {
    const input = $('#family-id');
    if (input) input.value = familyId;
    try {
      state.familyGoal = await client.getGoal(familyGoalId);
      render();
      $('#family-result')?.scrollIntoView({ behavior: 'smooth' });
    } catch (e) { setNotice('err', L(contractErrorKey(e.message))); }
  }
})();
