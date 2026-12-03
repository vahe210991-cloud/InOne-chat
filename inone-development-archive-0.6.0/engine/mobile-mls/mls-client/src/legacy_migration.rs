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
use std::path::PathBuf;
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
fn canonical_database_path(connection: &Connection) -> Result<PathBuf, String> {
    let path: String = connection
        .query_row("PRAGMA database_list", [], |row| row.get(2))
        .map_err(|error| format!("inspect SQLCipher database path: {error}"))?;
    if path.is_empty() {
        return Err("legacy MLS migration requires file-backed SQLCipher databases".to_string());
    }
    std::path::Path::new(&path)
        .canonicalize()
        .map_err(|error| format!("resolve SQLCipher database path: {error}"))
}

fn verify_sqlcipher(connection: &Connection, label: &str) -> Result<(), String> {
    let version: String = connection
        .query_row("PRAGMA cipher_version", [], |row| row.get(0))
        .map_err(|error| format!("{label} SQLCipher is unavailable: {error}"))?;
    if version.trim().is_empty() {
        return Err(format!("{label} SQLCipher is unavailable"));
    }
    Ok(())
}

pub(crate) fn migrate_legacy_group(
    source_connection: &Connection,
    destination_connection: &Connection,
    room_id: &[u8],
) -> Result<GroupMigrationReceipt, String> {
    if room_id.is_empty() {
        return Err("legacy MLS migration requires a non-empty room ID".to_string());
    }
    verify_sqlcipher(source_connection, "source")?;
    verify_sqlcipher(destination_connection, "destination")?;
    if canonical_database_path(source_connection)?
        == canonical_database_path(destination_connection)?
    {
        return Err(
            "legacy MLS migration source and destination must be different databases".to_string(),
        );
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
    let current_group_id = GroupId::from_slice(room_id);
    let destination_storage =
        SqliteStorageProvider::<JsonCodec, &Connection>::new(destination_connection);
    // A crash may occur after the provider import but before the application
    // tables or migration journal checkpoint are committed. Resume only when the
    // existing destination is an exact match for the still-authoritative source.
    // Never overwrite a destination that may have processed newer MLS traffic.
    if let Some(existing_group) = MlsGroup::load(&destination_storage, &current_group_id)
        .map_err(|error| format!("inspect migration destination group: {error}"))?
    {
        let existing_group_id = existing_group.group_id().as_slice().to_vec();
        let existing_epoch = existing_group.epoch().as_u64();
        let mut existing_members: Vec<Vec<u8>> = existing_group
            .members()
            .map(|member| member.signature_key.clone())
            .collect();
        existing_members.sort();
        if existing_group_id != room_id
            || existing_epoch != expected_epoch
            || existing_members != expected_members
        {
            return Err(
                "migration destination group conflicts with the authoritative legacy source"
                    .to_string(),
            );
        }
        return Ok(GroupMigrationReceipt {
            group_id: existing_group_id,
            epoch: existing_epoch,
            member_signature_keys: existing_members,
        });
    }

    current_bundle
        .store(&destination_storage)
        .map_err(|error| format!("store migrated OpenMLS group: {error}"))?;
    drop(current_bundle);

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
    use std::{fs, path::PathBuf};

    fn open_sqlcipher(path: &std::path::Path, key: &[u8; 32]) -> Connection {
        let connection = Connection::open(path).expect("open SQLCipher database");
        let key_hex = key
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        connection
            .pragma_update(None, "key", format!("x'{key_hex}'"))
            .expect("apply SQLCipher key");
        let cipher_version: String = connection
            .query_row("PRAGMA cipher_version", [], |row| row.get(0))
            .expect("verify SQLCipher is active");
        assert!(!cipher_version.is_empty());
        connection
    }

    #[test]
    fn migrates_openmls_0_8_1_sqlcipher_fixture_to_fresh_0_9_2_store() {
        let source_path = PathBuf::from(
            std::env::var_os("INONE_OPENMLS_LEGACY_FIXTURE")
                .expect("CI must provide an isolated OpenMLS 0.8.1 fixture"),
        );
        assert!(source_path.is_file(), "legacy fixture must exist");
        let destination_path = std::env::temp_dir().join(format!(
            "inone-openmls-migration-{}-{}.sqlcipher",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("system clock")
                .as_nanos()
        ));
        let source_key = [0x31; 32];
        let destination_key = [0x72; 32];
        let room_id = b"legacy-openmls-0.8.1-room";

        let source = open_sqlcipher(&source_path, &source_key);
        let mut destination = open_sqlcipher(&destination_path, &destination_key);
        let mut destination_storage =
            SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut destination);
        destination_storage
            .run_migrations()
            .expect("initialize current provider schema");
        drop(destination_storage);

        assert!(migrate_legacy_group(&source, &source, room_id).is_err());
        let receipt = migrate_legacy_group(&source, &destination, room_id)
            .expect("migrate and verify legacy MLS group");
        let resumed = migrate_legacy_group(&source, &destination, room_id)
            .expect("an exact pre-existing destination must resume idempotently");
        assert_eq!(resumed, receipt);
        assert_eq!(receipt.group_id, room_id);
        assert_eq!(receipt.epoch, 0);
        assert_eq!(receipt.member_signature_keys.len(), 1);

        let source_group = LegacyMlsGroup::load(
            &LegacySqliteStorageProvider::<LegacyJsonCodec, &Connection>::new(&source),
            &LegacyGroupId::from_slice(room_id),
        )
        .expect("reload retained legacy source group")
        .expect("legacy source group remains present");
        assert_eq!(source_group.epoch().as_u64(), receipt.epoch);
        let mut source_members: Vec<Vec<u8>> = source_group
            .members()
            .map(|member| member.signature_key.clone())
            .collect();
        source_members.sort();
        assert_eq!(source_members, receipt.member_signature_keys);

        drop(destination);
        drop(source);
        let _ = fs::remove_file(destination_path);
    }
}
