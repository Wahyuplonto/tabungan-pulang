use super::*;
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::{token, Address, Env, String};

const XLM: i128 = 10_000_000; // stroops per XLM
const NOW: u64 = 1_800_000_000; // waktu ledger awal untuk semua tes

struct Setup {
    env: Env,
    client: TabunganPulangClient<'static>,
    token_addr: Address,
    owner: Address,
    family: Address,
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|li| li.timestamp = NOW);

    let admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin);
    let token_addr = sac.address();
    let asset = token::StellarAssetClient::new(&env, &token_addr);

    let owner = Address::generate(&env);
    let family = Address::generate(&env);
    asset.mint(&owner, &(1_000 * XLM));
    asset.mint(&family, &(1_000 * XLM));

    let contract_id = env.register(TabunganPulang, (token_addr.clone(),));
    let client = TabunganPulangClient::new(&env, &contract_id);
    Setup {
        env,
        client,
        token_addr,
        owner,
        family,
    }
}

fn balance(s: &Setup, who: &Address) -> i128 {
    token::Client::new(&s.env, &s.token_addr).balance(who)
}

fn make_goal(s: &Setup, target_xlm: i128, unlock_in_secs: u64) -> u64 {
    s.client.create_goal(
        &s.owner,
        &String::from_str(&s.env, "Modal pulang"),
        &(target_xlm * XLM),
        &(NOW + unlock_in_secs),
    )
}

#[test]
fn buat_celengan_dan_baca_balik() {
    let s = setup();
    let id = make_goal(&s, 100, 30 * 24 * 3600);
    assert_eq!(id, 0);
    let goal = s.client.get_goal(&id);
    assert_eq!(goal.owner, s.owner);
    assert_eq!(goal.name, String::from_str(&s.env, "Modal pulang"));
    assert_eq!(goal.target, 100 * XLM);
    assert_eq!(goal.saved, 0);
    assert!(!goal.withdrawn);
    assert_eq!(s.client.goal_count(), 1);
    assert_eq!(s.client.token(), s.token_addr);
}

#[test]
fn setor_dari_pemilik_dan_keluarga_progres_naik() {
    let s = setup();
    let id = make_goal(&s, 100, 3600);
    assert_eq!(s.client.deposit(&s.owner, &id, &(25 * XLM)), 25 * XLM);
    // Keluarga boleh ikut nyetor ke celengan pemilik.
    assert_eq!(s.client.deposit(&s.family, &id, &(15 * XLM)), 40 * XLM);

    let p = s.client.get_progress(&id);
    assert_eq!(p.saved, 40 * XLM);
    assert_eq!(p.remaining, 60 * XLM);
    assert_eq!(p.percent_bps, 4_000); // 40%
    assert_eq!(balance(&s, &s.owner), 975 * XLM);
    assert_eq!(balance(&s, &s.family), 985 * XLM);
}

#[test]
fn setor_melewati_target_persen_dibatasi_100() {
    let s = setup();
    let id = make_goal(&s, 10, 3600);
    s.client.deposit(&s.owner, &id, &(25 * XLM));
    let p = s.client.get_progress(&id);
    assert_eq!(p.saved, 25 * XLM);
    assert_eq!(p.remaining, 0);
    assert_eq!(p.percent_bps, 10_000);
}

#[test]
fn cairkan_setelah_buka_kunci_uang_kembali_ke_pemilik() {
    let s = setup();
    let id = make_goal(&s, 50, 3600);
    s.client.deposit(&s.owner, &id, &(50 * XLM));
    s.env.ledger().with_mut(|li| li.timestamp = NOW + 3600);
    assert_eq!(s.client.withdraw(&id), 50 * XLM);
    assert_eq!(balance(&s, &s.owner), 1_000 * XLM);
    let goal = s.client.get_goal(&id);
    assert!(goal.withdrawn);
    assert_eq!(goal.saved, 50 * XLM); // riwayat tetap tercatat
}

