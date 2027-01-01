use openmls::prelude::tls_codec::{Deserialize as TlsDeserialize, Serialize as TlsSerialize};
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

fn generate_two_party_fixture(
    alice_path: &Path,
    bob_path: &Path,
    room_id: &str,
    alice_identity: &str,
    bob_identity: &str,
    alice_signer_path: &Path,
    bob_signer_path: &Path,
) {
    for path in [alice_path, bob_path] {
        if path.exists() {
            std::fs::remove_file(path).expect("remove previous two-party fixture");
        }
    }

    let mut alice_connection = Connection::open(alice_path).expect("create Alice legacy database");
    let mut bob_connection = Connection::open(bob_path).expect("create Bob legacy database");
    let key = [0x31u8; 32];
    let key_hex = key
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    for connection in [&alice_connection, &bob_connection] {
        connection
            .pragma_update(None, "key", format!("x'{key_hex}'"))
            .expect("set two-party fixture SQLCipher key");
        let cipher_version: String = connection
            .query_row("PRAGMA cipher_version", [], |row| row.get(0))
            .expect("verify two-party fixture SQLCipher");
        assert!(
            !cipher_version.is_empty(),
            "two-party fixtures must use SQLCipher"
        );
    }

    let mut alice_storage =
        SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut alice_connection);
    alice_storage
        .run_migrations()
        .expect("initialize Alice legacy storage");
    let alice_provider = Provider {
        crypto: RustCrypto::default(),
        storage: alice_storage,
    };
    let mut bob_storage =
        SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut bob_connection);
    bob_storage
        .run_migrations()
        .expect("initialize Bob legacy storage");
    let bob_provider = Provider {
        crypto: RustCrypto::default(),
        storage: bob_storage,
    };

    let ciphersuite = Ciphersuite::MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519;
    let alice_signer: SignatureKeyPair = serde_json::from_slice(
        &std::fs::read(alice_signer_path).expect("read Alice protected signing identity"),
    )
    .expect("decode Alice OpenMLS 0.8.1 signing identity");
    let bob_signer: SignatureKeyPair = serde_json::from_slice(
        &std::fs::read(bob_signer_path).expect("read Bob protected signing identity"),
    )
    .expect("decode Bob OpenMLS 0.8.1 signing identity");
    assert_eq!(
        alice_signer.signature_scheme(),
        ciphersuite.signature_algorithm()
    );
    assert_eq!(
        bob_signer.signature_scheme(),
        ciphersuite.signature_algorithm()
    );
    alice_signer
        .store(alice_provider.storage())
        .expect("store Alice legacy signer");
    bob_signer
        .store(bob_provider.storage())
        .expect("store Bob legacy signer");

    let alice_credential = CredentialWithKey {
        credential: BasicCredential::new(alice_identity.as_bytes().to_vec()).into(),
        signature_key: alice_signer.to_public_vec().into(),
    };
    let bob_credential = CredentialWithKey {
        credential: BasicCredential::new(bob_identity.as_bytes().to_vec()).into(),
        signature_key: bob_signer.to_public_vec().into(),
    };
    let create_config = MlsGroupCreateConfig::builder()
        .ciphersuite(ciphersuite)
        .use_ratchet_tree_extension(true)
        .max_past_epochs(16)
        .build();
    let mut alice_group = MlsGroup::new_with_group_id(
        &alice_provider,
        &alice_signer,
        &create_config,
        openmls::prelude::GroupId::from_slice(room_id.as_bytes()),
        alice_credential,
    )
    .expect("create genuine OpenMLS 0.8.1 Alice group");

    let bob_key_package = KeyPackage::builder()
        .build(ciphersuite, &bob_provider, &bob_signer, bob_credential)
        .expect("create genuine OpenMLS 0.8.1 Bob KeyPackage");
    let (_commit, welcome, _group_info) = alice_group
        .add_members(
            &alice_provider,
            &alice_signer,
            std::slice::from_ref(bob_key_package.key_package()),
        )
        .expect("create genuine OpenMLS 0.8.1 Add commit and Welcome");
    alice_group
        .merge_pending_commit(&alice_provider)
        .expect("merge Alice's legacy Add commit");
    assert_eq!(alice_group.epoch().as_u64(), 1);
    assert_eq!(alice_group.members().count(), 2);

    let welcome_wire = welcome
        .tls_serialize_detached()
        .expect("serialize legacy Bob Welcome");
    let welcome = match openmls::prelude::MlsMessageIn::tls_deserialize_exact(&welcome_wire)
        .expect("deserialize legacy Bob Welcome")
        .extract()
    {
        openmls::prelude::MlsMessageBodyIn::Welcome(welcome) => welcome,
        _ => panic!("legacy Add commit must produce a Welcome"),
    };
    let join_config = openmls::prelude::MlsGroupJoinConfig::builder()
        .use_ratchet_tree_extension(true)
        .max_past_epochs(16)
        .build();
    let staged = openmls::prelude::StagedWelcome::new_from_welcome(
        &bob_provider,
        &join_config,
        welcome,
        None,
    )
    .expect("stage Bob's genuine legacy Welcome");
    let mut bob_group = staged
        .into_group(&bob_provider)
        .expect("Bob joins the genuine legacy group");
    assert_eq!(bob_group.group_id().as_slice(), room_id.as_bytes());
    assert_eq!(bob_group.epoch().as_u64(), 1);
    assert_eq!(bob_group.members().count(), 2);

    // Keep a genuine pending self-update on each independent device. OpenMLS
    // persists the generated own LeafNode only when such update material exists;
    // an idle group legitimately has no openmls_own_leaf_nodes row.
    alice_group
        .propose_self_update(&alice_provider, &alice_signer, LeafNodeParameters::default())
        .expect("persist Alice's pending self-update leaf node");
    bob_group
        .propose_self_update(&bob_provider, &bob_signer, LeafNodeParameters::default())
        .expect("persist Bob's pending self-update leaf node");

    drop(bob_group);
    drop(alice_group);
    drop(alice_provider);
    drop(bob_provider);

    for (label, connection) in [("Alice", &alice_connection), ("Bob", &bob_connection)] {
        let group_rows: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM openmls_group_data WHERE group_id = ?1",
                [
                    serde_json::to_vec(&openmls::prelude::GroupId::from_slice(room_id.as_bytes()))
                        .expect("encode two-party legacy GroupId"),
                ],
                |row| row.get(0),
            )
            .expect("count persisted legacy group rows");
        assert!(group_rows > 0, "{label} legacy group must be persisted");
        let group_id =
            serde_json::to_vec(&openmls::prelude::GroupId::from_slice(room_id.as_bytes()))
                .expect("encode two-party legacy GroupId");
        let own_leaf_rows: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM openmls_own_leaf_nodes WHERE group_id = ?1",
                [&group_id],
                |row| row.get(0),
            )
            .expect("count persisted device-owned pending update leaf nodes");
        assert!(
            own_leaf_rows > 0,
            "{label} pending self-update leaf must be persisted"
        );
        let epoch_key_rows: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM openmls_epoch_keys_pairs WHERE group_id = ?1",
                [&group_id],
                |row| row.get(0),
            )
            .expect("count persisted group epoch key pairs");
        assert!(
            epoch_key_rows > 0,
            "{label} group epoch key pairs must be persisted"
        );
        let cipher_version: String = connection
            .query_row("PRAGMA cipher_version", [], |row| row.get(0))
            .expect("verify persisted legacy SQLCipher");
        assert!(
            !cipher_version.is_empty(),
            "{label} database must remain encrypted"
        );
    }
    println!("Generated genuine two-party OpenMLS 0.8.1 fixtures for {room_id}");
}

