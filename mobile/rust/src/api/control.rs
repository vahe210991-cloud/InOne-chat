use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use flutter_rust_bridge::frb;
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use zeroize::{Zeroize, Zeroizing};

use mls_client::{BoundOrganizationStorageGrant, OrganizationStorageGrant};

use crate::secure_store::PlatformKeyStore;

const CONTROL_SCHEMA_VERSION: &str = "5";
const MAX_PENDING_PAYLOAD_BYTES: usize = 1_048_576;
const MAX_PENDING_OPERATIONS: usize = 256;
const MAX_ROOMS_PER_OPERATION: usize = 10_000;

static ACTIVE_CONTROL_IDENTITIES: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

struct ControlIdentityReservation {
    identity: String,
}

impl Drop for ControlIdentityReservation {
    fn drop(&mut self) {
        let active = ACTIVE_CONTROL_IDENTITIES.get_or_init(|| Mutex::new(HashSet::new()));
        active
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .remove(&self.identity);
    }
}

fn reserve_control_identity(identity: &str) -> Result<ControlIdentityReservation, String> {
    let active = ACTIVE_CONTROL_IDENTITIES.get_or_init(|| Mutex::new(HashSet::new()));
    let mut active = active
        .lock()
        .map_err(|error| format!("control identity reservation lock: {error}"))?;
    if !active.insert(identity.to_string()) {
        return Err("account control store is already open for this user/device".to_string());
    }
    Ok(ControlIdentityReservation {
        identity: identity.to_string(),
    })
}

fn validated_control_identity(user_id: &str, device_id: &str) -> Result<String, String> {
    if user_id.trim().is_empty()
        || user_id.chars().any(char::is_control)
        || device_id.trim().is_empty()
        || device_id.contains('/')
        || device_id.chars().any(char::is_control)
    {
        return Err("invalid account control identity".to_string());
    }
    Ok(format!("{user_id}/{device_id}"))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn normalized_control_directory(directory: &str) -> Result<PathBuf, String> {
    let path = Path::new(directory);
    if !path.is_absolute() {
        return Err("control database directory must be an absolute app-private path".to_string());
    }
    std::fs::create_dir_all(path)
        .map_err(|error| format!("create control database directory: {error}"))?;
    let root = std::fs::canonicalize(path)
        .map_err(|error| format!("canonicalize control database directory: {error}"))?;
    if !root.is_dir() {
        return Err("control database root is not a directory".to_string());
    }
    let control = root.join("control");
    std::fs::create_dir_all(&control)
        .map_err(|error| format!("create isolated control directory: {error}"))?;
    let canonical_control = std::fs::canonicalize(&control)
        .map_err(|error| format!("canonicalize isolated control directory: {error}"))?;
    if !canonical_control.starts_with(&root) || !canonical_control.is_dir() {
        return Err("isolated control directory escaped the app-private root".to_string());
    }
    Ok(canonical_control)
}

fn control_database_path(directory: &Path, storage_id: &str) -> PathBuf {
    directory.join(format!("control-{storage_id}.sqlcipher"))
}

fn open_control_database(
    path: &Path,
    mut key: [u8; 32],
    initialize: bool,
) -> Result<Connection, String> {
    let existed = path.exists();
    if initialize == existed {
        return Err(
            "control database initialization state does not match the filesystem".to_string(),
        );
    }
    let connection = Connection::open(path)
        .map_err(|error| format!("open account control SQLCipher database: {error}"))?;
    let key_hex = Zeroizing::new(hex(&key));
    key.zeroize();
    let mut pragma_key = format!("x'{}'", key_hex.as_str());
    let key_result = connection.pragma_update(None, "key", &pragma_key);
    pragma_key.zeroize();
    key_result.map_err(|error| format!("unlock account control SQLCipher database: {error}"))?;
    connection
        .query_row("SELECT count(*) FROM sqlite_master", [], |row| {
            row.get::<_, i64>(0)
        })
        .map_err(|error| format!("verify account control SQLCipher database key: {error}"))?;
    connection
        .busy_timeout(std::time::Duration::from_secs(5))
        .map_err(|error| format!("set control database busy timeout: {error}"))?;

    if initialize {
        connection.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = FULL;
             PRAGMA secure_delete = ON;
             PRAGMA foreign_keys = ON;
             CREATE TABLE control_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
             CREATE TABLE organization_purge_tombstones (
               operation_id TEXT PRIMARY KEY,
               org_id TEXT NOT NULL,
               action TEXT NOT NULL CHECK (action IN ('member_leave', 'member_remove')),
               state TEXT NOT NULL CHECK (state = 'awaiting_device_purge'),
               room_ids_json TEXT NOT NULL,
               created_at INTEGER NOT NULL,
               payload_hash TEXT NOT NULL,
               received_at INTEGER NOT NULL
             );
             CREATE TABLE organization_scope_denials (
               org_id TEXT PRIMARY KEY,
               operation_id TEXT NOT NULL UNIQUE REFERENCES organization_purge_tombstones(operation_id),
               reason TEXT NOT NULL,
               created_at INTEGER NOT NULL
             );
             CREATE INDEX organization_purge_tombstones_created
               ON organization_purge_tombstones(created_at, operation_id);
             CREATE TABLE organization_database_catalog (
               org_id TEXT PRIMARY KEY,
               storage_id TEXT NOT NULL UNIQUE,
               state TEXT NOT NULL CHECK (state IN ('provisioning', 'ready', 'purging')),
               created_at INTEGER NOT NULL,
               updated_at INTEGER NOT NULL
             );
             CREATE TABLE organization_migration_journal (
               migration_id TEXT PRIMARY KEY,
               org_id TEXT NOT NULL,
               source_storage_id TEXT NOT NULL,
               destination_storage_id TEXT NOT NULL,
               state TEXT NOT NULL CHECK (state IN ('planned', 'copying', 'verifying', 'cutover_pending_source_purge', 'committed', 'failed', 'superseded_by_purge')),
               checkpoint TEXT NOT NULL,
               updated_at INTEGER NOT NULL
             );
             CREATE INDEX organization_migration_journal_org
               ON organization_migration_journal(org_id, updated_at);
             CREATE TABLE organization_room_catalog (
               room_id TEXT PRIMARY KEY,
               org_id TEXT NOT NULL,
               storage_id TEXT NOT NULL,
               updated_at INTEGER NOT NULL,
               FOREIGN KEY (org_id) REFERENCES organization_database_catalog(org_id) ON DELETE CASCADE
             );
             CREATE INDEX organization_room_catalog_storage
               ON organization_room_catalog(storage_id, room_id);
             CREATE TABLE organization_room_discovery (
               room_id TEXT PRIMARY KEY,
               org_id TEXT NOT NULL,
               discovered_at INTEGER NOT NULL
             );
             CREATE INDEX organization_room_discovery_org
               ON organization_room_discovery(org_id, discovered_at);
             INSERT INTO control_meta(key, value) VALUES ('schema_version', '5');",
        ).map_err(|error| format!("initialize account control schema: {error}"))?;
    } else {
        let required_tables: i64 = connection.query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
             AND name IN ('control_meta', 'organization_purge_tombstones', 'organization_scope_denials')",
            [], |row| row.get(0),
        ).map_err(|error| format!("verify account control tables: {error}"))?;
        if required_tables != 3 {
            return Err(
                "account control database is incomplete; refusing schema reconstruction"
                    .to_string(),
            );
        }
        let version: String = connection
            .query_row(
                "SELECT value FROM control_meta WHERE key = 'schema_version'",
                [],
                |row| row.get(0),
            )
            .map_err(|error| format!("read account control schema version: {error}"))?;
        if version == "1" {
            let transaction = connection
                .unchecked_transaction()
                .map_err(|error| format!("begin account control schema migration: {error}"))?;
            transaction.execute_batch(
                "CREATE TABLE organization_database_catalog (
                   org_id TEXT PRIMARY KEY, storage_id TEXT NOT NULL UNIQUE,
                   state TEXT NOT NULL CHECK (state IN ('provisioning', 'ready', 'purging')),
                   created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
                 );
                 CREATE TABLE organization_migration_journal (
                   migration_id TEXT PRIMARY KEY, org_id TEXT NOT NULL,
                   source_storage_id TEXT NOT NULL, destination_storage_id TEXT NOT NULL,
                   state TEXT NOT NULL CHECK (state IN ('planned', 'copying', 'verifying', 'committed', 'failed')),
                   checkpoint TEXT NOT NULL, updated_at INTEGER NOT NULL
                 );
                 CREATE INDEX organization_migration_journal_org ON organization_migration_journal(org_id, updated_at);
                 UPDATE control_meta SET value = '2' WHERE key = 'schema_version';"
            ).map_err(|error| format!("migrate account control schema to v2: {error}"))?;
            transaction.commit().map_err(|error| {
                format!("commit account control schema migration to v2: {error}")
            })?;
        }
        let current_version: String = connection
            .query_row(
                "SELECT value FROM control_meta WHERE key = 'schema_version'",
                [],
                |row| row.get(0),
            )
            .map_err(|error| format!("read migrated account control schema version: {error}"))?;
        if current_version == "2" {
            let transaction = connection.unchecked_transaction().map_err(|error| {
                format!("begin account control schema migration to v3: {error}")
            })?;
            transaction.execute_batch(
                "CREATE TABLE organization_room_catalog (
                   room_id TEXT PRIMARY KEY,
                   org_id TEXT NOT NULL,
                   storage_id TEXT NOT NULL,
                   updated_at INTEGER NOT NULL,
                   FOREIGN KEY (org_id) REFERENCES organization_database_catalog(org_id) ON DELETE CASCADE
                 );
                 CREATE INDEX organization_room_catalog_storage ON organization_room_catalog(storage_id, room_id);
                 UPDATE control_meta SET value = '3' WHERE key = 'schema_version';"
            ).map_err(|error| format!("migrate account control schema to v3: {error}"))?;
            transaction.commit().map_err(|error| {
                format!("commit account control schema migration to v3: {error}")
            })?;
        }
        let current_version: String = connection
            .query_row(
                "SELECT value FROM control_meta WHERE key = 'schema_version'",
                [],
                |row| row.get(0),
            )
            .map_err(|error| format!("read account control schema version: {error}"))?;
        if current_version == "3" {
            let transaction = connection.unchecked_transaction().map_err(|error| {
                format!("begin account control schema migration to v4: {error}")
            })?;
            transaction.execute_batch(
                "CREATE TABLE organization_room_discovery (
                   room_id TEXT PRIMARY KEY,
                   org_id TEXT NOT NULL,
                   discovered_at INTEGER NOT NULL
                 );
                 CREATE INDEX organization_room_discovery_org ON organization_room_discovery(org_id, discovered_at);
                 UPDATE control_meta SET value = '4' WHERE key = 'schema_version';"
            ).map_err(|error| format!("migrate account control schema to v4: {error}"))?;
            transaction.commit().map_err(|error| {
                format!("commit account control schema migration to v4: {error}")
            })?;
        } else if current_version != "4" && current_version != CONTROL_SCHEMA_VERSION {
            return Err("unsupported account control schema version".to_string());
        }
        let latest_version: String = connection
            .query_row(
                "SELECT value FROM control_meta WHERE key = 'schema_version'",
                [],
                |row| row.get(0),
            )
            .map_err(|error| format!("read account control schema version before v5: {error}"))?;
        if latest_version == "4" {
            let transaction = connection.unchecked_transaction().map_err(|error| {
                format!("begin account control schema migration to v5: {error}")
            })?;
            transaction
                .execute_batch(
                    "DROP INDEX IF EXISTS organization_migration_journal_org;
                 ALTER TABLE organization_migration_journal
                   RENAME TO organization_migration_journal_v4;
                 CREATE TABLE organization_migration_journal (
                   migration_id TEXT PRIMARY KEY,
                   org_id TEXT NOT NULL,
                   source_storage_id TEXT NOT NULL,
                   destination_storage_id TEXT NOT NULL,
                   state TEXT NOT NULL CHECK (state IN (
                     'planned', 'copying', 'verifying',
                     'cutover_pending_source_purge', 'committed',
                     'failed', 'superseded_by_purge'
                   )),
                   checkpoint TEXT NOT NULL,
                   updated_at INTEGER NOT NULL
                 );
                 INSERT INTO organization_migration_journal
                   (migration_id, org_id, source_storage_id, destination_storage_id,
                    state, checkpoint, updated_at)
                 SELECT migration_id, org_id, source_storage_id, destination_storage_id,
                        state, checkpoint, updated_at
                   FROM organization_migration_journal_v4;
                 DROP TABLE organization_migration_journal_v4;
                 CREATE INDEX organization_migration_journal_org
                   ON organization_migration_journal(org_id, updated_at);
                 UPDATE control_meta SET value = '5' WHERE key = 'schema_version';",
                )
                .map_err(|error| format!("migrate account control schema to v5: {error}"))?;
            transaction.commit().map_err(|error| {
                format!("commit account control schema migration to v5: {error}")
            })?;
        } else if latest_version != CONTROL_SCHEMA_VERSION {
            return Err("unsupported account control schema version".to_string());
        }
        let organization_tables: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
                 AND name IN ('organization_database_catalog', 'organization_migration_journal', 'organization_room_catalog', 'organization_room_discovery')",
                [],
                |row| row.get(0),
            )
            .map_err(|error| format!("verify organization storage catalog tables: {error}"))?;
        if organization_tables != 4 {
            return Err("organization storage catalog is incomplete".to_string());
        }
        connection
            .execute_batch(
                "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = FULL;
             PRAGMA secure_delete = ON;
             PRAGMA foreign_keys = ON;",
            )
            .map_err(|error| format!("configure account control database: {error}"))?;
    }
    Ok(connection)
}

struct PendingPurge {
    operation_id: String,
    org_id: String,
    action: String,
    room_ids_json: String,
    created_at: i64,
    payload_hash: String,
}

