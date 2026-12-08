use openmls::prelude::{
    BasicCredential, Ciphersuite, CredentialWithKey, KeyPackage, LeafNodeParameters, MlsGroup,
    MlsGroupCreateConfig, OpenMlsProvider,
};
use openmls_basic_credential::SignatureKeyPair;
use openmls_rust_crypto::RustCrypto;
use openmls_sqlite_storage_0_8_1::{Codec, SqliteStorageProvider};
use rusqlite::Connection;
use serde::Serialize;
use std::{env, path::Path};

#[derive(Default)]
struct JsonCodec;

impl Codec for JsonCodec {
    type Error = serde_json::Error;

    fn to_vec<T: Serialize>(value: &T) -> Result<Vec<u8>, Self::Error> {
        serde_json::to_vec(value)
    }

    fn from_slice<T: serde::de::DeserializeOwned>(slice: &[u8]) -> Result<T, Self::Error> {
        serde_json::from_slice(slice)
    }
}

struct Provider<'a> {
    crypto: RustCrypto,
    storage: SqliteStorageProvider<JsonCodec, &'a mut Connection>,
}

impl<'a> OpenMlsProvider for Provider<'a> {
    type CryptoProvider = RustCrypto;
    type RandProvider = RustCrypto;
    type StorageProvider = SqliteStorageProvider<JsonCodec, &'a mut Connection>;

    fn storage(&self) -> &Self::StorageProvider {
        &self.storage
    }

    fn crypto(&self) -> &Self::CryptoProvider {
        &self.crypto
    }

    fn rand(&self) -> &Self::RandProvider {
        &self.crypto
    }
}

