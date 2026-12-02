//! Typed OpenMLS 0.8.1 -> 0.9.2 group migration bridge.
//!
//! The source provider is read-only here: migrations are never run against the
//! legacy database. Secret-bearing bridge bytes are zeroized on drop.

use crate::JsonCodec;
use openmls::prelude::{GroupId, MlsGroup};
use openmls::storage::GroupMigrationBundle as CurrentGroupMigrationBundle;
use openmls_0_8_1::prelude::{GroupId as LegacyGroupId, MlsGroup as LegacyMlsGroup};
use openmls_sqlite_storage::{Connection, SqliteStorageProvider};
use openmls_sqlite_storage_0_8_1::{
    Codec as LegacyCodec, SqliteStorageProvider as LegacySqliteStorageProvider,
};
use serde::Serialize;
use zeroize::Zeroizing;

#[derive(Default)]
struct LegacyJsonCodec;

impl LegacyCodec for LegacyJsonCodec {
    type Error = serde_json::Error;

    fn to_vec<T: Serialize>(value: &T) -> Result<Vec<u8>, Self::Error> {
        serde_json::to_vec(value)
    }

    fn from_slice<T: serde::de::DeserializeOwned>(slice: &[u8]) -> Result<T, Self::Error> {
        serde_json::from_slice(slice)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct GroupMigrationReceipt {
    pub group_id: Vec<u8>,
    pub epoch: u64,
    pub member_signature_keys: Vec<Vec<u8>>,
}

/// Exports one legacy group using its original OpenMLS 0.8.1 storage traits,
/// imports it with OpenMLS 0.9.2, and verifies GroupId, epoch and membership.
///
/// The caller must hold the account/device lifecycle lock, provide independently
/// keyed SQLCipher connections, and keep the source authoritative until the
/// application-level journal commits the route switch.
pub(crate) fn migrate_legacy_group(
    source_connection: &Connection,
    destination_connection: &Connection,
    room_id: &[u8],
) -> Result<GroupMigrationReceipt, String> {
    if room_id.is_empty() {
        return Err("legacy MLS migration requires a non-empty room ID".to_string());
    }

    let source_storage =
        LegacySqliteStorageProvider::<LegacyJsonCodec, &Connection>::new(source_connection);
    let legacy_group_id = LegacyGroupId::from_slice(room_id);
    let legacy_group = LegacyMlsGroup::load(&source_storage, &legacy_group_id)
        .map_err(|error| format!("load legacy OpenMLS 0.8.1 group: {error}"))?
        .ok_or_else(|| "legacy OpenMLS group is missing".to_string())?;
    let expected_epoch = legacy_group.epoch().as_u64();
    let mut expected_members: Vec<Vec<u8>> = legacy_group
        .members()
        .map(|member| member.signature_key.clone())
        .collect();
    expected_members.sort();

    let legacy_bundle = LegacyMlsGroup::export_for_migration(&source_storage, &legacy_group_id)
        .map_err(|error| format!("export legacy OpenMLS group: {error}"))?
        .ok_or_else(|| "legacy OpenMLS migration export returned no group".to_string())?;
    let bridge = Zeroizing::new(
        serde_json::to_vec(&legacy_bundle)
            .map_err(|error| format!("serialize legacy OpenMLS migration bundle: {error}"))?,
    );
    drop(legacy_bundle);
    drop(legacy_group);

    let current_bundle: CurrentGroupMigrationBundle = serde_json::from_slice(bridge.as_slice())
        .map_err(|error| format!("deserialize current OpenMLS migration bundle: {error}"))?;
    let destination_storage =
        SqliteStorageProvider::<JsonCodec, &Connection>::new(destination_connection);
    current_bundle
        .store(&destination_storage)
        .map_err(|error| format!("store migrated OpenMLS group: {error}"))?;
    drop(current_bundle);

    let current_group_id = GroupId::from_slice(room_id);
    let migrated_group = MlsGroup::load(&destination_storage, &current_group_id)
        .map_err(|error| format!("reload migrated OpenMLS 0.9.2 group: {error}"))?
        .ok_or_else(|| "migrated OpenMLS group cannot be loaded".to_string())?;
    let actual_group_id = migrated_group.group_id().as_slice().to_vec();
    let actual_epoch = migrated_group.epoch().as_u64();
    let mut actual_members: Vec<Vec<u8>> = migrated_group
        .members()
        .map(|member| member.signature_key.clone())
        .collect();
    actual_members.sort();

    if actual_group_id != room_id {
        return Err("migrated OpenMLS GroupId does not match source".to_string());
    }
    if actual_epoch != expected_epoch {
        return Err("migrated OpenMLS epoch does not match source".to_string());
    }
    if actual_members != expected_members {
        return Err("migrated OpenMLS membership does not match source".to_string());
    }

    Ok(GroupMigrationReceipt {
        group_id: actual_group_id,
        epoch: actual_epoch,
        member_signature_keys: actual_members,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use openmls_0_8_1::prelude::{
        Ciphersuite as LegacyCiphersuite, CredentialWithKey,
        MlsGroupCreateConfig as LegacyMlsGroupCreateConfig,
        OpenMlsProvider as LegacyOpenMlsProvider,
    };
    use openmls_basic_credential_0_8_1::{BasicCredential, SignatureKeyPair};
    use openmls_rust_crypto_0_8_1::RustCrypto as LegacyRustCrypto;
    use std::path::Path;

    struct LegacyTestProvider<'a> {
        crypto: LegacyRustCrypto,
        storage: LegacySqliteStorageProvider<LegacyJsonCodec, &'a mut Connection>,
    }

    impl<'a> LegacyOpenMlsProvider for LegacyTestProvider<'a> {
        type CryptoProvider = LegacyRustCrypto;
        type RandProvider = LegacyRustCrypto;
        type StorageProvider = LegacySqliteStorageProvider<LegacyJsonCodec, &'a mut Connection>;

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

    fn open_test_sqlcipher(path: &Path, key: &[u8; 32]) -> Connection {
        let connection = Connection::open(path).expect("open test SQLCipher database");
        let key_hex = key.iter().map(|byte| format!("{byte:02x}")).collect::<String>();
        connection
            .pragma_update(None, "key", format!("x'{key_hex}'"))
            .expect("apply independent SQLCipher key");
        let cipher_version: String = connection
            .query_row("PRAGMA cipher_version", [], |row| row.get(0))
            .expect("verify SQLCipher is active");
        assert!(!cipher_version.is_empty());
        connection
    }

    #[test]
    fn migrates_real_openmls_0_8_1_sqlcipher_group_to_fresh_0_9_2_store() {
        let directory = tempfile::tempdir().expect("create migration test directory");
        let source_path = directory.path().join("legacy-0.8.1.sqlcipher");
        let destination_path = directory.path().join("organization-0.9.2.sqlcipher");
        let source_key = [0x31; 32];
        let destination_key = [0x72; 32];
        let room_id = b"legacy-openmls-0.8.1-room";

        let mut source = open_test_sqlcipher(&source_path, &source_key);
        let legacy_storage =
            LegacySqliteStorageProvider::<LegacyJsonCodec, &mut Connection>::new(&mut source);
        let mut legacy_storage = legacy_storage;
        legacy_storage.run_migrations().expect("initialize legacy provider schema");
        let legacy_provider = LegacyTestProvider {
            crypto: LegacyRustCrypto::default(),
            storage: legacy_storage,
        };

        let ciphersuite =
            LegacyCiphersuite::MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519;
        let signer = SignatureKeyPair::new(ciphersuite.signature_algorithm())
            .expect("create legacy device signer");
        signer
            .store(legacy_provider.storage())
            .expect("store legacy signature key");
        let credential = BasicCredential::new(b"legacy-migration-test-member".to_vec());
        let credential_with_key = CredentialWithKey {
            credential: credential.into(),
            signature_key: signer.to_public_vec().into(),
        };
        let config = LegacyMlsGroupCreateConfig::builder()
            .ciphersuite(ciphersuite)
            .use_ratchet_tree_extension(true)
            .build();
        let legacy_group = LegacyMlsGroup::new_with_group_id(
            &legacy_provider,
            &signer,
            &config,
            LegacyGroupId::from_slice(room_id),
            credential_with_key,
        )
        .expect("create persisted OpenMLS 0.8.1 group");
        assert_eq!(legacy_group.epoch().as_u64(), 0);
        drop(legacy_group);
        drop(legacy_provider);

        let mut destination = open_test_sqlcipher(&destination_path, &destination_key);
        let mut destination_storage =
            SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut destination);
        destination_storage
            .run_migrations()
            .expect("initialize current provider schema");
        drop(destination_storage);

        let receipt = migrate_legacy_group(&source, &destination, room_id)
            .expect("migrate and verify legacy MLS group");
        assert_eq!(receipt.group_id, room_id);
        assert_eq!(receipt.epoch, 0);
        assert_eq!(receipt.member_signature_keys.len(), 1);
    }
}
