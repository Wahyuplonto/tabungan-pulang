//! Tabungan Pulang — celengan target pekerja migran Indonesia di atas Stellar.
//!
//! Satu contract menampung banyak celengan (goal). Pemilik membuat target
//! (nama, jumlah target, tanggal buka kunci), siapa pun boleh menyetor XLM
//! testnet ke celengan itu (mis. keluarga ikut nambahin), dan hanya pemilik
//! yang bisa menarik — itu pun hanya setelah tanggal buka kunci lewat.
//! Keluarga di rumah cukup membaca `get_goal` / `get_progress` (read-only,
//! tanpa kunci, tanpa bisa menarik).
//!
//! Semua jumlah dalam stroops (1 XLM = 10_000_000 stroops), mengikuti satuan
//! token Stellar. Contract ini untuk TESTNET; token yang dipakai adalah
//! Stellar Asset Contract untuk XLM native testnet.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    String, Vec,
};

/// Batas panjang nama celengan (byte).
const MAX_NAME_LEN: u32 = 64;
/// Perpanjangan TTL storage persisten: ambang ~30 hari, target ~60 hari
/// (dalam ledger, ~5 detik per ledger).
const TTL_THRESHOLD: u32 = 518_400;
const TTL_EXTEND_TO: u32 = 1_036_800;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    GoalNotFound = 1,
    InvalidTarget = 2,
    InvalidAmount = 3,
    InvalidName = 4,
    UnlockInPast = 5,
    StillLocked = 6,
    AlreadyWithdrawn = 7,
    NothingToWithdraw = 8,
    Overflow = 9,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Goal {
    pub id: u64,
    pub owner: Address,
    pub name: String,
    /// Target dalam stroops.
    pub target: i128,
    /// Total terkumpul dalam stroops (tetap tercatat setelah ditarik,
    /// sebagai riwayat; `withdrawn` menandai sudah dicairkan).
    pub saved: i128,
    /// Unix timestamp (detik) kapan celengan boleh dibuka.
    pub unlock_time: u64,
    pub created_at: u64,
    pub withdrawn: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Progress {
    pub id: u64,
    pub saved: i128,
    pub target: i128,
    /// Sisa menuju target; 0 kalau sudah tercapai/terlampaui.
    pub remaining: i128,
    /// Persen tercapai dalam basis poin (10_000 = 100%), dibatasi 10_000.
    pub percent_bps: u32,
    pub unlock_time: u64,
    pub withdrawn: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GoalCreated {
    #[topic]
    pub owner: Address,
    #[topic]
    pub goal_id: u64,
    pub target: i128,
    pub unlock_time: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Deposited {
    #[topic]
    pub from: Address,
    #[topic]
    pub goal_id: u64,
    pub amount: i128,
    pub saved: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Withdrawn {
    #[topic]
    pub owner: Address,
    #[topic]
    pub goal_id: u64,
    pub amount: i128,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    /// Address token (SAC XLM native) yang diterima celengan.
    Token,
    /// ID celengan berikutnya.
    NextId,
    Goal(u64),
    /// Daftar ID celengan milik satu pemilik.
    OwnerGoals(Address),
}

#[contract]
pub struct TabunganPulang;

#[contractimpl]
impl TabunganPulang {
    /// `token` = address Stellar Asset Contract untuk aset yang ditabung
    /// (di testnet: XLM native). Dipasang sekali saat deploy.
    pub fn __constructor(env: Env, token: Address) {
        env.storage().instance().set(&DataKey::Token, &token);
        env.storage().instance().set(&DataKey::NextId, &0u64);
    }

    /// Buat celengan baru. Mengembalikan ID celengan.
    pub fn create_goal(
        env: Env,
        owner: Address,
        name: String,
        target: i128,
        unlock_time: u64,
    ) -> Result<u64, Error> {
        owner.require_auth();
        if target <= 0 {
            return Err(Error::InvalidTarget);
        }
        if name.is_empty() || name.len() > MAX_NAME_LEN {
            return Err(Error::InvalidName);
        }
        let now = env.ledger().timestamp();
        if unlock_time < now {
            return Err(Error::UnlockInPast);
        }

        let id: u64 = env.storage().instance().get(&DataKey::NextId).unwrap_or(0);
        let goal = Goal {
            id,
            owner: owner.clone(),
            name,
            target,
            saved: 0,
            unlock_time,
            created_at: now,
            withdrawn: false,
        };
        Self::save_goal(&env, &goal);
        env.storage().instance().set(&DataKey::NextId, &(id + 1));

        let mut ids: Vec<u64> = env
            .storage()
            .persistent()
            .get(&DataKey::OwnerGoals(owner.clone()))
            .unwrap_or(Vec::new(&env));
        ids.push_back(id);
        env.storage()
            .persistent()
            .set(&DataKey::OwnerGoals(owner.clone()), &ids);
        env.storage().persistent().extend_ttl(
            &DataKey::OwnerGoals(owner.clone()),
            TTL_THRESHOLD,
            TTL_EXTEND_TO,
        );

        GoalCreated {
            owner,
            goal_id: id,
            target,
            unlock_time,
        }
        .publish(&env);
        Ok(id)
    }

    /// Setor ke celengan. Siapa pun boleh menyetor (pemilik maupun keluarga),
    /// selama celengan belum dicairkan. Mengembalikan total terkumpul baru.
    pub fn deposit(env: Env, from: Address, goal_id: u64, amount: i128) -> Result<i128, Error> {
        from.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        let mut goal = Self::load_goal(&env, goal_id)?;
        if goal.withdrawn {
            return Err(Error::AlreadyWithdrawn);
        }
        let new_saved = goal.saved.checked_add(amount).ok_or(Error::Overflow)?;

        let token_addr: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::Client::new(&env, &token_addr).transfer(
            &from,
            &env.current_contract_address(),
            &amount,
        );

        goal.saved = new_saved;
        Self::save_goal(&env, &goal);
        Deposited {
            from,
            goal_id,
            amount,
            saved: new_saved,
        }
        .publish(&env);
        Ok(new_saved)
    }

    /// Cairkan celengan ke pemilik. Hanya pemilik, hanya setelah
    /// `unlock_time` lewat, hanya sekali. Mengembalikan jumlah dicairkan.
    pub fn withdraw(env: Env, goal_id: u64) -> Result<i128, Error> {
        let mut goal = Self::load_goal(&env, goal_id)?;
        goal.owner.require_auth();
        if goal.withdrawn {
            return Err(Error::AlreadyWithdrawn);
        }
        if env.ledger().timestamp() < goal.unlock_time {
            return Err(Error::StillLocked);
        }
        if goal.saved <= 0 {
            return Err(Error::NothingToWithdraw);
        }
        let amount = goal.saved;
        // Tandai dulu sebelum transfer (checks-effects-interactions).
        goal.withdrawn = true;
        Self::save_goal(&env, &goal);

        let token_addr: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::Client::new(&env, &token_addr).transfer(
            &env.current_contract_address(),
            &goal.owner,
            &amount,
        );
        Withdrawn {
            owner: goal.owner.clone(),
            goal_id,
            amount,
        }
        .publish(&env);
        Ok(amount)
    }

    /// Baca satu celengan (tampilan keluarga, read-only).
    pub fn get_goal(env: Env, goal_id: u64) -> Result<Goal, Error> {
        Self::load_goal(&env, goal_id)
    }

    /// Progres celengan: terkumpul, sisa, persen (basis poin).
    pub fn get_progress(env: Env, goal_id: u64) -> Result<Progress, Error> {
        let goal = Self::load_goal(&env, goal_id)?;
        let remaining = if goal.saved >= goal.target {
            0
        } else {
            goal.target - goal.saved
        };
        // saved * 10_000 bisa overflow i128 untuk nilai ekstrem; pakai
        // pembagian bertahap yang aman: (saved/target)*10_000 tidak cukup
        // presisi, jadi hitung dengan u128 setelah dibatasi ke target.
        let capped = core::cmp::min(goal.saved, goal.target) as u128;
        let percent_bps = ((capped * 10_000) / (goal.target as u128)) as u32;
        Ok(Progress {
            id: goal.id,
            saved: goal.saved,
            target: goal.target,
            remaining,
            percent_bps,
            unlock_time: goal.unlock_time,
            withdrawn: goal.withdrawn,
        })
    }

    /// Semua ID celengan milik satu pemilik.
    pub fn list_goals(env: Env, owner: Address) -> Vec<u64> {
        env.storage()
            .persistent()
            .get(&DataKey::OwnerGoals(owner))
            .unwrap_or(Vec::new(&env))
    }

    /// Jumlah celengan yang pernah dibuat di contract ini.
    pub fn goal_count(env: Env) -> u64 {
        env.storage().instance().get(&DataKey::NextId).unwrap_or(0)
    }

    /// Address token yang ditabung contract ini.
    pub fn token(env: Env) -> Address {
        env.storage().instance().get(&DataKey::Token).unwrap()
    }

    fn load_goal(env: &Env, goal_id: u64) -> Result<Goal, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Goal(goal_id))
            .ok_or(Error::GoalNotFound)
    }

    fn save_goal(env: &Env, goal: &Goal) {
        env.storage()
            .persistent()
            .set(&DataKey::Goal(goal.id), goal);
        env.storage().persistent().extend_ttl(
            &DataKey::Goal(goal.id),
            TTL_THRESHOLD,
            TTL_EXTEND_TO,
        );
    }
}

#[cfg(test)]
mod test;