fn main() {
    let mut args = env::args_os().skip(1);
    let output = args.next().expect("output SQLCipher path");
    let room_id = args
        .next()
        .map(|value| value.into_string().expect("UTF-8 room ID"))
        .unwrap_or_else(|| "legacy-openmls-0.8.1-room".to_string());
    let alice_identity = args
        .next()
        .map(|value| value.into_string().expect("UTF-8 Alice identity"))
        .unwrap_or_else(|| "legacy-migration-test-member".to_string());
    let bob_identity = args
        .next()
        .map(|value| value.into_string().expect("UTF-8 Bob identity"))
        .unwrap_or_else(|| "legacy-migration-key-package-member".to_string());
    let signer_path = args.next().map(std::path::PathBuf::from);
    let path = Path::new(&output);
    if path.exists() {
        std::fs::remove_file(path).expect("remove previous fixture");
    }

    let mut connection = Connection::open(path).expect("create fixture database");
    let key = [0x31u8; 32];
    let key_hex = key
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    connection
        .pragma_update(None, "key", format!("x'{key_hex}'"))
        .expect("set fixture SQLCipher key");
    let cipher_version: String = connection
        .query_row("PRAGMA cipher_version", [], |row| row.get(0))
        .expect("verify SQLCipher");
    assert!(!cipher_version.is_empty(), "SQLCipher must be active");

    let storage = SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut connection);
    let mut storage = storage;
    storage
        .run_migrations()
        .expect("initialize legacy OpenMLS storage");
    let provider = Provider {
        crypto: RustCrypto::default(),
        storage,
    };

    let ciphersuite = Ciphersuite::MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519;
    let signer = match signer_path {
        Some(path) => {
            let serialized = std::fs::read(path).expect("read existing Alice device signing identity");
            serde_json::from_slice(&serialized)
                .expect("decode existing Alice device signing identity as OpenMLS 0.8.1")
        }
        None => SignatureKeyPair::new(ciphersuite.signature_algorithm())
            .expect("create legacy signer"),
    };
    signer
        .store(provider.storage())
        .expect("store legacy signer");

    // Generate the recipient's real KeyPackage in its own temporary provider.
    // Its private HPKE key belongs to the recipient, not this group, and must not
    // contaminate the source group's encryption-key ownership inventory.
    let mut key_package_connection =
        Connection::open_in_memory().expect("open temporary recipient key storage");
    let mut key_package_storage =
        SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut key_package_connection);
    key_package_storage
        .run_migrations()
        .expect("initialize temporary recipient key storage");
    let key_package_provider = Provider {
        crypto: RustCrypto::default(),
        storage: key_package_storage,
    };
    let key_package_signer = SignatureKeyPair::new(ciphersuite.signature_algorithm())
        .expect("create distinct legacy KeyPackage signer");
    key_package_signer
        .store(key_package_provider.storage())
        .expect("store legacy KeyPackage signer");
    let key_package_credential = BasicCredential::new(bob_identity.into_bytes());
    let key_package_credential_with_key = CredentialWithKey {
        credential: key_package_credential.into(),
        signature_key: key_package_signer.to_public_vec().into(),
    };
    let key_package_bundle = KeyPackage::builder()
        .build(
            ciphersuite,
            &key_package_provider,
            &key_package_signer,
            key_package_credential_with_key,
        )
        .expect("create legacy KeyPackage bundle");
    drop(key_package_provider);
    drop(key_package_connection);
    let credential = BasicCredential::new(alice_identity.into_bytes());
    let credential_with_key = CredentialWithKey {
        credential: credential.into(),
        signature_key: signer.to_public_vec().into(),
    };
    // Match the production OpenMLS 0.8.1 client configuration. The app
    // explicitly retains 16 past epochs for out-of-order application delivery;
    // leaving this at the library default omits the persisted max_past_epochs
    // field in this legacy storage format and makes the fixture un-loadable.
    let config = MlsGroupCreateConfig::builder()
        .ciphersuite(ciphersuite)
        .use_ratchet_tree_extension(true)
        .max_past_epochs(16)
        .build();
    let mut group = MlsGroup::new_with_group_id(
        &provider,
        &signer,
        &config,
        openmls::prelude::GroupId::from_slice(room_id.as_bytes()),
        credential_with_key,
    )
    .expect("create legacy OpenMLS group");

    // Exercise a real Add commit with an update path before the pending
    // self-update. This makes the legacy provider persist group-owned HPKE
    // encryption-key material through OpenMLS itself.
    group
        .add_members(
            &provider,
            &signer,
            std::slice::from_ref(key_package_bundle.key_package()),
        )
        .expect("add a real member and persist group encryption-key material");
    group
        .merge_pending_commit(&provider)
        .expect("merge legacy member-add commit");

    // Preserve a real pending self-update proposal. OpenMLS retains its
    // generated leaf node and HPKE private key as update-proposal material;
    // both are exported in the group migration bundle and imported by 0.9.2.
    // This exercises group-associated update key material, not an
    // application-managed KeyPackage.
    group
        .propose_self_update(&provider, &signer, LeafNodeParameters::default())
        .expect("create pending self-update proposal and persist its key material");
    assert_eq!(group.epoch().as_u64(), 1);
    drop(group);
    drop(provider);
    // OpenMLS 0.8.1 stores group/epoch-scoped encryption material in
    // openmls_epoch_keys_pairs. openmls_encryption_keys is provider-global
    // (for example, KeyPackage HPKE private keys) and has no group ownership
    // column, so it must not be treated as part of a group migration bundle.
    let group_epoch_key_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM openmls_epoch_keys_pairs", [], |row| {
            row.get(0)
        })
        .expect("count group-owned OpenMLS epoch key pairs");
    assert!(
        group_epoch_key_count > 0,
        "the legacy group must persist its own epoch-scoped key material"
    );
    let pending_update_leaf_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM openmls_own_leaf_nodes WHERE group_id = ?1",
            [serde_json::to_vec(&openmls::prelude::GroupId::from_slice(
                room_id.as_bytes(),
            ))
            .expect("encode legacy group ID")],
            |row| row.get(0),
        )
        .expect("count pending group-owned update leaf nodes");
    assert!(
        pending_update_leaf_count > 0,
        "the pending self-update proposal must persist its own leaf node"
    );
    let pending_update_key_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM openmls_encryption_keys", [], |row| {
            row.get(0)
        })
        .expect("count pending group update encryption keys");
    assert!(
        pending_update_key_count > 0,
        "the pending self-update proposal must persist its HPKE private key"
    );
    println!(
        "Generated OpenMLS 0.8.1 SQLCipher fixture for room {} at {}",
        room_id,
        path.display()
    );
}