fn generate_three_party_fixtures(
    paths: [&Path; 3],
    room_ids: &[String],
    identities: [&str; 3],
    signer_paths: [&Path; 3],
) {
    assert!(!room_ids.is_empty(), "at least one legacy room is required");
    for path in paths {
        if path.exists() {
            std::fs::remove_file(path).expect("remove previous three-party fixture");
        }
    }

    let key = [0x31u8; 32];
    let key_hex = key.iter().map(|byte| format!("{byte:02x}")).collect::<String>();
    let mut connections = [
        Connection::open(paths[0]).expect("create device A legacy database"),
        Connection::open(paths[1]).expect("create device B legacy database"),
        Connection::open(paths[2]).expect("create peer legacy database"),
    ];
    for connection in &connections {
        connection
            .pragma_update(None, "key", format!("x'{key_hex}'"))
            .expect("set three-party fixture SQLCipher key");
        let version: String = connection
            .query_row("PRAGMA cipher_version", [], |row| row.get(0))
            .expect("verify three-party fixture SQLCipher");
        assert!(!version.is_empty(), "three-party fixtures require SQLCipher");
    }

    let [connection_a, connection_b, connection_peer] = &mut connections;
    let mut storage_a = SqliteStorageProvider::<JsonCodec, &mut Connection>::new(connection_a);
    let mut storage_b = SqliteStorageProvider::<JsonCodec, &mut Connection>::new(connection_b);
    let mut storage_peer =
        SqliteStorageProvider::<JsonCodec, &mut Connection>::new(connection_peer);
    storage_a.run_migrations().expect("initialize device A legacy storage");
    storage_b.run_migrations().expect("initialize device B legacy storage");
    storage_peer.run_migrations().expect("initialize peer legacy storage");
    let provider_a = Provider { crypto: RustCrypto::default(), storage: storage_a };
    let provider_b = Provider { crypto: RustCrypto::default(), storage: storage_b };
    let provider_peer = Provider { crypto: RustCrypto::default(), storage: storage_peer };

    let signers = [
        serde_json::from_slice::<SignatureKeyPair>(
            &std::fs::read(signer_paths[0]).expect("read device A protected signer"),
        ).expect("decode device A OpenMLS 0.8.1 signer"),
        serde_json::from_slice::<SignatureKeyPair>(
            &std::fs::read(signer_paths[1]).expect("read device B protected signer"),
        ).expect("decode device B OpenMLS 0.8.1 signer"),
        serde_json::from_slice::<SignatureKeyPair>(
            &std::fs::read(signer_paths[2]).expect("read peer protected signer"),
        ).expect("decode peer OpenMLS 0.8.1 signer"),
    ];
    let ciphersuite = Ciphersuite::MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519;
    for signer in &signers {
        assert_eq!(signer.signature_scheme(), ciphersuite.signature_algorithm());
    }
    signers[0].store(provider_a.storage()).expect("store device A signer");
    signers[1].store(provider_b.storage()).expect("store device B signer");
    signers[2].store(provider_peer.storage()).expect("store peer signer");

    let join_config = openmls::prelude::MlsGroupJoinConfig::builder()
        .use_ratchet_tree_extension(true)
        .max_past_epochs(16)
        .build();
    for room_id in room_ids {
        let credentials = [
            CredentialWithKey {
                credential: BasicCredential::new(identities[0].as_bytes().to_vec()).into(),
                signature_key: signers[0].to_public_vec().into(),
            },
            CredentialWithKey {
                credential: BasicCredential::new(identities[1].as_bytes().to_vec()).into(),
                signature_key: signers[1].to_public_vec().into(),
            },
            CredentialWithKey {
                credential: BasicCredential::new(identities[2].as_bytes().to_vec()).into(),
                signature_key: signers[2].to_public_vec().into(),
            },
        ];
        let key_package_b = KeyPackage::builder()
            .build(ciphersuite, &provider_b, &signers[1], credentials[1].clone())
            .expect("build device B legacy KeyPackage");
        let key_package_peer = KeyPackage::builder()
            .build(ciphersuite, &provider_peer, &signers[2], credentials[2].clone())
            .expect("build peer legacy KeyPackage");
        let config = MlsGroupCreateConfig::builder()
            .ciphersuite(ciphersuite)
            .use_ratchet_tree_extension(true)
            .max_past_epochs(16)
            .build();
        let mut group_a = MlsGroup::new_with_group_id(
            &provider_a,
            &signers[0],
            &config,
            openmls::prelude::GroupId::from_slice(room_id.as_bytes()),
            credentials[0].clone(),
        ).expect("create genuine three-party OpenMLS 0.8.1 group");
        let packages = [key_package_b.key_package().clone(), key_package_peer.key_package().clone()];
        let (_, welcome, _) = group_a
            .add_members(&provider_a, &signers[0], &packages)
            .expect("add both independent devices to legacy MLS group");
        group_a.merge_pending_commit(&provider_a).expect("merge legacy three-party Add commit");
        assert_eq!(group_a.epoch().as_u64(), 1);
        assert_eq!(group_a.members().count(), 3);

        let welcome_wire = welcome.tls_serialize_detached().expect("serialize three-party Welcome");
        for (label, provider) in [("device B", &provider_b), ("peer", &provider_peer)] {
            let welcome = match openmls::prelude::MlsMessageIn::tls_deserialize_exact(&welcome_wire)
                .expect("deserialize three-party Welcome")
                .extract() {
                openmls::prelude::MlsMessageBodyIn::Welcome(welcome) => welcome,
                _ => panic!("three-party Add commit must produce a Welcome"),
            };
            let staged = openmls::prelude::StagedWelcome::new_from_welcome(
                provider, &join_config, welcome, None,
            ).unwrap_or_else(|error| panic!("stage {label} legacy Welcome: {error}"));
            let joined = staged.into_group(provider)
                .unwrap_or_else(|error| panic!("{label} joins genuine legacy MLS group: {error}"));
            assert_eq!(joined.group_id().as_slice(), room_id.as_bytes());
            assert_eq!(joined.epoch().as_u64(), 1);
            assert_eq!(joined.members().count(), 3);
        }
        drop(group_a);
    }

    drop(provider_a);
    drop(provider_b);
    drop(provider_peer);
    let expected_group_ids = room_ids
        .iter()
        .map(|room_id| {
            serde_json::to_vec(&openmls::prelude::GroupId::from_slice(room_id.as_bytes()))
                .expect("encode expected legacy GroupId")
        })
        .collect::<std::collections::HashSet<_>>();
    for (label, connection) in [
        ("device A", &*connection_a),
        ("device B", &*connection_b),
        ("peer", &*connection_peer),
    ] {
        // Every persisted group-scoped provider row must resolve to one of
        // this fixture's canonical GroupIds. Proposals are intentionally
        // allowed to be absent: a valid MLS group with no pending proposals
        // has no openmls_proposals rows. Other provider tables are expected
        // to carry state for every generated room in this fixture.
        for table in [
            "openmls_group_data",
            "openmls_proposals",
            "openmls_own_leaf_nodes",
            "openmls_epoch_keys_pairs",
        ] {
            let sql = format!("SELECT DISTINCT group_id FROM {table}");
            let actual_group_ids = connection
                .prepare(&sql)
                .expect("prepare distinct fixture GroupId query")
                .query_map([], |row| row.get::<_, Vec<u8>>(0))
                .expect("query distinct fixture GroupIds")
                .collect::<Result<std::collections::HashSet<_>, _>>()
                .expect("read distinct fixture GroupIds");
            assert!(
                actual_group_ids.is_subset(&expected_group_ids),
                "{label} {table} contains an unknown or non-canonical OpenMLS GroupId"
            );
            if table != "openmls_proposals" {
                assert_eq!(
                    actual_group_ids,
                    expected_group_ids,
                    "{label} {table} must contain the canonical OpenMLS GroupIds for every requested room"
                );
            }
        }
        let count: i64 = connection
            .query_row(
                "SELECT COUNT(DISTINCT group_id) FROM openmls_group_data",
                [],
                |row| row.get(0),
            )
            .expect("count persisted three-party MLS groups");
        assert_eq!(
            count as usize,
            room_ids.len(),
            "{label} must persist every legacy MLS group"
        );
    }
    println!("Generated {} shared three-party OpenMLS 0.8.1 SQLCipher room fixtures", room_ids.len());
}

