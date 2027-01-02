//! Typed OpenMLS 0.9.2 same-version group store migration.
//!
//! The source provider is read-only here: migration never mutates the
//! source database. Group-owned SQLCipher records are copied transactionally.

use crate::JsonCodec;
use openmls::prelude::{GroupId, LeafNode, MlsGroup};
use openmls_sqlite_storage::{Connection, SqliteStorageProvider};
use openmls_traits::storage::StorageProvider;
use rusqlite::{OptionalExtension, Transaction};
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;
use std::path::PathBuf;

#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct GroupMigrationReceipt {
    pub group_id: Vec<u8>,
    pub epoch: u64,
    pub member_signature_keys: Vec<Vec<u8>>,
    pub source_bundle_sha256: String,
    pub encryption_key_public_keys: Vec<Vec<u8>>,
}

/// Exports one source group using its original OpenMLS 0.9.2 storage traits,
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

const DESTINATION_FINGERPRINT_VERSION: i64 = 2;
const MIGRATION_RECEIPT_VERSION: i64 = 3;
#[cfg(test)]
const TEST_MIGRATION_ID: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
#[cfg(test)]
const TEST_DESTINATION_STORAGE_ID: &str =
    "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const OPENMLS_SQLITE_PROVIDER_VERSION: i64 = 1;

fn hash_field(hasher: &mut Sha256, tag: u8, bytes: &[u8]) {
    hasher.update([tag]);
    hasher.update((bytes.len() as u64).to_be_bytes());
    hasher.update(bytes);
}

fn hash_sql_value(
    hasher: &mut Sha256,
    value: rusqlite::types::ValueRef<'_>,
    expected_type: u8,
) -> Result<(), String> {
    use rusqlite::types::ValueRef;
    let (actual_type, integer_bytes, bytes): (u8, Option<[u8; 8]>, &[u8]) = match value {
        ValueRef::Integer(value) => (1, Some(value.to_be_bytes()), &[]),
        ValueRef::Text(value) => {
            std::str::from_utf8(value).map_err(|error| {
                format!("OpenMLS provider contains invalid UTF-8 text: {error}")
            })?;
            (3, None, value)
        }
        ValueRef::Blob(value) => (4, None, value),
        ValueRef::Null | ValueRef::Real(_) => {
            return Err(
                "OpenMLS provider record contains an unsupported SQL value type".to_string(),
            );
        }
    };
    // SQLite applies column affinity but preserves the storage class of values
    // supplied by historical OpenMLS codecs. For the serialized group_data
    // payload, accept only the two binary-safe representations observed in
    // supported provider stores (BLOB or UTF-8 TEXT), and hash the actual type tag
    // so a representation change cannot produce the same fingerprint.
    let compatible_group_payload = expected_type == 0 && matches!(actual_type, 3 | 4);
    if actual_type != expected_type && !compatible_group_payload {
        return Err(format!(
            "OpenMLS provider record has SQL value type {actual_type}, expected {expected_type}"
        ));
    }
    let encoded = integer_bytes
        .as_ref()
        .map_or(bytes, |value| value.as_slice());
    hash_field(hasher, actual_type, encoded);
    Ok(())
}