#[test]
fn cairkan_sebelum_buka_kunci_ditolak() {
    let s = setup();
    let id = make_goal(&s, 50, 3600);
    s.client.deposit(&s.owner, &id, &(50 * XLM));
    s.env.ledger().with_mut(|li| li.timestamp = NOW + 3599);
    assert_eq!(s.client.try_withdraw(&id), Err(Ok(Error::StillLocked)));
    assert_eq!(balance(&s, &s.owner), 950 * XLM);
}

#[test]
fn cairkan_dua_kali_ditolak_dan_setor_setelah_cair_ditolak() {
    let s = setup();
    let id = make_goal(&s, 10, 60);
    s.client.deposit(&s.owner, &id, &(10 * XLM));
    s.env.ledger().with_mut(|li| li.timestamp = NOW + 60);
    s.client.withdraw(&id);
    assert_eq!(
        s.client.try_withdraw(&id),
        Err(Ok(Error::AlreadyWithdrawn))
    );
    assert_eq!(
        s.client.try_deposit(&s.owner, &id, &XLM),
        Err(Ok(Error::AlreadyWithdrawn))
    );
}

#[test]
fn cairkan_celengan_kosong_ditolak() {
    let s = setup();
    let id = make_goal(&s, 10, 60);
    s.env.ledger().with_mut(|li| li.timestamp = NOW + 60);
    assert_eq!(
        s.client.try_withdraw(&id),
        Err(Ok(Error::NothingToWithdraw))
    );
}

#[test]
fn target_nol_atau_negatif_ditolak() {
    let s = setup();
    for target in [0, -5 * XLM] {
        assert_eq!(
            s.client.try_create_goal(
                &s.owner,
                &String::from_str(&s.env, "X"),
                &target,
                &(NOW + 60),
            ),
            Err(Ok(Error::InvalidTarget))
        );
    }
    assert_eq!(s.client.goal_count(), 0);
}

#[test]
fn nama_kosong_atau_kepanjangan_ditolak() {
    let s = setup();
    assert_eq!(
        s.client.try_create_goal(&s.owner, &String::from_str(&s.env, ""), &XLM, &(NOW + 60)),
        Err(Ok(Error::InvalidName))
    );
    let long = String::from_str(&s.env, &"a".repeat(65));
    assert_eq!(
        s.client.try_create_goal(&s.owner, &long, &XLM, &(NOW + 60)),
        Err(Ok(Error::InvalidName))
    );
    // Tepat 64 byte diterima.
    let ok = String::from_str(&s.env, &"a".repeat(64));
    assert!(s
        .client
        .try_create_goal(&s.owner, &ok, &XLM, &(NOW + 60))
        .is_ok());
}

#[test]
fn buka_kunci_di_masa_lalu_ditolak_tepat_sekarang_diterima() {
    let s = setup();
    assert_eq!(
        s.client.try_create_goal(
            &s.owner,
            &String::from_str(&s.env, "X"),
            &XLM,
            &(NOW - 1),
        ),
        Err(Ok(Error::UnlockInPast))
    );
    assert!(s
        .client
        .try_create_goal(&s.owner, &String::from_str(&s.env, "X"), &XLM, &NOW)
        .is_ok());
}

#[test]
fn setor_nol_atau_negatif_ditolak() {
    let s = setup();
    let id = make_goal(&s, 10, 3600);
    for amount in [0, -XLM] {
        assert_eq!(
            s.client.try_deposit(&s.owner, &id, &amount),
            Err(Ok(Error::InvalidAmount))
        );
    }
    assert_eq!(s.client.get_goal(&id).saved, 0);
}