fn parse_pending_operations(source: &str) -> Result<Vec<PendingPurge>, String> {
    if source.len() > MAX_PENDING_PAYLOAD_BYTES {
        return Err("pending organization purge payload exceeds the size limit".to_string());
    }
    let value: Value = serde_json::from_str(source)
        .map_err(|_| "pending organization purge payload is not valid JSON".to_string())?;
    // The authenticated GET /org-purges/pending endpoint returns
    // { "operations": [...] }. Keep bare arrays for internal fixtures, but
    // reject every other envelope instead of silently treating it as empty.
    let operations_value = match &value {
        Value::Array(_) => &value,
        Value::Object(object) => object.get("operations").ok_or_else(|| {
            "pending organization purge response has no operations array".to_string()
        })?,
        _ => {
            return Err(
                "pending organization purge payload must be an array or server response object"
                    .to_string(),
            )
        }
    };
    let operations = operations_value
        .as_array()
        .ok_or_else(|| "pending organization purge operations must be an array".to_string())?;
    if operations.len() > MAX_PENDING_OPERATIONS {
        return Err("too many pending organization purge operations".to_string());
    }
    let mut seen = HashSet::new();
    let mut parsed = Vec::with_capacity(operations.len());
    for operation in operations {
        let operation_id = operation
            .get("operationId")
            .and_then(Value::as_str)
            .filter(|value| {
                (16..=128).contains(&value.len())
                    && value
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
            })
            .ok_or_else(|| "pending purge has an invalid operationId".to_string())?
            .to_string();
        if !seen.insert(operation_id.clone()) {
            return Err("pending purge payload contains a duplicate operationId".to_string());
        }
        let org_id = operation
            .get("orgId")
            .and_then(Value::as_str)
            .filter(|value| {
                !value.trim().is_empty()
                    && value.len() <= 256
                    && !value.chars().any(char::is_control)
            })
            .ok_or_else(|| "pending purge has an invalid orgId".to_string())?
            .to_string();
        let action = operation
            .get("action")
            .and_then(Value::as_str)
            .filter(|value| matches!(*value, "member_leave" | "member_remove"))
            .ok_or_else(|| "pending purge has an invalid action".to_string())?
            .to_string();
        if operation.get("state").and_then(Value::as_str) != Some("awaiting_device_purge") {
            return Err("only server-pending device purge operations may be recorded".to_string());
        }
        let created_at = operation
            .get("createdAt")
            .and_then(Value::as_i64)
            .filter(|value| *value > 0)
            .ok_or_else(|| "pending purge has an invalid createdAt".to_string())?;
        let raw_rooms = operation
            .get("roomIds")
            .and_then(Value::as_array)
            .ok_or_else(|| "pending purge roomIds must be an array".to_string())?;
        if raw_rooms.len() > MAX_ROOMS_PER_OPERATION {
            return Err("pending purge contains too many room IDs".to_string());
        }
        let mut room_ids = Vec::with_capacity(raw_rooms.len());
        let mut unique_rooms = HashSet::new();
        for room in raw_rooms {
            let room_id = room
                .as_str()
                .filter(|value| {
                    !value.trim().is_empty()
                        && value.len() <= 255
                        && !value.chars().any(char::is_control)
                })
                .ok_or_else(|| "pending purge contains an invalid room ID".to_string())?
                .to_string();
            if !unique_rooms.insert(room_id.clone()) {
                return Err("pending purge contains a duplicate room ID".to_string());
            }
            room_ids.push(room_id);
        }
        room_ids.sort();
        let canonical = json!({
            "operationId": operation_id.clone(),
            "orgId": org_id.clone(),
            "action": action.clone(),
            "state": "awaiting_device_purge",
            "roomIds": room_ids.clone(),
            "createdAt": created_at
        });
        let canonical_json = serde_json::to_string(&canonical)
            .map_err(|_| "could not canonicalize pending purge".to_string())?;
        let payload_hash = hex(&Sha256::digest(canonical_json.as_bytes()));
        let room_ids_json = serde_json::to_string(&room_ids)
            .map_err(|_| "could not serialize pending purge room IDs".to_string())?;
        parsed.push(PendingPurge {
            operation_id,
            org_id,
            action,
            room_ids_json,
            created_at,
            payload_hash,
        });
    }
    Ok(parsed)
}

/// Isolated encrypted account-control storage. No MLS Client, OpenMLS provider,
/// room map, or legacy content database is reachable through this type.
#[frb(opaque)]
pub struct ControlStore {
    database: Mutex<Connection>,
    _identity_reservation: ControlIdentityReservation,
    storage_id: String,
    database_path: String,
}

impl ControlStore {
    /// Internal persistence primitive. It is deliberately excluded from FRB:
    /// Dart must never be able to manufacture "server-pending" tombstones.
    /// Only the authenticated Rust control flow may call this method.
    #[frb(ignore)]
    pub fn record_pending_organization_purges_json(
        &self,
        operations_json: String,
    ) -> Result<(), String> {
        let operations = parse_pending_operations(&operations_json)?;
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin control tombstone transaction: {error}"))?;
        let received_at = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(i64::MAX as u128) as i64;

        for operation in operations {
            let existing: Option<(String, String, String)> = transaction.query_row(
                "SELECT org_id, action, payload_hash FROM organization_purge_tombstones WHERE operation_id = ?1",
                [&operation.operation_id], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            ).optional().map_err(|error| format!("read existing purge tombstone: {error}"))?;
            if let Some((org_id, action, payload_hash)) = existing {
                if org_id != operation.org_id
                    || action != operation.action
                    || payload_hash != operation.payload_hash
                {
                    return Err(
                        "server reused a purge operationId with conflicting immutable data"
                            .to_string(),
                    );
                }
            } else {
                let existing_denial: Option<String> = transaction
                    .query_row(
                        "SELECT operation_id FROM organization_scope_denials WHERE org_id = ?1",
                        [&operation.org_id],
                        |row| row.get(0),
                    )
                    .optional()
                    .map_err(|error| format!("read existing organization deny marker: {error}"))?;
                if existing_denial
                    .as_deref()
                    .is_some_and(|value| value != operation.operation_id)
                {
                    return Err(
                        "organization already has a different durable purge deny marker"
                            .to_string(),
                    );
                }
                transaction.execute(
                    "INSERT INTO organization_purge_tombstones
                     (operation_id, org_id, action, state, room_ids_json, created_at, payload_hash, received_at)
                     VALUES (?1, ?2, ?3, 'awaiting_device_purge', ?4, ?5, ?6, ?7)",
                    params![operation.operation_id, operation.org_id, operation.action, operation.room_ids_json,
                        operation.created_at, operation.payload_hash, received_at],
                ).map_err(|error| format!("persist organization purge tombstone: {error}"))?;
            }
            transaction.execute(
                "INSERT OR IGNORE INTO organization_scope_denials(org_id, operation_id, reason, created_at)
                 VALUES (?1, ?2, 'organization_purge_pending', ?3)",
                params![operation.org_id, operation.operation_id, operation.created_at],
            ).map_err(|error| format!("persist organization scope deny marker: {error}"))?;
            let bound_operation: String = transaction
                .query_row(
                    "SELECT operation_id FROM organization_scope_denials WHERE org_id = ?1",
                    [&operation.org_id],
                    |row| row.get(0),
                )
                .map_err(|error| format!("verify organization scope deny marker: {error}"))?;
            if bound_operation != operation.operation_id {
                return Err(
                    "organization deny marker is bound to a different purge operation".to_string(),
                );
            }
        }
        transaction
            .commit()
            .map_err(|error| format!("commit organization purge tombstones: {error}"))?;
        Ok(())
    }