fn validate_table_schema(
    connection: &Connection,
    table: &str,
    expected: &[(&str, &str)],
) -> Result<(), String> {
    let mut statement = connection
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(|error| format!("inspect OpenMLS table {table} schema: {error}"))?;
    let actual = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(1)?, row.get::<_, String>(2)?))
        })
        .map_err(|error| format!("read OpenMLS table {table} schema: {error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("decode OpenMLS table {table} schema: {error}"))?;
    let expected: Vec<(String, String)> = expected
        .iter()
        .map(|(name, kind)| ((*name).to_string(), (*kind).to_string()))
        .collect();
    if actual != expected {
        return Err(format!(
            "unsupported OpenMLS provider schema for {table}; expected {expected:?}, found {actual:?}"
        ));
    }
    Ok(())
}

fn validate_not_null_columns(
    connection: &Connection,
    table: &str,
    expected: &[&str],
) -> Result<(), String> {
    let mut statement = connection
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(|error| format!("inspect OpenMLS nullability for {table}: {error}"))?;
    let actual = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(1)?, row.get::<_, i64>(3)?))
        })
        .map_err(|error| format!("read OpenMLS nullability for {table}: {error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("decode OpenMLS nullability for {table}: {error}"))?
        .into_iter()
        .filter(|(_, not_null)| *not_null != 0)
        .map(|(name, _)| name)
        .collect::<Vec<_>>();
    let expected: Vec<String> = expected.iter().map(|name| (*name).to_string()).collect();
    if actual != expected {
        return Err(format!(
            "unsupported OpenMLS nullability schema for {table}; expected {expected:?}, found {actual:?}"
        ));
    }
    Ok(())
}

fn validate_primary_key(
    connection: &Connection,
    table: &str,
    expected: &[&str],
) -> Result<(), String> {
    let mut statement = connection
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(|error| format!("inspect OpenMLS primary key for {table}: {error}"))?;
    let mut actual = statement
        .query_map([], |row| {
            Ok((row.get::<_, String>(1)?, row.get::<_, i64>(5)?))
        })
        .map_err(|error| format!("read OpenMLS primary key for {table}: {error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("decode OpenMLS primary key for {table}: {error}"))?
        .into_iter()
        .filter(|(_, position)| *position > 0)
        .collect::<Vec<_>>();
    actual.sort_by_key(|(_, position)| *position);
    let actual: Vec<String> = actual.into_iter().map(|(name, _)| name).collect();
    let expected: Vec<String> = expected.iter().map(|name| (*name).to_string()).collect();
    if actual != expected {
        return Err(format!(
            "unsupported OpenMLS primary-key ownership schema for {table}; expected {expected:?}, found {actual:?}"
        ));
    }
    Ok(())
}

fn validate_provider_inventory(connection: &Connection) -> Result<(), String> {
    let allowed = [
        "openmls_encryption_keys",
        "openmls_epoch_keys_pairs",
        "openmls_group_data",
        "openmls_key_packages",
        "openmls_own_leaf_nodes",
        "openmls_proposals",
        "openmls_psks",
        "openmls_signature_keys",
        "openmls_sqlite_storage_migrations",
    ];
    let mut statement = connection
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'openmls_%' ORDER BY name")
        .map_err(|error| format!("inspect OpenMLS provider table inventory: {error}"))?;
    let names = statement
        .query_map([], |row| row.get::<_, String>(0))
        .map_err(|error| format!("read OpenMLS provider table inventory: {error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("decode OpenMLS provider table inventory: {error}"))?;
    for name in names {
        if !allowed.contains(&name.as_str()) {
            return Err(format!(
                "unknown OpenMLS provider table {name}; refusing migration fingerprint"
            ));
        }
    }
    Ok(())
}

fn ensure_receipt_schema(connection: &Connection) -> Result<(), String> {
    connection
        .execute_batch(
            "CREATE TABLE IF NOT EXISTS inone_legacy_migration_receipts (
                group_id BLOB PRIMARY KEY NOT NULL,
                receipt_version INTEGER NOT NULL,
                source_bundle_sha256 TEXT NOT NULL,
                destination_fingerprint_version INTEGER NOT NULL,
                destination_state_sha256 TEXT NOT NULL,
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS inone_legacy_migration_key_ownership (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                public_key BLOB NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id, public_key)
            );",
        )
        .map_err(|error| format!("create versioned OpenMLS migration receipt schema: {error}"))?;

    let receipt_columns = {
        let mut statement = connection
            .prepare("PRAGMA table_info(inone_legacy_migration_receipts)")
            .map_err(|error| format!("inspect migration receipt schema: {error}"))?;
        let rows = statement
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|error| format!("read migration receipt schema: {error}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("decode migration receipt schema: {error}"))?
    };
    let receipt_column_names: Vec<&str> = receipt_columns.iter().map(String::as_str).collect();
    if receipt_column_names == ["group_id", "receipt_version", "source_bundle_sha256"] {
        connection
            .execute_batch(
                "ALTER TABLE inone_legacy_migration_receipts
                    ADD COLUMN destination_fingerprint_version INTEGER NOT NULL DEFAULT 0;
                 ALTER TABLE inone_legacy_migration_receipts
                    ADD COLUMN destination_state_sha256 TEXT NOT NULL DEFAULT '';
                 ALTER TABLE inone_legacy_migration_receipts
                    ADD COLUMN migration_id TEXT NOT NULL DEFAULT '';
                 ALTER TABLE inone_legacy_migration_receipts
                    ADD COLUMN destination_storage_id TEXT NOT NULL DEFAULT '';",
            )
            .map_err(|error| format!("upgrade MLS store migration receipt schema: {error}"))?;
    } else if receipt_column_names
        == [
            "group_id",
            "receipt_version",
            "source_bundle_sha256",
            "destination_fingerprint_version",
            "destination_state_sha256",
        ]
    {
        connection
            .execute_batch(
                "ALTER TABLE inone_legacy_migration_receipts
                    ADD COLUMN migration_id TEXT NOT NULL DEFAULT '';
                 ALTER TABLE inone_legacy_migration_receipts
                    ADD COLUMN destination_storage_id TEXT NOT NULL DEFAULT '';",
            )
            .map_err(|error| {
                format!("bind MLS store migration receipt to migration identity: {error}")
            })?;
    } else if receipt_column_names
        != [
            "group_id",
            "receipt_version",
            "source_bundle_sha256",
            "destination_fingerprint_version",
            "destination_state_sha256",
            "migration_id",
            "destination_storage_id",
        ]
    {
        return Err(format!(
            "unknown migration receipt columns: {receipt_columns:?}"
        ));
    }

    let ownership_columns = {
        let mut statement = connection
            .prepare("PRAGMA table_info(inone_legacy_migration_key_ownership)")
            .map_err(|error| {
                format!("inspect encryption-key ownership manifest schema: {error}")
            })?;
        let rows = statement
            .query_map([], |row| {
                Ok((row.get::<_, String>(1)?, row.get::<_, String>(2)?))
            })
            .map_err(|error| format!("read encryption-key ownership manifest schema: {error}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("decode encryption-key ownership manifest schema: {error}"))?
    };
    if ownership_columns
        == vec![
            ("group_id".to_string(), "BLOB".to_string()),
            ("public_key".to_string(), "BLOB".to_string()),
        ]
    {
        let count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM inone_legacy_migration_key_ownership",
                [],
                |row| row.get(0),
            )
            .map_err(|error| {
                format!("count unbound legacy encryption-key ownership rows: {error}")
            })?;
        if count != 0 {
            return Err("legacy encryption-key ownership rows are not bound to a migration identity; refusing resume".to_string());
        }
        connection
            .execute_batch(
                "DROP TABLE inone_legacy_migration_key_ownership;
                 CREATE TABLE inone_legacy_migration_key_ownership (
                    migration_id TEXT NOT NULL,
                    destination_storage_id TEXT NOT NULL,
                    group_id BLOB NOT NULL,
                    public_key BLOB NOT NULL,
                    PRIMARY KEY (migration_id, destination_storage_id, group_id, public_key)
                 );",
            )
            .map_err(|error| format!("upgrade empty encryption-key ownership manifest: {error}"))?;
    } else if ownership_columns
        != vec![
            ("migration_id".to_string(), "TEXT".to_string()),
            ("destination_storage_id".to_string(), "TEXT".to_string()),
            ("group_id".to_string(), "BLOB".to_string()),
            ("public_key".to_string(), "BLOB".to_string()),
        ]
    {
        return Err(format!(
            "unknown encryption-key ownership manifest columns: {ownership_columns:?}"
        ));
    }

    validate_table_schema(
        connection,
        "inone_legacy_migration_receipts",
        &[
            ("group_id", "BLOB"),
            ("receipt_version", "INTEGER"),
            ("source_bundle_sha256", "TEXT"),
            ("destination_fingerprint_version", "INTEGER"),
            ("destination_state_sha256", "TEXT"),
            ("migration_id", "TEXT"),
            ("destination_storage_id", "TEXT"),
        ],
    )?;
    validate_table_schema(
        connection,
        "inone_legacy_migration_key_ownership",
        &[
            ("migration_id", "TEXT"),
            ("destination_storage_id", "TEXT"),
            ("group_id", "BLOB"),
            ("public_key", "BLOB"),
        ],
    )?;
    validate_primary_key(connection, "inone_legacy_migration_receipts", &["group_id"])?;
    validate_primary_key(
        connection,
        "inone_legacy_migration_key_ownership",
        &[
            "migration_id",
            "destination_storage_id",
            "group_id",
            "public_key",
        ],
    )?;
    validate_not_null_columns(
        connection,
        "inone_legacy_migration_receipts",
        &[
            "group_id",
            "receipt_version",
            "source_bundle_sha256",
            "destination_fingerprint_version",
            "destination_state_sha256",
            "migration_id",
            "destination_storage_id",
        ],
    )?;
    validate_not_null_columns(
        connection,
        "inone_legacy_migration_key_ownership",
        &[
            "migration_id",
            "destination_storage_id",
            "group_id",
            "public_key",
        ],
    )?;
    Ok(())
}

fn hash_group_table(
    connection: &Connection,
    hasher: &mut Sha256,
    table_tag: u8,
    table_name: &str,
    sql: &str,
    expected_types: &[u8],
    group_id: &[u8],
) -> Result<(), String> {
    hash_field(hasher, 0x20, table_name.as_bytes());
    let mut statement = connection.prepare(sql).map_err(|error| {
        format!("prepare destination fingerprint query for {table_name}: {error}")
    })?;
    let column_count = statement.column_count();
    if column_count != expected_types.len() {
        return Err(format!(
            "unexpected column count in destination fingerprint query for {table_name}"
        ));
    }
    let mut rows = statement
        .query(rusqlite::params![group_id])
        .map_err(|error| format!("query destination fingerprint rows for {table_name}: {error}"))?;
    let mut row_count = 0u64;
    while let Some(row) = rows
        .next()
        .map_err(|error| format!("read destination fingerprint rows for {table_name}: {error}"))?
    {
        row_count = row_count
            .checked_add(1)
            .ok_or_else(|| format!("row count overflow for {table_name}"))?;
        hash_field(hasher, 0x21, &[table_tag]);
        for index in 0..column_count {
            hash_sql_value(
                hasher,
                row.get_ref(index).map_err(|error| {
                    format!("read {table_name} fingerprint column {index}: {error}")
                })?,
                expected_types[index],
            )
            .map_err(|error| format!("{table_name} fingerprint column {index}: {error}"))?;
        }
    }
    hash_field(hasher, 0x22, &row_count.to_be_bytes());
    Ok(())
}

fn destination_state_fingerprint(
    connection: &Connection,
    group_id: &[u8],
    migration_id: &str,
    destination_storage_id: &str,
) -> Result<String, String> {
    validate_provider_inventory(connection)?;
    validate_table_schema(
        connection,
        "openmls_group_data",
        &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("data_type", "TEXT"),
            ("group_data", "BLOB"),
        ],
    )?;
    validate_table_schema(
        connection,
        "openmls_proposals",
        &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("proposal_ref", "BLOB"),
            ("proposal", "BLOB"),
        ],
    )?;
    validate_table_schema(
        connection,
        "openmls_own_leaf_nodes",
        &[
            ("provider_version", "INTEGER"),
            ("id", "INTEGER"),
            ("group_id", "BLOB"),
            ("leaf_node", "BLOB"),
        ],
    )?;
    validate_table_schema(
        connection,
        "openmls_epoch_keys_pairs",
        &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("epoch_id", "BLOB"),
            ("leaf_index", "INTEGER"),
            ("key_pairs", "BLOB"),
        ],
    )?;
    validate_table_schema(
        connection,
        "openmls_encryption_keys",
        &[
            ("provider_version", "INTEGER"),
            ("public_key", "BLOB"),
            ("key_pair", "BLOB"),
        ],
    )?;
    validate_primary_key(connection, "openmls_group_data", &["group_id", "data_type"])?;
    validate_primary_key(
        connection,
        "openmls_proposals",
        &["group_id", "proposal_ref"],
    )?;
    validate_primary_key(connection, "openmls_own_leaf_nodes", &["id"])?;
    validate_primary_key(
        connection,
        "openmls_epoch_keys_pairs",
        &["group_id", "epoch_id", "leaf_index"],
    )?;
    validate_primary_key(connection, "openmls_encryption_keys", &["public_key"])?;
    validate_not_null_columns(
        connection,
        "openmls_group_data",
        &["provider_version", "group_id", "data_type", "group_data"],
    )?;
    validate_not_null_columns(
        connection,
        "openmls_proposals",
        &["provider_version", "group_id", "proposal_ref", "proposal"],
    )?;
    validate_not_null_columns(
        connection,
        "openmls_own_leaf_nodes",
        &["provider_version", "group_id", "leaf_node"],
    )?;
    validate_not_null_columns(
        connection,
        "openmls_epoch_keys_pairs",
        &[
            "provider_version",
            "group_id",
            "epoch_id",
            "leaf_index",
            "key_pairs",
        ],
    )?;
    validate_not_null_columns(
        connection,
        "openmls_encryption_keys",
        &["provider_version", "key_pair"],
    )?;

    let mut hasher = Sha256::new();
    hash_field(&mut hasher, 0x01, b"inone-openmls-destination-state");
    hash_field(
        &mut hasher,
        0x02,
        &DESTINATION_FINGERPRINT_VERSION.to_be_bytes(),
    );
    hash_field(&mut hasher, 0x03, group_id);
    hash_field(&mut hasher, 0x04, migration_id.as_bytes());
    hash_field(&mut hasher, 0x05, destination_storage_id.as_bytes());

    let provider_group_id = serde_json::to_vec(&GroupId::from_slice(group_id))
        .map_err(|error| format!("encode destination OpenMLS GroupId for fingerprint: {error}"))?;

    for (table, sql, expected_types) in [
        ("openmls_group_data", "SELECT provider_version, group_id, data_type, group_data FROM openmls_group_data WHERE group_id = ?1 ORDER BY data_type COLLATE BINARY", &[1, 4, 3, 0][..]),
        ("openmls_proposals", "SELECT provider_version, group_id, proposal_ref, proposal FROM openmls_proposals WHERE group_id = ?1 ORDER BY proposal_ref", &[1, 4, 4, 4][..]),
        ("openmls_own_leaf_nodes", "SELECT provider_version, id, group_id, leaf_node FROM openmls_own_leaf_nodes WHERE group_id = ?1 ORDER BY id", &[1, 1, 4, 4][..]),
        ("openmls_epoch_keys_pairs", "SELECT provider_version, group_id, epoch_id, leaf_index, key_pairs FROM openmls_epoch_keys_pairs WHERE group_id = ?1 ORDER BY epoch_id, leaf_index", &[1, 4, 4, 1, 4][..]),
    ] {
        hash_group_table(connection, &mut hasher, match table {
            "openmls_group_data" => 1,
            "openmls_proposals" => 2,
            "openmls_own_leaf_nodes" => 3,
            _ => 4,
        }, table, sql, expected_types, &provider_group_id)?;
    }

    let mut statement = connection
        .prepare(
            "SELECT public_key, provider_version, key_pair
         FROM openmls_encryption_keys
         WHERE public_key IN (
             SELECT public_key FROM inone_legacy_migration_key_ownership
             WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3
         )
         ORDER BY public_key",
        )
        .map_err(|error| format!("prepare owned OpenMLS encryption-key fingerprint: {error}"))?;
    let mut rows = statement
        .query(rusqlite::params![
            migration_id,
            destination_storage_id,
            group_id
        ])
        .map_err(|error| format!("query owned OpenMLS encryption keys: {error}"))?;
    let mut key_count = 0u64;
    while let Some(row) = rows
        .next()
        .map_err(|error| format!("read owned OpenMLS encryption keys: {error}"))?
    {
        let provider_version: i64 = row
            .get(1)
            .map_err(|error| format!("read owned encryption-key provider version: {error}"))?;
        if provider_version != OPENMLS_SQLITE_PROVIDER_VERSION {
            return Err(format!(
                "unsupported provider version {provider_version} for a group-owned encryption key"
            ));
        }
        hash_field(&mut hasher, 0x30, b"openmls_encryption_keys");
        for index in 0..3 {
            hash_sql_value(
                &mut hasher,
                row.get_ref(index).map_err(|error| {
                    format!("read owned encryption-key column {index}: {error}")
                })?,
                [4, 1, 4][index],
            )
            .map_err(|error| {
                format!("openmls_encryption_keys fingerprint column {index}: {error}")
            })?;
        }
        key_count = key_count
            .checked_add(1)
            .ok_or_else(|| "encryption-key row count overflow".to_string())?;
    }
    let expected_key_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM inone_legacy_migration_key_ownership
             WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3",
            rusqlite::params![migration_id, destination_storage_id, group_id],
            |row| row.get(0),
        )
        .map_err(|error| format!("count group-owned encryption-key references: {error}"))?;
    if expected_key_count < 0 || key_count != expected_key_count as u64 {
        return Err(
            "one or more group-owned OpenMLS encryption-key records are missing".to_string(),
        );
    }
    let shared_key_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM inone_legacy_migration_key_ownership AS owned
         JOIN inone_legacy_migration_key_ownership AS other
           ON other.public_key = owned.public_key
          AND (other.migration_id != owned.migration_id
               OR other.destination_storage_id != owned.destination_storage_id
               OR other.group_id != owned.group_id)
         WHERE owned.migration_id = ?1
           AND owned.destination_storage_id = ?2
           AND owned.group_id = ?3",
            rusqlite::params![migration_id, destination_storage_id, group_id],
            |row| row.get(0),
        )
        .map_err(|error| format!("check shared encryption-key ownership: {error}"))?;
    if shared_key_count != 0 {
        return Err(
            "OpenMLS encryption-key ownership is shared across groups; refusing fingerprint"
                .to_string(),
        );
    }
    hash_field(&mut hasher, 0x31, &key_count.to_be_bytes());

    // The imported group must not contain provider records from an unknown
    // storage-provider generation or an unrecognized group-data variant.
    for (table, allowed_types) in [
        (
            "openmls_group_data",
            Some(
                &[
                    "join_group_config",
                    "tree",
                    "interim_transcript_hash",
                    "context",
                    "confirmation_tag",
                    "group_state",
                    "message_secrets",
                    "resumption_psk_store",
                    "own_leaf_index",
                    "use_ratchet_tree_extension",
                    "group_epoch_secrets",
                ][..],
            ),
        ),
        ("openmls_proposals", None),
        ("openmls_own_leaf_nodes", None),
        ("openmls_epoch_keys_pairs", None),
    ] {
        let query = match table {
            "openmls_group_data" => {
                "SELECT provider_version, data_type FROM openmls_group_data WHERE group_id = ?1"
            }
            "openmls_proposals" => {
                "SELECT provider_version, NULL FROM openmls_proposals WHERE group_id = ?1"
            }
            "openmls_own_leaf_nodes" => {
                "SELECT provider_version, NULL FROM openmls_own_leaf_nodes WHERE group_id = ?1"
            }
            _ => "SELECT provider_version, NULL FROM openmls_epoch_keys_pairs WHERE group_id = ?1",
        };
        let mut statement = connection
            .prepare(query)
            .map_err(|error| format!("validate provider versions in {table}: {error}"))?;
        let mut rows = statement
            .query(rusqlite::params![provider_group_id])
            .map_err(|error| format!("query provider versions in {table}: {error}"))?;
        while let Some(row) = rows
            .next()
            .map_err(|error| format!("read provider versions in {table}: {error}"))?
        {
            let version: i64 = row
                .get(0)
                .map_err(|error| format!("read provider version in {table}: {error}"))?;
            if version != OPENMLS_SQLITE_PROVIDER_VERSION {
                return Err(format!(
                    "unsupported OpenMLS provider version {version} in {table}"
                ));
            }
            if let Some(allowed) = allowed_types {
                let data_type: String = row
                    .get(1)
                    .map_err(|error| format!("read OpenMLS group-data type: {error}"))?;
                if !allowed.contains(&data_type.as_str()) {
                    return Err(format!("unknown OpenMLS group-data type {data_type}"));
                }
            }
        }
    }

    Ok(format!("{:x}", hasher.finalize()))
}

struct TemporaryOwnershipView<'a>(&'a Connection);