#[test]
fn celengan_tidak_ada_semua_fungsi_menolak() {
    let s = setup();
    assert_eq!(s.client.try_get_goal(&99), Err(Ok(Error::GoalNotFound)));
    assert_eq!(
        s.client.try_get_progress(&99),
        Err(Ok(Error::GoalNotFound))
    );
    assert_eq!(
        s.client.try_deposit(&s.owner, &99, &XLM),
        Err(Ok(Error::GoalNotFound))
    );
    assert_eq!(s.client.try_withdraw(&99), Err(Ok(Error::GoalNotFound)));
}

#[test]
fn banyak_celengan_satu_pemilik_terdaftar_semua() {
    let s = setup();
    let a = make_goal(&s, 10, 3600);
    let b = s.client.create_goal(
        &s.owner,
        &String::from_str(&s.env, "Buat ortu"),
        &(20 * XLM),
        &(NOW + 7200),
    );
    let c = s.client.create_goal(
        &s.family,
        &String::from_str(&s.env, "Celengan keluarga"),
        &(5 * XLM),
        &(NOW + 3600),
    );
    assert_eq!((a, b, c), (0, 1, 2));
    let mine = s.client.list_goals(&s.owner);
    assert_eq!(mine.len(), 2);
    assert_eq!(mine.get(0), Some(0));
    assert_eq!(mine.get(1), Some(1));
    assert_eq!(s.client.list_goals(&s.family).len(), 1);
    // Pemilik tanpa celengan: daftar kosong, bukan error.
    let stranger = Address::generate(&s.env);
    assert_eq!(s.client.list_goals(&stranger).len(), 0);
    assert_eq!(s.client.goal_count(), 3);
}

#[test]
fn celengan_satu_tidak_mengganggu_celengan_lain() {
    let s = setup();
    let a = make_goal(&s, 10, 60);
    let b = make_goal(&s, 10, 3600);
    s.client.deposit(&s.owner, &a, &(10 * XLM));
    s.client.deposit(&s.owner, &b, &(3 * XLM));
    s.env.ledger().with_mut(|li| li.timestamp = NOW + 60);
    assert_eq!(s.client.withdraw(&a), 10 * XLM);
    // b masih terkunci dan isinya utuh.
    assert_eq!(s.client.try_withdraw(&b), Err(Ok(Error::StillLocked)));
    assert_eq!(s.client.get_progress(&b).saved, 3 * XLM);
}

#[test]
fn setor_sedikit_sedikit_sampai_penuh() {
    let s = setup();
    let id = make_goal(&s, 7, 3600);
    for i in 1..=7 {
        assert_eq!(s.client.deposit(&s.owner, &id, &XLM), i * XLM);
    }
    assert_eq!(s.client.get_progress(&id).percent_bps, 10_000);
}

#[test]
fn progres_persen_pembulatan_ke_bawah() {
    let s = setup();
    let id = make_goal(&s, 3, 3600);
    s.client.deposit(&s.owner, &id, &XLM);
    // 1/3 = 33,33% -> 3333 bps.
    assert_eq!(s.client.get_progress(&id).percent_bps, 3_333);
}

#[test]
fn tanpa_otorisasi_tidak_bisa_setor_atau_cairkan() {
    let s = setup();
    let id = make_goal(&s, 10, 60);
    s.client.deposit(&s.owner, &id, &(10 * XLM));
    s.env.ledger().with_mut(|li| li.timestamp = NOW + 60);
    // Cabut semua otorisasi mock: seolah orang asing tanpa kunci pemilik.
    s.env.set_auths(&[]);
    assert!(s.client.try_withdraw(&id).is_err());
    assert!(s.client.try_deposit(&s.owner, &id, &XLM).is_err());
    assert!(s
        .client
        .try_create_goal(&s.owner, &String::from_str(&s.env, "X"), &XLM, &(NOW + 120))
        .is_err());
    // Isi celengan tidak berubah.
    s.env.mock_all_auths();
    assert!(!s.client.get_goal(&id).withdrawn);
    assert_eq!(s.client.get_goal(&id).saved, 10 * XLM);
}