    pub fn pending_organization_purges_json(&self) -> Result<String, String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let mut statement = database
            .prepare(
                "SELECT operation_id, org_id, action, state, room_ids_json, created_at
             FROM organization_purge_tombstones ORDER BY created_at, operation_id",
            )
            .map_err(|error| format!("prepare local purge tombstone read: {error}"))?;
        let rows = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, String>(4)?,
                    row.get::<_, i64>(5)?,
                ))
            })
            .map_err(|error| format!("query local purge tombstones: {error}"))?;
        let mut operations = Vec::new();
        for row in rows {
            let (operation_id, org_id, action, state, room_ids_json, created_at) =
                row.map_err(|error| format!("decode local purge tombstone: {error}"))?;
            let room_ids: Value = serde_json::from_str(&room_ids_json)
                .map_err(|error| format!("decode stored purge room IDs: {error}"))?;
            if !room_ids.is_array() {
                return Err("stored purge room IDs are corrupt".to_string());
            }
            operations.push(json!({
                "operationId": operation_id, "orgId": org_id, "action": action,
                "state": state, "roomIds": room_ids, "createdAt": created_at
            }));
        }
        serde_json::to_string(&operations)
            .map_err(|error| format!("serialize local purge tombstones: {error}"))
    }

    /// Clears a local tombstone only after the authenticated server ACK succeeds.
    #[frb(ignore)]
    pub fn clear_completed_organization_purge(&self, operation_id: String) -> Result<(), String> {
        if operation_id.len() < 16
            || operation_id.len() > 128
            || !operation_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("invalid organization purge operation ID".to_string());
        }
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin completed purge cleanup: {error}"))?;
        let org_id: Option<String> = transaction
            .query_row(
                "SELECT org_id FROM organization_purge_tombstones WHERE operation_id = ?1",
                [&operation_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("read completed purge tombstone: {error}"))?;
        let Some(org_id) = org_id else {
            return Err("organization purge tombstone does not exist".to_string());
        };
        let marker: Option<String> = transaction
            .query_row(
                "SELECT operation_id FROM organization_scope_denials WHERE org_id = ?1",
                [&org_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("verify completed purge deny marker: {error}"))?;
        if marker.as_deref() != Some(operation_id.as_str()) {
            return Err(
                "organization purge deny marker does not match completed operation".to_string(),
            );
        }
        transaction
            .execute(
                "DELETE FROM organization_scope_denials WHERE org_id = ?1 AND operation_id = ?2",
                rusqlite::params![org_id, operation_id],
            )
            .map_err(|error| format!("clear completed organization deny marker: {error}"))?;
        transaction
            .execute(
                "DELETE FROM organization_purge_tombstones WHERE operation_id = ?1",
                [&operation_id],
            )
            .map_err(|error| format!("clear completed organization purge tombstone: {error}"))?;
        transaction
            .commit()
            .map_err(|error| format!("commit completed purge cleanup: {error}"))?;
        Ok(())
    }

    #[frb(ignore)]
    pub fn is_organization_denied(&self, org_id: String) -> Result<bool, String> {
        if org_id.trim().is_empty() || org_id.chars().any(char::is_control) {
            return Err("invalid organization scope identifier".to_string());
        }
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        database
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_scope_denials WHERE org_id = ?1)",
                [&org_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("check organization deny marker: {error}"))
    }

    /// Reserves an opaque per-organization database identity in the encrypted control catalog.
    /// The returned ID is random and must be used for both the database filename and key alias.
    #[frb(ignore)]
    pub fn reserve_organization_storage(&self, org_id: String) -> Result<String, String> {
        if org_id.trim().is_empty() || org_id.len() > 256 || org_id.chars().any(char::is_control) {
            return Err("invalid organization storage identity".to_string());
        }
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin organization storage reservation: {error}"))?;
        let denied: bool = transaction
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_scope_denials WHERE org_id = ?1)",
                [&org_id],
                |row| row.get(0),
            )
            .map_err(|error| {
                format!("check organization deny marker before storage reservation: {error}")
            })?;
        if denied {
            return Err("organization storage is denied by a pending purge barrier".to_string());
        }
        let existing: Option<(String, String)> = transaction
            .query_row(
                "SELECT storage_id, state FROM organization_database_catalog WHERE org_id = ?1",
                [&org_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(|error| format!("read organization storage catalog: {error}"))?;
        if let Some((storage_id, state)) = existing {
            if state == "purging" {
                return Err("organization storage is being purged".to_string());
            }
            if !matches!(state.as_str(), "provisioning" | "ready") {
                return Err("organization storage catalog has an invalid state".to_string());
            }
            transaction
                .commit()
                .map_err(|error| format!("finish organization storage lookup: {error}"))?;
            return Ok(storage_id);
        }
        let mut random_id = [0u8; 32];
        getrandom::fill(&mut random_id)
            .map_err(|error| format!("generate opaque organization storage ID: {error}"))?;
        let storage_id = hex(&random_id);
        random_id.zeroize();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(i64::MAX as u128) as i64;
        transaction
            .execute(
                "INSERT INTO organization_database_catalog(org_id, storage_id, state, created_at, updated_at)
                 VALUES (?1, ?2, 'provisioning', ?3, ?3)",
                params![org_id, storage_id, now],
            )
            .map_err(|error| format!("persist organization storage reservation: {error}"))?;
        transaction
            .commit()
            .map_err(|error| format!("commit organization storage reservation: {error}"))?;
        Ok(storage_id)
    }

    /// Promotes a database only after its SQLCipher file and key have been created and verified.
    #[frb(ignore)]
    pub fn mark_organization_storage_ready(
        &self,
        org_id: String,
        storage_id: String,
    ) -> Result<(), String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let changed = database
            .execute(
                "UPDATE organization_database_catalog SET state = 'ready', updated_at = ?3
                 WHERE org_id = ?1 AND storage_id = ?2 AND state IN ('provisioning', 'ready')
                   AND NOT EXISTS (
                       SELECT 1 FROM organization_scope_denials WHERE org_id = ?1
                   )",
                params![
                    org_id,
                    storage_id,
                    std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .unwrap_or_default()
                        .as_millis()
                        .min(i64::MAX as u128) as i64
                ],
            )
            .map_err(|error| format!("mark organization database ready: {error}"))?;
        if changed != 1 {
            return Err(
                "organization storage reservation is missing or no longer writable".to_string(),
            );
        }
        Ok(())
    }

    /// Returns only a fully provisioned organization storage identity.
    #[frb(ignore)]
    pub fn ready_organization_storage_id(&self, org_id: String) -> Result<String, String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        database
            .query_row(
                "SELECT storage_id FROM organization_database_catalog
                 WHERE org_id = ?1 AND state = 'ready'
                   AND NOT EXISTS (
                       SELECT 1 FROM organization_scope_denials WHERE org_id = ?1
                   )",
                [&org_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("read ready organization storage: {error}"))?
            .ok_or_else(|| "organization database is not provisioned and ready".to_string())
    }

    /// Records organization rooms returned by the authenticated server room directory.
    /// Discovery rows are hints only and never authorize opening a local database.
    #[frb(ignore)]
    pub fn record_organization_room_discovery_json(
        &self,
        inventory_json: String,
    ) -> Result<(), String> {
        if inventory_json.len() > 2_097_152 {
            return Err("organization room inventory exceeds the size limit".to_string());
        }
        let value: Value = serde_json::from_str(&inventory_json)
            .map_err(|_| "organization room inventory is invalid JSON".to_string())?;
        let rooms = value
            .as_array()
            .ok_or_else(|| "organization room inventory must be an array".to_string())?;
        if rooms.len() > 10_000 {
            return Err("organization room inventory is too large".to_string());
        }
        let mut parsed = Vec::with_capacity(rooms.len());
        let mut seen = HashSet::new();
        for room in rooms {
            let room_id = room
                .get("roomId")
                .and_then(Value::as_str)
                .filter(|value| {
                    !value.trim().is_empty()
                        && value.len() <= 255
                        && !value.chars().any(char::is_control)
                })
                .ok_or_else(|| {
                    "organization room inventory contains an invalid room ID".to_string()
                })?;
            let org_id = room
                .get("orgId")
                .and_then(Value::as_str)
                .filter(|value| {
                    !value.trim().is_empty()
                        && value.len() <= 256
                        && !value.chars().any(char::is_control)
                })
                .ok_or_else(|| {
                    "organization room inventory contains an invalid organization ID".to_string()
                })?;
            if !seen.insert(room_id.to_string()) {
                return Err("organization room inventory contains duplicate room IDs".to_string());
            }
            parsed.push((room_id.to_string(), org_id.to_string()));
        }
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin organization room discovery update: {error}"))?;
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(i64::MAX as u128) as i64;
        transaction
            .execute("DELETE FROM organization_room_discovery", [])
            .map_err(|error| format!("replace organization room discovery snapshot: {error}"))?;
        for (room_id, org_id) in parsed {
            let existing: Option<String> = transaction
                .query_row(
                    "SELECT org_id FROM organization_room_catalog WHERE room_id = ?1",
                    [&room_id],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|error| format!("check ready room binding during discovery: {error}"))?;
            if let Some(bound_org) = existing {
                if bound_org != org_id {
                    return Err(
                        "server room inventory conflicts with an existing local room binding"
                            .to_string(),
                    );
                }
            }
            transaction.execute(
                "INSERT INTO organization_room_discovery(room_id, org_id, discovered_at)
                 VALUES (?1, ?2, ?3)
                 ON CONFLICT(room_id) DO UPDATE SET org_id = excluded.org_id, discovered_at = excluded.discovered_at",
                params![room_id, org_id, now]
            ).map_err(|error| format!("persist discovered organization room: {error}"))?;
        }
        transaction
            .commit()
            .map_err(|error| format!("commit organization room discovery: {error}"))?;
        Ok(())
    }

    #[frb(ignore)]
    pub fn organization_room_discovery_json(&self) -> Result<String, String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let mut statement = database.prepare(
            "SELECT room_id, org_id, discovered_at FROM organization_room_discovery ORDER BY org_id, room_id"
        ).map_err(|error| format!("prepare organization room discovery read: {error}"))?;
        let rows = statement
            .query_map([], |row| {
                Ok(json!({
                    "roomId": row.get::<_, String>(0)?, "orgId": row.get::<_, String>(1)?,
                    "discoveredAt": row.get::<_, i64>(2)?
                }))
            })
            .map_err(|error| format!("query organization room discovery: {error}"))?;
        let mut result = Vec::new();
        for row in rows {
            result.push(row.map_err(|error| format!("decode discovered room: {error}"))?);
        }
        serde_json::to_string(&result)
            .map_err(|error| format!("serialize organization room discovery: {error}"))
    }

    /// Persist a room mapping only after server-authenticated scope and ready catalog binding.
    #[frb(ignore)]
    pub fn record_organization_room_binding(
        &self,
        room_id: String,
        org_id: String,
        storage_id: String,
    ) -> Result<(), String> {
        if room_id.trim().is_empty()
            || room_id.len() > 255
            || room_id.chars().any(char::is_control)
            || org_id.trim().is_empty()
            || org_id.len() > 256
            || org_id.chars().any(char::is_control)
            || storage_id.len() != 64
            || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit())
        {
            return Err("invalid organization room catalog binding".to_string());
        }
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin organization room catalog update: {error}"))?;
        let ready: bool = transaction.query_row(
            "SELECT EXISTS(SELECT 1 FROM organization_database_catalog WHERE org_id = ?1 AND storage_id = ?2 AND state = 'ready')
             AND NOT EXISTS(SELECT 1 FROM organization_scope_denials WHERE org_id = ?1)",
            params![org_id, storage_id], |row| row.get(0)
        ).map_err(|error| format!("verify ready organization catalog binding: {error}"))?;
        if !ready {
            return Err(
                "organization room cannot be catalogued without a ready, non-denied store"
                    .to_string(),
            );
        }
        let existing: Option<(String, String)> = transaction
            .query_row(
                "SELECT org_id, storage_id FROM organization_room_catalog WHERE room_id = ?1",
                [&room_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(|error| format!("read existing organization room binding: {error}"))?;
        if let Some((old_org, old_storage)) = existing {
            if old_org != org_id || old_storage != storage_id {
                return Err(
                    "room already has a conflicting organization storage binding".to_string(),
                );
            }
        } else {
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis()
                .min(i64::MAX as u128) as i64;
            transaction.execute(
                "INSERT INTO organization_room_catalog(room_id, org_id, storage_id, updated_at) VALUES (?1, ?2, ?3, ?4)",
                params![room_id, org_id, storage_id, now]
            ).map_err(|error| format!("persist organization room binding: {error}"))?;
        }
        transaction
            .commit()
            .map_err(|error| format!("commit organization room binding: {error}"))?;
        Ok(())
    }

    /// Durable hints only; every row must be revalidated against the authenticated server on startup.
    #[frb(ignore)]
    pub fn organization_room_catalog_json(&self) -> Result<String, String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let mut statement = database.prepare(
            "SELECT room_id, org_id, storage_id FROM organization_room_catalog ORDER BY storage_id, room_id"
        ).map_err(|error| format!("prepare organization room catalog read: {error}"))?;
        let rows = statement
            .query_map([], |row| {
                Ok(json!({
                    "roomId": row.get::<_, String>(0)?, "orgId": row.get::<_, String>(1)?,
                    "storageId": row.get::<_, String>(2)?
                }))
            })
            .map_err(|error| format!("query organization room catalog: {error}"))?;
        let mut bindings = Vec::new();
        for row in rows {
            bindings
                .push(row.map_err(|error| format!("decode organization room binding: {error}"))?);
        }
        serde_json::to_string(&bindings)
            .map_err(|error| format!("serialize organization room catalog: {error}"))
    }

    /// Binds a server-authenticated room grant to a ready opaque storage ID.
    /// The ID is read only from the encrypted control catalog, never from Flutter.
    /// Returns a canonical app-private database path without opening or creating the DB.
    #[frb(ignore)]
    pub fn bind_ready_organization_storage(
        &self,
        grant: OrganizationStorageGrant,
    ) -> Result<(BoundOrganizationStorageGrant, String), String> {
        let org_id = grant.organization_id().to_string();
        if org_id.trim().is_empty() || org_id.len() > 256 || org_id.chars().any(char::is_control) {
            return Err("invalid server organization scope".to_string());
        }

        let storage_id = self.ready_organization_storage_id(org_id)?;
        if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("organization catalog contains an invalid opaque storage ID".to_string());
        }

        let control_path = Path::new(&self.database_path);
        let root = control_path
            .parent()
            .and_then(Path::parent)
            .ok_or_else(|| {
                "control database is outside the app-private storage root".to_string()
            })?;
        let organization_directory = root.join("organizations");
        std::fs::create_dir_all(&organization_directory)
            .map_err(|error| format!("create organization database directory: {error}"))?;
        let canonical_root = std::fs::canonicalize(root)
            .map_err(|error| format!("canonicalize app-private storage root: {error}"))?;
        let canonical_directory = std::fs::canonicalize(&organization_directory)
            .map_err(|error| format!("canonicalize organization database directory: {error}"))?;
        if !canonical_directory.starts_with(&canonical_root) || !canonical_directory.is_dir() {
            return Err("organization database directory escaped app-private storage".to_string());
        }

        let database_path = canonical_directory
            .join(format!("org-{storage_id}.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        let bound = grant.bind_catalog_storage_id(&storage_id)?;
        Ok((bound, database_path))
    }

    /// Binds an authenticated organization grant to a durable provisioning reservation.
    /// This does not make the database routable; only the ready state can do that.
    #[frb(ignore)]
    pub fn bind_provisioning_organization_storage(
        &self,
        grant: OrganizationStorageGrant,
    ) -> Result<(BoundOrganizationStorageGrant, String), String> {
        let org_id = grant.organization_id().to_string();
        if org_id.trim().is_empty() || org_id.len() > 256 || org_id.chars().any(char::is_control) {
            return Err("invalid server organization scope".to_string());
        }
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let row: Option<(String, String)> = database
            .query_row(
                "SELECT storage_id, state FROM organization_database_catalog WHERE org_id = ?1
             AND NOT EXISTS (SELECT 1 FROM organization_scope_denials WHERE org_id = ?1)",
                [&org_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(|error| format!("read organization provisioning reservation: {error}"))?;
        let (storage_id, state) = row.ok_or_else(|| {
            "organization provisioning reservation is missing or denied".to_string()
        })?;
        if state != "provisioning" {
            return Err("organization storage is not in the provisioning state".to_string());
        }
        if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("organization catalog contains an invalid opaque storage ID".to_string());
        }
        drop(database);

        let control_path = Path::new(&self.database_path);
        let root = control_path
            .parent()
            .and_then(Path::parent)
            .ok_or_else(|| {
                "control database is outside the app-private storage root".to_string()
            })?;
        let organization_directory = root.join("organizations");
        std::fs::create_dir_all(&organization_directory)
            .map_err(|error| format!("create organization database directory: {error}"))?;
        let canonical_root = std::fs::canonicalize(root)
            .map_err(|error| format!("canonicalize app-private storage root: {error}"))?;
        let canonical_directory = std::fs::canonicalize(&organization_directory)
            .map_err(|error| format!("canonicalize organization database directory: {error}"))?;
        if !canonical_directory.starts_with(&canonical_root) || !canonical_directory.is_dir() {
            return Err("organization database directory escaped app-private storage".to_string());
        }
        let database_path = canonical_directory.join(format!("org-{storage_id}.sqlcipher"));
        if let Ok(metadata) = std::fs::symlink_metadata(&database_path) {
            if !metadata.is_file() || metadata.file_type().is_symlink() {
                return Err(
                    "provisioning database path must be a regular file, not a symlink".to_string(),
                );
            }
        }
        let bound = grant.bind_catalog_storage_id(&storage_id)?;
        Ok((bound, database_path.to_string_lossy().into_owned()))
    }

    /// Starts a durable, resumable migration journal. It does not copy or delete data.
    #[frb(ignore)]
    pub fn begin_organization_migration(
        &self,
        org_id: String,
        source_storage_id: String,
        destination_storage_id: String,
        checkpoint_json: String,
    ) -> Result<String, String> {
        if org_id.trim().is_empty()
            || org_id.len() > 256
            || org_id.chars().any(char::is_control)
            || source_storage_id.trim().is_empty()
            || source_storage_id.len() > 256
            || source_storage_id.chars().any(char::is_control)
            || destination_storage_id.len() != 64
            || !destination_storage_id
                .bytes()
                .all(|byte| byte.is_ascii_hexdigit())
            || source_storage_id == destination_storage_id
            || checkpoint_json.len() > 65_536
        {
            return Err("invalid organization migration identity or checkpoint".to_string());
        }
        let checkpoint: Value = serde_json::from_str(&checkpoint_json)
            .map_err(|_| "organization migration checkpoint is invalid JSON".to_string())?;
        if !checkpoint.is_object() {
            return Err("organization migration checkpoint must be a JSON object".to_string());
        }
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin organization migration journal: {error}"))?;
        let denied: bool = transaction
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_scope_denials WHERE org_id = ?1)",
                [&org_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("check migration purge barrier: {error}"))?;
        if denied {
            return Err("organization migration is blocked by a purge barrier".to_string());
        }
        let destination_valid: bool = transaction
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_database_catalog
             WHERE org_id = ?1 AND storage_id = ?2 AND state = 'provisioning')",
                params![org_id, destination_storage_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("verify migration destination reservation: {error}"))?;
        if !destination_valid {
            return Err(
                "organization migration destination is not a provisioning reservation".to_string(),
            );
        }
        let active: bool = transaction
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_migration_journal
             WHERE org_id = ?1 AND state IN ('planned', 'copying', 'verifying', 'cutover_pending_source_purge'))",
                [&org_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("check active organization migration: {error}"))?;
        if active {
            return Err("an organization migration is already active".to_string());
        }
        let failed: bool = transaction
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_migration_journal
                 WHERE org_id = ?1 AND state = 'failed')",
                [&org_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("check failed organization migration: {error}"))?;
        if failed {
            return Err(
                "a failed organization migration requires explicit recovery or purge before retry"
                    .to_string(),
            );
        }
        let mut random_id = [0u8; 16];
        getrandom::fill(&mut random_id)
            .map_err(|error| format!("generate migration operation ID: {error}"))?;
        let migration_id = hex(&random_id);
        random_id.zeroize();
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(i64::MAX as u128) as i64;
        transaction.execute(
            "INSERT INTO organization_migration_journal
             (migration_id, org_id, source_storage_id, destination_storage_id, state, checkpoint, updated_at)
             VALUES (?1, ?2, ?3, ?4, 'planned', ?5, ?6)",
            params![migration_id, org_id, source_storage_id, destination_storage_id, checkpoint_json, now],
        ).map_err(|error| format!("persist organization migration plan: {error}"))?;
        transaction
            .commit()
            .map_err(|error| format!("commit organization migration plan: {error}"))?;
        Ok(migration_id)
    }

    /// Atomically makes a fully verified destination routable and commits its room bindings.
    /// Source rows deliberately remain intact until this atomic catalog cutover is durable.
    /// They are removed afterward, with this journal state driving crash recovery.
    #[frb(ignore)]
    #[rustfmt::skip]
    pub fn commit_organization_migration(
        &self,
        migration_id: String,
        org_id: String,
        destination_storage_id: String,
        room_bindings_json: String,
        checkpoint_json: String,
    ) -> Result<(), String> {
        if migration_id.len() != 32
            || !migration_id.bytes().all(|byte| byte.is_ascii_hexdigit())
            || org_id.trim().is_empty()
            || org_id.len() > 256
            || org_id.chars().any(char::is_control)
            || destination_storage_id.len() != 64
            || !destination_storage_id.bytes().all(|byte| byte.is_ascii_hexdigit())
            || room_bindings_json.len() > 2_097_152
            || checkpoint_json.len() > 65_536
        {
            return Err("invalid organization migration commit input".to_string());
        }
        let bindings: Value = serde_json::from_str(&room_bindings_json)
            .map_err(|_| "organization migration room bindings are invalid JSON".to_string())?;
        let rows = bindings
            .as_array()
            .filter(|rows| !rows.is_empty() && rows.len() <= MAX_ROOMS_PER_OPERATION)
            .ok_or_else(|| "organization migration requires a bounded non-empty room list".to_string())?;
        let checkpoint: Value = serde_json::from_str(&checkpoint_json)
            .map_err(|_| "organization migration checkpoint is invalid JSON".to_string())?;
        if !checkpoint.is_object() {
            return Err("organization migration checkpoint must be a JSON object".to_string());
        }
        let mut room_ids = Vec::with_capacity(rows.len());
        let mut seen = HashSet::new();
        for row in rows {
            let room_id = row
                .as_str()
                .filter(|value| {
                    !value.trim().is_empty()
                        && value.len() <= 255
                        && !value.chars().any(char::is_control)
                })
                .ok_or_else(|| "organization migration contains an invalid room ID".to_string())?;
            if !seen.insert(room_id.to_string()) {
                return Err("organization migration contains duplicate room IDs".to_string());
            }
            room_ids.push(room_id.to_string());
        }

        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin atomic organization migration commit: {error}"))?;
        let migration: Option<(String, String)> = transaction
            .query_row(
                "SELECT source_storage_id, destination_storage_id
                 FROM organization_migration_journal
                 WHERE migration_id = ?1 AND org_id = ?2 AND state = 'verifying'",
                params![migration_id, org_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(|error| format!("verify organization migration journal: {error}"))?;
        let (source_storage_id, journal_destination) = migration
            .ok_or_else(|| "organization migration is not in the verifying state".to_string())?;
        if journal_destination != destination_storage_id
            || source_storage_id == destination_storage_id
        {
            return Err("organization migration journal does not match its destination".to_string());
        }
        let denied: bool = transaction
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_scope_denials WHERE org_id = ?1)",
                [&org_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("check organization migration purge barrier: {error}"))?;
        if denied {
            return Err("organization migration commit is blocked by a purge barrier".to_string());
        }
        let destination_reserved: bool = transaction
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM organization_database_catalog
                 WHERE org_id = ?1 AND storage_id = ?2 AND state = 'provisioning')",
                params![org_id, destination_storage_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("verify organization migration destination reservation: {error}"))?;
        if !destination_reserved {
            return Err("organization migration destination is not reserved for provisioning".to_string());
        }

        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(i64::MAX as u128) as i64;
        for room_id in room_ids {
            let existing: Option<(String, String)> = transaction
                .query_row(
                    "SELECT org_id, storage_id FROM organization_room_catalog WHERE room_id = ?1",
                    [&room_id],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(|error| format!("read existing migration room binding: {error}"))?;
            match existing {
                Some((existing_org, existing_storage))
                    if existing_org != org_id
                        || (existing_storage != source_storage_id
                            && existing_storage != destination_storage_id) =>
                {
                    return Err("organization migration conflicts with an existing room binding".to_string());
                }
                Some(_) => {
                    transaction.execute(
                        "UPDATE organization_room_catalog
                         SET org_id = ?2, storage_id = ?3, updated_at = ?4
                         WHERE room_id = ?1",
                        params![room_id, org_id, destination_storage_id, now],
                    ).map_err(|error| format!("switch migrated organization room binding: {error}"))?;
                }
                None => {
                    transaction.execute(
                        "INSERT INTO organization_room_catalog(room_id, org_id, storage_id, updated_at)
                         VALUES (?1, ?2, ?3, ?4)",
                        params![room_id, org_id, destination_storage_id, now],
                    ).map_err(|error| format!("insert migrated organization room binding: {error}"))?;
                }
            }
        }
        let promoted = transaction.execute(
            "UPDATE organization_database_catalog SET state = 'ready', updated_at = ?3
             WHERE org_id = ?1 AND storage_id = ?2 AND state = 'provisioning'",
            params![org_id, destination_storage_id, now],
        ).map_err(|error| format!("promote verified organization migration destination: {error}"))?;
        if promoted != 1 {
            return Err("organization migration destination changed before commit".to_string());
        }
        let committed = transaction.execute(
            "UPDATE organization_migration_journal
             SET state = 'cutover_pending_source_purge', checkpoint = ?2, updated_at = ?3
             WHERE migration_id = ?1 AND state = 'verifying'",
            params![migration_id, checkpoint_json, now],
        ).map_err(|error| format!("commit organization migration journal: {error}"))?;
        if committed != 1 {
            return Err("organization migration journal changed before commit".to_string());
        }
        transaction
            .commit()
            .map_err(|error| format!("commit atomic organization migration cutover: {error}"))?;
        Ok(())
    }

    /// Finalizes a cutover only after every legacy source room has been purged and verified absent.
    /// Until this transition commits, startup recovery must keep the migration visible.
    #[frb(ignore)]
    pub fn finalize_organization_migration_source_purge(
        &self,
        migration_id: String,
        checkpoint_json: String,
    ) -> Result<(), String> {
        if migration_id.len() != 32
            || !migration_id.bytes().all(|byte| byte.is_ascii_hexdigit())
            || checkpoint_json.len() > 65_536
        {
            return Err("invalid organization migration finalization input".to_string());
        }
        let checkpoint: Value = serde_json::from_str(&checkpoint_json).map_err(|_| {
            "organization migration finalization checkpoint is invalid JSON".to_string()
        })?;
        if checkpoint.get("phase").and_then(Value::as_str) != Some("committed") {
            return Err(
                "organization migration finalization requires a committed checkpoint".to_string(),
            );
        }
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let changed = database
            .execute(
                "UPDATE organization_migration_journal
                 SET state = 'committed', checkpoint = ?2, updated_at = ?3
                 WHERE migration_id = ?1 AND state = 'cutover_pending_source_purge'",
                params![
                    migration_id,
                    checkpoint_json,
                    std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .unwrap_or_default()
                        .as_millis()
                        .min(i64::MAX as u128) as i64
                ],
            )
            .map_err(|error| format!("finalize organization migration source purge: {error}"))?;
        if changed != 1 {
            return Err(
                "organization migration is not awaiting source-purge finalization".to_string(),
            );
        }
        Ok(())
    }

    /// Advances a migration only through the explicit forward-only state machine.
    #[frb(ignore)]
    pub fn advance_organization_migration(
        &self,
        migration_id: String,
        expected_state: String,
        next_state: String,
        checkpoint_json: String,
    ) -> Result<(), String> {
        if migration_id.len() != 32
            || !migration_id.bytes().all(|byte| byte.is_ascii_hexdigit())
            || checkpoint_json.len() > 65_536
        {
            return Err("invalid organization migration transition".to_string());
        }
        let checkpoint: Value = serde_json::from_str(&checkpoint_json)
            .map_err(|_| "organization migration checkpoint is invalid JSON".to_string())?;
        if !checkpoint.is_object() {
            return Err("organization migration checkpoint must be a JSON object".to_string());
        }
        let allowed = matches!(
            (expected_state.as_str(), next_state.as_str()),
            ("planned", "copying")
                | ("copying", "verifying")
                | ("planned", "failed")
                | ("copying", "failed")
                | ("verifying", "failed")
        );
        if !allowed {
            return Err("organization migration transition is not allowed".to_string());
        }
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let changed = database.execute(
            "UPDATE organization_migration_journal SET state = ?3, checkpoint = ?4, updated_at = ?5
             WHERE migration_id = ?1 AND state = ?2
               AND NOT EXISTS (SELECT 1 FROM organization_scope_denials d
                 WHERE d.org_id = organization_migration_journal.org_id)",
            params![
                migration_id, expected_state, next_state, checkpoint_json,
                std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default().as_millis().min(i64::MAX as u128) as i64
            ],
        ).map_err(|error| format!("advance organization migration journal: {error}"))?;
        if changed != 1 {
            return Err(
                "organization migration state changed, is missing, or is blocked by purge"
                    .to_string(),
            );
        }
        Ok(())
    }

    /// Prevents ordinary provisioning from promoting a destination left by an interrupted or failed migration.
    #[frb(ignore)]
    #[rustfmt::skip]
    pub fn organization_migration_requires_recovery(
        &self,
        org_id: String,
    ) -> Result<bool, String> {
        if org_id.trim().is_empty()
            || org_id.len() > 256
            || org_id.chars().any(char::is_control)
        {
            return Err("invalid organization migration lookup identity".to_string());
        }
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        database
            .query_row(
                "SELECT EXISTS(
                    SELECT 1 FROM organization_migration_journal
                    WHERE org_id = ?1 AND state IN ('planned', 'copying', 'verifying', 'cutover_pending_source_purge', 'failed')
                )",
                [&org_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("check interrupted organization migration: {error}"))
    }

    /// Returns non-terminal migration records for deterministic startup recovery.
    #[frb(ignore)]
    pub fn pending_organization_migrations_json(&self) -> Result<String, String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let mut statement = database.prepare(
            "SELECT migration_id, org_id, source_storage_id, destination_storage_id, state, checkpoint, updated_at
             FROM organization_migration_journal
             WHERE state IN ('planned', 'copying', 'verifying', 'cutover_pending_source_purge')
             ORDER BY updated_at, migration_id"
        ).map_err(|error| format!("prepare pending organization migrations: {error}"))?;
        let rows = statement
            .query_map([], |row| {
                Ok(json!({
                    "migrationId": row.get::<_, String>(0)?,
                    "orgId": row.get::<_, String>(1)?,
                    "sourceStorageId": row.get::<_, String>(2)?,
                    "destinationStorageId": row.get::<_, String>(3)?,
                    "state": row.get::<_, String>(4)?,
                    "checkpoint": row.get::<_, String>(5)?,
                    "updatedAt": row.get::<_, i64>(6)?
                }))
            })
            .map_err(|error| format!("query pending organization migrations: {error}"))?;
        let mut migrations = Vec::new();
        for row in rows {
            migrations.push(
                row.map_err(|error| format!("decode pending organization migration: {error}"))?,
            );
        }
        serde_json::to_string(&migrations)
            .map_err(|error| format!("serialize pending organization migrations: {error}"))
    }

    /// A purge barrier prevents new opens while physical deletion is in progress.
    #[frb(ignore)]
    pub fn mark_organization_storage_purging(
        &self,
        org_id: String,
    ) -> Result<Option<String>, String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .unchecked_transaction()
            .map_err(|error| format!("begin organization storage purge barrier: {error}"))?;
        let storage_id: Option<String> = transaction
            .query_row(
                "SELECT storage_id FROM organization_database_catalog WHERE org_id = ?1 AND state IN ('provisioning', 'ready', 'purging')",
                [&org_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("read organization storage before purge: {error}"))?;
        let Some(storage_id) = storage_id else {
            transaction
                .commit()
                .map_err(|error| format!("finish empty organization purge barrier: {error}"))?;
            return Ok(None);
        };
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(i64::MAX as u128) as i64;
        let purge_checkpoint = serde_json::to_string(&json!({
            "reason": "superseded_by_verified_organization_purge"
        }))
        .map_err(|error| format!("serialize purge migration checkpoint: {error}"))?;
        transaction
            .execute(
                "UPDATE organization_migration_journal
                 SET state = 'superseded_by_purge', checkpoint = ?2, updated_at = ?3
                 WHERE org_id = ?1 AND state IN ('planned', 'copying', 'verifying', 'cutover_pending_source_purge')",
                params![org_id, purge_checkpoint, now],
            )
            .map_err(|error| format!("stop active organization migration before purge: {error}"))?;
        transaction
            .execute(
                "UPDATE organization_database_catalog SET state = 'purging', updated_at = ?2 WHERE org_id = ?1",
                params![org_id, now],
            )
            .map_err(|error| format!("persist organization storage purge barrier: {error}"))?;
        transaction
            .commit()
            .map_err(|error| format!("commit organization storage purge barrier: {error}"))?;
        Ok(Some(storage_id))
    }

    /// Atomically snapshots this identity's complete organization catalog and marks every
    /// entry purging before any file or key deletion. The encrypted catalog remains intact
    /// until cleanup can be retried successfully.
    #[frb(ignore)]
    pub fn catalogued_organization_storages_for_revoked_cleanup(
        &self,
    ) -> Result<Vec<(String, String)>, String> {
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin revoked-device organization cleanup: {error}"))?;
        let mut statement = transaction
            .prepare("SELECT org_id, storage_id FROM organization_database_catalog ORDER BY org_id")
            .map_err(|error| format!("prepare revoked-device organization catalog: {error}"))?;
        let rows = statement
            .query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })
            .map_err(|error| format!("read revoked-device organization catalog: {error}"))?;
        let mut targets = Vec::new();
        for row in rows {
            let (org_id, storage_id) = row
                .map_err(|error| format!("decode revoked-device organization catalog: {error}"))?;
            if org_id.trim().is_empty()
                || org_id.len() > 256
                || org_id.chars().any(char::is_control)
                || storage_id.len() != 64
                || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit())
            {
                return Err(
                    "revoked-device organization catalog contains an invalid binding".to_string(),
                );
            }
            targets.push((org_id, storage_id));
        }
        drop(statement);
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
            .min(i64::MAX as u128) as i64;
        let checkpoint = serde_json::to_string(&json!({
            "reason": "superseded_by_revoked_device_local_cleanup"
        }))
        .map_err(|error| format!("serialize revoked-device purge checkpoint: {error}"))?;
        transaction
            .execute(
                "UPDATE organization_migration_journal
                 SET state = 'superseded_by_purge', checkpoint = ?1, updated_at = ?2
                 WHERE state IN ('planned', 'copying', 'verifying', 'cutover_pending_source_purge')",
                params![checkpoint, now],
            )
            .map_err(|error| format!("stop organization migrations before revoked-device cleanup: {error}"))?;
        transaction
            .execute(
                "UPDATE organization_database_catalog SET state = 'purging', updated_at = ?1",
                [now],
            )
            .map_err(|error| {
                format!("persist revoked-device organization purge barrier: {error}")
            })?;
        transaction.commit().map_err(|error| {
            format!("commit revoked-device organization purge barrier: {error}")
        })?;
        Ok(targets)
    }

    /// Removes the catalog row only after the caller verifies database, sidecars and key deletion.
    #[frb(ignore)]
    pub fn complete_organization_storage_purge(
        &self,
        org_id: String,
        storage_id: String,
    ) -> Result<(), String> {
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let changed = database
            .execute(
                "DELETE FROM organization_database_catalog WHERE org_id = ?1 AND storage_id = ?2 AND state = 'purging'",
                params![org_id, storage_id],
            )
            .map_err(|error| format!("complete organization storage purge: {error}"))?;
        if changed != 1 {
            return Err("organization storage purge barrier is missing or mismatched".to_string());
        }
        Ok(())
    }

    /// Resolves a purging catalog entry to its canonical app-private database path.
    /// No grant is required because the authenticated purge tombstone is the authority.
    #[frb(ignore)]
    pub fn organization_purge_database_path(
        &self,
        org_id: String,
        storage_id: String,
    ) -> Result<String, String> {
        if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("invalid opaque organization storage ID for purge".to_string());
        }
        let database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let catalogued: bool = database
            .query_row(
                "SELECT EXISTS(
                   SELECT 1 FROM organization_database_catalog
                   WHERE org_id = ?1 AND storage_id = ?2 AND state = 'purging'
                 )",
                params![org_id, storage_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("verify organization purge catalog binding: {error}"))?;
        if !catalogued {
            return Err("organization purge catalog binding is missing or not purging".to_string());
        }
        let cross_organization_binding: bool = database
            .query_row(
                "SELECT
                   EXISTS(
                     SELECT 1 FROM organization_room_catalog
                     WHERE storage_id = ?1 AND org_id <> ?2
                   )
                   OR EXISTS(
                     SELECT 1 FROM organization_database_catalog
                     WHERE storage_id = ?1 AND org_id <> ?2
                   )",
                params![storage_id, org_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("verify organization purge room bindings: {error}"))?;
        if cross_organization_binding {
            return Err(
                "organization storage ID is bound to another organization; refusing deletion"
                    .to_string(),
            );
        }
        drop(database);

        let control_path = Path::new(&self.database_path);
        let root = control_path
            .parent()
            .and_then(Path::parent)
            .ok_or_else(|| {
                "control database is outside the app-private storage root".to_string()
            })?;
        let canonical_root = std::fs::canonicalize(root)
            .map_err(|error| format!("canonicalize app-private storage root: {error}"))?;
        let organization_directory = canonical_root.join("organizations");
        let canonical_directory = match std::fs::symlink_metadata(&organization_directory) {
            Ok(metadata) if metadata.file_type().is_symlink() || !metadata.is_dir() => {
                return Err(
                    "organization database directory is not a regular directory".to_string()
                );
            }
            Ok(_) => std::fs::canonicalize(&organization_directory)
                .map_err(|error| format!("canonicalize organization purge directory: {error}"))?,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => organization_directory,
            Err(error) => return Err(format!("inspect organization purge directory: {error}")),
        };
        if !canonical_directory.starts_with(&canonical_root) {
            return Err("organization purge directory escaped app-private storage".to_string());
        }
        let path = canonical_directory.join(format!("org-{storage_id}.sqlcipher"));
        match std::fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.file_type().is_symlink() || !metadata.is_file() => {
                return Err("organization purge database path is not a regular file".to_string());
            }
            Ok(_) => {
                let canonical_file = std::fs::canonicalize(&path).map_err(|error| {
                    format!("canonicalize organization purge database: {error}")
                })?;
                if canonical_file.parent() != Some(canonical_directory.as_path()) {
                    return Err("organization purge database escaped its directory".to_string());
                }
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(format!("inspect organization purge database: {error}")),
        }
        Ok(path.to_string_lossy().into_owned())
    }

    /// Atomically clears the catalog and deny tombstone after the server ACK.
    /// A crash before this transaction leaves both records available for retry.
    #[frb(ignore)]
    pub fn complete_organization_purge_after_ack(
        &self,
        org_id: String,
        storage_id: Option<String>,
        operation_id: String,
    ) -> Result<(), String> {
        if operation_id.len() < 16
            || operation_id.len() > 128
            || !operation_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("invalid organization purge operation ID".to_string());
        }
        if let Some(storage_id) = storage_id.as_deref() {
            if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
                return Err(
                    "invalid opaque organization storage ID for purge completion".to_string(),
                );
            }
        }
        let mut database = self
            .database
            .lock()
            .map_err(|error| format!("account control database lock: {error}"))?;
        let transaction = database
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|error| format!("begin atomic organization purge completion: {error}"))?;
        let tombstone_org: Option<String> = transaction
            .query_row(
                "SELECT org_id FROM organization_purge_tombstones WHERE operation_id = ?1",
                [&operation_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("verify organization purge tombstone: {error}"))?;
        if tombstone_org.as_deref() != Some(org_id.as_str()) {
            return Err(
                "organization purge tombstone does not match the requested operation".to_string(),
            );
        }
        let marker: Option<String> = transaction
            .query_row(
                "SELECT operation_id FROM organization_scope_denials WHERE org_id = ?1",
                [&org_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("verify organization purge deny marker: {error}"))?;
        if marker.as_deref() != Some(operation_id.as_str()) {
            return Err("organization purge deny marker does not match the operation".to_string());
        }
        if let Some(storage_id) = storage_id {
            let changed = transaction
                .execute(
                    "DELETE FROM organization_database_catalog
                     WHERE org_id = ?1 AND storage_id = ?2 AND state = 'purging'",
                    params![org_id, storage_id],
                )
                .map_err(|error| format!("remove purged organization catalog entry: {error}"))?;
            if changed != 1 {
                return Err("organization purge catalog entry is missing or mismatched".to_string());
            }
        } else {
            let catalog_exists: bool = transaction
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM organization_database_catalog WHERE org_id = ?1)",
                    [&org_id],
                    |row| row.get(0),
                )
                .map_err(|error| {
                    format!("verify absent organization purge catalog entry: {error}")
                })?;
            if catalog_exists {
                return Err(
                    "organization purge storage exists but no storage ID was supplied".to_string(),
                );
            }
        }
        transaction
            .execute(
                "DELETE FROM organization_scope_denials WHERE org_id = ?1 AND operation_id = ?2",
                params![org_id, operation_id],
            )
            .map_err(|error| format!("clear organization purge deny marker: {error}"))?;
        transaction
            .execute(
                "DELETE FROM organization_purge_tombstones WHERE operation_id = ?1",
                [&operation_id],
            )
            .map_err(|error| format!("clear organization purge tombstone: {error}"))?;
        transaction
            .commit()
            .map_err(|error| format!("commit atomic organization purge completion: {error}"))?;
        Ok(())
    }

    pub fn storage_id(&self) -> String {
        self.storage_id.clone()
    }

    #[frb(ignore)]
    pub fn database_path_for_diagnostics(&self) -> String {
        self.database_path.clone()
    }
}