impl Drop for TemporaryOwnershipView<'_> {
    fn drop(&mut self) {
        let _ = self.0.execute_batch("DROP TABLE IF EXISTS temp.inone_legacy_migration_key_ownership;");
    }
}

#[cfg(test)]
fn migration_process_kill_failpoint(point: &str) {
    if std::env::var("INONE_MLS_MIGRATION_PROCESS_KILL_STAGE")
        .ok()
        .as_deref()
        == Some(point)
    {
        std::process::abort();
    }
}

#[cfg(not(test))]
fn migration_process_kill_failpoint(_: &str) {}

fn capture_imported_encryption_keys(connection: &Connection) -> Result<(), String> {
    connection
        .execute_batch(
            "CREATE TEMP TABLE inone_migration_capture_keys (
            public_key BLOB PRIMARY KEY NOT NULL
        );
        CREATE TEMP TRIGGER inone_reject_preexisting_imported_encryption_key
        BEFORE INSERT ON main.openmls_encryption_keys
        WHEN EXISTS(
            SELECT 1 FROM main.openmls_encryption_keys WHERE public_key = NEW.public_key
        )
        BEGIN
            SELECT RAISE(ABORT, 'pre-existing OpenMLS encryption key has unresolved ownership');
        END;
        CREATE TEMP TRIGGER inone_reject_imported_encryption_key_update
        BEFORE UPDATE ON main.openmls_encryption_keys
        BEGIN
            SELECT RAISE(ABORT, 'OpenMLS encryption-key updates have unresolved ownership');
        END;
        CREATE TEMP TRIGGER inone_capture_imported_encryption_keys
        AFTER INSERT ON main.openmls_encryption_keys
        BEGIN
            INSERT OR IGNORE INTO inone_migration_capture_keys (public_key)
            VALUES (NEW.public_key);
        END;",
        )
        .map_err(|error| {
            format!("install transaction-local OpenMLS key ownership capture: {error}")
        })?;
    Ok(())
}

fn finish_capture_imported_encryption_keys(
    connection: &Connection,
) -> Result<Vec<Vec<u8>>, String> {
    connection
        .execute_batch(
            "DROP TRIGGER IF EXISTS inone_capture_imported_encryption_keys;
             DROP TRIGGER IF EXISTS inone_reject_preexisting_imported_encryption_key;
             DROP TRIGGER IF EXISTS inone_reject_imported_encryption_key_update;",
        )
        .map_err(|error| {
            format!("remove transaction-local OpenMLS key capture trigger: {error}")
        })?;
    let keys = {
        let mut statement = connection
            .prepare("SELECT public_key FROM inone_migration_capture_keys ORDER BY public_key")
            .map_err(|error| {
                format!("prepare captured OpenMLS encryption-key references: {error}")
            })?;
        let rows = statement
            .query_map([], |row| row.get::<_, Vec<u8>>(0))
            .map_err(|error| {
                format!("query captured OpenMLS encryption-key references: {error}")
            })?;
        rows.collect::<Result<Vec<_>, _>>().map_err(|error| {
            format!("decode captured OpenMLS encryption-key references: {error}")
        })?
    };
    connection
        .execute_batch("DROP TABLE inone_migration_capture_keys;")
        .map_err(|error| format!("remove transaction-local OpenMLS key capture table: {error}"))?;
    Ok(keys)
}

#[cfg(test)]
pub(crate) fn migrate_source_group(
    source_connection: &Connection,
    destination_connection: &Connection,
    room_id: &[u8],
) -> Result<GroupMigrationReceipt, String> {
    let transaction = destination_connection
        .unchecked_transaction()
        .map_err(|error| format!("begin atomic OpenMLS migration import: {error}"))?;
    let receipt = migrate_source_group_in_transaction(
        source_connection,
        destination_connection,
        &transaction,
        TEST_MIGRATION_ID,
        TEST_DESTINATION_STORAGE_ID,
        room_id,
    )?;
    transaction
        .commit()
        .map_err(|error| format!("commit atomic OpenMLS migration import and receipt: {error}"))?;
    Ok(receipt)
}

