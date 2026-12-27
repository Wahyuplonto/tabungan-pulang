// Klien Stellar/Soroban testnet untuk Tabungan Pulang.
// Dipakai web app (browser) dan uji on-chain (Node) supaya jalurnya sama.
import * as StellarSdk from '@stellar/stellar-sdk';

export const CONFIG = {
  contractId: 'CAPNNFBCKIBY2G7XMFW3U2LFNOJZ4LNS5MWX3EXETVPGELLMU7JRONDH',
  networkPassphrase: StellarSdk.Networks.TESTNET,
  rpcUrl: 'https://soroban-testnet.stellar.org',
  horizonUrl: 'https://horizon-testnet.stellar.org',
  friendbotUrl: 'https://friendbot.stellar.org',
  // Akun publik fase 1, hanya sebagai sumber simulasi read-only (tidak pernah
  // menandatangani apa pun dari web app).
  readSource: 'GCUDOVNGFGYLQDDDCP7W37F32PIOBEGMX7TQICN3QU6UYZLVTDEBJQBP',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class TabunganClient {
  constructor({ rpcUrl = CONFIG.rpcUrl, contractId = CONFIG.contractId } = {}) {
    this.rpcUrl = rpcUrl;
    this.contractId = contractId;
    this.server = new StellarSdk.rpc.Server(rpcUrl, { allowHttp: rpcUrl.startsWith('http://') });
    this.contract = new StellarSdk.Contract(contractId);
  }

  // Jaringan testnet kadang lambat: ulangi panggilan baca/simulasi yang
  // gagal karena jaringan (bukan karena error contract). Pengiriman
  // transaksi TIDAK diulangi supaya tidak dobel.
  async #withRetry(fn, tries = 4) {
    let lastErr;
    for (let i = 0; i < tries; i += 1) {
      try { return await fn(); } catch (e) {
        lastErr = e;
        const msg = String(e?.message ?? e);
        const networkish = /502|503|504|timeout|timed out|ECONNRESET|fetch failed|network/i.test(msg)
          || e?.response?.status >= 502;
        if (!networkish || i === tries - 1) throw e;
        await sleep(3000 * (i + 1));
      }
    }
    throw lastErr;
  }

  #buildTx(sourceAccount, method, args) {
    return new StellarSdk.TransactionBuilder(sourceAccount, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: CONFIG.networkPassphrase,
    })
      .addOperation(this.contract.call(method, ...args))
      .setTimeout(180)
      .build();
  }

  /** Baca contract tanpa tanda tangan (tampilan keluarga). */
  async read(method, args = [], sourcePublicKey = CONFIG.readSource) {
    const source = new StellarSdk.Account(sourcePublicKey, '0');
    const tx = this.#buildTx(source, method, args);
    const sim = await this.#withRetry(() => this.server.simulateTransaction(tx));
    if (StellarSdk.rpc.Api.isSimulationError(sim)) {
      throw new Error(sim.error ?? 'simulation failed');
    }
    return StellarSdk.scValToNative(sim.result.retval);
  }

  /** Panggil fungsi yang mengubah state: simulasi -> rakit -> tanda tangan -> kirim -> tunggu. */
  async invoke(method, args, signerKeypair, { pollMs = 3000, timeoutMs = 180_000 } = {}) {
    const account = await this.#withRetry(() => this.server.getAccount(signerKeypair.publicKey()));
    const tx = this.#buildTx(account, method, args);
    const sim = await this.#withRetry(() => this.server.simulateTransaction(tx));
    if (StellarSdk.rpc.Api.isSimulationError(sim)) {
      throw new Error(sim.error ?? 'simulation failed');
    }
    const prepared = StellarSdk.rpc.assembleTransaction(tx, sim).build();
    prepared.sign(signerKeypair);
    const sent = await this.server.sendTransaction(prepared);
    if (sent.status === 'ERROR') {
      throw new Error(sent.errorResult?.toXDR?.('base64') ?? 'send failed');
    }
    if (sent.status === 'TRY_AGAIN_LATER') {
      // Jangan polling 3 menit untuk tx yang tidak pernah masuk antrean.
      throw new Error('try_again_later');
    }
    const deadline = Date.now() + timeoutMs;
    let result = await this.#withRetry(() => this.server.getTransaction(sent.hash));
    while (result.status === 'NOT_FOUND' && Date.now() < deadline) {
      await sleep(pollMs);
      result = await this.#withRetry(() => this.server.getTransaction(sent.hash));
    }
    if (result.status !== 'SUCCESS') {
      throw new Error(`transaction ${result.status}: ${sent.hash}`);
    }
    return {
      hash: sent.hash,
      returnValue: result.returnValue ? StellarSdk.scValToNative(result.returnValue) : null,
    };
  }

  async balanceStroops(publicKey) {
    const res = await fetch(`${CONFIG.horizonUrl}/accounts/${publicKey}`);
    if (res.status === 404) return null; // akun belum didanai
    if (!res.ok) throw new Error(`horizon ${res.status}`);
    const data = await res.json();
    const native = data.balances.find((b) => b.asset_type === 'native');
    if (!native) return 0n;
    const [whole, frac = ''] = native.balance.split('.');
    return BigInt(whole) * 10_000_000n + BigInt(frac.slice(0, 7).padEnd(7, '0'));
  }

  async fundWithFriendbot(publicKey) {
    const res = await fetch(`${CONFIG.friendbotUrl}/?addr=${encodeURIComponent(publicKey)}`);
    if (res.ok) return res.json();
    // Friendbot menolak akun yang sudah pernah didanai; itu bukan kegagalan
    // buat pengguna — kalau saldonya memang ada, anggap berhasil.
    const bal = await this.balanceStroops(publicKey).catch(() => null);
    if (bal !== null && bal > 0n) return { alreadyFunded: true };
    throw new Error(`friendbot ${res.status}`);
  }

  // --- Pembungkus fungsi contract ---
  goalCount() { return this.read('goal_count'); }
  getGoal(id) { return this.read('get_goal', [u64(id)]); }
  getProgress(id) { return this.read('get_progress', [u64(id)]); }
  listGoals(owner) { return this.read('list_goals', [addr(owner)], owner); }

  createGoal(signer, { name, targetStroops, unlockTime }) {
    return this.invoke('create_goal', [
      addr(signer.publicKey()), str(name), i128(targetStroops), u64(unlockTime),
    ], signer);
  }

  deposit(signer, goalId, amountStroops) {
    return this.invoke('deposit', [
      addr(signer.publicKey()), u64(goalId), i128(amountStroops),
    ], signer);
  }

  withdraw(signer, goalId) {
    return this.invoke('withdraw', [u64(goalId)], signer);
  }
}

export const addr = (publicKey) => StellarSdk.nativeToScVal(publicKey, { type: 'address' });
export const str = (s) => StellarSdk.nativeToScVal(s, { type: 'string' });
export const i128 = (v) => StellarSdk.nativeToScVal(BigInt(v), { type: 'i128' });
export const u64 = (v) => StellarSdk.nativeToScVal(BigInt(v), { type: 'u64' });
export const newDemoKeypair = () => StellarSdk.Keypair.random();
export const keypairFromSecret = (secret) => StellarSdk.Keypair.fromSecret(secret);
export const explorerTxUrl = (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`;