fn main() {
    let mut args = env::args_os().skip(1);
    let first = args.next().expect("output SQLCipher path or fixture mode");
    if first == "--three-party" {
        let paths = [
            std::path::PathBuf::from(args.next().expect("device A SQLCipher path")),
            std::path::PathBuf::from(args.next().expect("device B SQLCipher path")),
            std::path::PathBuf::from(args.next().expect("peer SQLCipher path")),
        ];
        let rooms = args.next().expect("comma-separated room IDs")
            .into_string().expect("UTF-8 room IDs")
            .split(',')
            .map(str::to_string)
            .collect::<Vec<_>>();
        let identities = [
            args.next().expect("device A identity").into_string().expect("UTF-8 device A identity"),
            args.next().expect("device B identity").into_string().expect("UTF-8 device B identity"),
            args.next().expect("peer identity").into_string().expect("UTF-8 peer identity"),
        ];
        let signers = [
            std::path::PathBuf::from(args.next().expect("device A signer path")),
            std::path::PathBuf::from(args.next().expect("device B signer path")),
            std::path::PathBuf::from(args.next().expect("peer signer path")),
        ];
        assert!(args.next().is_none(), "unexpected three-party fixture arguments");
        generate_three_party_fixtures(
            [&paths[0], &paths[1], &paths[2]],
            &rooms,
            [&identities[0], &identities[1], &identities[2]],
            [&signers[0], &signers[1], &signers[2]],
        );
        return;
    }
    if first == "--two-party" {
        let alice_path = std::path::PathBuf::from(args.next().expect("Alice SQLCipher path"));
        let bob_path = std::path::PathBuf::from(args.next().expect("Bob SQLCipher path"));
        let room_id = args
            .next()
            .expect("UTF-8 room ID")
            .into_string()
            .expect("UTF-8 room ID");
        let alice_identity = args
            .next()
            .expect("Alice identity")
            .into_string()
            .expect("UTF-8 Alice identity");
        let bob_identity = args
            .next()
            .expect("Bob identity")
            .into_string()
            .expect("UTF-8 Bob identity");
        let alice_signer_path = std::path::PathBuf::from(args.next().expect("Alice signer path"));
        let bob_signer_path = std::path::PathBuf::from(args.next().expect("Bob signer path"));
        assert!(
            args.next().is_none(),
            "unexpected two-party fixture arguments"
        );
        generate_two_party_fixture(
            &alice_path,
            &bob_path,
            &room_id,
            &alice_identity,
            &bob_identity,
            &alice_signer_path,
            &bob_signer_path,
        );
        return;
    }
    let output = first;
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
            let serialized =
                std::fs::read(path).expect("read existing Alice device signing identity");
            serde_json::from_slice(&serialized)
                .expect("decode existing Alice device signing identity as OpenMLS 0.8.1")
        }
        None => {
            SignatureKeyPair::new(ciphersuite.signature_algorithm()).expect("create legacy signer")
        }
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
            [
                serde_json::to_vec(&openmls::prelude::GroupId::from_slice(room_id.as_bytes()))
                    .expect("encode legacy group ID"),
            ],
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