pub(crate) fn migrate_source_group_in_transaction(
    source_connection: &Connection,
    destination_connection: &Connection,
    transaction: &Transaction<'_>,
    migration_id: &str,
    destination_storage_id: &str,
    room_id: &[u8],
) -> Result<GroupMigrationReceipt, String> {
    if migration_id.len() != 32 || !migration_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("legacy MLS migration requires a valid migration ID".to_string());
    }
    if destination_storage_id.len() != 64
        || !destination_storage_id
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit())
    {
        return Err("legacy MLS migration requires a valid destination storage ID".to_string());
    }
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

    let source_storage = SqliteStorageProvider::<JsonCodec, &Connection>::new(source_connection);
    let source_group_id = GroupId::from_slice(room_id);
    let source_group = MlsGroup::load(&source_storage, &source_group_id)
        .map_err(|error| format!("load OpenMLS 0.9.2 group: {error}"))?
        .ok_or_else(|| "OpenMLS group is missing".to_string())?;
    let expected_epoch = source_group.epoch().as_u64();
    let mut expected_members: Vec<Vec<u8>> = source_group
        .members()
        .map(|member| member.signature_key.clone())
        .collect();
    expected_members.sort();

    // Source and destination are both canonical OpenMLS 0.9.2 SQLCipher stores.
    // Move the exact provider records rather than using the cross-version serde
    // migration API (which intentionally has no public same-version exporter).
    // Group-owned records are copied by their canonical serialized GroupId.
    let own_leaf_nodes: Vec<LeafNode> = source_storage
        .own_leaf_nodes(source_group.group_id())
        .map_err(|error| format!("read current group pending own LeafNodes: {error}"))?;
    let mut group_key_refs = BTreeSet::<Vec<u8>>::new();
    for leaf_node in &own_leaf_nodes {
        group_key_refs.insert(
            serde_json::to_vec(leaf_node.encryption_key())
                .map_err(|error| format!("encode pending update encryption-key reference: {error}"))?,
        );
    }
    drop(own_leaf_nodes);

    // Reuse the strict destination fingerprint validator against the source by
    // shadowing the ownership manifest with a TEMP table. This hashes the exact
    // group-scoped provider rows and only the HPKE keys referenced by this
    // group's pending update LeafNodes; device-global KeyPackages are excluded.
    source_connection
        .execute_batch(
            "DROP TABLE IF EXISTS temp.inone_legacy_migration_key_ownership;
             CREATE TEMP TABLE inone_legacy_migration_key_ownership (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                public_key BLOB NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id, public_key)
             );",
        )
        .map_err(|error| format!("create source-only key ownership view: {error}"))?;
    let source_ownership_view = TemporaryOwnershipView(source_connection);
    for public_key in &group_key_refs {
        source_connection
            .execute(
                "INSERT INTO temp.inone_legacy_migration_key_ownership
                    (migration_id, destination_storage_id, group_id, public_key)
                 VALUES (?1, ?2, ?3, ?4)",
                rusqlite::params![migration_id, destination_storage_id, room_id, public_key],
            )
            .map_err(|error| format!("bind source pending update key ownership: {error}"))?;
    }
    let source_bundle_sha256 = destination_state_fingerprint(
        source_connection,
        room_id,
        migration_id,
        destination_storage_id,
    )?;
    drop(source_ownership_view);

    let provider_group_id = serde_json::to_vec(&source_group_id)
        .map_err(|error| format!("encode current OpenMLS GroupId for provider copy: {error}"))?;
    let mut group_data = Vec::<(i64, String, Vec<u8>)>::new();
    {
        let mut statement = source_connection
            .prepare("SELECT provider_version, data_type, group_data FROM openmls_group_data WHERE group_id = ?1 ORDER BY data_type COLLATE BINARY")
            .map_err(|error| format!("prepare source group-data copy: {error}"))?;
        let rows = statement.query_map([&provider_group_id], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        }).map_err(|error| format!("query source group-data copy: {error}"))?;
        group_data = rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("decode source group-data copy: {error}"))?;
    }
    let mut proposals = Vec::<(i64, Vec<u8>, Vec<u8>)>::new();
    {
        let mut statement = source_connection
            .prepare("SELECT provider_version, proposal_ref, proposal FROM openmls_proposals WHERE group_id = ?1 ORDER BY proposal_ref")
            .map_err(|error| format!("prepare source proposal copy: {error}"))?;
        let rows = statement.query_map([&provider_group_id], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?))
        }).map_err(|error| format!("query source proposal copy: {error}"))?;
        proposals = rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("decode source proposal copy: {error}"))?;
    }
    let mut own_leaf_rows = Vec::<(i64, Vec<u8>)>::new();
    {
        let mut statement = source_connection
            .prepare("SELECT provider_version, leaf_node FROM openmls_own_leaf_nodes WHERE group_id = ?1 ORDER BY id")
            .map_err(|error| format!("prepare source own-leaf copy: {error}"))?;
        let rows = statement.query_map([&provider_group_id], |row| {
            Ok((row.get(0)?, row.get(1)?))
        }).map_err(|error| format!("query source own-leaf copy: {error}"))?;
        own_leaf_rows = rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("decode source own-leaf copy: {error}"))?;
    }
    let mut epoch_rows = Vec::<(i64, Vec<u8>, i64, Vec<u8>)>::new();
    {
        let mut statement = source_connection
            .prepare("SELECT provider_version, epoch_id, leaf_index, key_pairs FROM openmls_epoch_keys_pairs WHERE group_id = ?1 ORDER BY epoch_id, leaf_index")
            .map_err(|error| format!("prepare source epoch-key copy: {error}"))?;
        let rows = statement.query_map([&provider_group_id], |row| {
            Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
        }).map_err(|error| format!("query source epoch-key copy: {error}"))?;
        epoch_rows = rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("decode source epoch-key copy: {error}"))?;
    }
    if group_data.is_empty() || epoch_rows.is_empty() {
        return Err("source OpenMLS group is missing required persisted state".to_string());
    }
    let mut owned_key_rows = Vec::<(Vec<u8>, i64, Vec<u8>)>::new();
    for public_key in &group_key_refs {
        let row: Option<(i64, Vec<u8>)> = source_connection
            .query_row(
                "SELECT provider_version, key_pair FROM openmls_encryption_keys WHERE public_key = ?1",
                [public_key],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(|error| format!("read group-owned pending update key: {error}"))?;
        let (provider_version, key_pair) = row.ok_or_else(|| {
            "source group pending update LeafNode has no corresponding HPKE private key".to_string()
        })?;
        owned_key_rows.push((public_key.clone(), provider_version, key_pair));
    }
    drop(source_group);

    let current_group_id = GroupId::from_slice(room_id);
    let destination_storage =
        SqliteStorageProvider::<JsonCodec, &Connection>::new(destination_connection);

    // The provider and caller-owned transaction deliberately share the exact
    // same SQLCipher connection. The caller also copies room application rows
    // before committing, so MLS and application state become visible together.
    ensure_receipt_schema(transaction)?;

    if let Some(migrated_group) = MlsGroup::load(&destination_storage, &current_group_id)
        .map_err(|error| format!("inspect migration destination group: {error}"))?
    {
        let (
            receipt_version,
            stored_source_digest,
            fingerprint_version,
            stored_fingerprint,
            stored_migration_id,
            stored_destination_storage_id,
        ): (i64, String, i64, String, String, String) = transaction
            .query_row(
                "SELECT receipt_version, source_bundle_sha256,
                        destination_fingerprint_version, destination_state_sha256,
                        migration_id, destination_storage_id
                 FROM inone_legacy_migration_receipts WHERE group_id = ?1",
                rusqlite::params![room_id],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                    ))
                },
            )
            .map_err(|error| {
                format!("existing destination has no complete atomic migration receipt: {error}")
            })?;
        if receipt_version != MIGRATION_RECEIPT_VERSION
            || stored_source_digest != source_bundle_sha256
            || fingerprint_version != DESTINATION_FINGERPRINT_VERSION
            || stored_migration_id != migration_id
            || stored_destination_storage_id != destination_storage_id
        {
            return Err("existing OpenMLS destination receipt version, source digest, or migration binding does not match; refusing resume".to_string());
        }
        let actual_fingerprint = destination_state_fingerprint(
            transaction,
            room_id,
            migration_id,
            destination_storage_id,
        )?;
        if actual_fingerprint != stored_fingerprint {
            return Err("OpenMLS destination-state fingerprint mismatch; refusing resume and preserving legacy source".to_string());
        }
        let actual_group_id = migrated_group.group_id().as_slice().to_vec();
        let actual_epoch = migrated_group.epoch().as_u64();
        let mut actual_members: Vec<Vec<u8>> = migrated_group
            .members()
            .map(|member| member.signature_key.clone())
            .collect();
        actual_members.sort();
        if actual_group_id != room_id
            || actual_epoch != expected_epoch
            || actual_members != expected_members
        {
            return Err("existing OpenMLS destination GroupId, epoch, or membership differs from legacy source".to_string());
        }
        let encryption_key_public_keys = {
            let mut statement = transaction
                .prepare(
                    "SELECT public_key FROM inone_legacy_migration_key_ownership
                     WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3
                     ORDER BY public_key",
                )
                .map_err(|error| format!("prepare resumed destination key ownership: {error}"))?;
            let rows = statement
                .query_map(
                    rusqlite::params![migration_id, destination_storage_id, room_id],
                    |row| row.get::<_, Vec<u8>>(0),
                )
                .map_err(|error| format!("query resumed destination key ownership: {error}"))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("decode resumed destination key ownership: {error}"))?
        };
        return Ok(GroupMigrationReceipt {
            group_id: actual_group_id,
            epoch: actual_epoch,
            member_signature_keys: actual_members,
            source_bundle_sha256: stored_source_digest,
            encryption_key_public_keys,
        });
    }

    let orphaned_ownership_rows: i64 = transaction
        .query_row(
            "SELECT COUNT(*) FROM inone_legacy_migration_key_ownership WHERE group_id = ?1",
            rusqlite::params![room_id],
            |row| row.get(0),
        )
        .map_err(|error| format!("inspect orphaned destination key ownership: {error}"))?;
    if orphaned_ownership_rows != 0 {
        return Err(
            "destination has encryption-key ownership rows without a matching group receipt; refusing import"
                .to_string(),
        );
    }

    for table in [
        "openmls_group_data",
        "openmls_proposals",
        "openmls_own_leaf_nodes",
        "openmls_epoch_keys_pairs",
    ] {
        let count: i64 = transaction
            .query_row(&format!("SELECT COUNT(*) FROM {table} WHERE group_id = ?1"), [&provider_group_id], |row| row.get(0))
            .map_err(|error| format!("inspect destination {table} before group copy: {error}"))?;
        if count != 0 {
            return Err(format!("destination contains orphaned {table} rows without a migration receipt"));
        }
    }
    capture_imported_encryption_keys(transaction)?;
    for (provider_version, data_type, group_data_blob) in &group_data {
        transaction.execute(
            "INSERT INTO openmls_group_data (provider_version, group_id, data_type, group_data) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![provider_version, provider_group_id, data_type, group_data_blob],
        ).map_err(|error| format!("copy OpenMLS group-data row: {error}"))?;
    }
    for (provider_version, proposal_ref, proposal) in &proposals {
        transaction.execute(
            "INSERT INTO openmls_proposals (provider_version, group_id, proposal_ref, proposal) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![provider_version, provider_group_id, proposal_ref, proposal],
        ).map_err(|error| format!("copy OpenMLS proposal row: {error}"))?;
    }
    for (provider_version, leaf_node) in &own_leaf_rows {
        transaction.execute(
            "INSERT INTO openmls_own_leaf_nodes (provider_version, group_id, leaf_node) VALUES (?1, ?2, ?3)",
            rusqlite::params![provider_version, provider_group_id, leaf_node],
        ).map_err(|error| format!("copy OpenMLS own-leaf row: {error}"))?;
    }
    for (provider_version, epoch_id, leaf_index, key_pairs) in &epoch_rows {
        transaction.execute(
            "INSERT INTO openmls_epoch_keys_pairs (provider_version, group_id, epoch_id, leaf_index, key_pairs) VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![provider_version, provider_group_id, epoch_id, leaf_index, key_pairs],
        ).map_err(|error| format!("copy OpenMLS epoch-key row: {error}"))?;
    }
    for (public_key, provider_version, key_pair) in &owned_key_rows {
        transaction.execute(
            "INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair) VALUES (?1, ?2, ?3)",
            rusqlite::params![provider_version, public_key, key_pair],
        ).map_err(|error| format!("copy group-owned OpenMLS pending-update key: {error}"))?;
    }
    migration_process_kill_failpoint("after_mls_provider_store_before_receipt");

    let imported_key_refs = finish_capture_imported_encryption_keys(transaction)?;
    let expected_imported_key_refs: Vec<Vec<u8>> = group_key_refs.iter().cloned().collect();
    if imported_key_refs != expected_imported_key_refs {
        return Err(
            "destination OpenMLS pending-update key ownership differs from the source group".to_string(),
        );
    }
    for public_key in &imported_key_refs {
        let shared: i64 = transaction
            .query_row(
                "SELECT COUNT(*) FROM inone_legacy_migration_key_ownership
             WHERE public_key = ?1
               AND (migration_id != ?2 OR destination_storage_id != ?3 OR group_id != ?4)",
                rusqlite::params![public_key, migration_id, destination_storage_id, room_id],
                |row| row.get(0),
            )
            .map_err(|error| {
                format!("check imported encryption-key ownership collision: {error}")
            })?;
        if shared != 0 {
            return Err(
                "imported OpenMLS encryption key is already owned by another group".to_string(),
            );
        }
        transaction
            .execute(
                "INSERT OR IGNORE INTO inone_legacy_migration_key_ownership
                    (migration_id, destination_storage_id, group_id, public_key)
                 VALUES (?1, ?2, ?3, ?4)",
                rusqlite::params![migration_id, destination_storage_id, room_id, public_key],
            )
            .map_err(|error| {
                format!("persist imported OpenMLS encryption-key ownership: {error}")
            })?;
    }

    let destination_fingerprint =
        destination_state_fingerprint(transaction, room_id, migration_id, destination_storage_id)?;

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

    transaction
        .execute(
            "INSERT INTO inone_legacy_migration_receipts
                (group_id, receipt_version, source_bundle_sha256,
                 destination_fingerprint_version, destination_state_sha256,
                 migration_id, destination_storage_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            rusqlite::params![
                room_id,
                MIGRATION_RECEIPT_VERSION,
                source_bundle_sha256,
                DESTINATION_FINGERPRINT_VERSION,
                destination_fingerprint,
                migration_id,
                destination_storage_id
            ],
        )
        .map_err(|error| {
            format!("persist atomic OpenMLS migration receipt and destination fingerprint: {error}")
        })?;
    migration_process_kill_failpoint("after_receipt_before_application_copy");
    Ok(GroupMigrationReceipt {
        group_id: actual_group_id,
        epoch: actual_epoch,
        member_signature_keys: actual_members,
        source_bundle_sha256,
        encryption_key_public_keys: imported_key_refs,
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

    fn create_test_room_application_schema(connection: &Connection) {
        connection.execute_batch(
            "CREATE TABLE IF NOT EXISTS client_meta (key TEXT, value BLOB);
             CREATE TABLE IF NOT EXISTS client_rooms (room_id TEXT, join_epoch INTEGER);
             CREATE TABLE IF NOT EXISTS client_processed (event_id TEXT);
             CREATE TABLE IF NOT EXISTS client_processed_room_owners (event_id TEXT PRIMARY KEY, room_id TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS client_inbox (
                seq INTEGER, event_id TEXT, room_id TEXT, kind TEXT, body TEXT,
                payload BLOB, acknowledged INTEGER, created_at INTEGER,
                acknowledged_at INTEGER, direction TEXT, client_message_id TEXT
             );
             CREATE TABLE IF NOT EXISTS client_undecryptable (event_id TEXT, room_id TEXT, reason TEXT);
             CREATE TABLE IF NOT EXISTS client_desync (room_id TEXT, reason TEXT);
             CREATE TABLE IF NOT EXISTS client_waiting_for_commit (
                room_id TEXT, expected_epoch INTEGER, event_ids BLOB, updated_at INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_commit_quarantine (
                room_id TEXT, epoch INTEGER, commit_hash TEXT, reason TEXT, created_at INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_welcome_receipts (
                welcome_id TEXT, room_id TEXT, welcome BLOB, outcome TEXT, reason TEXT,
                created_at INTEGER, acked_at INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_outbox (
                local_id TEXT, room_id TEXT, body TEXT, payload BLOB, seq INTEGER,
                mls_message BLOB, mls_epoch INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_attachments (
                file_id TEXT, room_id TEXT, event_id TEXT, manifest BLOB, direction TEXT,
                client_message_id TEXT, created_at INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_attachment_outbox (
                client_message_id TEXT, room_id TEXT, file_id TEXT, manifest BLOB,
                ciphertext_sha256 TEXT, ciphertext_size INTEGER, ciphertext BLOB,
                created_at INTEGER, uploaded INTEGER, mls_message BLOB, mls_epoch INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_membership_commits (
                operation_id TEXT, room_id TEXT, base_epoch INTEGER, fingerprint TEXT,
                payload BLOB, claim_ids BLOB, created_at INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_invite_intents (
                operation_id TEXT, room_id TEXT, target_user_id TEXT, state TEXT,
                created_at INTEGER, is_join_request INTEGER
             );
             CREATE TABLE IF NOT EXISTS client_key_package_claims (
                room_id TEXT, user_id TEXT, claim_id TEXT
             );"
        ).expect("create room application migration schema");
    }

    fn seed_test_room_application_state(connection: &Connection, room_id: &str) {
        create_test_room_application_schema(connection);
        let count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM client_rooms WHERE room_id = ?1",
                [room_id],
                |row| row.get(0),
            )
            .expect("inspect test room seed");
        if count != 0 {
            return;
        }
        connection
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 9)",
                [room_id],
            )
            .expect("seed room row");
        connection.execute(
            "INSERT INTO client_inbox
             (seq, event_id, room_id, kind, body, payload, acknowledged, created_at, direction, client_message_id)
             VALUES (1, 'event-1', ?1, 'text', 'hello', X'01', 0, 1, 'incoming', 'client-message-1')",
            [room_id],
        ).expect("seed inbox row");
        connection
            .execute(
                "INSERT INTO client_processed (event_id) VALUES ('event-1'), ('event-2'), ('prejoin-event')",
                [],
            )
            .expect("seed processed event markers");
        connection
            .execute(
                "INSERT INTO client_processed_room_owners (event_id, room_id) VALUES ('prejoin-event', ?1)",
                [room_id],
            )
            .expect("seed pre-join processed-event room ownership");
        connection
            .execute(
                "INSERT INTO client_undecryptable (event_id, room_id, reason)
             VALUES ('event-2', ?1, 'test unreadable event')",
                [room_id],
            )
            .expect("seed unreadable room event");
        connection
            .execute(
                "INSERT INTO client_attachments
             (file_id, room_id, event_id, manifest, direction, created_at)
             VALUES ('file-1', ?1, 'event-1', X'02', 'incoming', 1)",
                [room_id],
            )
            .expect("seed attachment row");
        for table in [
            "client_desync",
            "client_waiting_for_commit",
            "client_commit_quarantine",
            "client_welcome_receipts",
            "client_outbox",
            "client_attachment_outbox",
            "client_membership_commits",
            "client_invite_intents",
            "client_key_package_claims",
        ] {
            let sql = format!("INSERT INTO {table} (room_id) VALUES (?1)");
            connection
                .execute(&sql, [room_id])
                .expect("seed room-owned application row");
        }
        connection
            .execute(
                "INSERT OR REPLACE INTO client_meta (key, value) VALUES
                ('session_tokens', X'010203'),
                ('account_identity', X'040506')",
                [],
            )
            .expect("seed account-global identity and session tokens");
    }

    #[test]
    fn moves_openmls_0_9_2_sqlcipher_group_between_fresh_stores() {
        let source_path = PathBuf::from(
            std::env::var_os("INONE_OPENMLS_092_FIXTURE")
                .expect("CI must provide an isolated OpenMLS 0.9.2 fixture"),
        );
        assert!(source_path.is_file(), "OpenMLS 0.9.2 fixture must exist");
        let unique_suffix = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let source_copy_path = std::env::temp_dir().join(format!(
            "inone-openmls-migration-source-{}-{unique_suffix}.sqlcipher",
            std::process::id()
        ));
        fs::copy(&source_path, &source_copy_path)
            .expect("isolate OpenMLS 0.9.2 fixture for migration test");
        let destination_path = std::env::temp_dir().join(format!(
            "inone-openmls-migration-{}-{unique_suffix}.sqlcipher",
            std::process::id()
        ));
        let source_key = [0x31; 32];
        let destination_key = [0x72; 32];
        let room_id = b"legacy-openmls-0.9.2-room";
        let provider_room_id = serde_json::to_vec(&GroupId::from_slice(room_id))
            .expect("encode current OpenMLS provider GroupId");

        let source = open_sqlcipher(&source_copy_path, &source_key);
        let mut destination = open_sqlcipher(&destination_path, &destination_key);
        let mut destination_storage =
            SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut destination);
        destination_storage
            .run_migrations()
            .expect("initialize current provider schema");
        drop(destination_storage);

        // Seed representative room-owned application records in the same
        // source SQLCipher file as the OpenMLS 0.9.2 group. Global account
        // metadata is deliberately present but must not cross the boundary.
        let room_id_text = std::str::from_utf8(room_id).expect("fixture room ID");
        let client_schema = "
            CREATE TABLE client_rooms (room_id TEXT PRIMARY KEY, join_epoch INTEGER NOT NULL);
            CREATE TABLE client_inbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL UNIQUE, room_id TEXT NOT NULL, kind TEXT NOT NULL, body TEXT, payload BLOB, acknowledged INTEGER NOT NULL, created_at INTEGER NOT NULL, acknowledged_at INTEGER, direction TEXT NOT NULL, client_message_id TEXT);
            CREATE TABLE client_undecryptable (event_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, reason TEXT NOT NULL);
            CREATE TABLE client_desync (room_id TEXT PRIMARY KEY, reason TEXT NOT NULL);
            CREATE TABLE client_waiting_for_commit (room_id TEXT PRIMARY KEY, expected_epoch INTEGER NOT NULL, event_ids TEXT NOT NULL, updated_at INTEGER NOT NULL);
            CREATE TABLE client_commit_quarantine (room_id TEXT NOT NULL, epoch INTEGER NOT NULL, commit_hash TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(room_id, epoch, commit_hash));
            CREATE TABLE client_welcome_receipts (welcome_id INTEGER PRIMARY KEY, room_id TEXT NOT NULL, welcome BLOB NOT NULL, outcome TEXT NOT NULL, reason TEXT, created_at INTEGER NOT NULL, acked_at INTEGER);
            CREATE TABLE client_outbox (local_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, body TEXT NOT NULL, payload BLOB, seq INTEGER NOT NULL, mls_message BLOB, mls_epoch INTEGER);
            CREATE TABLE client_attachments (file_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, event_id TEXT NOT NULL UNIQUE, manifest BLOB NOT NULL, direction TEXT NOT NULL, client_message_id TEXT, created_at INTEGER NOT NULL);
            CREATE TABLE client_attachment_outbox (client_message_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, file_id TEXT NOT NULL, manifest BLOB NOT NULL, ciphertext_sha256 TEXT NOT NULL, ciphertext_size INTEGER NOT NULL, ciphertext BLOB NOT NULL, created_at INTEGER NOT NULL, uploaded INTEGER NOT NULL, mls_message BLOB, mls_epoch INTEGER);
            CREATE TABLE client_key_package_claims (room_id TEXT NOT NULL, user_id TEXT NOT NULL, claim_id TEXT NOT NULL, PRIMARY KEY(room_id, user_id, claim_id));
            CREATE TABLE client_membership_commits (operation_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, base_epoch INTEGER NOT NULL, fingerprint TEXT NOT NULL, payload BLOB NOT NULL, claim_ids TEXT NOT NULL, created_at INTEGER NOT NULL);
            CREATE TABLE client_invite_intents (operation_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, target_user_id TEXT NOT NULL, state TEXT NOT NULL, created_at INTEGER NOT NULL, is_join_request INTEGER NOT NULL);
            CREATE TABLE client_processed (event_id TEXT PRIMARY KEY);
            CREATE TABLE client_processed_room_owners (event_id TEXT PRIMARY KEY, room_id TEXT NOT NULL);
            CREATE TABLE client_meta (key TEXT PRIMARY KEY, value BLOB NOT NULL);
            CREATE TABLE client_remote_config (id INTEGER PRIMARY KEY CHECK (id = 1), etag TEXT NOT NULL, body TEXT NOT NULL, fetched_at INTEGER NOT NULL
            );";
        source
            .execute_batch(client_schema)
            .expect("create source application schema");
        destination
            .execute_batch(client_schema)
            .expect("create destination application schema");
        source
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 9)",
                [room_id_text],
            )
            .expect("seed legacy room metadata");
        source.execute(
            "INSERT INTO client_inbox (event_id, room_id, kind, body, payload, acknowledged, created_at, direction)
             VALUES (?1, ?2, 'text', 'legacy-room-message', X'0102', 1, 42, 'incoming')",
            rusqlite::params!["$legacy-migration-event", room_id_text],
        ).expect("seed legacy room inbox");
        source.execute("INSERT INTO client_undecryptable (event_id, room_id, reason) VALUES (?1, ?2, 'legacy-decrypt-error')", rusqlite::params!["$legacy-unreadable-event", room_id_text]).expect("seed undecryptable event");
        source
            .execute(
                "INSERT INTO client_desync (room_id, reason) VALUES (?1, 'legacy-desync')",
                [room_id_text],
            )
            .expect("seed desync marker");
        source.execute("INSERT INTO client_waiting_for_commit (room_id, expected_epoch, event_ids, updated_at) VALUES (?1, 10, '[\"event-a\"]', 44)", [room_id_text]).expect("seed waiting commit");
        source.execute("INSERT INTO client_commit_quarantine (room_id, epoch, commit_hash, reason, created_at) VALUES (?1, 9, 'commit-hash', 'legacy-quarantine', 45)", [room_id_text]).expect("seed quarantined commit");
        source.execute("INSERT INTO client_welcome_receipts (welcome_id, room_id, welcome, outcome, reason, created_at, acked_at) VALUES (7, ?1, X'0304', 'quarantined', 'legacy-welcome', 46, NULL)", [room_id_text]).expect("seed Welcome receipt");
        source.execute("INSERT INTO client_outbox (local_id, room_id, body, payload, seq, mls_message, mls_epoch) VALUES ('outbox-1', ?1, 'pending-send', X'0506', 3, X'0708', 9)", [room_id_text]).expect("seed outgoing message");
        source.execute("INSERT INTO client_attachments (file_id, room_id, event_id, manifest, direction, client_message_id, created_at) VALUES ('file-1', ?1, '$legacy-attachment-event', X'090a', 'incoming', NULL, 47)", [room_id_text]).expect("seed attachment");
        source.execute("INSERT INTO client_attachment_outbox (client_message_id, room_id, file_id, manifest, ciphertext_sha256, ciphertext_size, ciphertext, created_at, uploaded, mls_message, mls_epoch) VALUES ('attachment-out-1', ?1, 'file-out-1', X'0b0c', 'sha256', 2, X'0d0e', 48, 0, X'0f10', 9)", [room_id_text]).expect("seed outgoing attachment");
        source.execute("INSERT INTO client_key_package_claims (room_id, user_id, claim_id) VALUES (?1, 'user-a', 'claim-a')", [room_id_text]).expect("seed KeyPackage claim");
        source.execute("INSERT INTO client_membership_commits (operation_id, room_id, base_epoch, fingerprint, payload, claim_ids, created_at) VALUES ('membership-op', ?1, 9, 'fingerprint', X'1112', '[\"claim-a\"]', 49)", [room_id_text]).expect("seed membership journal");
        source.execute("INSERT INTO client_invite_intents (operation_id, room_id, target_user_id, state, created_at, is_join_request) VALUES ('invite-op', ?1, 'user-b', 'pending', 50, 1)", [room_id_text]).expect("seed invite intent");
        for event_id in [
            "$legacy-migration-event",
            "$legacy-unreadable-event",
            "$legacy-attachment-event",
        ] {
            source
                .execute(
                    "INSERT INTO client_processed (event_id) VALUES (?1)",
                    [event_id],
                )
                .expect("seed room processed marker");
        }
        source
            .execute(
                "INSERT INTO client_meta (key, value) VALUES ('session_tokens', X'010203')",
                [],
            )
            .expect("seed account-global session metadata");
        source.execute(
            "INSERT INTO client_remote_config (id, etag, body, fetched_at) VALUES (1, 'global-etag', '{}', 43)",
            [],
        ).expect("seed account-global remote config");

        assert!(migrate_source_group(&source, &source, room_id).is_err());

        // Force receipt persistence to fail after OpenMLS provider writes. The
        // shared SQLCipher transaction must roll the provider writes back too.
        destination
            .execute_batch(
                "CREATE TABLE inone_legacy_migration_receipts (
                    group_id BLOB PRIMARY KEY NOT NULL,
                    receipt_version INTEGER NOT NULL,
                    source_bundle_sha256 TEXT NOT NULL
                );
                CREATE TRIGGER reject_legacy_migration_receipt
                BEFORE INSERT ON inone_legacy_migration_receipts
                BEGIN
                    SELECT RAISE(ABORT, 'injected receipt persistence failure');
                END;",
            )
            .expect("install receipt failure injection");
        let failed_import = migrate_source_group(&source, &destination, room_id)
            .expect_err("receipt failure must abort the OpenMLS import transaction");
        assert!(failed_import
            .contains("persist atomic OpenMLS migration receipt and destination fingerprint"));
        let rolled_back_group = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&destination),
            &GroupId::from_slice(room_id),
        )
        .expect("inspect destination after injected receipt failure");
        assert!(
            rolled_back_group.is_none(),
            "OpenMLS writes must roll back with receipt failure"
        );
        destination
            .execute_batch("DROP TRIGGER reject_legacy_migration_receipt;")
            .expect("remove receipt failure injection");

        let receipt = migrate_source_group(&source, &destination, room_id)
            .expect("migrate and verify legacy MLS group");
        let resumed = migrate_source_group(&source, &destination, room_id)
            .expect("matching source digest and destination fingerprint must authorize resume");
        assert_eq!(resumed, receipt);
        let durable_receipt: (i64, String, i64, String, String) = destination
            .query_row(
                "SELECT receipt_version, source_bundle_sha256,
                        destination_fingerprint_version, migration_id, destination_storage_id
                 FROM inone_legacy_migration_receipts WHERE group_id = ?1",
                [room_id],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                    ))
                },
            )
            .expect("atomic import receipt must be durable");
        assert_eq!(durable_receipt.0, MIGRATION_RECEIPT_VERSION);
        assert_eq!(durable_receipt.1.len(), 64);
        assert_eq!(durable_receipt.2, DESTINATION_FINGERPRINT_VERSION);
        assert_eq!(durable_receipt.3, TEST_MIGRATION_ID);
        assert_eq!(durable_receipt.4, TEST_DESTINATION_STORAGE_ID);
        assert_eq!(receipt.group_id, room_id);
        assert_eq!(receipt.epoch, 1);
        assert_eq!(receipt.member_signature_keys.len(), 2);

        let baseline_fingerprint = destination_state_fingerprint(
            &destination,
            room_id,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID,
        )
        .expect("capture imported destination provider-state fingerprint before mutations");

        // Simulate a process/connection restart after the atomic OpenMLS import.
        // The durable receipt must survive closing the SQLCipher connection and
        // reopening the same destination file with its independent key.
        drop(destination);
        let mut destination = open_sqlcipher(&destination_path, &destination_key);
        let restarted = migrate_source_group(&source, &destination, room_id)
            .expect("versioned destination fingerprint must survive SQLCipher reopen");
        assert_eq!(restarted, receipt);

        let mismatched_destination_id =
            "cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc";
        let mismatched_transaction = destination
            .unchecked_transaction()
            .expect("begin migration-binding negative test");
        let mismatched_destination = migrate_source_group_in_transaction(
            &source,
            &destination,
            &mismatched_transaction,
            TEST_MIGRATION_ID,
            mismatched_destination_id,
            room_id,
        )
        .expect_err("receipt must not resume under another destination storage identity");
        assert!(mismatched_destination.contains("migration binding"));
        drop(mismatched_transaction);

        let mismatched_migration_id = "dddddddddddddddddddddddddddddddd";
        let mismatched_transaction = destination
            .unchecked_transaction()
            .expect("begin migration-ID negative test");
        let mismatched_migration = migrate_source_group_in_transaction(
            &source,
            &destination,
            &mismatched_transaction,
            mismatched_migration_id,
            TEST_DESTINATION_STORAGE_ID,
            room_id,
        )
        .expect_err("receipt must not resume under another migration journal ID");
        assert!(mismatched_migration.contains("migration binding"));
        drop(mismatched_transaction);

        let reopened_receipt: (i64, String, i64, String, String) = destination
            .query_row(
                "SELECT receipt_version, source_bundle_sha256,
                        destination_fingerprint_version, migration_id, destination_storage_id
                 FROM inone_legacy_migration_receipts WHERE group_id = ?1",
                [room_id],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                    ))
                },
            )
            .expect("receipt must remain readable after SQLCipher reopen");
        assert_eq!(reopened_receipt.0, durable_receipt.0);
        assert_eq!(reopened_receipt, durable_receipt);

        // Adversarially mutate a provider-owned JSON value without changing
        // its decoded meaning. A trailing JSON whitespace byte keeps OpenMLS
        // able to load the group, so resume must reach the state fingerprint
        // check rather than failing while decoding a malformed proposal.
        let (fingerprint_data_type, original_fingerprint_data): (String, Vec<u8>) = destination
            .query_row(
                "SELECT data_type, group_data FROM openmls_group_data
                 WHERE group_id = ?1 ORDER BY data_type COLLATE BINARY LIMIT 1",
                rusqlite::params![provider_room_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .expect("read a valid imported provider-owned group-data record");
        destination
            .execute(
                "UPDATE openmls_group_data
                 SET group_data = CAST(group_data || X'20' AS BLOB)
                 WHERE group_id = ?1 AND data_type = ?2",
                rusqlite::params![provider_room_id, fingerprint_data_type],
            )
            .expect("append valid JSON whitespace to provider-owned group data");
        assert_ne!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint,
            "provider-owned group-data bytes must be fingerprinted"
        );
        let tampered_resume = migrate_source_group(&source, &destination, room_id)
            .expect_err("a changed destination provider row must block migration resume");
        assert!(
            tampered_resume.contains("fingerprint mismatch"),
            "resume must reject the changed provider state at the fingerprint gate, got: {tampered_resume}"
        );
        destination
            .execute(
                "UPDATE openmls_group_data SET group_data = ?3
                 WHERE group_id = ?1 AND data_type = ?2",
                rusqlite::params![
                    provider_room_id,
                    fingerprint_data_type,
                    original_fingerprint_data
                ],
            )
            .expect("restore provider-owned group-data record");
        assert_eq!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint
        );

        let group_data_type: String = destination.query_row(
            "SELECT data_type FROM openmls_group_data WHERE group_id = ?1 ORDER BY data_type LIMIT 1",
            rusqlite::params![provider_room_id],
            |row| row.get(0),
        ).expect("imported group must have provider group-data records");
        let original_group_data: Vec<u8> = destination
            .query_row(
                "SELECT group_data FROM openmls_group_data WHERE group_id = ?1 AND data_type = ?2",
                rusqlite::params![provider_room_id, group_data_type],
                |row| row.get(0),
            )
            .expect("read imported group-data record");
        destination.execute(
            "UPDATE openmls_group_data SET group_data = X'CAFE' WHERE group_id = ?1 AND data_type = ?2",
            rusqlite::params![provider_room_id, group_data_type],
        ).expect("mutate imported group-data record");
        assert_ne!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint,
            "group-data records must be fingerprinted"
        );
        destination.execute(
            "UPDATE openmls_group_data SET group_data = ?3 WHERE group_id = ?1 AND data_type = ?2",
            rusqlite::params![provider_room_id, group_data_type, original_group_data],
        ).expect("restore imported group-data record");
        assert_eq!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint
        );

        let (own_leaf_id, original_leaf_node): (i64, Vec<u8>) = destination.query_row(
            "SELECT id, leaf_node FROM openmls_own_leaf_nodes WHERE group_id = ?1 ORDER BY id LIMIT 1",
            rusqlite::params![provider_room_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ).expect("imported group must have own leaf-node material");
        destination
            .execute(
                "UPDATE openmls_own_leaf_nodes SET leaf_node = X'CAFE' WHERE id = ?1",
                rusqlite::params![own_leaf_id],
            )
            .expect("mutate imported own leaf-node material");
        assert_ne!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint,
            "own leaf-node records must be fingerprinted"
        );
        destination
            .execute(
                "UPDATE openmls_own_leaf_nodes SET leaf_node = ?2 WHERE id = ?1",
                rusqlite::params![own_leaf_id, original_leaf_node],
            )
            .expect("restore imported own leaf-node material");
        assert_eq!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint
        );

        let (epoch_id, leaf_index, original_epoch_keys): (Vec<u8>, i64, Vec<u8>) = destination
            .query_row(
                "SELECT epoch_id, leaf_index, key_pairs FROM openmls_epoch_keys_pairs
                 WHERE group_id = ?1 ORDER BY epoch_id, leaf_index LIMIT 1",
                rusqlite::params![provider_room_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .expect("imported group must have epoch encryption key-pair records");
        destination
            .execute(
                "UPDATE openmls_epoch_keys_pairs SET key_pairs = X'CAFE'
             WHERE group_id = ?1 AND epoch_id = ?2 AND leaf_index = ?3",
                rusqlite::params![provider_room_id, epoch_id, leaf_index],
            )
            .expect("mutate imported epoch key-pair material");
        assert_ne!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint,
            "epoch encryption key-pair records must be fingerprinted"
        );
        destination
            .execute(
                "UPDATE openmls_epoch_keys_pairs SET key_pairs = ?4
             WHERE group_id = ?1 AND epoch_id = ?2 AND leaf_index = ?3",
                rusqlite::params![provider_room_id, epoch_id, leaf_index, original_epoch_keys],
            )
            .expect("restore imported epoch key-pair material");
        assert_eq!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint
        );

        let owned_key: Vec<u8> = destination
            .query_row(
                "SELECT public_key FROM inone_legacy_migration_key_ownership
             WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3
             ORDER BY public_key LIMIT 1",
                rusqlite::params![TEST_MIGRATION_ID, TEST_DESTINATION_STORAGE_ID, room_id],
                |row| row.get(0),
            )
            .expect("import must record exact group-owned encryption-key references");
        let original_key_pair: Vec<u8> = destination
            .query_row(
                "SELECT key_pair FROM openmls_encryption_keys WHERE public_key = ?1",
                rusqlite::params![owned_key],
                |row| row.get(0),
            )
            .expect("read imported group encryption key");
        destination
            .execute(
                "UPDATE openmls_encryption_keys SET key_pair = X'CAFE' WHERE public_key = ?1",
                rusqlite::params![owned_key],
            )
            .expect("mutate exact imported group encryption key");
        assert_ne!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint,
            "referenced group encryption-key bytes must be fingerprinted"
        );
        destination
            .execute(
                "UPDATE openmls_encryption_keys SET key_pair = ?2 WHERE public_key = ?1",
                rusqlite::params![owned_key, original_key_pair],
            )
            .expect("restore imported group encryption key");
        assert_eq!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .unwrap(),
            baseline_fingerprint
        );
        destination
            .execute(
                "DELETE FROM openmls_encryption_keys WHERE public_key = ?1",
                rusqlite::params![owned_key],
            )
            .expect("remove referenced group encryption key");
        assert!(destination_state_fingerprint(
            &destination,
            room_id,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID
        )
        .expect_err("missing referenced key must fail closed")
        .contains("encryption-key records are missing"));
        destination
            .execute(
                "INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair)
             VALUES (1, X'AA55', X'CAFE')",
                [],
            )
            .expect("seed unrelated provider-global encryption key");
        assert!(
            destination_state_fingerprint(
                &destination,
                room_id,
                TEST_MIGRATION_ID,
                TEST_DESTINATION_STORAGE_ID
            )
            .is_err(),
            "a missing referenced key must remain a hard failure even if unrelated keys exist"
        );
        destination
            .execute(
                "DELETE FROM openmls_encryption_keys WHERE public_key = X'AA55'",
                [],
            )
            .expect("remove unrelated provider-global encryption key");

        // Restore the exact group-owned key after the negative missing-key
        // assertions above. Later fingerprint checks must start from a valid
        // imported destination so they exercise their intended guard.
        destination
            .execute(
                "INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair)
                 VALUES (1, ?1, ?2)",
                rusqlite::params![owned_key, original_key_pair],
            )
            .expect("restore referenced group encryption key before later fingerprint checks");

        destination
            .execute_batch("CREATE TABLE openmls_unknown_future_table (id BLOB PRIMARY KEY);")
            .expect("seed unknown future provider table");
        assert!(destination_state_fingerprint(
            &destination,
            room_id,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID
        )
        .expect_err("unknown provider tables must fail closed")
        .contains("unknown OpenMLS provider table"));
        destination
            .execute_batch("DROP TABLE openmls_unknown_future_table;")
            .expect("remove unknown provider table");

        destination
            .execute_batch("PRAGMA ignore_check_constraints = ON;")
            .expect("enable unknown provider variant fixture");
        destination
            .execute(
                "INSERT INTO openmls_group_data (provider_version, group_id, data_type, group_data)
             VALUES (1, ?1, 'unknown_future_variant', X'CAFE')",
                rusqlite::params![provider_room_id],
            )
            .expect("inject unknown group-data variant");
        let unknown_group_data_error = destination_state_fingerprint(
            &destination,
            room_id,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID,
        )
        .expect_err("unknown group-data variants must fail closed");
        assert!(
            unknown_group_data_error.contains("unknown OpenMLS group-data type"),
            "unknown group-data variant must be rejected by the explicit type guard; got: {unknown_group_data_error}"
        );
        destination.execute(
            "DELETE FROM openmls_group_data WHERE group_id = ?1 AND data_type = 'unknown_future_variant'",
            rusqlite::params![provider_room_id],
        ).expect("remove unknown group-data variant");
        destination
            .execute_batch("PRAGMA ignore_check_constraints = OFF;")
            .expect("restore provider check constraints");

        // Run the same room-table copy primitive used by Client migration into
        // this exact OpenMLS destination, in one destination transaction.
        let transaction = destination
            .unchecked_transaction()
            .expect("begin combined application-state migration");
        let room_tables: &[(&str, &[&str], Option<&str>)] = &[
            ("client_rooms", &["room_id", "join_epoch"], None),
            (
                "client_inbox",
                &[
                    "event_id",
                    "room_id",
                    "kind",
                    "body",
                    "payload",
                    "acknowledged",
                    "created_at",
                    "acknowledged_at",
                    "direction",
                    "client_message_id",
                ],
                Some("seq"),
            ),
            (
                "client_undecryptable",
                &["event_id", "room_id", "reason"],
                None,
            ),
            ("client_desync", &["room_id", "reason"], None),
            (
                "client_waiting_for_commit",
                &["room_id", "expected_epoch", "event_ids", "updated_at"],
                None,
            ),
            (
                "client_commit_quarantine",
                &["room_id", "epoch", "commit_hash", "reason", "created_at"],
                None,
            ),
            (
                "client_welcome_receipts",
                &[
                    "welcome_id",
                    "room_id",
                    "welcome",
                    "outcome",
                    "reason",
                    "created_at",
                    "acked_at",
                ],
                None,
            ),
            (
                "client_outbox",
                &[
                    "local_id",
                    "room_id",
                    "body",
                    "payload",
                    "seq",
                    "mls_message",
                    "mls_epoch",
                ],
                Some("seq"),
            ),
            (
                "client_attachments",
                &[
                    "file_id",
                    "room_id",
                    "event_id",
                    "manifest",
                    "direction",
                    "client_message_id",
                    "created_at",
                ],
                None,
            ),
            (
                "client_attachment_outbox",
                &[
                    "client_message_id",
                    "room_id",
                    "file_id",
                    "manifest",
                    "ciphertext_sha256",
                    "ciphertext_size",
                    "ciphertext",
                    "created_at",
                    "uploaded",
                    "mls_message",
                    "mls_epoch",
                ],
                None,
            ),
            (
                "client_key_package_claims",
                &["room_id", "user_id", "claim_id"],
                None,
            ),
            (
                "client_membership_commits",
                &[
                    "operation_id",
                    "room_id",
                    "base_epoch",
                    "fingerprint",
                    "payload",
                    "claim_ids",
                    "created_at",
                ],
                None,
            ),
            (
                "client_invite_intents",
                &[
                    "operation_id",
                    "room_id",
                    "target_user_id",
                    "state",
                    "created_at",
                    "is_join_request",
                ],
                None,
            ),
        ];
        for (table, columns, order_by) in room_tables {
            super::super::copy_room_table(
                &source,
                &transaction,
                table,
                columns,
                *order_by,
                room_id_text,
            )
            .unwrap_or_else(|error| panic!("migrate {table}: {error}"));
        }
        for event_id in [
            "$legacy-migration-event",
            "$legacy-unreadable-event",
            "$legacy-attachment-event",
        ] {
            let processed: bool = source
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM client_processed WHERE event_id = ?1)",
                    [event_id],
                    |row| row.get(0),
                )
                .expect("inspect room processed marker");
            if processed {
                transaction
                    .execute(
                        "INSERT OR IGNORE INTO client_processed (event_id) VALUES (?1)",
                        [event_id],
                    )
                    .expect("migrate room processed marker");
            }
        }
        transaction
            .commit()
            .expect("commit combined application-state migration");

        let migrated_group: Option<MlsGroup> = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&destination),
            &GroupId::from_slice(room_id),
        )
        .expect("reload destination group after application migration");
        assert!(
            migrated_group.is_some(),
            "OpenMLS group must remain loadable beside client rows"
        );
        let migrated_body: String = destination
            .query_row(
                "SELECT body FROM client_inbox WHERE event_id = ?1",
                ["$legacy-migration-event"],
                |row| row.get(0),
            )
            .expect("verify combined destination inbox");
        assert_eq!(migrated_body, "legacy-room-message");
        for (table, expected) in [
            ("client_rooms", 1_i64),
            ("client_inbox", 1),
            ("client_undecryptable", 1),
            ("client_desync", 1),
            ("client_waiting_for_commit", 1),
            ("client_commit_quarantine", 1),
            ("client_welcome_receipts", 1),
            ("client_outbox", 1),
            ("client_attachments", 1),
            ("client_attachment_outbox", 1),
            ("client_key_package_claims", 1),
            ("client_membership_commits", 1),
            ("client_invite_intents", 1),
        ] {
            let count: i64 = destination
                .query_row(
                    &format!("SELECT COUNT(*) FROM {table} WHERE room_id = ?1"),
                    [room_id_text],
                    |row| row.get(0),
                )
                .unwrap_or_else(|error| panic!("verify migrated {table}: {error}"));
            assert_eq!(count, expected, "room-owned rows must migrate in {table}");
        }
        let processed_count: i64 = destination
            .query_row("SELECT COUNT(*) FROM client_processed", [], |row| {
                row.get(0)
            })
            .expect("verify migrated processed markers");
        assert_eq!(
            processed_count, 3,
            "only events proven to belong to this room migrate"
        );
        let migrated_payload: Vec<u8> = destination
            .query_row(
                "SELECT payload FROM client_inbox WHERE event_id = ?1",
                ["$legacy-migration-event"],
                |row| row.get(0),
            )
            .expect("verify inbox payload");
        assert_eq!(migrated_payload, vec![1, 2]);
        let migrated_attachment: Vec<u8> = destination.query_row(
            "SELECT ciphertext FROM client_attachment_outbox WHERE client_message_id = 'attachment-out-1'",
            [], |row| row.get(0),
        ).expect("verify outgoing attachment ciphertext");
        assert_eq!(migrated_attachment, vec![13, 14]);
        let global_tokens_copied: bool = destination
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM client_meta WHERE key = 'session_tokens')",
                [],
                |row| row.get(0),
            )
            .expect("verify account tokens were not copied");
        assert!(!global_tokens_copied);
        let global_config_copied: bool = destination
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM client_remote_config WHERE id = 1)",
                [],
                |row| row.get(0),
            )
            .expect("verify global remote config was not copied");
        assert!(!global_config_copied);

        let source_group = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&source),
            &GroupId::from_slice(room_id),
        )
        .expect("reload retained source group")
        .expect("source group remains present");
        assert_eq!(source_group.epoch().as_u64(), receipt.epoch);
        let mut source_members: Vec<Vec<u8>> = source_group
            .members()
            .map(|member| member.signature_key.clone())
            .collect();
        source_members.sort();
        assert_eq!(source_members, receipt.member_signature_keys);

        drop(destination);
        drop(source);
        let _ = fs::remove_file(&destination_path);
        let _ = fs::remove_file(destination_path.with_extension("sqlcipher-wal"));
        let _ = fs::remove_file(destination_path.with_extension("sqlcipher-shm"));
        let _ = fs::remove_file(&source_copy_path);
        let _ = fs::remove_file(source_copy_path.with_extension("sqlcipher-wal"));
        let _ = fs::remove_file(source_copy_path.with_extension("sqlcipher-shm"));
    }

    #[test]
    fn migration_transaction_process_kill_child() {
        let Ok(stage) = std::env::var("INONE_MLS_MIGRATION_PROCESS_KILL_STAGE") else {
            return;
        };
        let source_path = PathBuf::from(
            std::env::var_os("INONE_MLS_MIGRATION_PROCESS_KILL_SOURCE").expect("child source path"),
        );
        let destination_path = PathBuf::from(
            std::env::var_os("INONE_MLS_MIGRATION_PROCESS_KILL_DESTINATION")
                .expect("child destination path"),
        );
        let source = open_sqlcipher(&source_path, &[0x31; 32]);
        let room_id = "legacy-openmls-0.9.2-room";
        seed_test_room_application_state(&source, room_id);
        let mut destination = open_sqlcipher(&destination_path, &[0x74; 32]);
        let mut storage =
            SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut destination);
        storage
            .run_migrations()
            .expect("initialize child destination provider");
        drop(storage);
        create_test_room_application_schema(&destination);

        let transaction = destination
            .unchecked_transaction()
            .expect("begin child combined migration transaction");
        migrate_source_group_in_transaction(
            &source,
            &destination,
            &transaction,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID,
            b"legacy-openmls-0.9.2-room",
        )
        .expect("stage child MLS import");
        super::super::copy_room_client_state_in_transaction(
            &source,
            &destination,
            &transaction,
            room_id,
        )
        .expect("stage every child room-owned application table");
        if stage == "after_application_copy_before_commit" {
            std::process::abort();
        }
        transaction
            .commit()
            .expect("commit child combined migration");
        if stage == "after_combined_commit" {
            std::process::abort();
        }
        panic!("unknown migration transaction process-kill stage {stage}");
    }

    #[test]
    fn migration_transaction_rolls_back_or_commits_after_real_process_termination() {
        use std::process::Command;

        let fixture_path = PathBuf::from(
            std::env::var_os("INONE_OPENMLS_092_FIXTURE")
                .expect("CI must provide an isolated OpenMLS 0.9.2 fixture"),
        );
        for stage in [
            "after_mls_provider_store_before_receipt",
            "after_receipt_before_application_copy",
            "after_application_copy_before_commit",
            "after_combined_commit",
        ] {
            let suffix = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("system clock")
                .as_nanos();
            let source_path = std::env::temp_dir().join(format!(
                "inone-mls-kill-source-{}-{suffix}.sqlcipher",
                std::process::id()
            ));
            let destination_path = std::env::temp_dir().join(format!(
                "inone-mls-kill-destination-{}-{suffix}.sqlcipher",
                std::process::id()
            ));
            fs::copy(&fixture_path, &source_path)
                .expect("copy OpenMLS 0.9.2 fixture for child process");

            let status = Command::new(std::env::current_exe().expect("current test executable"))
                .arg("migration_transaction_process_kill_child")
                .arg("--nocapture")
                .env("INONE_MLS_MIGRATION_PROCESS_KILL_STAGE", stage)
                .env("INONE_MLS_MIGRATION_PROCESS_KILL_SOURCE", &source_path)
                .env(
                    "INONE_MLS_MIGRATION_PROCESS_KILL_DESTINATION",
                    &destination_path,
                )
                .status()
                .expect("spawn migration transaction child process");
            assert!(!status.success(), "child process must terminate at {stage}");

            let source = open_sqlcipher(&source_path, &[0x31; 32]);
            let destination = open_sqlcipher(&destination_path, &[0x74; 32]);
            let group = MlsGroup::load(
                &SqliteStorageProvider::<JsonCodec, &Connection>::new(&destination),
                &GroupId::from_slice(b"legacy-openmls-0.9.2-room"),
            )
            .expect("inspect destination after process termination");
            let committed = stage == "after_combined_commit";
            assert_eq!(
                group.is_some(),
                committed,
                "MLS group must commit only after the combined transaction commits at {stage}"
            );
            let receipt_table_exists: bool = destination.query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'inone_legacy_migration_receipts')",
                [],
                |row| row.get(0),
            ).expect("inspect migration receipt schema after process termination");
            assert_eq!(
                receipt_table_exists, committed,
                "receipt schema must share the MLS transaction at {stage}"
            );
            let application_rows: i64 = destination
                .query_row(
                    "SELECT COUNT(*) FROM client_rooms WHERE room_id = 'legacy-openmls-0.9.2-room'",
                    [],
                    |row| row.get(0),
                )
                .expect("inspect application rows after process termination");
            assert_eq!(
                application_rows,
                if committed { 1 } else { 0 },
                "application rows must share the MLS transaction at {stage}"
            );
            for table in [
                "client_inbox",
                "client_processed_room_owners",
                "client_outbox",
                "client_attachments",
                "client_attachment_outbox",
                "client_undecryptable",
                "client_desync",
                "client_waiting_for_commit",
                "client_commit_quarantine",
                "client_welcome_receipts",
                "client_membership_commits",
                "client_invite_intents",
                "client_key_package_claims",
            ] {
                let sql = format!(
                    "SELECT COUNT(*) FROM {table} WHERE room_id = 'legacy-openmls-0.9.2-room'"
                );
                let count: i64 = destination
                    .query_row(&sql, [], |row| row.get(0))
                    .expect("inspect room table after child process termination");
                assert_eq!(
                    count,
                    if committed { 1 } else { 0 },
                    "table {table} must be atomic at {stage}"
                );
            }
            let processed_count: i64 = destination
                .query_row("SELECT COUNT(*) FROM client_processed", [], |row| {
                    row.get(0)
                })
                .expect("inspect processed-event marker after child process termination");
            assert_eq!(processed_count, if committed { 3 } else { 0 });
            let destination_global_count: i64 = destination
                .query_row("SELECT COUNT(*) FROM client_meta", [], |row| row.get(0))
                .expect("inspect destination account-global state");
            assert_eq!(destination_global_count, 0);
            let source_group = MlsGroup::load(
                &SqliteStorageProvider::<JsonCodec, &Connection>::new(&source),
                &GroupId::from_slice(b"legacy-openmls-0.9.2-room"),
            )
            .expect("inspect retained legacy source after process termination");
            assert!(
                source_group.is_some(),
                "source group must survive every interrupted import"
            );

            drop(destination);
            drop(source);
            let _ = fs::remove_file(&source_path);
            let _ = fs::remove_file(source_path.with_extension("sqlcipher-wal"));
            let _ = fs::remove_file(source_path.with_extension("sqlcipher-shm"));
            let _ = fs::remove_file(&destination_path);
            let _ = fs::remove_file(destination_path.with_extension("sqlcipher-wal"));
            let _ = fs::remove_file(destination_path.with_extension("sqlcipher-shm"));
        }
    }

    #[test]
    fn refuses_unowned_destination_keys_and_orphaned_key_ownership_rows() {
        let fixture_path = PathBuf::from(
            std::env::var_os("INONE_OPENMLS_092_FIXTURE")
                .expect("CI must provide an isolated OpenMLS 0.9.2 fixture"),
        );
        let suffix = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let source_path = std::env::temp_dir().join(format!(
            "inone-mls-unowned-source-{}-{suffix}.sqlcipher",
            std::process::id()
        ));
        let orphan_destination_path = std::env::temp_dir().join(format!(
            "inone-mls-orphan-destination-{}-{suffix}.sqlcipher",
            std::process::id()
        ));
        let collision_destination_path = std::env::temp_dir().join(format!(
            "inone-mls-key-collision-destination-{}-{suffix}.sqlcipher",
            std::process::id()
        ));
        fs::copy(&fixture_path, &source_path).expect("copy isolated OpenMLS 0.9.2 fixture");
        let source = open_sqlcipher(&source_path, &[0x31; 32]);
        let room_id = b"legacy-openmls-0.9.2-room";

        let mut orphan_destination = open_sqlcipher(&orphan_destination_path, &[0x75; 32]);
        let mut storage =
            SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut orphan_destination);
        storage
            .run_migrations()
            .expect("initialize orphan destination provider");
        drop(storage);
        let setup = orphan_destination
            .unchecked_transaction()
            .expect("begin orphan ownership setup");
        ensure_receipt_schema(&setup).expect("create migration ownership schema");
        setup
            .execute(
                "INSERT INTO inone_legacy_migration_key_ownership
                (migration_id, destination_storage_id, group_id, public_key)
             VALUES (?1, ?2, ?3, X'010203')",
                rusqlite::params![TEST_MIGRATION_ID, TEST_DESTINATION_STORAGE_ID, room_id],
            )
            .expect("seed orphaned key ownership row");
        setup.commit().expect("commit orphan ownership fixture");
        let transaction = orphan_destination
            .unchecked_transaction()
            .expect("begin orphan ownership migration attempt");
        let orphan_error = migrate_source_group_in_transaction(
            &source,
            &orphan_destination,
            &transaction,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID,
            room_id,
        )
        .expect_err("orphaned ownership rows must block group import");
        assert!(orphan_error.contains("ownership rows without a matching group receipt"));
        drop(transaction);
        let orphan_group = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&orphan_destination),
            &GroupId::from_slice(room_id),
        )
        .expect("inspect orphan destination group");
        assert!(orphan_group.is_none());

        let (provider_version, public_key, key_pair): (i64, Vec<u8>, Vec<u8>) = source
            .query_row(
                "SELECT provider_version, public_key, key_pair
                 FROM openmls_encryption_keys ORDER BY public_key LIMIT 1",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .expect("read source group encryption key for collision fixture");
        let mut collision_destination = open_sqlcipher(&collision_destination_path, &[0x76; 32]);
        let mut storage =
            SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut collision_destination);
        storage
            .run_migrations()
            .expect("initialize key-collision destination provider");
        drop(storage);
        collision_destination
            .execute(
                "INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair)
             VALUES (?1, ?2, ?3)",
                rusqlite::params![provider_version, public_key, key_pair],
            )
            .expect("seed pre-existing unowned destination encryption key");
        let transaction = collision_destination
            .unchecked_transaction()
            .expect("begin key-collision migration attempt");
        let collision_error = migrate_source_group_in_transaction(
            &source,
            &collision_destination,
            &transaction,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID,
            room_id,
        )
        .expect_err("pre-existing unowned key must block imported group");
        assert!(collision_error
            .contains("pre-existing OpenMLS encryption key has unresolved ownership"));
        drop(transaction);
        let collision_group = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&collision_destination),
            &GroupId::from_slice(room_id),
        )
        .expect("inspect key-collision destination group");
        assert!(collision_group.is_none());
        let preserved_key: Vec<u8> = collision_destination
            .query_row(
                "SELECT key_pair FROM openmls_encryption_keys WHERE public_key = ?1",
                [&public_key],
                |row| row.get(0),
            )
            .expect("verify pre-existing unowned key was not replaced");
        assert_eq!(preserved_key, key_pair);

        let source_group = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&source),
            &GroupId::from_slice(room_id),
        )
        .expect("verify legacy source remains authoritative");
        assert!(source_group.is_some());

        drop(collision_destination);
        drop(orphan_destination);
        drop(source);
        for path in [
            &source_path,
            &orphan_destination_path,
            &collision_destination_path,
        ] {
            let _ = fs::remove_file(path);
            let _ = fs::remove_file(path.with_extension("sqlcipher-wal"));
            let _ = fs::remove_file(path.with_extension("sqlcipher-shm"));
        }
    }

    #[test]
    fn openmls_group_and_room_application_rows_share_one_atomic_transaction() {
        let source_path = PathBuf::from(
            std::env::var_os("INONE_OPENMLS_092_FIXTURE")
                .expect("CI must provide an isolated OpenMLS 0.9.2 fixture"),
        );
        let unique_suffix = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let source_copy_path = std::env::temp_dir().join(format!(
            "inone-openmls-atomic-source-{}-{unique_suffix}.sqlcipher",
            std::process::id()
        ));
        fs::copy(&source_path, &source_copy_path)
            .expect("isolate OpenMLS 0.9.2 fixture for atomic test");
        let destination_path = std::env::temp_dir().join(format!(
            "inone-openmls-atomic-room-{}-{unique_suffix}.sqlcipher",
            std::process::id()
        ));
        let source_key = [0x31; 32];
        let destination_key = [0x73; 32];
        let room_id = b"legacy-openmls-0.9.2-room";
        let room_id_text = std::str::from_utf8(room_id).expect("fixture room ID");

        let source = open_sqlcipher(&source_copy_path, &source_key);
        let mut destination = open_sqlcipher(&destination_path, &destination_key);
        let mut storage =
            SqliteStorageProvider::<JsonCodec, &mut Connection>::new(&mut destination);
        storage
            .run_migrations()
            .expect("initialize current provider");
        drop(storage);

        seed_test_room_application_state(&source, room_id_text);
        create_test_room_application_schema(&destination);
        destination
            .execute_batch(
                "CREATE TRIGGER reject_room_application_copy
                 BEFORE INSERT ON client_attachment_outbox
                 BEGIN
                    SELECT RAISE(ABORT, 'injected application copy failure');
                 END;",
            )
            .expect("install late application-copy failure injection");

        // MLS import and application copy share the caller's destination
        // transaction. A failure in the application half must roll back the
        // already-imported group, key ownership manifest and durable receipt.
        let transaction = destination
            .unchecked_transaction()
            .expect("begin combined migration transaction");
        migrate_source_group_in_transaction(
            &source,
            &destination,
            &transaction,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID,
            room_id,
        )
        .expect("stage MLS import inside combined transaction");
        let application_error = super::super::copy_room_client_state_in_transaction(
            &source,
            &destination,
            &transaction,
            room_id_text,
        )
        .expect_err("injected late application-table copy must abort combined transaction");
        assert!(application_error.contains("injected application copy failure"));
        drop(transaction);

        let rolled_back_group = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&destination),
            &GroupId::from_slice(room_id),
        )
        .expect("inspect group after combined transaction rollback");
        assert!(
            rolled_back_group.is_none(),
            "MLS import must roll back with application copy"
        );
        let receipt_table_exists: bool = destination.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'inone_legacy_migration_receipts')",
            [],
            |row| row.get(0),
        ).expect("inspect rolled-back receipt table");
        assert!(
            !receipt_table_exists,
            "receipt schema and rows must roll back with MLS import"
        );
        for table in [
            "client_rooms",
            "client_processed_room_owners",
            "client_inbox",
            "client_outbox",
            "client_attachments",
            "client_attachment_outbox",
        ] {
            let sql = format!("SELECT COUNT(*) FROM {table} WHERE room_id = ?1");
            let count: i64 = destination
                .query_row(&sql, [room_id_text], |row| row.get(0))
                .expect("verify room application rollback");
            assert_eq!(
                count, 0,
                "application table {table} must roll back with MLS"
            );
        }
        let processed_count: i64 = destination
            .query_row("SELECT COUNT(*) FROM client_processed", [], |row| {
                row.get(0)
            })
            .expect("verify processed-event rollback");
        assert_eq!(processed_count, 0);

        destination
            .execute_batch("DROP TRIGGER reject_room_application_copy;")
            .expect("remove application failure injection");
        let transaction = destination
            .unchecked_transaction()
            .expect("begin successful combined migration transaction");
        let receipt = migrate_source_group_in_transaction(
            &source,
            &destination,
            &transaction,
            TEST_MIGRATION_ID,
            TEST_DESTINATION_STORAGE_ID,
            room_id,
        )
        .expect("stage MLS import for successful combined transaction");
        super::super::copy_room_client_state_in_transaction(
            &source,
            &destination,
            &transaction,
            room_id_text,
        )
        .expect("copy every room-owned application table in the MLS transaction");
        transaction
            .commit()
            .expect("commit MLS and application state together");

        let committed_group = MlsGroup::load(
            &SqliteStorageProvider::<JsonCodec, &Connection>::new(&destination),
            &GroupId::from_slice(room_id),
        )
        .expect("load committed MLS group");
        assert!(committed_group.is_some());
        for table in [
            "client_rooms",
            "client_processed_room_owners",
            "client_inbox",
            "client_outbox",
            "client_attachments",
            "client_attachment_outbox",
            "client_undecryptable",
            "client_desync",
            "client_waiting_for_commit",
            "client_commit_quarantine",
            "client_welcome_receipts",
            "client_membership_commits",
            "client_invite_intents",
            "client_key_package_claims",
        ] {
            let sql = format!("SELECT COUNT(*) FROM {table} WHERE room_id = ?1");
            let count: i64 = destination
                .query_row(&sql, [room_id_text], |row| row.get(0))
                .expect("verify committed room application state");
            assert_eq!(count, 1, "application table {table} must commit with MLS");
        }
        let processed_count: i64 = destination
            .query_row(
                "SELECT COUNT(*) FROM client_processed WHERE event_id IN ('event-1', 'event-2', 'prejoin-event')",
                [],
                |row| row.get(0),
            )
            .expect("verify both committed processed-event markers");
        assert_eq!(processed_count, 3);
        let processed_owner: String = destination
            .query_row(
                "SELECT room_id FROM client_processed_room_owners WHERE event_id = 'prejoin-event'",
                [],
                |row| row.get(0),
            )
            .expect("verify pre-join processed-event owner was copied");
        assert_eq!(processed_owner, room_id_text);
        let durable_receipt: (i64, i64, String, String, String) = destination
            .query_row(
                "SELECT receipt_version, destination_fingerprint_version, destination_state_sha256,
                    migration_id, destination_storage_id
             FROM inone_legacy_migration_receipts WHERE group_id = ?1",
                [room_id],
                |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                    ))
                },
            )
            .expect("verify durable fingerprint receipt");
        assert_eq!(durable_receipt.0, MIGRATION_RECEIPT_VERSION);
        assert_eq!(durable_receipt.1, DESTINATION_FINGERPRINT_VERSION);
        assert_eq!(durable_receipt.2.len(), 64);
        assert_eq!(durable_receipt.3, TEST_MIGRATION_ID);
        assert_eq!(durable_receipt.4, TEST_DESTINATION_STORAGE_ID);
        assert_eq!(receipt.group_id, room_id);

        // Account-global identity and token state stays in its original
        // account database; it is never copied into the organization store.
        let destination_global_count: i64 = destination
            .query_row("SELECT COUNT(*) FROM client_meta", [], |row| row.get(0))
            .expect("verify account-global state was not copied");
        assert_eq!(destination_global_count, 0);
        let source_global_count: i64 = source.query_row(
            "SELECT COUNT(*) FROM client_meta WHERE key IN ('session_tokens', 'account_identity')",
            [],
            |row| row.get(0),
        ).expect("verify account-global token remains at source");
        assert_eq!(source_global_count, 2);

        drop(destination);
        drop(source);
        let _ = fs::remove_file(&destination_path);
        let _ = fs::remove_file(destination_path.with_extension("sqlcipher-wal"));
        let _ = fs::remove_file(destination_path.with_extension("sqlcipher-shm"));
        let _ = fs::remove_file(&source_copy_path);
        let _ = fs::remove_file(source_copy_path.with_extension("sqlcipher-wal"));
        let _ = fs::remove_file(source_copy_path.with_extension("sqlcipher-shm"));
    }
}