/// Key operations required by the independent account control database.
/// Production uses the platform Keychain/Keystore; tests inject an isolated store.
pub(crate) trait ControlKeyStore: Send + Sync {
    fn load_control_storage_id(&self, identity: &str) -> Result<Option<String>, String>;
    fn save_control_storage_id(&self, identity: &str, storage_id: &str) -> Result<(), String>;
    fn control_database_key(&self, storage_id: &str, create: bool) -> Result<[u8; 32], String>;
    fn delete_organization_database_key(
        &self,
        storage_id: &str,
        database_path: &str,
    ) -> Result<(), String>;
    fn has_organization_database_key(&self, storage_id: &str) -> Result<bool, String>;
    fn load_cleanup_signing_identity(&self, identity: &str) -> Result<Option<Vec<u8>>, String>;
    fn save_cleanup_signing_identity(
        &self,
        identity: &str,
        private_key: &[u8],
    ) -> Result<(), String>;
}

impl ControlKeyStore for PlatformKeyStore {
    fn load_control_storage_id(&self, identity: &str) -> Result<Option<String>, String> {
        PlatformKeyStore::load_control_storage_id(self, identity)
    }

    fn save_control_storage_id(&self, identity: &str, storage_id: &str) -> Result<(), String> {
        PlatformKeyStore::save_control_storage_id(self, identity, storage_id)
    }

    fn control_database_key(&self, storage_id: &str, create: bool) -> Result<[u8; 32], String> {
        PlatformKeyStore::control_database_key(self, storage_id, create)
    }

    fn delete_organization_database_key(
        &self,
        storage_id: &str,
        database_path: &str,
    ) -> Result<(), String> {
        PlatformKeyStore::delete_organization_database_key(self, storage_id, database_path)
    }

    fn has_organization_database_key(&self, storage_id: &str) -> Result<bool, String> {
        let alias = format!("org-db-v1-{storage_id}");
        mls_client::KeyStore::has_database_key(self, &alias)
    }

    fn load_cleanup_signing_identity(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        PlatformKeyStore::load_cleanup_signing_identity(self, identity)
    }

    fn save_cleanup_signing_identity(
        &self,
        identity: &str,
        private_key: &[u8],
    ) -> Result<(), String> {
        PlatformKeyStore::save_cleanup_signing_identity(self, identity, private_key)
    }
}

/// Opens only the independent control database. The legacy MLS content database is never opened.
#[frb(ignore)]
pub fn open_control_store(
    user_id: String,
    device_id: String,
    database_directory: String,
) -> Result<ControlStore, String> {
    let keys = PlatformKeyStore::new()?;
    open_control_store_with_key_store(user_id, device_id, database_directory, &keys)
}

/// Opens an existing control catalog for destructive recovery without creating a new
/// catalog when this identity has never provisioned organization storage.
pub(crate) fn open_existing_control_store_with_key_store(
    user_id: String,
    device_id: String,
    database_directory: String,
    keys: &dyn ControlKeyStore,
) -> Result<Option<ControlStore>, String> {
    let identity = validated_control_identity(&user_id, &device_id)?;
    let reservation = reserve_control_identity(&identity)?;
    let directory = normalized_control_directory(&database_directory)?;
    let Some(storage_id) = keys.load_control_storage_id(&identity)? else {
        return Ok(None);
    };
    let path = control_database_path(&directory, &storage_id);
    if !path.is_file() {
        return Err(
            "account control database is missing; refusing to recreate purge state".to_string(),
        );
    }
    let key = keys.control_database_key(&storage_id, false)?;
    let database = open_control_database(&path, key, false)?;
    Ok(Some(ControlStore {
        database: Mutex::new(database),
        _identity_reservation: reservation,
        storage_id,
        database_path: path.to_string_lossy().into_owned(),
    }))
}

pub(crate) fn open_control_store_with_key_store(
    user_id: String,
    device_id: String,
    database_directory: String,
    keys: &dyn ControlKeyStore,
) -> Result<ControlStore, String> {
    let identity = validated_control_identity(&user_id, &device_id)?;
    let reservation = reserve_control_identity(&identity)?;
    let directory = normalized_control_directory(&database_directory)?;

    if let Some(storage_id) = keys.load_control_storage_id(&identity)? {
        let path = control_database_path(&directory, &storage_id);
        if !path.is_file() {
            return Err(
                "account control database is missing; refusing to recreate purge state".to_string(),
            );
        }
        let key = keys.control_database_key(&storage_id, false)?;
        let database = open_control_database(&path, key, false)?;
        return Ok(ControlStore {
            database: Mutex::new(database),
            _identity_reservation: reservation,
            storage_id,
            database_path: path.to_string_lossy().into_owned(),
        });
    }

    let mut random_id = [0u8; 32];
    getrandom::fill(&mut random_id)
        .map_err(|error| format!("generate opaque control storage identity: {error}"))?;
    let storage_id = hex(&random_id);
    random_id.zeroize();
    let path = control_database_path(&directory, &storage_id);
    if path.exists() {
        return Err("random control storage identity collision".to_string());
    }
    let key = keys.control_database_key(&storage_id, true)?;
    let database = open_control_database(&path, key, true)?;
    keys.save_control_storage_id(&identity, &storage_id)?;
    Ok(ControlStore {
        database: Mutex::new(database),
        _identity_reservation: reservation,
        storage_id,
        database_path: path.to_string_lossy().into_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Default)]
    struct EmptyControlKeyStore;

    impl ControlKeyStore for EmptyControlKeyStore {
        fn load_control_storage_id(&self, _identity: &str) -> Result<Option<String>, String> {
            Ok(None)
        }

        fn save_control_storage_id(
            &self,
            _identity: &str,
            _storage_id: &str,
        ) -> Result<(), String> {
            Err("unexpected control storage ID write".to_string())
        }

        fn control_database_key(
            &self,
            _storage_id: &str,
            _create: bool,
        ) -> Result<[u8; 32], String> {
            Err("unexpected control database key access".to_string())
        }

        fn delete_organization_database_key(
            &self,
            _storage_id: &str,
            _database_path: &str,
        ) -> Result<(), String> {
            Ok(())
        }

        fn has_organization_database_key(&self, _storage_id: &str) -> Result<bool, String> {
            Ok(false)
        }

        fn load_cleanup_signing_identity(
            &self,
            _identity: &str,
        ) -> Result<Option<Vec<u8>>, String> {
            Ok(None)
        }

        fn save_cleanup_signing_identity(
            &self,
            _identity: &str,
            _private_key: &[u8],
        ) -> Result<(), String> {
            Err("unexpected cleanup signing identity write".to_string())
        }
    }

    fn test_store() -> (PathBuf, String, ControlStore) {
        let root = std::env::temp_dir().join(format!(
            "inone-control-store-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let identity = format!("test-user/{}", root.file_name().unwrap().to_string_lossy());
        let reservation = reserve_control_identity(&identity).unwrap();
        let storage_id = "a".repeat(64);
        let control_directory = root.join("control");
        std::fs::create_dir_all(&control_directory).unwrap();
        let path = control_directory.join(format!("control-{storage_id}.sqlcipher"));
        let database = open_control_database(&path, [0x5a; 32], true).unwrap();
        let store = ControlStore {
            database: Mutex::new(database),
            _identity_reservation: reservation,
            storage_id,
            database_path: path.to_string_lossy().into_owned(),
        };
        (root, identity, store)
    }

    fn operation(operation_id: &str, org_id: &str) -> String {
        json!([{
            "operationId": operation_id, "orgId": org_id, "action": "member_leave",
            "state": "awaiting_device_purge", "roomIds": ["room-b", "room-a"],
            "createdAt": 1_798_000_000_000_i64
        }])
        .to_string()
    }

    #[test]
    fn revoked_cleanup_does_not_create_a_control_store_for_an_uninitialized_identity() {
        let root = std::env::temp_dir().join(format!(
            "inone-control-empty-revocation-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let store = open_existing_control_store_with_key_store(
            "@empty:inone.test".to_string(),
            "empty-device".to_string(),
            root.to_string_lossy().into_owned(),
            &EmptyControlKeyStore,
        )
        .unwrap();
        assert!(store.is_none());
        let control_directory = root.join("control");
        assert!(control_directory.is_dir());
        assert!(std::fs::read_dir(&control_directory)
            .unwrap()
            .next()
            .is_none());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn control_store_persists_tombstones_without_creating_content_tables() {
        let (root, _identity, store) = test_store();
        store
            .record_pending_organization_purges_json(operation(
                "purge_operation_0001",
                "org-private",
            ))
            .unwrap();
        assert!(store
            .is_organization_denied("org-private".to_string())
            .unwrap());
        let pending: Value =
            serde_json::from_str(&store.pending_organization_purges_json().unwrap()).unwrap();
        assert_eq!(pending[0]["operationId"], "purge_operation_0001");
        assert_eq!(pending[0]["roomIds"], json!(["room-a", "room-b"]));
        let connection = store.database.lock().unwrap();
        let content_tables: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'
             AND name IN ('client_rooms', 'openmls_group_data', 'client_inbox')",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(content_tables, 0);
        drop(connection);
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn organization_storage_catalog_uses_opaque_ids_and_fail_closed_states() {
        let (root, _identity, store) = test_store();
        let first = store
            .reserve_organization_storage("org-private-a".to_string())
            .unwrap();
        let second = store
            .reserve_organization_storage("org-private-b".to_string())
            .unwrap();
        assert_eq!(first.len(), 64);
        assert!(first.bytes().all(|byte| byte.is_ascii_hexdigit()));
        assert_ne!(first, second);
        assert_eq!(
            store
                .reserve_organization_storage("org-private-a".to_string())
                .unwrap(),
            first
        );
        assert!(store
            .ready_organization_storage_id("org-private-a".to_string())
            .is_err());
        store
            .mark_organization_storage_ready("org-private-a".to_string(), first.clone())
            .unwrap();
        assert_eq!(
            store
                .ready_organization_storage_id("org-private-a".to_string())
                .unwrap(),
            first
        );
        let purging = store
            .mark_organization_storage_purging("org-private-a".to_string())
            .unwrap();
        assert_eq!(purging, Some(first.clone()));
        let purging = purging.expect("ready organization storage must produce a purge ID");
        assert!(store
            .reserve_organization_storage("org-private-a".to_string())
            .is_err());
        assert!(store
            .ready_organization_storage_id("org-private-a".to_string())
            .is_err());
        assert!(store
            .mark_organization_storage_ready("org-private-a".to_string(), purging.clone())
            .is_err());
        store
            .complete_organization_storage_purge("org-private-a".to_string(), purging)
            .unwrap();
        assert!(store
            .ready_organization_storage_id("org-private-a".to_string())
            .is_err());
        assert!(store
            .ready_organization_storage_id("org-private-b".to_string())
            .is_err());
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn revoked_device_cleanup_marks_and_enumerates_every_catalogued_organization() {
        let (root, _identity, store) = test_store();
        let storage_b = store
            .reserve_organization_storage("org-b".to_string())
            .unwrap();
        let storage_a = store
            .reserve_organization_storage("org-a".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-a".to_string(), storage_a.clone())
            .unwrap();

        let targets = store
            .catalogued_organization_storages_for_revoked_cleanup()
            .unwrap();
        assert_eq!(
            targets,
            vec![
                ("org-a".to_string(), storage_a),
                ("org-b".to_string(), storage_b),
            ]
        );
        let connection = store.database.lock().unwrap();
        let purging: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM organization_database_catalog WHERE state = 'purging'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(
            purging, 2,
            "every catalogued store is durably fenced before deletion"
        );
        drop(connection);
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn pending_purge_deny_marker_blocks_existing_and_new_organization_storage_opens() {
        let (root, _identity, store) = test_store();
        let storage_id = store
            .reserve_organization_storage("org-denied".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-denied".to_string(), storage_id.clone())
            .unwrap();
        assert_eq!(
            store
                .ready_organization_storage_id("org-denied".to_string())
                .unwrap(),
            storage_id
        );

        store
            .record_pending_organization_purges_json(operation(
                "purge_operation_0010",
                "org-denied",
            ))
            .unwrap();

        assert!(store
            .ready_organization_storage_id("org-denied".to_string())
            .is_err());
        assert!(store
            .reserve_organization_storage("org-denied".to_string())
            .is_err());
        assert!(store
            .mark_organization_storage_ready("org-denied".to_string(), storage_id)
            .is_err());

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn control_store_accepts_the_authenticated_pending_endpoint_envelope() {
        let (root, _identity, store) = test_store();
        let operations = operation("purge_operation_0003", "org-server");
        let response = format!(r#"{{"operations":{operations}}}"#);
        store
            .record_pending_organization_purges_json(response)
            .unwrap();
        assert!(store
            .is_organization_denied("org-server".to_string())
            .unwrap());
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn control_store_clears_scope_denial_only_after_completed_server_ack() {
        let (root, _identity, store) = test_store();
        store
            .record_pending_organization_purges_json(operation(
                "purge_operation_0004",
                "org-complete",
            ))
            .unwrap();
        assert!(store
            .is_organization_denied("org-complete".to_string())
            .unwrap());

        assert!(store
            .clear_completed_organization_purge("purge_operation_0005".to_string())
            .is_err());
        assert!(store
            .is_organization_denied("org-complete".to_string())
            .unwrap());

        store
            .clear_completed_organization_purge("purge_operation_0004".to_string())
            .unwrap();
        assert!(!store
            .is_organization_denied("org-complete".to_string())
            .unwrap());
        let pending: Value =
            serde_json::from_str(&store.pending_organization_purges_json().unwrap()).unwrap();
        assert!(pending.as_array().unwrap().is_empty());
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn control_store_rejects_conflicting_replay_and_keeps_existing_deny_marker() {
        let (root, _identity, store) = test_store();
        store
            .record_pending_organization_purges_json(operation(
                "purge_operation_0002",
                "org-private",
            ))
            .unwrap();
        assert!(store
            .record_pending_organization_purges_json(operation("purge_operation_0002", "org-other"))
            .is_err());
        assert!(store
            .is_organization_denied("org-private".to_string())
            .unwrap());
        assert!(!store
            .is_organization_denied("org-other".to_string())
            .unwrap());
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn control_store_rejects_untrusted_or_incomplete_server_payloads() {
        let (root, _identity, store) = test_store();
        // An empty server response is valid: this device has no pending purges.
        store
            .record_pending_organization_purges_json("{\"operations\":[]}".to_string())
            .unwrap();
        assert!(store
            .record_pending_organization_purges_json("{\"unexpected\":[]}".to_string())
            .is_err());
        assert!(store
            .record_pending_organization_purges_json(operation("short", "org-private"))
            .is_err());
        assert!(!store
            .is_organization_denied("org-private".to_string())
            .unwrap());
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn control_store_refuses_concurrent_open_for_same_identity() {
        let (_root, identity, store) = test_store();
        assert!(reserve_control_identity(&identity).is_err());
        drop(store);
        assert!(reserve_control_identity(&identity).is_ok());
    }

    #[test]
    fn control_schema_v4_migrates_journal_states_to_v5_without_losing_rows() {
        let root = std::env::temp_dir().join(format!(
            "inone-control-v4-migration-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let path = root.join("control.sqlcipher");
        let database = open_control_database(&path, [0x5a; 32], true).unwrap();
        database.execute(
            "INSERT INTO organization_migration_journal
             (migration_id, org_id, source_storage_id, destination_storage_id, state, checkpoint, updated_at)
             VALUES ('migration-existing', 'org-existing', 'source', 'destination', 'committed', '{}', 1)",
            [],
        ).unwrap();
        database.execute_batch(
            "DROP INDEX organization_migration_journal_org;
             ALTER TABLE organization_migration_journal RENAME TO organization_migration_journal_v5;
             CREATE TABLE organization_migration_journal (
               migration_id TEXT PRIMARY KEY, org_id TEXT NOT NULL,
               source_storage_id TEXT NOT NULL, destination_storage_id TEXT NOT NULL,
               state TEXT NOT NULL CHECK (state IN ('planned', 'copying', 'verifying', 'committed', 'failed')),
               checkpoint TEXT NOT NULL, updated_at INTEGER NOT NULL
             );
             INSERT INTO organization_migration_journal
               SELECT migration_id, org_id, source_storage_id, destination_storage_id, state, checkpoint, updated_at
               FROM organization_migration_journal_v5;
             DROP TABLE organization_migration_journal_v5;
             CREATE INDEX organization_migration_journal_org
               ON organization_migration_journal(org_id, updated_at);
             UPDATE control_meta SET value = '4' WHERE key = 'schema_version';"
        ).unwrap();
        drop(database);

        let migrated = open_control_database(&path, [0x5a; 32], false).unwrap();
        let version: String = migrated
            .query_row(
                "SELECT value FROM control_meta WHERE key = 'schema_version'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(version, "5");
        let preserved: String = migrated.query_row(
            "SELECT state FROM organization_migration_journal WHERE migration_id = 'migration-existing'",
            [],
            |row| row.get(0),
        ).unwrap();
        assert_eq!(preserved, "committed");
        migrated.execute(
            "INSERT INTO organization_migration_journal
             (migration_id, org_id, source_storage_id, destination_storage_id, state, checkpoint, updated_at)
             VALUES ('migration-cutover', 'org-cutover', 'source', 'destination',
                     'cutover_pending_source_purge', '{}', 2)",
            [],
        ).unwrap();
        migrated.execute(
            "INSERT INTO organization_migration_journal
             (migration_id, org_id, source_storage_id, destination_storage_id, state, checkpoint, updated_at)
             VALUES ('migration-superseded', 'org-superseded', 'source', 'destination',
                     'superseded_by_purge', '{}', 3)",
            [],
        ).unwrap();
        drop(migrated);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn existing_control_database_is_not_reconstructed_if_its_schema_is_missing() {
        let root = std::env::temp_dir().join(format!(
            "inone-control-corrupt-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let path = root.join("existing.sqlcipher");
        let mut database = Connection::open(&path).unwrap();
        database.pragma_update(None, "key", "x'5a5a5a5a'").unwrap();
        drop(database);
        assert!(open_control_database(&path, [0x5a; 32], false).is_err());
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    #[rustfmt::skip]
    fn migration_cutover_atomically_promotes_store_and_switches_room_bindings() {
        let (root, identity, store) = test_store();
        let destination = store
            .reserve_organization_storage("org-migrate".to_string())
            .unwrap();
        let migration = store
            .begin_organization_migration(
                "org-migrate".to_string(),
                "legacy-account-device".to_string(),
                destination.clone(),
                "{}".to_string(),
            )
            .unwrap();
        assert!(store
            .organization_migration_requires_recovery("org-migrate".to_string())
            .unwrap());
        store
            .advance_organization_migration(
                migration.clone(),
                "planned".to_string(),
                "copying".to_string(),
                r#"{"phase":"copying"}"#.to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration.clone(),
                "copying".to_string(),
                "verifying".to_string(),
                r#"{"phase":"verifying"}"#.to_string(),
            )
            .unwrap();

        store
            .commit_organization_migration(
                migration.clone(),
                "org-migrate".to_string(),
                destination.clone(),
                r#"["room-a","room-b"]"#.to_string(),
                r#"{"roomIds":["room-a","room-b"],"phase":"cutover_pending_source_purge"}"#.to_string(),
            )
            .unwrap();

        assert_eq!(
            store
                .ready_organization_storage_id("org-migrate".to_string())
                .unwrap(),
            destination
        );
        let catalog: Value =
            serde_json::from_str(&store.organization_room_catalog_json().unwrap()).unwrap();
        assert_eq!(catalog.as_array().unwrap().len(), 2);
        assert!(catalog.as_array().unwrap().iter().all(|row| {
            row["orgId"] == "org-migrate" && row["storageId"] == destination
        }));
        let pending: Value =
            serde_json::from_str(&store.pending_organization_migrations_json().unwrap()).unwrap();
        assert_eq!(pending.as_array().unwrap().len(), 1);
        assert_eq!(pending[0]["state"], "cutover_pending_source_purge");
        assert!(store
            .organization_migration_requires_recovery("org-migrate".to_string())
            .unwrap());

        // Simulate process termination after the atomic catalog cutover. The
        // durable journal must survive reopening and remain non-terminal until
        // source deletion has been independently verified.
        let database_path = store.database_path.clone();
        drop(store);
        let reservation = reserve_control_identity(&identity).unwrap();
        let database = open_control_database(
            std::path::Path::new(&database_path),
            [0x5a; 32],
            false,
        ).unwrap();
        let reopened = ControlStore {
            database: Mutex::new(database),
            _identity_reservation: reservation,
            storage_id: "a".repeat(64),
            database_path,
        };
        let recovered: Value = serde_json::from_str(
            &reopened.pending_organization_migrations_json().unwrap()
        ).unwrap();
        assert_eq!(recovered[0]["state"], "cutover_pending_source_purge");
        assert_eq!(
            reopened.ready_organization_storage_id("org-migrate".to_string()).unwrap(),
            destination
        );
        assert!(reopened
            .organization_migration_requires_recovery("org-migrate".to_string())
            .unwrap());

        reopened
            .finalize_organization_migration_source_purge(
                migration,
                r#"{"phase":"committed"}"#.to_string(),
            )
            .unwrap();
        assert_eq!(
            reopened.pending_organization_migrations_json().unwrap(),
            "[]"
        );
        assert!(!reopened
            .organization_migration_requires_recovery("org-migrate".to_string())
            .unwrap());

        drop(reopened);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn organization_migration_journal_survives_restart_at_every_checkpoint() {
        let (root, identity, store) = test_store();
        let database_path = store.database_path.clone();
        let destination = store
            .reserve_organization_storage("org-restart-checkpoints".to_string())
            .unwrap();
        let migration = store
            .begin_organization_migration(
                "org-restart-checkpoints".to_string(),
                "legacy-account-device".to_string(),
                destination.clone(),
                r#"{"roomIds":["room-a"],"phase":"planned"}"#.to_string(),
            )
            .unwrap();

        let reopen = |database_path: String| -> ControlStore {
            let reservation = reserve_control_identity(&identity).unwrap();
            let database =
                open_control_database(std::path::Path::new(&database_path), [0x5a; 32], false)
                    .unwrap();
            ControlStore {
                database: Mutex::new(database),
                _identity_reservation: reservation,
                storage_id: "a".repeat(64),
                database_path,
            }
        };

        let planned: Value =
            serde_json::from_str(&store.pending_organization_migrations_json().unwrap()).unwrap();
        assert_eq!(planned[0]["state"], "planned");
        assert!(store
            .ready_organization_storage_id("org-restart-checkpoints".to_string())
            .is_err());
        drop(store);

        let store = reopen(database_path.clone());
        let recovered_planned: Value =
            serde_json::from_str(&store.pending_organization_migrations_json().unwrap()).unwrap();
        assert_eq!(recovered_planned[0]["state"], "planned");
        let planned_checkpoint: Value =
            serde_json::from_str(recovered_planned[0]["checkpoint"].as_str().unwrap()).unwrap();
        assert_eq!(planned_checkpoint["phase"], "planned");
        assert!(store
            .organization_migration_requires_recovery("org-restart-checkpoints".to_string())
            .unwrap());
        assert!(store
            .ready_organization_storage_id("org-restart-checkpoints".to_string())
            .is_err());

        store
            .advance_organization_migration(
                migration.clone(),
                "planned".to_string(),
                "copying".to_string(),
                r#"{"roomIds":["room-a"],"phase":"copying"}"#.to_string(),
            )
            .unwrap();
        drop(store);

        let store = reopen(database_path.clone());
        let recovered_copying: Value =
            serde_json::from_str(&store.pending_organization_migrations_json().unwrap()).unwrap();
        assert_eq!(recovered_copying[0]["state"], "copying");
        let copying_checkpoint: Value =
            serde_json::from_str(recovered_copying[0]["checkpoint"].as_str().unwrap()).unwrap();
        assert_eq!(copying_checkpoint["phase"], "copying");
        assert!(store
            .ready_organization_storage_id("org-restart-checkpoints".to_string())
            .is_err());

        store
            .advance_organization_migration(
                migration.clone(),
                "copying".to_string(),
                "verifying".to_string(),
                r#"{"roomIds":["room-a"],"phase":"verified"}"#.to_string(),
            )
            .unwrap();
        drop(store);

        let store = reopen(database_path.clone());
        let recovered_verifying: Value =
            serde_json::from_str(&store.pending_organization_migrations_json().unwrap()).unwrap();
        assert_eq!(recovered_verifying[0]["state"], "verifying");
        let verifying_checkpoint: Value =
            serde_json::from_str(recovered_verifying[0]["checkpoint"].as_str().unwrap()).unwrap();
        assert_eq!(verifying_checkpoint["phase"], "verified");
        assert!(store
            .ready_organization_storage_id("org-restart-checkpoints".to_string())
            .is_err());

        store
            .commit_organization_migration(
                migration.clone(),
                "org-restart-checkpoints".to_string(),
                destination.clone(),
                r#"[ "room-a" ]"#.to_string(),
                r#"{"roomIds":["room-a"],"phase":"cutover_pending_source_purge"}"#.to_string(),
            )
            .unwrap();
        drop(store);

        let store = reopen(database_path);
        let recovered_cutover: Value =
            serde_json::from_str(&store.pending_organization_migrations_json().unwrap()).unwrap();
        assert_eq!(
            recovered_cutover[0]["state"],
            "cutover_pending_source_purge"
        );
        let cutover_checkpoint: Value =
            serde_json::from_str(recovered_cutover[0]["checkpoint"].as_str().unwrap()).unwrap();
        assert_eq!(cutover_checkpoint["phase"], "cutover_pending_source_purge");
        assert_eq!(
            store
                .ready_organization_storage_id("org-restart-checkpoints".to_string())
                .unwrap(),
            destination
        );
        assert!(store
            .organization_migration_requires_recovery("org-restart-checkpoints".to_string())
            .unwrap());

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    fn process_kill_test_control_store(
        path: &std::path::Path,
        identity: &str,
        create: bool,
    ) -> ControlStore {
        let reservation =
            reserve_control_identity(identity).expect("reserve process-test identity");
        let database = open_control_database(path, [0x5a; 32], create)
            .expect("open process-test control database");
        ControlStore {
            database: Mutex::new(database),
            _identity_reservation: reservation,
            storage_id: "a".repeat(64),
            database_path: path.to_string_lossy().into_owned(),
        }
    }

    #[test]
    fn migration_journal_process_kill_child() {
        let Ok(stage) = std::env::var("INONE_MIGRATION_PROCESS_KILL_STAGE") else {
            return;
        };
        let path = std::path::PathBuf::from(
            std::env::var_os("INONE_MIGRATION_PROCESS_KILL_CONTROL_DB")
                .expect("child control database path"),
        );
        let source_path = std::path::PathBuf::from(
            std::env::var_os("INONE_MIGRATION_PROCESS_KILL_SOURCE_DB")
                .expect("child source database path"),
        );
        let identity =
            std::env::var("INONE_MIGRATION_PROCESS_KILL_IDENTITY").expect("child control identity");
        let store = process_kill_test_control_store(&path, &identity, true);
        let destination = store
            .reserve_organization_storage("org-process-kill".to_string())
            .expect("reserve destination");
        let migration = store
            .begin_organization_migration(
                "org-process-kill".to_string(),
                "legacy-account-device".to_string(),
                destination.clone(),
                r#"{"roomIds":["room-process-kill"],"phase":"planned"}"#.to_string(),
            )
            .expect("persist planned journal checkpoint");
        if stage == "planned" {
            std::process::abort();
        }

        store
            .advance_organization_migration(
                migration.clone(),
                "planned".to_string(),
                "copying".to_string(),
                r#"{"roomIds":["room-process-kill"],"phase":"copying"}"#.to_string(),
            )
            .expect("persist copying journal checkpoint");
        if stage == "copying" {
            std::process::abort();
        }

        store
            .advance_organization_migration(
                migration.clone(),
                "copying".to_string(),
                "verifying".to_string(),
                r#"{"roomIds":["room-process-kill"],"phase":"verified"}"#.to_string(),
            )
            .expect("persist verifying journal checkpoint");
        if stage == "verifying" {
            std::process::abort();
        }

        store
            .commit_organization_migration(
                migration.clone(),
                "org-process-kill".to_string(),
                destination,
                r#"["room-process-kill"]"#.to_string(),
                r#"{"roomIds":["room-process-kill"],"phase":"cutover_pending_source_purge"}"#
                    .to_string(),
            )
            .expect("atomically persist catalog cutover");
        if stage == "cutover" {
            std::process::abort();
        }

        let source = Connection::open(&source_path).expect("open process-test source database");
        source
            .execute(
                "DELETE FROM source_rooms WHERE room_id = 'room-process-kill'",
                [],
            )
            .expect("purge source room after durable cutover");
        drop(source);
        if stage == "source_purged" {
            std::process::abort();
        }

        store
            .finalize_organization_migration_source_purge(
                migration,
                r#"{"roomIds":["room-process-kill"],"phase":"committed"}"#.to_string(),
            )
            .expect("finalize catalog after source cleanup");
        if stage == "finalized" {
            std::process::abort();
        }
        panic!("unknown process-kill stage {stage}");
    }

    #[test]
    fn migration_journal_recovers_after_real_process_termination_at_each_checkpoint() {
        use std::process::Command;

        let stages = [
            ("planned", "planned"),
            ("copying", "copying"),
            ("verifying", "verifying"),
            ("cutover", "cutover_pending_source_purge"),
            ("source_purged", "cutover_pending_source_purge"),
            ("finalized", "finalized"),
        ];

        for (stage, expected_state) in stages {
            let root = std::env::temp_dir().join(format!(
                "inone-migration-process-kill-{}-{}-{stage}",
                std::process::id(),
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .expect("system clock")
                    .as_nanos()
            ));
            std::fs::create_dir_all(&root).expect("create process-kill test directory");
            let control_path = root.join("control.sqlcipher");
            let source_path = root.join("source.sqlite");
            let identity = format!(
                "migration-process-kill-{}",
                root.file_name().unwrap().to_string_lossy()
            );
            let source =
                Connection::open(&source_path).expect("create process-test source database");
            source
                .execute_batch(
                    "CREATE TABLE source_rooms (room_id TEXT PRIMARY KEY NOT NULL);
                     INSERT INTO source_rooms (room_id) VALUES ('room-process-kill');",
                )
                .expect("seed process-test source room");
            drop(source);

            let status = Command::new(std::env::current_exe().expect("current test executable"))
                .arg("migration_journal_process_kill_child")
                .arg("--nocapture")
                .env("INONE_MIGRATION_PROCESS_KILL_STAGE", stage)
                .env("INONE_MIGRATION_PROCESS_KILL_CONTROL_DB", &control_path)
                .env("INONE_MIGRATION_PROCESS_KILL_SOURCE_DB", &source_path)
                .env("INONE_MIGRATION_PROCESS_KILL_IDENTITY", &identity)
                .status()
                .expect("spawn migration process-kill child");
            assert!(!status.success(), "child process must terminate at {stage}");

            let store = process_kill_test_control_store(&control_path, &identity, false);
            let pending: Value = serde_json::from_str(
                &store
                    .pending_organization_migrations_json()
                    .expect("read durable journal"),
            )
            .expect("decode durable journal");
            if expected_state == "finalized" {
                assert!(pending.as_array().unwrap().is_empty());
                assert!(!store
                    .organization_migration_requires_recovery("org-process-kill".to_string())
                    .unwrap());
            } else {
                assert_eq!(pending.as_array().unwrap().len(), 1);
                assert_eq!(pending[0]["state"], expected_state);
                assert!(store
                    .organization_migration_requires_recovery("org-process-kill".to_string())
                    .unwrap());
            }

            let source =
                Connection::open(&source_path).expect("reopen process-test source database");
            let source_count: i64 = source
                .query_row(
                    "SELECT COUNT(*) FROM source_rooms WHERE room_id = 'room-process-kill'",
                    [],
                    |row| row.get(0),
                )
                .expect("inspect source cleanup after process death");
            assert_eq!(
                source_count,
                if stage == "source_purged" || stage == "finalized" {
                    0
                } else {
                    1
                },
                "source cleanup must be durable only at its explicit checkpoint"
            );
            drop(source);

            if expected_state != "finalized" {
                let row = &pending[0];
                let migration = row["migrationId"].as_str().unwrap().to_string();
                let destination = row["destinationStorageId"].as_str().unwrap().to_string();
                let state = row["state"].as_str().unwrap();
                if state == "planned" {
                    store
                        .advance_organization_migration(
                            migration.clone(),
                            "planned".to_string(),
                            "copying".to_string(),
                            r#"{"roomIds":["room-process-kill"],"phase":"copying"}"#.to_string(),
                        )
                        .unwrap();
                }
                let state = store.pending_organization_migrations_json().unwrap();
                let state: Value = serde_json::from_str(&state).unwrap();
                if state[0]["state"] == "copying" {
                    store
                        .advance_organization_migration(
                            migration.clone(),
                            "copying".to_string(),
                            "verifying".to_string(),
                            r#"{"roomIds":["room-process-kill"],"phase":"verified"}"#.to_string(),
                        )
                        .unwrap();
                }
                let state: Value =
                    serde_json::from_str(&store.pending_organization_migrations_json().unwrap())
                        .unwrap();
                if state[0]["state"] == "verifying" {
                    store
                        .commit_organization_migration(
                            migration.clone(),
                            "org-process-kill".to_string(),
                            destination.clone(),
                            r#"["room-process-kill"]"#.to_string(),
                            r#"{"roomIds":["room-process-kill"],"phase":"cutover_pending_source_purge"}"#.to_string(),
                        )
                        .unwrap();
                }
                let state: Value =
                    serde_json::from_str(&store.pending_organization_migrations_json().unwrap())
                        .unwrap();
                if state[0]["state"] == "cutover_pending_source_purge" {
                    let source = Connection::open(&source_path).unwrap();
                    source
                        .execute(
                            "DELETE FROM source_rooms WHERE room_id = 'room-process-kill'",
                            [],
                        )
                        .unwrap();
                    drop(source);
                    store
                        .finalize_organization_migration_source_purge(
                            migration,
                            r#"{"roomIds":["room-process-kill"],"phase":"committed"}"#.to_string(),
                        )
                        .unwrap();
                }
            }

            assert_eq!(store.pending_organization_migrations_json().unwrap(), "[]");
            let expected_destination = if let Some(row) = pending.get(0) {
                row["destinationStorageId"].as_str().unwrap().to_string()
            } else {
                let catalog: Value =
                    serde_json::from_str(&store.organization_room_catalog_json().unwrap()).unwrap();
                catalog[0]["storageId"].as_str().unwrap().to_string()
            };
            assert_eq!(
                store
                    .ready_organization_storage_id("org-process-kill".to_string())
                    .unwrap(),
                expected_destination
            );
            let recovered_source = Connection::open(&source_path).unwrap();
            let remaining_source_rows: i64 = recovered_source
                .query_row(
                    "SELECT COUNT(*) FROM source_rooms WHERE room_id = 'room-process-kill'",
                    [],
                    |row| row.get(0),
                )
                .unwrap();
            assert_eq!(
                remaining_source_rows, 0,
                "recovery must finish source cleanup"
            );
            drop(recovered_source);
            drop(store);
            std::fs::remove_dir_all(root).expect("remove process-kill test directory");
        }
    }

    #[test]
    fn organization_purge_supersedes_interrupted_migration_after_cutover() {
        let (root, _identity, store) = test_store();
        let destination = store
            .reserve_organization_storage("org-purge-during-cutover".to_string())
            .unwrap();
        let migration = store
            .begin_organization_migration(
                "org-purge-during-cutover".to_string(),
                "legacy-account-device".to_string(),
                destination.clone(),
                r#"{"roomIds":["room-purge"],"phase":"planned"}"#.to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration.clone(),
                "planned".to_string(),
                "copying".to_string(),
                r#"{"phase":"copying"}"#.to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration.clone(),
                "copying".to_string(),
                "verifying".to_string(),
                r#"{"phase":"verified"}"#.to_string(),
            )
            .unwrap();
        store
            .commit_organization_migration(
                migration,
                "org-purge-during-cutover".to_string(),
                destination.clone(),
                r#"["room-purge"]"#.to_string(),
                r#"{"phase":"cutover_pending_source_purge"}"#.to_string(),
            )
            .unwrap();

        assert_eq!(
            store
                .mark_organization_storage_purging("org-purge-during-cutover".to_string())
                .unwrap(),
            Some(destination.clone())
        );
        let pending: Value =
            serde_json::from_str(&store.pending_organization_migrations_json().unwrap()).unwrap();
        assert!(pending.as_array().unwrap().is_empty());
        assert!(!store
            .organization_migration_requires_recovery("org-purge-during-cutover".to_string())
            .unwrap());
        let migration_state: String = store
            .database
            .lock()
            .unwrap()
            .query_row(
                "SELECT state FROM organization_migration_journal WHERE org_id = ?1",
                ["org-purge-during-cutover"],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(migration_state, "superseded_by_purge");

        store
            .complete_organization_storage_purge(
                "org-purge-during-cutover".to_string(),
                destination.clone(),
            )
            .unwrap();
        let replacement_storage = store
            .reserve_organization_storage("org-purge-during-cutover".to_string())
            .unwrap();
        assert_ne!(replacement_storage, destination);
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn migration_source_purge_finalization_is_forward_only_and_requires_committed_phase() {
        let (root, _identity, store) = test_store();
        let destination = store
            .reserve_organization_storage("org-cutover-recovery".to_string())
            .unwrap();
        let migration = store
            .begin_organization_migration(
                "org-cutover-recovery".to_string(),
                "legacy-account-device".to_string(),
                destination.clone(),
                r#"{"roomIds":["room-recovery"],"phase":"planned"}"#.to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration.clone(),
                "planned".to_string(),
                "copying".to_string(),
                r#"{"phase":"copying"}"#.to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration.clone(),
                "copying".to_string(),
                "verifying".to_string(),
                r#"{"phase":"verified"}"#.to_string(),
            )
            .unwrap();
        store
            .commit_organization_migration(
                migration.clone(),
                "org-cutover-recovery".to_string(),
                destination,
                r#"["room-recovery"]"#.to_string(),
                r#"{"phase":"cutover_pending_source_purge"}"#.to_string(),
            )
            .unwrap();

        assert!(store
            .finalize_organization_migration_source_purge(
                migration.clone(),
                r#"{"phase":"cutover_pending_source_purge"}"#.to_string(),
            )
            .is_err());
        assert!(store
            .organization_migration_requires_recovery("org-cutover-recovery".to_string())
            .unwrap());
        store
            .finalize_organization_migration_source_purge(
                migration,
                r#"{"phase":"committed"}"#.to_string(),
            )
            .unwrap();
        assert!(!store
            .organization_migration_requires_recovery("org-cutover-recovery".to_string())
            .unwrap());
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[rustfmt::skip]
    fn migration_cutover_rejects_duplicate_room_bindings_without_partial_promotion() {
        let (root, _identity, store) = test_store();
        let destination = store
            .reserve_organization_storage("org-migrate-duplicate".to_string())
            .unwrap();
        let migration = store
            .begin_organization_migration(
                "org-migrate-duplicate".to_string(),
                "legacy-account-device".to_string(),
                destination.clone(),
                "{}".to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration.clone(),
                "planned".to_string(),
                "copying".to_string(),
                "{}".to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration,
                "copying".to_string(),
                "verifying".to_string(),
                "{}".to_string(),
            )
            .unwrap();

        assert!(store
            .commit_organization_migration(
                "00000000000000000000000000000000".to_string(),
                "org-migrate-duplicate".to_string(),
                destination.clone(),
                r#"["room-a","room-a"]"#.to_string(),
                "{}".to_string(),
            )
            .is_err());
        assert!(store
            .ready_organization_storage_id("org-migrate-duplicate".to_string())
            .is_err());
        assert_eq!(
            serde_json::from_str::<Value>(&store.organization_room_catalog_json().unwrap())
                .unwrap()
                .as_array()
                .unwrap()
                .len(),
            0
        );

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[rustfmt::skip]
    fn failed_migration_remains_blocked_from_ordinary_provisioning() {
        let (root, _identity, store) = test_store();
        let destination = store
            .reserve_organization_storage("org-migrate-failed".to_string())
            .unwrap();
        let migration = store
            .begin_organization_migration(
                "org-migrate-failed".to_string(),
                "legacy-account-device".to_string(),
                destination.clone(),
                "{}".to_string(),
            )
            .unwrap();
        store
            .advance_organization_migration(
                migration,
                "planned".to_string(),
                "failed".to_string(),
                r#"{"reason":"injected_failure"}"#.to_string(),
            )
            .unwrap();
        assert!(store
            .organization_migration_requires_recovery("org-migrate-failed".to_string())
            .unwrap());
        assert!(store
            .begin_organization_migration(
                "org-migrate-failed".to_string(),
                "legacy-account-device".to_string(),
                destination,
                "{}".to_string(),
            )
            .is_err());
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[rustfmt::skip]
    fn organization_purge_path_requires_purging_state_and_regular_database_file() {
        let (root, _identity, store) = test_store();
        let storage_id = store
            .reserve_organization_storage("org-path-check".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-path-check".to_string(), storage_id.clone())
            .unwrap();

        assert!(store
            .organization_purge_database_path("org-path-check".to_string(), storage_id.clone())
            .is_err(), "a ready database must not be resolved as a purge target");

        store
            .mark_organization_storage_purging("org-path-check".to_string())
            .unwrap();
        let organization_dir = root.join("organizations");
        std::fs::create_dir_all(&organization_dir).unwrap();
        let expected = organization_dir.join(format!("org-{storage_id}.sqlcipher"));
        std::fs::write(&expected, b"encrypted database placeholder").unwrap();

        let resolved = store
            .organization_purge_database_path("org-path-check".to_string(), storage_id)
            .unwrap();
        assert_eq!(PathBuf::from(resolved), expected);

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[rustfmt::skip]
    fn organization_purge_path_rejects_storage_id_bound_to_another_organization() {
        let (root, _identity, store) = test_store();
        let storage_a = store
            .reserve_organization_storage("org-path-a".to_string())
            .unwrap();
        let storage_b = store
            .reserve_organization_storage("org-path-b".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-path-a".to_string(), storage_a.clone())
            .unwrap();
        store
            .mark_organization_storage_ready("org-path-b".to_string(), storage_b)
            .unwrap();
        store
            .mark_organization_storage_purging("org-path-a".to_string())
            .unwrap();

        // Model a corrupted/tampered room catalog: B points at A's storage ID.
        store.database.lock().unwrap().execute(
            "INSERT INTO organization_room_catalog(room_id, org_id, storage_id, updated_at)
             VALUES (?1, ?2, ?3, ?4)",
            params!["!forged-room", "org-path-b", storage_a, 1_i64],
        ).unwrap();

        assert!(store
            .organization_purge_database_path("org-path-a".to_string(), storage_a)
            .is_err(), "cross-organization storage binding must block deletion");

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[cfg(unix)]
    #[test]
    #[rustfmt::skip]
    fn organization_purge_path_rejects_database_symlink() {
        let (root, _identity, store) = test_store();
        let storage_id = store
            .reserve_organization_storage("org-symlink-check".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-symlink-check".to_string(), storage_id.clone())
            .unwrap();
        store
            .mark_organization_storage_purging("org-symlink-check".to_string())
            .unwrap();

        let organization_dir = root.join("organizations");
        std::fs::create_dir_all(&organization_dir).unwrap();
        let outside = root.join("outside.sqlcipher");
        std::fs::write(&outside, b"must not be deleted").unwrap();
        let target = organization_dir.join(format!("org-{storage_id}.sqlcipher"));
        std::os::unix::fs::symlink(&outside, &target).unwrap();

        assert!(store
            .organization_purge_database_path("org-symlink-check".to_string(), storage_id)
            .is_err(), "symlink purge targets must be rejected");
        assert_eq!(std::fs::read(&outside).unwrap(), b"must not be deleted");

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[rustfmt::skip]
    fn purge_completion_is_atomic_and_requires_matching_server_ack_identity() {
        let (root, _identity, store) = test_store();
        let operation_id = "purge_operation_0012";
        let storage_id = store
            .reserve_organization_storage("org-ack-bound".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-ack-bound".to_string(), storage_id.clone())
            .unwrap();
        store
            .record_pending_organization_purges_json(operation(operation_id, "org-ack-bound"))
            .unwrap();
        store
            .mark_organization_storage_purging("org-ack-bound".to_string())
            .unwrap();

        assert!(store
            .complete_organization_purge_after_ack(
                "org-other".to_string(),
                Some(storage_id.clone()),
                operation_id.to_string(),
            )
            .is_err());
        assert!(store
            .complete_organization_purge_after_ack(
                "org-ack-bound".to_string(),
                Some("f".repeat(64)),
                operation_id.to_string(),
            )
            .is_err());
        assert!(store
            .is_organization_denied("org-ack-bound".to_string())
            .unwrap());
        let still_pending: Value =
            serde_json::from_str(&store.pending_organization_purges_json().unwrap()).unwrap();
        assert_eq!(still_pending.as_array().unwrap().len(), 1);

        store
            .complete_organization_purge_after_ack(
                "org-ack-bound".to_string(),
                Some(storage_id),
                operation_id.to_string(),
            )
            .unwrap();
        assert!(!store
            .is_organization_denied("org-ack-bound".to_string())
            .unwrap());
        let pending: Value =
            serde_json::from_str(&store.pending_organization_purges_json().unwrap()).unwrap();
        assert!(pending.as_array().unwrap().is_empty());
        assert!(store
            .ready_organization_storage_id("org-ack-bound".to_string())
            .is_err());

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    #[rustfmt::skip]
    fn purge_completion_without_storage_rejects_a_remaining_catalog_entry() {
        let (root, _identity, store) = test_store();
        let operation_id = "purge_operation_0013";
        let storage_id = store
            .reserve_organization_storage("org-no-storage".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-no-storage".to_string(), storage_id)
            .unwrap();
        store
            .record_pending_organization_purges_json(operation(operation_id, "org-no-storage"))
            .unwrap();

        assert!(store
            .complete_organization_purge_after_ack(
                "org-no-storage".to_string(),
                None,
                operation_id.to_string(),
            )
            .is_err());
        assert!(store
            .is_organization_denied("org-no-storage".to_string())
            .unwrap());

        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn revoked_device_cleanup_snapshots_and_marks_every_catalogued_store_for_retry() {
        let (root, _identity, store) = test_store();
        let storage_b = store
            .reserve_organization_storage("org-revoked-b".to_string())
            .unwrap();
        let storage_a = store
            .reserve_organization_storage("org-revoked-a".to_string())
            .unwrap();
        store
            .mark_organization_storage_ready("org-revoked-a".to_string(), storage_a.clone())
            .unwrap();
        store
            .mark_organization_storage_ready("org-revoked-b".to_string(), storage_b.clone())
            .unwrap();

        let expected = vec![
            ("org-revoked-a".to_string(), storage_a),
            ("org-revoked-b".to_string(), storage_b),
        ];
        assert_eq!(
            store
                .catalogued_organization_storages_for_revoked_cleanup()
                .unwrap(),
            expected
        );

        let database = store.database.lock().unwrap();
        let mut statement = database
            .prepare("SELECT org_id, state FROM organization_database_catalog ORDER BY org_id")
            .unwrap();
        let states: Vec<(String, String)> = statement
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .unwrap()
            .map(Result::unwrap)
            .collect();
        assert_eq!(
            states,
            vec![
                ("org-revoked-a".to_string(), "purging".to_string()),
                ("org-revoked-b".to_string(), "purging".to_string()),
            ]
        );
        drop(statement);
        drop(database);

        // A retry returns the same opaque targets and does not require catalog reconstruction.
        assert_eq!(
            store
                .catalogued_organization_storages_for_revoked_cleanup()
                .unwrap(),
            expected
        );
        drop(store);
        std::fs::remove_dir_all(root).unwrap();
    }
}
