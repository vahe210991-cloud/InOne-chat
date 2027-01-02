use std::collections::{HashMap, HashSet};
use std::fs::OpenOptions;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, OnceLock};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use p256::ecdsa::{
    signature::{Signer, Verifier},
    Signature, SigningKey, VerifyingKey,
};
use zeroize::{Zeroize, Zeroizing};

use serde::Serialize;

use sha2::{Digest, Sha256};

use flutter_rust_bridge::frb;
use mls_client::{
    connect_with_session_coordinated, open_organization_client, resume_with_session_coordinated,
    Client, Incoming, KeyStore, RoomStorageScope,
};
use rusqlite::Connection;
use serde_json::{json, Value};

use super::control::{
    open_control_store_with_key_store, open_existing_control_store_with_key_store, ControlKeyStore,
    ControlStore,
};
use crate::secure_store::PlatformKeyStore;

/// Rust-owned persistent OpenMLS session. The refresh token and SQLCipher
/// database key never have getters in the Dart-facing API.
#[frb(opaque)]
pub struct MlsSession {
    client: Mutex<Option<Client>>,
    base_url: String,
    organization_lifecycle: Mutex<()>,
    organization_discovery_lock: Mutex<()>,
    organization_clients: Mutex<HashMap<String, Client>>,
    database_path: String,
    user_id: String,
    device_id: String,
    identity_scope: String,
    keys: Arc<dyn KeyStore>,
    control_keys: Arc<dyn ControlKeyStore>,
    // Declared after `client`: SQLite/OpenMLS drops before this reservation releases.
    identity_reservation: Mutex<Option<IdentityReservation>>,
    // Held for the complete live-session lifetime; SQLite releases it on crash.
    cross_process_lock: Mutex<Option<CrossProcessLifecycleLock>>,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum IncomingMessage {
    Text {
        room_id: String,
        event_id: String,
        text: String,
        mine: bool,
    },
    Attachment {
        room_id: String,
        event_id: String,
        file_id: String,
        name: String,
        mime_type: String,
        size: u64,
        mine: bool,
    },
    Unreadable {
        room_id: String,
        event_id: String,
        mine: bool,
    },
}

/// Cross-process account/device exclusion backed by SQLite's OS-managed
/// database locking. BEGIN IMMEDIATE is held for the live session lifetime;
/// process termination releases it without a stale lease or timeout race.
struct CrossProcessLifecycleLock {
    _connection: Connection,
}

impl CrossProcessLifecycleLock {
    fn acquire(directory: &str, identity: &str) -> Result<Self, String> {
        Self::acquire_with_timeout(directory, identity, std::time::Duration::from_secs(5))
    }

    fn acquire_with_timeout(
        directory: &str,
        identity: &str,
        timeout: std::time::Duration,
    ) -> Result<Self, String> {
        let digest = format!("{:x}", Sha256::digest(identity.as_bytes()));
        let path = Path::new(directory).join(format!(".inone-session-{digest}.lock.sqlite"));
        match std::fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.file_type().is_symlink() || !metadata.is_file() => {
                return Err("MLS lifecycle lock path is not a regular file".to_string());
            }
            Ok(_) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                let mut options = OpenOptions::new();
                options.write(true).create_new(true);
                #[cfg(unix)]
                {
                    use std::os::unix::fs::OpenOptionsExt;
                    options.mode(0o600);
                }
                match options.open(&path) {
                    Ok(file) => drop(file),
                    Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {}
                    Err(error) => {
                        return Err(format!("create MLS lifecycle lock file: {error}"));
                    }
                }
            }
            Err(error) => return Err(format!("inspect MLS lifecycle lock file: {error}")),
        }
        let metadata = std::fs::symlink_metadata(&path)
            .map_err(|error| format!("verify MLS lifecycle lock file: {error}"))?;
        if metadata.file_type().is_symlink() || !metadata.is_file() {
            return Err("MLS lifecycle lock path is not a regular file".to_string());
        }
        let connection =
            Connection::open(&path).map_err(|error| format!("open MLS lifecycle lock: {error}"))?;
        connection
            .busy_timeout(timeout)
            .map_err(|error| format!("configure MLS lifecycle lock timeout: {error}"))?;
        connection
            .execute_batch(
                "PRAGMA journal_mode = DELETE;
                 PRAGMA synchronous = FULL;
                 CREATE TABLE IF NOT EXISTS lifecycle_lock_meta (
                   singleton INTEGER PRIMARY KEY CHECK (singleton = 1)
                 );
                 BEGIN IMMEDIATE;",
            )
            .map_err(|error| format!("acquire cross-process MLS lifecycle lock: {error}"))?;
        Ok(Self {
            _connection: connection,
        })
    }
}

static ACTIVE_IDENTITIES: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();

struct IdentityReservation {
    identity: String,
}

impl Drop for IdentityReservation {
    fn drop(&mut self) {
        let active = ACTIVE_IDENTITIES.get_or_init(|| Mutex::new(HashSet::new()));
        let mut active = active
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        active.remove(&self.identity);
    }
}

fn reserve_identity(identity: &str) -> Result<IdentityReservation, String> {
    let active = ACTIVE_IDENTITIES.get_or_init(|| Mutex::new(HashSet::new()));
    let mut active = active
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if !active.insert(identity.to_string()) {
        return Err("MLS session is already active for this user/device identity".to_string());
    }
    Ok(IdentityReservation {
        identity: identity.to_string(),
    })
}

fn validated_identity(user_id: &str, device_id: &str) -> Result<String, String> {
    for (name, value) in [("user_id", user_id), ("device_id", device_id)] {
        if value.trim().is_empty() {
            return Err(format!("{name} is required"));
        }
        if (name == "device_id" && value.contains('/')) || value.chars().any(char::is_control) {
            return Err(format!("{name} contains a forbidden character"));
        }
    }
    Ok(format!("{user_id}/{device_id}"))
}

fn normalized_database_directory(directory: &str, create: bool) -> Result<String, String> {
    let path = Path::new(directory);
    if !path.is_absolute() {
        return Err("MLS database directory must be an absolute app-private path".to_string());
    }
    if create {
        std::fs::create_dir_all(path)
            .map_err(|error| format!("создание каталога базы MLS: {error}"))?;
    }
    let canonical = std::fs::canonicalize(path)
        .map_err(|error| format!("проверка каталога базы MLS: {error}"))?;
    if !canonical.is_dir() {
        return Err("MLS database path is not a directory".to_string());
    }
    Ok(canonical.to_string_lossy().into_owned())
}

fn purge_database_directory(directory: &str) -> Result<String, String> {
    let path = Path::new(directory);
    if !path.is_absolute() {
        return Err("MLS database directory must be an absolute app-private path".to_string());
    }
    match std::fs::canonicalize(path) {
        Ok(canonical) if canonical.is_dir() => Ok(canonical.to_string_lossy().into_owned()),
        Ok(_) => Err("MLS database path is not a directory".to_string()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
            // Without the stable lock directory, cross-process exclusion cannot
            // be proven. Never delete a protected key through an unlocked path.
            Err("MLS database directory is missing; refusing key cleanup without cross-process lifecycle exclusion".to_string())
        }
        Err(error) => Err(format!("проверка каталога базы MLS: {error}")),
    }
}

fn database_path_for_identity(directory: &str, identity: &str) -> String {
    let digest = Sha256::digest(identity.as_bytes());
    let filename = digest
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    PathBuf::from(directory)
        .join(format!("{filename}.sqlcipher"))
        .to_string_lossy()
        .into_owned()
}

fn ffi_guard<T>(operation: impl FnOnce() -> Result<T, String>) -> Result<T, String> {
    catch_unwind(AssertUnwindSafe(operation))
        .unwrap_or_else(|_| Err("panic at the MLS Rust FFI boundary".to_string()))
}

/// Before the durable catalog cutover, the legacy source remains authoritative.
/// A destination MLS group alone cannot prove that all application-owned room rows
/// were copied, so a missing source must never be treated as a completed copy.
fn require_legacy_source_before_cutover(source_has_room: bool) -> Result<(), String> {
    if !source_has_room {
        return Err(
            "legacy source room is missing before durable cutover; refusing to infer completed application-state migration from destination MLS state".to_string(),
        );
    }
    Ok(())
}

/// Ownership inventory is authoritative only while the legacy source is intact.
/// After durable cutover, recovery must finish cleanup even if earlier room purges
/// have already made the source inventory incomplete.
fn migration_account_global_table_allowed(table_name: &str) -> bool {
    matches!(
        table_name,
        "client_meta"
            | "client_remote_config"
            | "openmls_key_packages"
            | "openmls_signature_keys"
            | "openmls_sqlite_storage_migrations"
    )
}

fn migration_source_key_metadata_table_allowed(table_name: &str) -> bool {
    matches!(
        table_name,
        "inone_legacy_source_key_manifests" | "inone_legacy_source_key_ownership"
    )
}

fn migration_requires_legacy_ownership_preflight(state: &str) -> Result<bool, String> {
    match state {
        "planned" | "copying" | "verifying" => Ok(true),
        "cutover_pending_source_purge" => Ok(false),
        _ => Err("organization migration journal is in an unsupported state".to_string()),
    }
}

fn pending_organization_purge_barrier_active(pending_json: &str) -> Result<bool, String> {
    let pending: Value = serde_json::from_str(pending_json)
        .map_err(|error| format!("decode local organization purge barriers: {error}"))?;
    let operations = pending
        .as_array()
        .ok_or_else(|| "local organization purge barriers are not a valid array".to_string())?;
    Ok(!operations.is_empty())
}

fn validated_migration_checkpoint(
    checkpoint_text: &str,
    state: &str,
) -> Result<Vec<String>, String> {
    let expected_phase = match state {
        "planned" => "planned",
        "copying" => "copying",
        "verifying" => "verified",
        "cutover_pending_source_purge" => "cutover_pending_source_purge",
        _ => return Err("organization migration journal is in an unsupported state".to_string()),
    };
    let checkpoint: Value = serde_json::from_str(checkpoint_text)
        .map_err(|error| format!("decode pending migration checkpoint: {error}"))?;
    if checkpoint.get("phase").and_then(Value::as_str) != Some(expected_phase) {
        return Err(
            "pending migration checkpoint phase conflicts with durable journal state".to_string(),
        );
    }
    let rooms = checkpoint
        .get("roomIds")
        .and_then(Value::as_array)
        .filter(|rooms| !rooms.is_empty())
        .ok_or_else(|| "pending migration checkpoint has no room list".to_string())?;
    let mut room_ids = Vec::with_capacity(rooms.len());
    for room in rooms {
        let room_id = room
            .as_str()
            .filter(|value| {
                !value.trim().is_empty()
                    && value.len() <= 255
                    && !value.chars().any(char::is_control)
            })
            .ok_or_else(|| "pending migration checkpoint has an invalid room ID".to_string())?;
        room_ids.push(room_id.to_string());
    }
    room_ids.sort();
    room_ids.dedup();
    if room_ids.len() != rooms.len() {
        return Err("pending migration checkpoint contains duplicate room IDs".to_string());
    }
    Ok(room_ids)
}
/// Final cutover requires complete ownership. Staging may defer only OpenMLS
/// encryption-key ownership until each authenticated group import records its
/// exact source-key manifest; all other unknown scopes remain blocked.
fn validate_legacy_migration_ownership(inventory_text: &str) -> Result<(), String> {
    validate_legacy_migration_ownership_with_policy(inventory_text, false)
}

fn validate_legacy_migration_ownership_for_staging(inventory_text: &str) -> Result<(), String> {
    validate_legacy_migration_ownership_with_policy(inventory_text, true)
}

fn validate_legacy_migration_ownership_with_policy(
    inventory_text: &str,
    allow_pending_encryption_keys: bool,
) -> Result<(), String> {
    let inventory: Value = serde_json::from_str(inventory_text)
        .map_err(|error| format!("decode legacy MLS ownership inventory: {error}"))?;
    if inventory.get("safeToPartition").and_then(Value::as_bool) != Some(true)
        && !allow_pending_encryption_keys
    {
        // Keep the fail-closed decision, but report the ownership evidence that
        // prevented cutover. Never include public-key bytes or serialized key data.
        let unresolved = inventory
            .get("ownership")
            .and_then(Value::as_array)
            .map(|entries| {
                entries
                    .iter()
                    .filter(|entry| {
                        entry.get("ownershipProven").and_then(Value::as_bool) != Some(true)
                    })
                    .map(|entry| {
                        let table = entry
                            .get("table")
                            .and_then(Value::as_str)
                            .unwrap_or("<unknown>");
                        let scope = entry
                            .get("scope")
                            .and_then(Value::as_str)
                            .unwrap_or("<unknown>");
                        let row_count = entry.get("rowCount").and_then(Value::as_u64).unwrap_or(0);
                        let evidence = entry
                            .get("evidence")
                            .and_then(Value::as_str)
                            .unwrap_or("no evidence");
                        format!("{table}:{scope}:{row_count}:{evidence}")
                    })
                    .collect::<Vec<_>>()
            })
            .unwrap_or_default();
        let foreign_key_violations = inventory
            .get("foreignKeyViolationCount")
            .and_then(Value::as_u64)
            .unwrap_or(u64::MAX);
        return Err(format!(
            "legacy MLS ownership is not fully classified; refusing migration before destination provisioning (classificationComplete={:?}, foreignKeyViolations={foreign_key_violations}, unresolved={unresolved:?})",
            inventory.get("classificationComplete").and_then(Value::as_bool)
        ));
    }
    if inventory.get("formatVersion").and_then(Value::as_u64) != Some(2) {
        return Err("legacy MLS ownership inventory has an unsupported format".to_string());
    }
    if inventory
        .get("classificationComplete")
        .and_then(Value::as_bool)
        != Some(true)
        && !allow_pending_encryption_keys
    {
        return Err("legacy MLS ownership inventory classification is incomplete".to_string());
    }
    if inventory
        .get("databaseUserVersion")
        .and_then(Value::as_u64)
        .is_none()
    {
        return Err("legacy MLS ownership inventory has no database schema version".to_string());
    }

    let tables = inventory
        .get("tables")
        .and_then(Value::as_array)
        .ok_or_else(|| "legacy MLS ownership inventory has no table schema report".to_string())?;
    let declared_table_count = inventory
        .get("tableCount")
        .and_then(Value::as_u64)
        .ok_or_else(|| "legacy MLS ownership inventory has no table count".to_string())?;
    if declared_table_count != tables.len() as u64 {
        return Err("legacy MLS ownership inventory table count is inconsistent".to_string());
    }
    for table in tables {
        let table_name = table.get("table").and_then(Value::as_str);
        // The table catalog proves schema shape only. Ownership is deliberately
        // recorded per row in the separate ownership inventory below.
        if table.get("schemaSupported").and_then(Value::as_bool) != Some(true) {
            return Err(format!(
                "legacy MLS ownership inventory contains an unsupported schema for table {:?}",
                table_name
            ));
        }
        let fingerprint = table
            .get("schemaFingerprint")
            .and_then(Value::as_str)
            .ok_or_else(|| "legacy MLS ownership table has no schema fingerprint".to_string())?;
        if fingerprint.len() != 64 || !fingerprint.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("legacy MLS ownership table has an invalid schema fingerprint".to_string());
        }
    }

    if inventory
        .get("foreignKeyViolationCount")
        .and_then(Value::as_u64)
        != Some(0)
        || inventory
            .get("foreignKeyViolationSample")
            .and_then(Value::as_array)
            .is_none_or(|violations| !violations.is_empty())
    {
        return Err("legacy MLS database has unresolved foreign-key violations".to_string());
    }

    let room_rows = inventory
        .get("roomIds")
        .and_then(Value::as_array)
        .ok_or_else(|| "legacy MLS ownership inventory has no room ID list".to_string())?;
    let mut room_ids = HashSet::with_capacity(room_rows.len());
    for row in room_rows {
        let room_id = row
            .as_str()
            .filter(|value| {
                !value.trim().is_empty()
                    && value.len() <= 255
                    && !value.chars().any(char::is_control)
            })
            .ok_or_else(|| {
                "legacy MLS ownership inventory contains an invalid room ID".to_string()
            })?;
        if !room_ids.insert(room_id) {
            return Err("legacy MLS ownership inventory contains duplicate room IDs".to_string());
        }
    }

    let mut table_row_counts = HashMap::with_capacity(tables.len());
    for table in tables {
        let table_name = table
            .get("table")
            .and_then(Value::as_str)
            .ok_or_else(|| "legacy MLS ownership table has no name".to_string())?;
        let row_count = table
            .get("rowCount")
            .and_then(Value::as_u64)
            .ok_or_else(|| "legacy MLS ownership table has an invalid row count".to_string())?;
        if table_row_counts.insert(table_name, row_count).is_some() {
            return Err(
                "legacy MLS ownership inventory contains duplicate table names".to_string(),
            );
        }
    }

    let ownership = inventory
        .get("ownership")
        .and_then(Value::as_array)
        .ok_or_else(|| "legacy MLS ownership inventory has no ownership entries".to_string())?;
    let mut classified_row_counts: HashMap<&str, u64> = HashMap::new();
    let mut classified_tables = HashSet::new();
    let mut empty_classified_tables = HashSet::new();
    for entry in ownership {
        let table_name = entry
            .get("table")
            .and_then(Value::as_str)
            .ok_or_else(|| "legacy MLS ownership entry has no table name".to_string())?;
        let scope = entry.get("scope").and_then(Value::as_str);
        let row_count = entry
            .get("rowCount")
            .and_then(Value::as_u64)
            .ok_or_else(|| "legacy MLS ownership entry has an invalid row count".to_string())?;
        let provisional_encryption_key = allow_pending_encryption_keys
            && table_name == "openmls_encryption_keys"
            && scope == Some("unassigned_key_material")
            && row_count > 0
            && entry.get("ownershipProven").and_then(Value::as_bool) == Some(false);
        if entry.get("ownershipProven").and_then(Value::as_bool) != Some(true)
            && !provisional_encryption_key
        {
            let evidence = entry
                .get("evidence")
                .and_then(Value::as_str)
                .unwrap_or("no evidence supplied");
            return Err(format!(
                "legacy MLS ownership entry is not proven: table={table_name}, scope={scope:?}, row_count={row_count}, evidence={evidence}"
            ));
        }
        if !table_row_counts.contains_key(table_name) {
            return Err("legacy MLS ownership entry references an unknown table".to_string());
        }
        classified_tables.insert(table_name);
        let classified = classified_row_counts.entry(table_name).or_default();
        *classified = classified
            .checked_add(row_count)
            .ok_or_else(|| "legacy MLS ownership row count overflow".to_string())?;

        match entry.get("scope").and_then(Value::as_str) {
            Some("room") if row_count > 0 => {
                let room_id = entry
                    .get("roomId")
                    .and_then(Value::as_str)
                    .ok_or_else(|| "room-owned MLS record has no room ID".to_string())?;
                if !room_ids.contains(room_id) {
                    return Err(
                        "room-owned MLS record references a room absent from the ownership inventory"
                            .to_string(),
                    );
                }
            }
            Some("empty_known") if row_count == 0 => {
                if !empty_classified_tables.insert(table_name) {
                    return Err(
                        "legacy MLS ownership table has duplicate empty classifications"
                            .to_string(),
                    );
                }
            }
            Some("account_global")
                if row_count > 0 && migration_account_global_table_allowed(table_name) => {}
            Some("migration_metadata")
                if row_count > 0 && migration_source_key_metadata_table_allowed(table_name) => {}
            Some("unassigned_key_material") if provisional_encryption_key => {}
            Some(scope) => {
                return Err(format!(
                    "legacy MLS ownership inventory contains unresolved scope: {scope}"
                ));
            }
            None => {
                return Err("legacy MLS ownership entry has no scope".to_string());
            }
        }
    }
    for (table_name, row_count) in table_row_counts {
        if !classified_tables.contains(table_name) {
            return Err(format!(
                "legacy MLS ownership table has no row classification: {table_name}"
            ));
        }
        if row_count == 0 {
            if !empty_classified_tables.contains(table_name) {
                return Err(format!(
                    "empty MLS ownership table has no explicit empty classification: {table_name}"
                ));
            }
        } else if classified_row_counts.get(table_name).copied().unwrap_or(0) != row_count {
            return Err(format!(
                "legacy MLS ownership row coverage is incomplete for table {table_name}"
            ));
        }
    }
    Ok(())
}

fn map_incoming(items: Vec<Incoming>) -> Vec<IncomingMessage> {
    items
        .into_iter()
        .map(|item| match item {
            Incoming::Text {
                room_id,
                event_id,
                text,
                mine,
            } => IncomingMessage::Text {
                room_id,
                event_id,
                text,
                mine,
            },
            Incoming::Attachment {
                room_id,
                event_id,
                file_id,
                name,
                mime_type,
                size,
                mine,
            } => IncomingMessage::Attachment {
                room_id,
                event_id,
                file_id,
                name,
                mime_type,
                size,
                mine,
            },
            Incoming::Unreadable {
                room_id,
                event_id,
                mine,
            } => IncomingMessage::Unreadable {
                room_id,
                event_id,
                mine,
            },
        })
        .collect()
}

impl MlsSession {
    fn open_control_store(
        &self,
        directory: String,
    ) -> Result<super::control::ControlStore, String> {
        open_control_store_with_key_store(
            self.user_id.clone(),
            self.device_id.clone(),
            directory,
            self.control_keys.as_ref(),
        )
    }

    fn ensure_no_pending_organization_purge(&self) -> Result<(), String> {
        let directory = Path::new(&self.database_path)
            .parent()
            .ok_or_else(|| "MLS database has no parent directory".to_string())?
            .to_string_lossy()
            .into_owned();
        let control = open_control_store_with_key_store(
            self.user_id.clone(),
            self.device_id.clone(),
            directory,
            self.control_keys.as_ref(),
        )?;
        let pending_json = control.pending_organization_purges_json()?;
        if pending_organization_purge_barrier_active(&pending_json)? {
            return Err(
                "MLS operations are blocked by a pending organization purge barrier".to_string(),
            );
        }
        Ok(())
    }

    fn with_client<T>(
        &self,
        operation: impl FnOnce(&mut Client) -> Result<T, String>,
    ) -> Result<T, String> {
        // Check after acquiring the client mutex. The purge synchronization
        // path holds the same mutex until its durable tombstones are committed,
        // preventing an operation from passing a stale pre-lock barrier check.
        self.with_client_unchecked(|client| {
            self.ensure_no_pending_organization_purge()?;
            operation(client)
        })
    }

    /// Creates or resumes an organization store only from a fresh authenticated room grant.
    /// The catalog remains provisioning until SQLCipher, OpenMLS migrations, client schema,
    /// and database integrity have all been verified.
    fn provision_discovered_organization_storage(
        &self,
        room_id: &str,
        expected_org: &str,
    ) -> Result<(), String> {
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let grant = self.with_client(|personal| {
            match personal.room_storage_scope(room_id)? {
                RoomStorageScope::Organization { org_id } if org_id == expected_org => {
                    if personal.has_local_room_state(room_id)? {
                        return Err(
                            "legacy MLS room state is still present in the personal database; organization provisioning is blocked until verified migration"
                                .to_string(),
                        );
                    }
                    let grant = personal.organization_storage_grant(room_id)?;
                    if grant.organization_id() != expected_org {
                        return Err("organization room scope changed during provisioning grant resolution".to_string());
                    }
                    Ok(grant)
                }
                RoomStorageScope::Organization { .. } =>
                    Err("server organization scope conflicts with provisioning inventory".to_string()),
                RoomStorageScope::Personal =>
                    Err("server reclassified a provisioning room as personal".to_string()),
            }
        })?;

        let directory = Path::new(&self.database_path)
            .parent()
            .ok_or_else(|| "MLS database has no parent directory".to_string())?
            .to_string_lossy()
            .into_owned();
        let control = self.open_control_store(directory)?;
        if control.organization_migration_requires_recovery(expected_org.to_string())? {
            return Err(
                "organization storage has an unfinished migration; automatic provisioning is blocked until journal recovery completes"
                    .to_string(),
            );
        }
        match control.ready_organization_storage_id(expected_org.to_string()) {
            Ok(_) => return Ok(()),
            Err(error) if error == "organization database is not provisioned and ready" => {}
            Err(error) => return Err(error),
        }
        let storage_id = control.reserve_organization_storage(expected_org.to_string())?;
        let (bound, database_path) = control.bind_provisioning_organization_storage(grant)?;
        if bound.storage_id() != storage_id || bound.organization_id() != expected_org {
            return Err(
                "organization provisioning reservation does not match the authenticated grant"
                    .to_string(),
            );
        }
        drop(control);

        let database = Path::new(&database_path);
        if let Ok(metadata) = std::fs::symlink_metadata(database) {
            if !metadata.is_file() || metadata.file_type().is_symlink() {
                return Err(
                    "organization provisioning path is not a regular database file".to_string(),
                );
            }
        }
        let mut client = open_organization_client(
            &self.base_url,
            &self.user_id,
            &self.device_id,
            bound,
            &database_path,
            Arc::clone(&self.keys),
        )?;
        client.verify_storage_ready()?;
        drop(client);

        let metadata = std::fs::symlink_metadata(database)
            .map_err(|error| format!("verify provisioned organization database file: {error}"))?;
        if !metadata.is_file() || metadata.file_type().is_symlink() || metadata.len() == 0 {
            return Err(
                "provisioned organization database is not a non-empty regular file".to_string(),
            );
        }
        let canonical_database = std::fs::canonicalize(database)
            .map_err(|error| format!("canonicalize provisioned organization database: {error}"))?;
        let canonical_parent = database
            .parent()
            .ok_or_else(|| "organization database path has no parent".to_string())?;
        let canonical_parent = std::fs::canonicalize(canonical_parent)
            .map_err(|error| format!("canonicalize organization database directory: {error}"))?;
        if canonical_database.parent() != Some(canonical_parent.as_path()) {
            return Err(
                "provisioned organization database escaped its catalog directory".to_string(),
            );
        }

        let control = self.open_control_store(
            canonical_parent
                .parent()
                .ok_or_else(|| "organization directory has no app-private parent".to_string())?
                .to_string_lossy()
                .into_owned(),
        )?;
        control.mark_organization_storage_ready(expected_org.to_string(), storage_id.clone())?;
        control.record_organization_room_binding(
            room_id.to_string(),
            expected_org.to_string(),
            storage_id,
        )?;
        Ok(())
    }

    /// Completes journaled migration of legacy organization rooms before normal routing.
    /// Source records are retained until every destination room has been verified; the
    /// source is then purged while the lifecycle lock prevents concurrent room traffic.
    fn migrate_legacy_organization_rooms(&self) -> Result<usize, String> {
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization migration lifecycle lock: {error}"))?;
        let directory = Path::new(&self.database_path)
            .parent()
            .ok_or_else(|| "MLS database has no parent directory".to_string())?
            .to_string_lossy()
            .into_owned();
        self.with_client(|personal| {
            let inventory_json = personal.organization_room_inventory_json()?;
            let inventory: Value = serde_json::from_str(&inventory_json).map_err(|error| {
                format!("decode authenticated organization room inventory: {error}")
            })?;
            let rows = inventory.as_array().ok_or_else(|| {
                "authenticated organization room inventory is not an array".to_string()
            })?;
            let mut rooms_by_org: HashMap<String, Vec<String>> = HashMap::new();
            for row in rows {
                let room_id = row
                    .get("roomId")
                    .and_then(Value::as_str)
                    .filter(|value| {
                        !value.trim().is_empty()
                            && value.len() <= 255
                            && !value.chars().any(char::is_control)
                    })
                    .ok_or_else(|| {
                        "authenticated organization inventory has an invalid room ID".to_string()
                    })?;
                let org_id = row
                    .get("orgId")
                    .and_then(Value::as_str)
                    .filter(|value| {
                        !value.trim().is_empty()
                            && value.len() <= 256
                            && !value.chars().any(char::is_control)
                    })
                    .ok_or_else(|| {
                        "authenticated organization inventory has an invalid organization ID"
                            .to_string()
                    })?;
                match personal.room_storage_scope(room_id)? {
                    RoomStorageScope::Organization { org_id: actual } if actual == org_id => {}
                    RoomStorageScope::Organization { .. } => {
                        return Err(
                            "server room scope conflicts with authenticated organization inventory"
                                .to_string(),
                        )
                    }
                    RoomStorageScope::Personal => {
                        return Err(
                            "server reclassified an organization migration room as personal"
                                .to_string(),
                        )
                    }
                }
                rooms_by_org
                    .entry(org_id.to_string())
                    .or_default()
                    .push(room_id.to_string());
            }
            for rooms in rooms_by_org.values_mut() {
                rooms.sort();
                rooms.dedup();
            }

            let control = self.open_control_store(directory.clone())?;
            let pending_json = control.pending_organization_migrations_json()?;
            let pending_value: Value = serde_json::from_str(&pending_json).map_err(|error| {
                format!("decode pending organization migration journal: {error}")
            })?;
            let pending_rows = pending_value.as_array().ok_or_else(|| {
                "pending organization migration journal is not an array".to_string()
            })?;
            let mut pending_by_org: HashMap<String, Value> = HashMap::new();
            for row in pending_rows {
                let org_id = row
                    .get("orgId")
                    .and_then(Value::as_str)
                    .ok_or_else(|| "pending migration has no organization identity".to_string())?;
                if pending_by_org
                    .insert(org_id.to_string(), row.clone())
                    .is_some()
                {
                    return Err(
                        "multiple active migration journals exist for one organization".to_string(),
                    );
                }
            }

            let mut organizations: HashSet<String> = rooms_by_org.keys().cloned().collect();
            organizations.extend(pending_by_org.keys().cloned());
            let mut migrated_rooms = 0usize;
            let mut organizations: Vec<String> = organizations.into_iter().collect();
            organizations.sort();

            for org_id in organizations {
                let pending = pending_by_org.get(&org_id);
                let (migration_id, storage_id, state, room_ids) = if let Some(row) = pending {
                    let migration_id = row
                        .get("migrationId")
                        .and_then(Value::as_str)
                        .filter(|value| {
                            value.len() == 32 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
                        })
                        .ok_or_else(|| "pending migration has an invalid operation ID".to_string())?
                        .to_string();
                    let storage_id = row
                        .get("destinationStorageId")
                        .and_then(Value::as_str)
                        .filter(|value| {
                            value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
                        })
                        .ok_or_else(|| {
                            "pending migration has an invalid destination storage ID".to_string()
                        })?
                        .to_string();
                    let state = row
                        .get("state")
                        .and_then(Value::as_str)
                        .ok_or_else(|| "pending migration has no state".to_string())?
                        .to_string();
                    // Once cutover is durable, recovery must move forward to source cleanup;
                    // do not let a newly stricter preflight strand that committed destination.
                    if migration_requires_legacy_ownership_preflight(&state)? {
                        let ownership_json = personal.migration_ownership_inventory_json()?;
                        if state == "verifying" {
                            validate_legacy_migration_ownership(&ownership_json)?;
                        } else {
                            validate_legacy_migration_ownership_for_staging(&ownership_json)?;
                        }
                    }
                    let checkpoint_text = row
                        .get("checkpoint")
                        .and_then(Value::as_str)
                        .ok_or_else(|| "pending migration has no checkpoint".to_string())?;
                    let room_ids = validated_migration_checkpoint(checkpoint_text, &state)?;
                    (migration_id, storage_id, state, room_ids)
                } else {
                    let mut room_ids = Vec::new();
                    for room_id in rooms_by_org.get(&org_id).into_iter().flatten() {
                        if personal.has_local_room_state(room_id)? {
                            room_ids.push(room_id.clone());
                        }
                    }
                    if room_ids.is_empty() {
                        continue;
                    }
                    // Preflight before reserving a destination or creating a migration journal.
                    let ownership_json = personal.migration_ownership_inventory_json()?;
                    validate_legacy_migration_ownership_for_staging(&ownership_json)?;
                    let grant = personal.organization_storage_grant(&room_ids[0])?;
                    if grant.organization_id() != org_id {
                        return Err("organization grant changed while planning legacy migration"
                            .to_string());
                    }
                    let storage_id = control.reserve_organization_storage(org_id.clone())?;
                    let checkpoint =
                        serde_json::json!({"roomIds": room_ids, "phase": "planned"}).to_string();
                    let migration_id = control.begin_organization_migration(
                        org_id.clone(),
                        "legacy-personal-v1".to_string(),
                        storage_id.clone(),
                        checkpoint,
                    )?;
                    (migration_id, storage_id, "planned".to_string(), room_ids)
                };

                if room_ids.is_empty() {
                    return Err("organization migration has an empty room set".to_string());
                }
                for room_id in &room_ids {
                    match personal.room_storage_scope(room_id)? {
                        RoomStorageScope::Organization { org_id: actual } if actual == org_id => {}
                        RoomStorageScope::Organization { .. } => {
                            return Err(
                                "server organization scope changed during migration recovery"
                                    .to_string(),
                            )
                        }
                        RoomStorageScope::Personal => {
                            return Err("server reclassified a pending migration room as personal"
                                .to_string())
                        }
                    }
                }
                let grant = personal.organization_storage_grant(&room_ids[0])?;
                if grant.organization_id() != org_id {
                    return Err(
                        "server organization grant does not match migration journal".to_string()
                    );
                }
                let (bound, database_path) = if state == "cutover_pending_source_purge" {
                    control.bind_ready_organization_storage(grant)?
                } else {
                    control.bind_provisioning_organization_storage(grant)?
                };
                if bound.organization_id() != org_id || bound.storage_id() != storage_id {
                    return Err(
                        "migration destination binding does not match durable journal".to_string(),
                    );
                }
                let mut destination = open_organization_client(
                    &self.base_url,
                    &self.user_id,
                    &self.device_id,
                    bound,
                    &database_path,
                    Arc::clone(&self.keys),
                )?;
                destination.verify_storage_ready()?;

                let mut current_state = state;
                if current_state == "planned" {
                    control.advance_organization_migration(
                        migration_id.clone(),
                        "planned".to_string(),
                        "copying".to_string(),
                        serde_json::json!({"roomIds": room_ids, "phase": "copying"}).to_string(),
                    )?;
                    current_state = "copying".to_string();
                }
                if current_state == "copying" {
                    for room_id in &room_ids {
                        let source_has_room = personal.has_local_room_state(room_id)?;
                        require_legacy_source_before_cutover(source_has_room)?;
                        personal.migrate_legacy_room_to(
                            &mut destination,
                            room_id,
                            &migration_id,
                            &storage_id,
                        )?;
                        if !destination.has_local_room_state(room_id)?
                            || destination.local_epoch(room_id).is_none()
                        {
                            return Err("destination MLS room verification failed before cutover"
                                .to_string());
                        }
                        if destination.members_of(room_id)?.is_empty() {
                            return Err(
                                "destination MLS room has no verified membership".to_string()
                            );
                        }
                    }
                    control.advance_organization_migration(
                        migration_id.clone(),
                        "copying".to_string(),
                        "verifying".to_string(),
                        serde_json::json!({"roomIds": room_ids, "phase": "verified"}).to_string(),
                    )?;
                    current_state = "verifying".to_string();
                }

                if current_state == "verifying" {
                    // Verify the complete destination before atomically making it authoritative.
                    // The source is intentionally untouched until this catalog/journal transaction commits.
                    for room_id in &room_ids {
                        let source_has_room = personal.has_local_room_state(room_id)?;
                        require_legacy_source_before_cutover(source_has_room)?;
                        personal.migrate_legacy_room_to(
                            &mut destination,
                            room_id,
                            &migration_id,
                            &storage_id,
                        )?;
                        if !destination.has_local_room_state(room_id)?
                            || destination.local_epoch(room_id).is_none()
                        {
                            return Err("verified migration destination is incomplete".to_string());
                        }
                        if destination.members_of(room_id)?.is_empty() {
                            return Err("verified migration destination has no members".to_string());
                        }
                    }
                    // The import receipts now bind every migrated group-owned encryption
                    // key. Re-run the strict inventory before the durable route cutover;
                    // any key that remains unassigned keeps the source authoritative.
                    let ownership_json = personal.migration_ownership_inventory_json()?;
                    validate_legacy_migration_ownership(&ownership_json)?;
                    let bindings_json = serde_json::to_string(&room_ids).map_err(|error| {
                        format!("serialize verified migration room bindings: {error}")
                    })?;
                    control.commit_organization_migration(
                        migration_id.clone(),
                        org_id.clone(),
                        storage_id.clone(),
                        bindings_json,
                        serde_json::json!({
                            "roomIds": room_ids,
                            "phase": "cutover_pending_source_purge"
                        })
                        .to_string(),
                    )?;
                    current_state = "cutover_pending_source_purge".to_string();
                }

                if current_state != "cutover_pending_source_purge" {
                    return Err(
                        "organization migration journal is in an unsupported state".to_string()
                    );
                }

                // Recovery from this state never copies source data again: cutover is durable,
                // so the destination is authoritative. Purge is idempotently resumed room by room.
                for room_id in &room_ids {
                    if !destination.has_local_room_state(room_id)?
                        || destination.local_epoch(room_id).is_none()
                        || destination.members_of(room_id)?.is_empty()
                    {
                        return Err(
                            "cutover destination failed recovery verification; source is retained"
                                .to_string(),
                        );
                    }
                }
                for room_id in &room_ids {
                    if personal.has_local_room_state(room_id)? {
                        personal.purge_room_state_for_migration(
                            room_id,
                            &migration_id,
                            &storage_id,
                        )?;
                    }
                    if personal.has_local_room_state(room_id)? {
                        return Err(
                            "legacy source room remains after verified migration cleanup"
                                .to_string(),
                        );
                    }
                }
                control.finalize_organization_migration_source_purge(
                    migration_id.clone(),
                    serde_json::json!({"roomIds": room_ids, "phase": "committed"}).to_string(),
                )?;
                let mut clients = self
                    .organization_clients
                    .lock()
                    .map_err(|error| format!("organization client registry lock: {error}"))?;
                clients.entry(storage_id).or_insert(destination);
                migrated_rooms = migrated_rooms
                    .checked_add(room_ids.len())
                    .ok_or_else(|| "migrated room count overflow".to_string())?;
            }
            Ok(migrated_rooms)
        })
    }

    /// Reopens previously catalogued organization stores after process restart.
    /// Every persisted hint is re-authorized against the server before a database is opened.
    fn restore_catalogued_organization_clients(&self) -> Result<(), String> {
        let _discovery = self
            .organization_discovery_lock
            .lock()
            .map_err(|error| format!("organization discovery lock: {error}"))?;
        // Recover journaled legacy room moves before ordinary provisioning can open stores.
        self.migrate_legacy_organization_rooms()?;
        let directory = Path::new(&self.database_path)
            .parent()
            .ok_or_else(|| "MLS database has no parent directory".to_string())?
            .to_string_lossy()
            .into_owned();
        let inventory_json =
            self.with_client(|personal| personal.organization_room_inventory_json())?;
        let control = self.open_control_store(directory.clone())?;
        control.record_organization_room_discovery_json(inventory_json)?;
        let discovery_json = control.organization_room_discovery_json()?;
        drop(control);

        let discovered: Value = serde_json::from_str(&discovery_json)
            .map_err(|error| format!("decode persisted organization room discovery: {error}"))?;
        let discovered_rooms = discovered
            .as_array()
            .ok_or_else(|| "persisted organization room discovery is not an array".to_string())?;
        for room in discovered_rooms {
            let room_id = room.get("roomId").and_then(Value::as_str).ok_or_else(|| {
                "persisted organization discovery has an invalid room ID".to_string()
            })?;
            let expected_org = room.get("orgId").and_then(Value::as_str).ok_or_else(|| {
                "persisted organization discovery has an invalid organization ID".to_string()
            })?;
            self.with_client(|personal| match personal.room_storage_scope(room_id)? {
                RoomStorageScope::Organization { org_id } if org_id == expected_org => Ok(()),
                RoomStorageScope::Organization { .. } => Err(
                    "server organization scope conflicts with discovered room inventory"
                        .to_string(),
                ),
                RoomStorageScope::Personal => Err(
                    "server reclassified a discovered organization room as personal".to_string(),
                ),
            })?;
            self.provision_discovered_organization_storage(room_id, expected_org)?;
            self.with_room_client(room_id, |_| Ok(()))?;
        }

        let control = self.open_control_store(directory)?;
        let catalog_json = control.organization_room_catalog_json()?;
        drop(control);
        let catalog: Value = serde_json::from_str(&catalog_json)
            .map_err(|error| format!("decode durable organization room catalog: {error}"))?;
        let rows = catalog
            .as_array()
            .ok_or_else(|| "durable organization room catalog is not an array".to_string())?;
        let mut rooms = Vec::with_capacity(rows.len());
        for row in rows {
            let room_id = row
                .get("roomId")
                .and_then(Value::as_str)
                .filter(|value| !value.trim().is_empty())
                .ok_or_else(|| {
                    "durable organization room catalog has an invalid room ID".to_string()
                })?;
            let org_id = row
                .get("orgId")
                .and_then(Value::as_str)
                .filter(|value| !value.trim().is_empty())
                .ok_or_else(|| {
                    "durable organization room catalog has an invalid organization ID".to_string()
                })?;
            let storage_id = row
                .get("storageId")
                .and_then(Value::as_str)
                .filter(|value| {
                    value.len() == 64 && value.bytes().all(|byte| byte.is_ascii_hexdigit())
                })
                .ok_or_else(|| {
                    "durable organization room catalog has an invalid storage ID".to_string()
                })?;
            rooms.push((
                room_id.to_string(),
                org_id.to_string(),
                storage_id.to_string(),
            ));
        }
        for (room_id, expected_org, expected_storage) in rooms {
            self.with_client(|personal| match personal.room_storage_scope(&room_id)? {
                RoomStorageScope::Organization { org_id } if org_id == expected_org => {
                    let grant = personal.organization_storage_grant(&room_id)?;
                    if grant.organization_id() != expected_org {
                        return Err(
                            "organization room scope changed during startup recovery".to_string()
                        );
                    }
                    Ok(())
                }
                RoomStorageScope::Organization { .. } => {
                    Err("server organization scope conflicts with durable room catalog".to_string())
                }
                RoomStorageScope::Personal => Err(
                    "server now classifies a catalogued organization room as personal".to_string(),
                ),
            })?;
            self.with_room_client(&room_id, |_| Ok(()))?;
            // with_room_client enforces immutable room-to-store bindings. Compare the
            // catalog hint explicitly so a changed local ready-store identity fails closed.
            // Resolve the authenticated grant before reserving the control-store handle.
            // with_client performs its own purge-barrier check by opening that same store;
            // keeping the handle alive first would self-conflict with the single-open guard.
            let grant =
                self.with_client(|personal| personal.organization_storage_grant(&room_id))?;
            let current = self.open_control_store(
                Path::new(&self.database_path)
                    .parent()
                    .ok_or_else(|| "MLS database has no parent directory".to_string())?
                    .to_string_lossy()
                    .into_owned(),
            )?;
            let (bound, _) = current.bind_ready_organization_storage(grant)?;
            if bound.organization_id() != expected_org || bound.storage_id() != expected_storage {
                return Err("durable organization room catalog no longer matches the ready server-authorized store".to_string());
            }
        }
        Ok(())
    }

    /// Routes a room operation to the personal client or its ready organization store.
    /// The lifecycle mutex serializes first-open and future close/purge transitions.
    fn with_room_client<T>(
        &self,
        room_id: &str,
        operation: impl FnOnce(&mut Client) -> Result<T, String>,
    ) -> Result<T, String> {
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let resolved = self.with_client(|personal| {
            match personal.room_storage_scope(room_id)? {
                RoomStorageScope::Personal => Ok(None),
                RoomStorageScope::Organization { org_id } => {
                    if personal.has_local_room_state(room_id)? {
                        return Err(
                            "legacy MLS room state remains in the personal database; organization routing is blocked until verified migration"
                                .to_string(),
                        );
                    }
                    let grant = personal.organization_storage_grant(room_id)?;
                    if grant.organization_id() != org_id {
                        return Err("organization room scope changed during grant resolution".to_string());
                    }
                    let directory = Path::new(&self.database_path)
                        .parent()
                        .ok_or_else(|| "MLS database has no parent directory".to_string())?
                        .to_string_lossy()
                        .into_owned();
                    let control = self.open_control_store(directory)?;
                    let (bound, database_path) = control.bind_ready_organization_storage(grant)?;
                    control.record_organization_room_binding(
                        room_id.to_string(),
                        bound.organization_id().to_string(),
                        bound.storage_id().to_string(),
                    )?;
                    Ok(Some((bound, database_path)))
                }
            }
        })?;
        let (bound, database_path) = match resolved {
            None => return self.with_client(operation),
            Some(resolved) => resolved,
        };

        let storage_id = bound.storage_id().to_string();
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        if !clients.contains_key(&storage_id) {
            let database = Path::new(&database_path);
            let metadata = std::fs::symlink_metadata(database).map_err(|error| {
                format!("ready organization database is missing or inaccessible: {error}")
            })?;
            if !metadata.is_file() || metadata.file_type().is_symlink() {
                return Err(
                    "ready organization database must be an existing regular file, not a symlink"
                        .to_string(),
                );
            }
            let canonical_database = std::fs::canonicalize(database)
                .map_err(|error| format!("canonicalize ready organization database: {error}"))?;
            let canonical_parent = database
                .parent()
                .ok_or_else(|| "organization database path has no parent".to_string())?;
            let canonical_parent = std::fs::canonicalize(canonical_parent).map_err(|error| {
                format!("canonicalize organization database directory: {error}")
            })?;
            if canonical_database.parent() != Some(canonical_parent.as_path()) {
                return Err("organization database path escaped its catalog directory".to_string());
            }

            let client = open_organization_client(
                &self.base_url,
                &self.user_id,
                &self.device_id,
                bound,
                &database_path,
                Arc::clone(&self.keys),
            )?;
            clients.insert(storage_id.clone(), client);
        }
        let client = clients
            .get_mut(&storage_id)
            .ok_or_else(|| "organization client registration failed".to_string())?;
        match catch_unwind(AssertUnwindSafe(|| operation(client))) {
            Ok(result) => result,
            Err(_) => {
                clients.remove(&storage_id);
                Err("panic inside organization MLS operation; client was invalidated".to_string())
            }
        }
    }

    // Only the authenticated purge synchronization path may bypass the local
    // barrier, so it can refresh the server queue and persist new tombstones.
    fn with_client_unchecked<T>(
        &self,
        operation: impl FnOnce(&mut Client) -> Result<T, String>,
    ) -> Result<T, String> {
        let mut guard = match self.client.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                let mut guard = poisoned.into_inner();
                *guard = None;
                self.client.clear_poison();
                return Err(
                    "MLS session mutex was poisoned; the client was invalidated".to_string()
                );
            }
        };
        let client = guard
            .as_mut()
            .ok_or_else(|| "MLS session is closed".to_string())?;
        match catch_unwind(AssertUnwindSafe(|| operation(client))) {
            Ok(result) => result,
            Err(_) => {
                *guard = None;
                Err("panic inside MLS client operation; the client was invalidated".to_string())
            }
        }
    }

    #[rustfmt::skip]
    fn cleanup_signing_private_key(&self) -> Result<Zeroizing<Vec<u8>>, String> {
        if let Some(mut stored) = self.control_keys.load_cleanup_signing_identity(&self.identity_scope)? {
            if stored.len() != 32 || SigningKey::from_slice(&stored).is_err() {
                stored.zeroize();
                return Err("protected cleanup signing identity is invalid".to_string());
            }
            return Ok(Zeroizing::new(stored));
        }
        let mut private_key = Zeroizing::new(vec![0u8; 32]);
        let mut valid = false;
        for _ in 0..16 {
            getrandom::fill(&mut private_key[..])
                .map_err(|error| format!("generate cleanup signing identity: {error}"))?;
            if SigningKey::from_slice(&private_key[..]).is_ok() {
                valid = true;
                break;
            }
        }
        if !valid {
            return Err("could not generate a valid P-256 cleanup signing identity".to_string());
        }
        self.control_keys.save_cleanup_signing_identity(&self.identity_scope, &private_key[..])?;
        Ok(private_key)
    }

    /// Returns only the public P-256 JWK. The private scalar remains in Keychain/Keystore.
    #[rustfmt::skip]
    pub fn cleanup_signing_public_key_json(&self) -> Result<String, String> {
        let private_key = self.cleanup_signing_private_key()?;
        let signing_key = SigningKey::from_slice(&private_key)
            .map_err(|_| "protected cleanup signing identity is invalid".to_string())?;
        let point = signing_key.verifying_key().to_sec1_point(false);
        let x = point.x().ok_or_else(|| "cleanup public key has no X coordinate".to_string())?;
        let y = point.y().ok_or_else(|| "cleanup public key has no Y coordinate".to_string())?;
        serde_json::to_string(&serde_json::json!({
            "kty": "EC",
            "crv": "P-256",
            "x": URL_SAFE_NO_PAD.encode(x),
            "y": URL_SAFE_NO_PAD.encode(y),
        })).map_err(|error| format!("serialize cleanup public key: {error}"))
    }

    /// Signs the exact server-provided cleanup challenge message using the protected device key.
    #[rustfmt::skip]
    pub fn sign_cleanup_challenge(&self, message: String) -> Result<String, String> {
        if message.is_empty() || message.len() > 16 * 1024 {
            return Err("cleanup challenge message has an invalid size".to_string());
        }
        let private_key = self.cleanup_signing_private_key()?;
        let signing_key = SigningKey::from_slice(&private_key)
            .map_err(|_| "protected cleanup signing identity is invalid".to_string())?;
        let signature: Signature = signing_key.sign(message.as_bytes());
        Ok(URL_SAFE_NO_PAD.encode(signature.to_der().as_bytes()))
    }

    fn cleanup_challenge_proof(
        &self,
        client: &Client,
        key_id: &str,
        purpose: &str,
        operation_id: Option<&str>,
    ) -> Result<(String, String), String> {
        let challenge =
            client.cleanup_organization_purge_challenge(key_id, purpose, operation_id)?;
        let expected_operation = operation_id.unwrap_or("");
        if challenge.get("keyId").and_then(Value::as_str) != Some(key_id)
            || challenge.get("purpose").and_then(Value::as_str) != Some(purpose)
            || challenge.get("operationId").and_then(Value::as_str) != Some(expected_operation)
        {
            return Err(
                "cleanup challenge identity does not match the requested operation".to_string(),
            );
        }
        let challenge_id = challenge
            .get("challengeId")
            .and_then(Value::as_str)
            .filter(|value| {
                (40..=64).contains(&value.len())
                    && value
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
            })
            .ok_or_else(|| "cleanup challenge has an invalid identifier".to_string())?
            .to_string();
        let message = challenge
            .get("message")
            .and_then(Value::as_str)
            .filter(|value| !value.is_empty() && value.len() <= 16 * 1024)
            .ok_or_else(|| "cleanup challenge has an invalid signed message".to_string())?
            .to_string();
        let signature = self.sign_cleanup_challenge(message)?;
        Ok((challenge_id, signature))
    }

    /// Current short-lived access token only. Refresh token stays in Rust.
    pub fn access_token_snapshot(&self) -> Result<String, String> {
        self.with_client(|client| client.access_token_snapshot())
    }

    /// Rotate the session in Rust and return only the new access token.
    pub fn refresh_session(&self) -> Result<String, String> {
        self.with_client(|client| client.refresh_session())
    }

    pub fn ensure_key_packages(&self, target: u64) -> Result<(), String> {
        self.with_client(|client| client.ensure_key_packages(target))
    }

    /// Creates a personal room. The canonical endpoint omits orgId and the server
    /// assigns org-default; organization room creation must use an explicit server
    /// organization creation flow and may not be inferred from a caller-supplied ID.
    pub fn create_room(&self, room_id: String) -> Result<(), String> {
        self.with_client(|client| client.create_room(&room_id))
    }

    pub fn invite(&self, room_id: String, user_id: String) -> Result<(), String> {
        self.with_room_client(&room_id, |client| client.invite(&room_id, &user_id))
    }

    /// Approves a pending room join request through a durable MLS Add Commit + Welcome.
    pub fn approve_join_request(&self, room_id: String, user_id: String) -> Result<(), String> {
        self.with_room_client(&room_id, |client| {
            client.approve_join_request(&room_id, &user_id)
        })
    }

    /// Cancels an invite only when its server-side KeyPackage claim can be safely released.
    pub fn cancel_invite(&self, room_id: String, user_id: String) -> Result<(), String> {
        self.with_room_client(&room_id, |client| client.cancel_invite(&room_id, &user_id))
    }

    /// Returns a room-scoped RecoveryRequired, WaitingForCommit or membership mismatch reason.
    pub fn room_recovery_status(&self, room_id: String) -> Result<Option<String>, String> {
        self.with_room_client(&room_id, |client| client.desync_reason(&room_id))
    }

    /// Returns durable diagnostics for unreadable MLS events without exposing plaintext keys.
    pub fn undecryptable_json(&self) -> Result<String, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut items = self.with_client(|client| client.undecryptable())?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            items.extend(client.undecryptable()?);
        }
        serde_json::to_string(&items).map_err(|error| error.to_string())
    }

    /// Returns the durable Welcome receipt outcome and ACK state for diagnostics.
    // Rust-only helper; no production Dart bridge contract currently consumes this DTO.
    #[frb(ignore)]
    pub fn welcome_receipt_status_json(&self, welcome_id: i64) -> Result<String, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut found = self.with_client(|client| client.welcome_receipt_status(welcome_id))?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            if let Some(status) = client.welcome_receipt_status(welcome_id)? {
                if found.as_ref().is_some_and(|existing| existing != &status) {
                    return Err("Welcome receipt ID is ambiguous across MLS stores".to_string());
                }
                found = Some(status);
            }
        }
        serde_json::to_string(&found).map_err(|error| error.to_string())
    }

    /// Returns a quarantined Commit reason for the requested room epoch.
    pub fn quarantined_commit_reason(
        &self,
        room_id: String,
        epoch: u64,
    ) -> Result<Option<String>, String> {
        self.with_room_client(&room_id, |client| {
            client.quarantined_commit_reason(&room_id, epoch)
        })
    }

    pub fn send_text(&self, room_id: String, plaintext: String) -> Result<String, String> {
        let plaintext = Zeroizing::new(plaintext);
        self.with_room_client(&room_id, |client| {
            client.send_text(&room_id, plaintext.as_str())
        })
    }

    /// Sends text with a caller-stable operation ID for exact retry after restart.
    pub fn send_text_with_id(
        &self,
        room_id: String,
        plaintext: String,
        client_message_id: String,
    ) -> Result<String, String> {
        let plaintext = Zeroizing::new(plaintext);
        self.with_room_client(&room_id, |client| {
            client.send_text_with_id(&room_id, plaintext.as_str(), &client_message_id)
        })
    }

    /// Returns durable pending text/opaque/attachment bubbles for one room.
    pub fn pending_outbox_for_room_json(&self, room_id: String) -> Result<String, String> {
        self.with_room_client(&room_id, |client| {
            client.pending_outbox_for_room_json(&room_id)
        })
    }

    pub fn send_attachment(
        &self,
        room_id: String,
        name: String,
        mime_type: String,
        plaintext: Vec<u8>,
    ) -> Result<String, String> {
        let plaintext = Zeroizing::new(plaintext);
        self.with_room_client(&room_id, |client| {
            client.send_attachment(&room_id, &name, &mime_type, plaintext.as_slice())
        })
    }

    pub fn send_attachment_with_id(
        &self,
        room_id: String,
        name: String,
        mime_type: String,
        plaintext: Vec<u8>,
        client_message_id: String,
    ) -> Result<String, String> {
        let plaintext = Zeroizing::new(plaintext);
        self.with_room_client(&room_id, |client| {
            client.send_attachment_with_id(
                &room_id,
                &name,
                &mime_type,
                plaintext.as_slice(),
                &client_message_id,
            )
        })
    }

    pub fn download_attachment(&self, file_id: String) -> Result<Vec<u8>, String> {
        // Restore authorized organization clients before searching their manifests.
        // Otherwise an attachment in an organization store would appear missing
        // immediately after process restart until an unrelated sync happened.
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let personal = self.with_client(|client| match client.attachment_room_id(&file_id)? {
            Some(_) => Ok(Some(client.download_attachment(&file_id)?)),
            None => Ok(None),
        })?;
        if let Some(plaintext) = personal {
            return Ok(Zeroizing::new(plaintext).to_vec());
        }

        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            if client.attachment_room_id(&file_id)?.is_some() {
                let plaintext = Zeroizing::new(client.download_attachment(&file_id)?);
                return Ok(plaintext.to_vec());
            }
        }
        Err("attachment manifest is not available in any authorized local MLS store".to_string())
    }

    pub fn enqueue_text(&self, room_id: String, plaintext: String) -> Result<String, String> {
        let plaintext = Zeroizing::new(plaintext);
        self.with_room_client(&room_id, |client| {
            client.enqueue_text(&room_id, plaintext.as_str())
        })
    }

    // The Dart adapter consumes sync_json() to preserve the stable JSON DTO boundary.
    #[frb(ignore)]
    pub fn sync(&self) -> Result<Vec<IncomingMessage>, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut items = self.with_client(|client| client.sync())?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            items.extend(client.sync()?);
        }
        Ok(map_incoming(items))
    }

    /// JSON form keeps the Dart API stable without exposing MLS internals.
    pub fn sync_json(&self) -> Result<String, String> {
        let items = self.sync()?;
        serde_json::to_string(&items).map_err(|error| error.to_string())
    }

    /// Returns pending decrypted messages without consuming them.
    // The Dart adapter consumes pending_incoming_json() to preserve the stable JSON DTO boundary.
    #[frb(ignore)]
    pub fn pending_incoming(&self) -> Result<Vec<IncomingMessage>, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut items = self.with_client(|client| client.pending_incoming())?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            items.extend(client.pending_incoming()?);
        }
        Ok(map_incoming(items))
    }

    pub fn pending_incoming_json(&self) -> Result<String, String> {
        let items = self.pending_incoming()?;
        serde_json::to_string(&items).map_err(|error| error.to_string())
    }

    /// Returns decrypted message history for a room from the SQLCipher inbox.
    pub fn messages_for_room_json(&self, room_id: String) -> Result<String, String> {
        let items = self.with_room_client(&room_id, |client| {
            client.messages_for_room(&room_id).map(map_incoming)
        })?;
        serde_json::to_string(&items).map_err(|error| error.to_string())
    }

    /// Returns room IDs persisted in the local SQLCipher-backed OpenMLS store.
    pub fn local_room_ids(&self) -> Result<Vec<String>, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut rooms = self.with_client(|client| Ok(client.local_room_ids()))?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            rooms.extend(client.local_room_ids());
        }
        rooms.sort();
        rooms.dedup();
        Ok(rooms)
    }

    /// Marks inbox entries acknowledged after the app confirms durable acceptance; history remains available.
    pub fn acknowledge_incoming(&self, event_ids: Vec<String>) -> Result<(), String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        self.with_client(|client| client.acknowledge_incoming(&event_ids))?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            client.acknowledge_incoming(&event_ids)?;
        }
        Ok(())
    }

    pub fn outbox_len(&self) -> Result<u64, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut total = self.with_client(|client| client.outbox_len())?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            total = total
                .checked_add(client.outbox_len()?)
                .ok_or_else(|| "combined MLS outbox length overflow".to_string())?;
        }
        Ok(total)
    }

    pub fn flush_outbox(&self) -> Result<usize, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut total = self.with_client(Client::flush_outbox)?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            total = total
                .checked_add(client.flush_outbox()?)
                .ok_or_else(|| "combined MLS flush count overflow".to_string())?;
        }
        Ok(total)
    }

    pub fn local_epoch(&self, room_id: String) -> Result<Option<u64>, String> {
        self.with_room_client(&room_id, |client| Ok(client.local_epoch(&room_id)))
    }

    pub fn members_of(&self, room_id: String) -> Result<Vec<String>, String> {
        self.with_room_client(&room_id, |client| client.members_of(&room_id))
    }

    /// Removes an account from an MLS room using a durable OpenMLS membership Commit.
    pub fn remove_member(&self, room_id: String, user_id: String) -> Result<(), String> {
        self.with_room_client(&room_id, |client| client.remove_member(&room_id, &user_id))
    }

    /// Persists server purge work as a durable tombstone.
    ///
    /// The current Engine B database is account/device-scoped and can contain
    /// personal rooms and multiple organizations. Deleting room rows here would
    /// destroy data before organization-scoped migration has been verified.
    /// Therefore this method records the deny barrier only. Physical deletion
    /// is deliberately deferred until the organization database executor exists.
    pub fn stage_pending_organization_purges(&self) -> Result<Vec<String>, String> {
        // Serialize the durable deny-marker transition with every organization
        // client open and room operation. Once recorded, drop all org clients.
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let directory = Path::new(&self.database_path)
            .parent()
            .ok_or_else(|| "MLS database has no parent directory".to_string())?
            .to_string_lossy()
            .into_owned();
        let staged = self.with_client_unchecked(|client| {
            // Acquire the client mutex before opening the control store. This
            // serializes purge staging with every guarded client operation.
            let control = self.open_control_store(directory)?;
            let server_response = client.pending_organization_purges_json()?;
            control.record_pending_organization_purges_json(server_response)?;
            let pending_json = control.pending_organization_purges_json()?;
            let pending: Value = serde_json::from_str(&pending_json).map_err(|error| {
                format!("decode durable local organization purge queue: {error}")
            })?;
            let operations = pending.as_array().ok_or_else(|| {
                "durable local organization purge queue is not an array".to_string()
            })?;
            let mut staged = Vec::with_capacity(operations.len());
            for operation in operations {
                let operation_id = operation
                    .get("operationId")
                    .and_then(Value::as_str)
                    .ok_or_else(|| "local organization purge has no operation ID".to_string())?;
                let room_ids = operation
                    .get("roomIds")
                    .and_then(Value::as_array)
                    .ok_or_else(|| "local organization purge has no room snapshot".to_string())?;
                // Validate the complete server snapshot, but do not erase rows
                // from the legacy mixed-scope database.
                for room in room_ids {
                    room.as_str()
                        .filter(|room_id| !room_id.trim().is_empty())
                        .ok_or_else(|| {
                            "local organization purge contains an invalid room ID".to_string()
                        })?;
                }
                staged.push(operation_id.to_string());
            }
            Ok(staged)
        })?;
        self.organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?
            .clear();
        Ok(staged)
    }

    /// Discovers revoked-device assignments through the bearer-free signed channel.
    /// The immutable list is persisted before any fetch or destructive operation.
    pub fn stage_revoked_device_organization_purges(
        &self,
        key_id: String,
    ) -> Result<Vec<String>, String> {
        if key_id.len() < 32
            || key_id.len() > 128
            || !key_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("invalid cleanup signing key identifier".to_string());
        }
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let directory = Path::new(&self.database_path)
            .parent()
            .ok_or_else(|| "MLS database has no parent directory".to_string())?
            .to_string_lossy()
            .into_owned();
        let staged = self.with_client_unchecked(|client| {
            let control = self.open_control_store(directory)?;
            let (challenge_id, signature) =
                self.cleanup_challenge_proof(client, &key_id, "list", None)?;
            let response = client.cleanup_organization_purge_list(&challenge_id, &signature)?;
            let operations = response
                .get("operations")
                .and_then(Value::as_array)
                .ok_or_else(|| "cleanup discovery response has no operation list".to_string())?;
            let mut seen = HashSet::new();
            let mut operation_ids = Vec::with_capacity(operations.len());
            for operation in operations {
                let operation_id = operation
                    .get("operationId")
                    .and_then(Value::as_str)
                    .filter(|value| {
                        (16..=128).contains(&value.len())
                            && value.bytes().all(|byte| {
                                byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-'
                            })
                    })
                    .ok_or_else(|| {
                        "cleanup discovery returned an invalid operation ID".to_string()
                    })?;
                let org_id = operation
                    .get("orgId")
                    .and_then(Value::as_str)
                    .filter(|value| {
                        !value.trim().is_empty()
                            && value.len() <= 256
                            && !value.chars().any(char::is_control)
                    })
                    .ok_or_else(|| {
                        "cleanup discovery returned an invalid organization ID".to_string()
                    })?;
                if operation.get("state").and_then(Value::as_str) != Some("awaiting_device_purge")
                    || operation.get("roomIds").and_then(Value::as_array).is_none()
                    || !seen.insert(operation_id.to_string())
                {
                    return Err(
                        "cleanup discovery returned an invalid or duplicate assignment".to_string(),
                    );
                }
                if org_id.is_empty() {
                    return Err("cleanup discovery returned an empty organization ID".to_string());
                }
                operation_ids.push(operation_id.to_string());
            }

            // Durable deny markers must exist before a per-operation fetch can be retried.
            control.record_pending_organization_purges_json(
                json!({ "operations": operations }).to_string(),
            )?;

            for (operation, operation_id) in operations.iter().zip(operation_ids.iter()) {
                let (fetch_challenge, fetch_signature) =
                    self.cleanup_challenge_proof(client, &key_id, "fetch", Some(operation_id))?;
                let fetched =
                    client.cleanup_organization_purge_fetch(&fetch_challenge, &fetch_signature)?;
                if fetched.get("operation") != Some(operation) {
                    return Err(
                        "fetched cleanup assignment differs from the durable discovery snapshot"
                            .to_string(),
                    );
                }
            }

            // Include durable local tombstones too. A previous ACK may have
            // reached the server just before a crash, so list no longer returns
            // it; the idempotent signed ACK path must still finish local state.
            let pending_json = control.pending_organization_purges_json()?;
            let pending: Value = serde_json::from_str(&pending_json)
                .map_err(|error| format!("decode durable revoked-device purge queue: {error}"))?;
            let pending_operations = pending
                .as_array()
                .ok_or_else(|| "durable revoked-device purge queue is not an array".to_string())?;
            let mut staged_ids = Vec::with_capacity(pending_operations.len());
            let mut staged_seen = HashSet::new();
            for operation in pending_operations {
                let operation_id = operation
                    .get("operationId")
                    .and_then(Value::as_str)
                    .filter(|value| (16..=128).contains(&value.len()))
                    .ok_or_else(|| {
                        "durable revoked-device purge has an invalid operation ID".to_string()
                    })?;
                if !staged_seen.insert(operation_id.to_string()) {
                    return Err(
                        "durable revoked-device purge queue contains duplicate operation IDs"
                            .to_string(),
                    );
                }
                staged_ids.push(operation_id.to_string());
            }
            Ok(staged_ids)
        })?;
        self.organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?
            .clear();
        Ok(staged)
    }

    /// Executes tombstone-first organization purge. Legacy room rows are
    /// deleted transactionally; ambiguous global provider key material blocks
    /// ACK. Organization databases, sidecars and protected keys are removed
    /// before the authenticated server ACK.
    pub fn acknowledge_organization_purges(
        &self,
        operation_ids: Vec<String>,
    ) -> Result<Vec<String>, String> {
        self.acknowledge_organization_purges_with_cleanup_key(operation_ids, None)
    }

    pub fn acknowledge_revoked_device_organization_purges(
        &self,
        operation_ids: Vec<String>,
        key_id: String,
    ) -> Result<Vec<String>, String> {
        if key_id.len() < 32
            || key_id.len() > 128
            || !key_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("invalid cleanup signing key identifier".to_string());
        }
        self.acknowledge_organization_purges_with_cleanup_key(operation_ids, Some(&key_id))
    }

    fn acknowledge_organization_purges_with_cleanup_key(
        &self,
        operation_ids: Vec<String>,
        cleanup_key_id: Option<&str>,
    ) -> Result<Vec<String>, String> {
        if operation_ids.is_empty() {
            return Ok(Vec::new());
        }
        let mut requested = HashSet::new();
        for operation_id in &operation_ids {
            if !(16..=128).contains(&operation_id.len())
                || !operation_id
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
            {
                return Err("invalid organization purge operation ID".to_string());
            }
            if !requested.insert(operation_id.clone()) {
                return Err("duplicate organization purge operation ID".to_string());
            }
        }

        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        self.organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?
            .clear();

        let directory = Path::new(&self.database_path)
            .parent()
            .ok_or_else(|| "MLS database has no parent directory".to_string())?
            .to_string_lossy()
            .into_owned();
        let control = self.open_control_store(directory)?;
        let pending_json = control.pending_organization_purges_json()?;
        let pending: Value = serde_json::from_str(&pending_json)
            .map_err(|error| format!("decode durable organization purge queue: {error}"))?;
        let operations = pending
            .as_array()
            .ok_or_else(|| "durable organization purge queue is not an array".to_string())?;

        let mut completed = Vec::with_capacity(operation_ids.len());
        for operation_id in operation_ids {
            let operation = operations
                .iter()
                .find(|operation| {
                    operation.get("operationId").and_then(Value::as_str)
                        == Some(operation_id.as_str())
                })
                .ok_or_else(|| {
                    "requested organization purge is not present in the durable local queue"
                        .to_string()
                })?;
            let org_id = operation
                .get("orgId")
                .and_then(Value::as_str)
                .filter(|value| {
                    !value.trim().is_empty()
                        && value.len() <= 256
                        && !value.chars().any(char::is_control)
                })
                .ok_or_else(|| "local organization purge has an invalid org ID".to_string())?
                .to_string();
            let room_ids = operation
                .get("roomIds")
                .and_then(Value::as_array)
                .ok_or_else(|| "local organization purge has no room snapshot".to_string())?;
            if operation.get("state").and_then(Value::as_str) != Some("awaiting_device_purge") {
                return Err("local organization purge is not awaiting device cleanup".to_string());
            }
            let mut unique_rooms = HashSet::new();
            let mut validated_rooms = Vec::with_capacity(room_ids.len());
            for room in room_ids {
                let room_id = room
                    .as_str()
                    .filter(|value| {
                        !value.trim().is_empty()
                            && value.len() <= 255
                            && !value.chars().any(char::is_control)
                    })
                    .ok_or_else(|| "local organization purge has an invalid room ID".to_string())?
                    .to_string();
                if !unique_rooms.insert(room_id.clone()) {
                    return Err("local organization purge contains duplicate room IDs".to_string());
                }
                validated_rooms.push(room_id);
            }

            // Persist the catalog purge state before deleting any local data.
            // The state and tombstone survive a crash and are reused on retry.
            let storage_id = control.mark_organization_storage_purging(org_id.clone())?;

            self.with_client_unchecked(|client| {
                for room_id in &validated_rooms {
                    client.purge_room_state(room_id)?;
                }
                Ok(())
            })?;

            if let Some(storage_id) = storage_id.as_deref() {
                let database_path = control
                    .organization_purge_database_path(org_id.clone(), storage_id.to_string())?;
                remove_database_files(&database_path)?;
                if database_artifacts_exist(&database_path) {
                    return Err(
                        "organization SQLCipher database or sidecars remain after purge"
                            .to_string(),
                    );
                }

                let key_alias = format!("org-db-v1-{storage_id}");
                if self.keys.has_database_key(&key_alias)? {
                    self.keys
                        .delete_organization_database_key(storage_id, &database_path)?;
                }
                if self.keys.has_database_key(&key_alias)? {
                    return Err(
                        "organization SQLCipher protected key remains after purge".to_string()
                    );
                }
            }

            // The personal database must no longer contain any room-owned rows.
            self.with_client_unchecked(|client| {
                for room_id in &validated_rooms {
                    if client.has_local_room_state(room_id)? {
                        return Err(
                            "legacy organization room state remains after purge; refusing ACK"
                                .to_string(),
                        );
                    }
                }
                Ok(())
            })?;

            // Server ACK follows verified deletion only. A retry after a lost
            // response is safe because the server endpoint treats duplicate ACKs idempotently.
            if let Some(key_id) = cleanup_key_id {
                self.with_client_unchecked(|client| {
                    let (challenge_id, signature) =
                        self.cleanup_challenge_proof(client, key_id, "ack", Some(&operation_id))?;
                    let response =
                        client.cleanup_organization_purge_ack(&challenge_id, &signature)?;
                    if response.get("operationId").and_then(Value::as_str)
                        != Some(operation_id.as_str())
                        || response.get("acknowledged").and_then(Value::as_bool) != Some(true)
                    {
                        return Err(
                            "signed cleanup ACK response did not confirm the requested operation"
                                .to_string(),
                        );
                    }
                    Ok(())
                })?;
            } else {
                self.with_client_unchecked(|client| {
                    client.acknowledge_organization_purge(&operation_id)
                })?;
            }

            control.complete_organization_purge_after_ack(
                org_id,
                storage_id,
                operation_id.clone(),
            )?;
            completed.push(operation_id);
        }
        Ok(completed)
    }

    /// Room erasure for organization purge is orchestrated by the durable executor.
    #[frb(ignore)]
    pub fn purge_room(&self, room_id: String) -> Result<Vec<String>, String> {
        self.with_room_client(&room_id, |client| client.purge_room(&room_id))
    }

    pub fn revoke_device(&self, device_id: String) -> Result<(), String> {
        self.with_client(|client| client.revoke_device(&device_id))
    }

    pub fn remove_revoked_devices(&self) -> Result<usize, String> {
        self.restore_catalogued_organization_clients()?;
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("organization client lifecycle lock: {error}"))?;
        let mut total = self.with_client(Client::remove_revoked_devices)?;
        let mut clients = self
            .organization_clients
            .lock()
            .map_err(|error| format!("organization client registry lock: {error}"))?;
        for client in clients.values_mut() {
            total = total
                .checked_add(client.remove_revoked_devices()?)
                .ok_or_else(|| "combined revoked-device removal count overflow".to_string())?;
        }
        Ok(total)
    }

    /// Native-only, read-only inventory of the legacy mixed-scope database.
    /// This is diagnostic input for the migration planner, never an authorization
    /// source and never exposed through the Flutter bridge.
    #[frb(ignore)]
    pub fn legacy_storage_inventory_json(&self) -> Result<String, String> {
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("MLS lifecycle lock: {error}"))?;
        let client = self
            .client
            .lock()
            .map_err(|error| format!("MLS client lock: {error}"))?;
        client
            .as_ref()
            .ok_or_else(|| "MLS session is closed".to_string())?
            .storage_inventory_json()
    }

    /// Native-only ownership map for the legacy mixed-scope MLS database.
    /// Only exact allowlisted schemas and explicit room/account-global ownership
    /// rules are accepted. Unassigned key material and unknown rows keep the
    /// destructive migration preflight closed.
    #[frb(ignore)]
    pub fn legacy_migration_ownership_json(&self) -> Result<String, String> {
        let _lifecycle = self
            .organization_lifecycle
            .lock()
            .map_err(|error| format!("MLS lifecycle lock: {error}"))?;
        let client = self
            .client
            .lock()
            .map_err(|error| format!("MLS client lock: {error}"))?;
        client
            .as_ref()
            .ok_or_else(|| "MLS session is closed".to_string())?
            .migration_ownership_inventory_json()
    }

    /// Logs out remotely when possible, then always destroys local MLS state.
    /// A network error is returned after local database and key cleanup.
    pub fn logout(&self) -> Result<(), String> {
        let _lifecycle = match self.organization_lifecycle.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                self.organization_lifecycle.clear_poison();
                poisoned.into_inner()
            }
        };
        match self.organization_clients.lock() {
            Ok(mut clients) => clients.clear(),
            Err(poisoned) => {
                let mut clients = poisoned.into_inner();
                clients.clear();
                self.organization_clients.clear_poison();
            }
        }
        let mut reservation = self
            .identity_reservation
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if reservation.is_none() {
            return Err("MLS session is closed; logout cannot purge a later session".to_string());
        }
        // A poisoned lock or a panic in remote logout must never bypass local
        // SQLCipher/key destruction.
        let remote_result = match self.client.lock() {
            Ok(mut guard) => {
                let result = match guard.as_ref() {
                    Some(client) => catch_unwind(AssertUnwindSafe(|| client.logout()))
                        .unwrap_or_else(|_| Err("panic during remote MLS logout".to_string())),
                    None => Ok(()),
                };
                *guard = None;
                result
            }
            Err(poisoned) => {
                let mut guard = poisoned.into_inner();
                *guard = None;
                Err(
                    "MLS session lock was poisoned; server logout could not be confirmed"
                        .to_string(),
                )
            }
        };

        let cleanup_result = cleanup_local_session(
            &self.database_path,
            &self.identity_scope,
            self.keys.as_ref(),
        );
        // Release only after the client handle and local cleanup attempt are complete.
        reservation.take();
        self.cross_process_lock
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .take();
        let mut errors = Vec::new();
        if let Err(error) = cleanup_result {
            errors.push(error);
        }
        if let Err(error) = remote_result {
            errors.push(format!("серверный logout не подтверждён: {error}"));
        }
        if errors.is_empty() {
            Ok(())
        } else {
            Err(errors.join("; "))
        }
    }

    /// Drops the Rust client and releases the encrypted database connection.
    /// It does not revoke the server session; call logout first when required.
    pub fn close(&self) -> Result<(), String> {
        let _lifecycle = match self.organization_lifecycle.lock() {
            Ok(guard) => guard,
            Err(poisoned) => {
                self.organization_lifecycle.clear_poison();
                poisoned.into_inner()
            }
        };
        match self.organization_clients.lock() {
            Ok(mut clients) => clients.clear(),
            Err(poisoned) => {
                let mut clients = poisoned.into_inner();
                clients.clear();
                self.organization_clients.clear_poison();
            }
        }
        let mut reservation = self
            .identity_reservation
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let result = match self.client.lock() {
            Ok(mut guard) => {
                *guard = None;
                Ok(())
            }
            Err(poisoned) => {
                let mut guard = poisoned.into_inner();
                *guard = None;
                Err("MLS session lock was poisoned; client was dropped".to_string())
            }
        };
        reservation.take();
        self.cross_process_lock
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .take();
        result
    }
}

fn remove_database_files(database_path: &str) -> Result<(), String> {
    let mut errors = Vec::new();
    for suffix in ["", "-wal", "-shm", "-journal"] {
        let path = format!("{database_path}{suffix}");
        match std::fs::remove_file(&path) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => errors.push(format!("удаление локальной MLS-базы {path}: {error}")),
        }
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join("; "))
    }
}

fn database_artifacts_exist(database_path: &str) -> bool {
    ["", "-wal", "-shm", "-journal"]
        .iter()
        .any(|suffix| Path::new(&format!("{database_path}{suffix}")).exists())
}

fn purge_catalogued_organization_storages(
    control: &ControlStore,
    keys: &dyn ControlKeyStore,
) -> Result<usize, String> {
    let targets = control.catalogued_organization_storages_for_revoked_cleanup()?;
    let mut removed = 0usize;
    for (org_id, storage_id) in targets {
        let database_path =
            control.organization_purge_database_path(org_id.clone(), storage_id.clone())?;
        remove_database_files(&database_path)?;
        if database_artifacts_exist(&database_path) {
            return Err(
                "organization SQLCipher database or sidecars remain after revoked-device cleanup"
                    .to_string(),
            );
        }
        keys.delete_organization_database_key(&storage_id, &database_path)?;
        if keys.has_organization_database_key(&storage_id)? {
            return Err(
                "organization SQLCipher protected key remains after revoked-device cleanup"
                    .to_string(),
            );
        }
        // Remove the durable purge barrier only after database artifacts and the
        // protected database key have both been verified absent. If this catalog
        // update fails, retain the purging entry so the next startup retries.
        control.complete_organization_storage_purge(org_id, storage_id)?;
        removed += 1;
    }
    Ok(removed)
}

fn cleanup_local_session_with_key_store(
    database_path: &str,
    identity_scope: &str,
    keys: Result<&dyn KeyStore, String>,
) -> Result<(), String> {
    // Delete the encrypted database even if the platform store cannot be
    // initialized. A remaining protected key is reported so cleanup can be
    // retried, but a transient Keystore/Keychain failure must not preserve
    // decrypted local history on disk.
    let database_result = remove_database_files(database_path);
    let (key_result, session_result) = match keys {
        Ok(keys) => (
            keys.delete_database_key(identity_scope),
            keys.delete_account_session_tokens(identity_scope),
        ),
        Err(error) => {
            let error = format!("инициализация защищённого хранилища: {error}");
            (Err(error.clone()), Err(error))
        }
    };
    let mut errors = Vec::new();
    if let Err(error) = database_result {
        errors.push(error);
    }
    if let Err(error) = key_result {
        errors.push(format!("удаление ключа SQLCipher: {error}"));
    }
    if let Err(error) = session_result {
        errors.push(format!("удаление защищённой сессии: {error}"));
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join("; "))
    }
}

fn cleanup_local_session(
    database_path: &str,
    identity_scope: &str,
    keys: &dyn KeyStore,
) -> Result<(), String> {
    cleanup_local_session_with_key_store(database_path, identity_scope, Ok(keys))
}

/// Adopt a session created by Flutter, or restore the encrypted session through `resume_session`.
/// The refresh token is passed into Rust
/// once and is not returned by any method on MlsSession.
pub fn open_session(
    base_url: String,
    user_id: String,
    device_id: String,
    access_token: String,
    refresh_token: String,
    database_directory: String,
) -> Result<MlsSession, String> {
    ffi_guard(|| {
        let platform_keys = Arc::new(PlatformKeyStore::new()?);
        let keys: Arc<dyn KeyStore> = platform_keys.clone();
        let control_keys: Arc<dyn ControlKeyStore> = platform_keys;
        open_session_with_key_store(
            base_url,
            user_id,
            device_id,
            access_token,
            refresh_token,
            database_directory,
            keys,
            control_keys,
        )
    })
}

/// Internal construction seam: production supplies the platform Keychain/Keystore,
/// while integration tests can reopen the same SQLCipher state with a persistent
/// test KeyStore without initializing mobile-only native storage.
fn open_session_with_key_store(
    base_url: String,
    user_id: String,
    device_id: String,
    access_token: String,
    refresh_token: String,
    database_directory: String,
    keys: Arc<dyn KeyStore>,
    control_keys: Arc<dyn ControlKeyStore>,
) -> Result<MlsSession, String> {
    ffi_guard(|| {
        let access_token = Zeroizing::new(access_token);
        let refresh_token = Zeroizing::new(refresh_token);
        let identity = validated_identity(&user_id, &device_id)?;
        let database_directory = normalized_database_directory(&database_directory, true)?;
        let cross_process_lock =
            CrossProcessLifecycleLock::acquire(&database_directory, &identity)?;
        let reservation = reserve_identity(&identity)?;
        let database_path = database_path_for_identity(&database_directory, &identity);
        let has_existing_key = keys.has_database_key(&identity)?;
        let database_existed = database_artifacts_exist(&database_path);
        if database_existed && !has_existing_key {
            return Err(
            "файл SQLCipher существует, но защищённый ключ отсутствует; автоматическая генерация нового ключа запрещена, требуется явное восстановление"
                .to_string(),
        );
        }
        let client = match connect_with_session_coordinated(
            &base_url,
            &user_id,
            &device_id,
            access_token.as_str(),
            refresh_token.as_str(),
            &database_path,
            Arc::clone(&keys),
        ) {
            Ok(client) => client,
            Err(error) => {
                if !has_existing_key && !database_existed {
                    if let Err(cleanup_error) =
                        cleanup_local_session(&database_path, &identity, keys.as_ref())
                    {
                        return Err(format!(
                        "{error}; очистка частично созданной MLS-сессии не завершена: {cleanup_error}"
                    ));
                    }
                }
                return Err(error);
            }
        };
        Ok(MlsSession {
            client: Mutex::new(Some(client)),
            base_url: base_url.clone(),
            organization_lifecycle: Mutex::new(()),
            organization_discovery_lock: Mutex::new(()),
            organization_clients: Mutex::new(HashMap::new()),
            database_path,
            user_id: user_id.clone(),
            device_id: device_id.clone(),
            identity_scope: identity,
            keys,
            control_keys,
            identity_reservation: Mutex::new(Some(reservation)),
            cross_process_lock: Mutex::new(Some(cross_process_lock)),
        })
    })
}

/// Resume a previously adopted session from the encrypted SQLCipher database.
/// Flutter supplies no access or refresh token on this path.
pub fn resume_session(
    base_url: String,
    user_id: String,
    device_id: String,
    database_directory: String,
) -> Result<MlsSession, String> {
    ffi_guard(|| {
        let platform_keys = Arc::new(PlatformKeyStore::new()?);
        let keys: Arc<dyn KeyStore> = platform_keys.clone();
        let control_keys: Arc<dyn ControlKeyStore> = platform_keys;
        resume_session_with_key_store(
            base_url,
            user_id,
            device_id,
            database_directory,
            keys,
            control_keys,
        )
    })
}

/// Reopens a session with an injected protected-key implementation. Keeping
/// this path identical to production makes restart tests exercise the same
/// SQLCipher and MLS restoration code rather than a parallel test-only flow.
fn resume_session_with_key_store(
    base_url: String,
    user_id: String,
    device_id: String,
    database_directory: String,
    keys: Arc<dyn KeyStore>,
    control_keys: Arc<dyn ControlKeyStore>,
) -> Result<MlsSession, String> {
    ffi_guard(|| {
        let identity = validated_identity(&user_id, &device_id)?;
        let database_directory = normalized_database_directory(&database_directory, false)?;
        let cross_process_lock =
            CrossProcessLifecycleLock::acquire(&database_directory, &identity)?;
        let reservation = reserve_identity(&identity)?;
        let database_path = database_path_for_identity(&database_directory, &identity);
        let client = resume_with_session_coordinated(
            &base_url,
            &user_id,
            &device_id,
            &database_path,
            Arc::clone(&keys),
        )?;
        Ok(MlsSession {
            client: Mutex::new(Some(client)),
            base_url: base_url.clone(),
            organization_lifecycle: Mutex::new(()),
            organization_discovery_lock: Mutex::new(()),
            organization_clients: Mutex::new(HashMap::new()),
            database_path,
            user_id: user_id.clone(),
            device_id: device_id.clone(),
            identity_scope: identity,
            keys,
            control_keys,
            identity_reservation: Mutex::new(Some(reservation)),
            cross_process_lock: Mutex::new(Some(cross_process_lock)),
        })
    })
}

/// Purges an MLS database whose session could not be resumed. This is local
/// cleanup only; it does not claim that the server-side session was revoked.
pub fn purge_local_session(
    user_id: String,
    device_id: String,
    database_directory: String,
) -> Result<(), String> {
    ffi_guard(|| {
        let identity = validated_identity(&user_id, &device_id)?;
        let database_directory = purge_database_directory(&database_directory)?;
        let _cross_process_lock =
            CrossProcessLifecycleLock::acquire(&database_directory, &identity)?;
        let _reservation = reserve_identity(&identity)?;
        let database_path = database_path_for_identity(&database_directory, &identity);
        let platform_keys = PlatformKeyStore::new();

        // Organization databases are enumerated only through this identity's encrypted
        // control catalog. Never glob the shared organizations directory.
        let organization_result = match &platform_keys {
            Ok(keys) => match open_existing_control_store_with_key_store(
                user_id,
                device_id,
                database_directory,
                keys,
            ) {
                Ok(Some(control)) => {
                    purge_catalogued_organization_storages(&control, keys).map(|_| ())
                }
                Ok(None) => Ok(()),
                Err(error) => Err(format!(
                    "open revoked-device organization control catalog: {error}"
                )),
            },
            Err(error) => Err(format!(
                "initialize protected key store for organization cleanup: {error}"
            )),
        };

        // Always attempt removal of the account/device database, even if organization
        // catalog access or one organization deletion failed. Any error is returned so
        // the caller can retain the identity and retry on the next launch.
        let keys: Result<&dyn KeyStore, String> = match &platform_keys {
            Ok(keys) => Ok(keys),
            Err(error) => Err(error.clone()),
        };
        let session_result = cleanup_local_session_with_key_store(&database_path, &identity, keys);
        match (organization_result, session_result) {
            (Ok(()), Ok(())) => Ok(()),
            (Err(org_error), Ok(())) => Err(org_error),
            (Ok(()), Err(session_error)) => Err(session_error),
            (Err(org_error), Err(session_error)) => Err(format!("{org_error}; {session_error}")),
        }
    })
}

#[frb(init)]
pub fn init_app() {}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(Default)]
    struct TestControlKeyStore {
        storage_ids: Mutex<HashMap<String, String>>,
        database_keys: Mutex<HashMap<String, [u8; 32]>>,
        organization_keys: Mutex<HashMap<String, bool>>,
        cleanup_keys: Mutex<HashMap<String, Vec<u8>>>,
    }

    impl ControlKeyStore for TestControlKeyStore {
        fn load_control_storage_id(&self, identity: &str) -> Result<Option<String>, String> {
            Ok(self.storage_ids.lock().unwrap().get(identity).cloned())
        }

        fn save_control_storage_id(&self, identity: &str, storage_id: &str) -> Result<(), String> {
            let mut storage_ids = self.storage_ids.lock().unwrap();
            match storage_ids.get(identity) {
                Some(existing) if existing != storage_id => {
                    Err("test control storage identity cannot be replaced".to_string())
                }
                Some(_) => Ok(()),
                None => {
                    storage_ids.insert(identity.to_string(), storage_id.to_string());
                    Ok(())
                }
            }
        }

        fn control_database_key(&self, storage_id: &str, create: bool) -> Result<[u8; 32], String> {
            let mut keys = self.database_keys.lock().unwrap();
            if let Some(key) = keys.get(storage_id) {
                return Ok(*key);
            }
            if !create {
                return Err("test control database key is missing".to_string());
            }
            let mut key = [0u8; 32];
            getrandom::fill(&mut key)
                .map_err(|error| format!("generate test control key: {error}"))?;
            keys.insert(storage_id.to_string(), key);
            Ok(key)
        }

        fn delete_organization_database_key(
            &self,
            storage_id: &str,
            database_path: &str,
        ) -> Result<(), String> {
            if database_artifacts_exist(database_path) {
                return Err("test organization database artifacts remain".to_string());
            }
            self.organization_keys.lock().unwrap().remove(storage_id);
            Ok(())
        }

        fn has_organization_database_key(&self, storage_id: &str) -> Result<bool, String> {
            Ok(self
                .organization_keys
                .lock()
                .unwrap()
                .contains_key(storage_id))
        }

        fn load_cleanup_signing_identity(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
            Ok(self.cleanup_keys.lock().unwrap().get(identity).cloned())
        }

        fn save_cleanup_signing_identity(
            &self,
            identity: &str,
            private_key: &[u8],
        ) -> Result<(), String> {
            let mut keys = self.cleanup_keys.lock().unwrap();
            match keys.get(identity) {
                Some(existing) if existing.as_slice() != private_key => {
                    Err("test cleanup key is immutable".to_string())
                }
                Some(_) => Ok(()),
                None => {
                    keys.insert(identity.to_string(), private_key.to_vec());
                    Ok(())
                }
            }
        }
    }

    #[test]
    fn revoked_device_cleanup_deletes_only_the_current_identity_organization_stores() {
        let root = std::env::temp_dir().join(format!(
            "inone-revoked-org-isolation-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let keys = TestControlKeyStore::default();
        let first = open_control_store_with_key_store(
            "@first:inone.test".to_string(),
            "device-first".to_string(),
            root.to_string_lossy().into_owned(),
            &keys,
        )
        .unwrap();
        let second = open_control_store_with_key_store(
            "@second:inone.test".to_string(),
            "device-second".to_string(),
            root.to_string_lossy().into_owned(),
            &keys,
        )
        .unwrap();
        let first_storage = first
            .reserve_organization_storage("org-first".to_string())
            .unwrap();
        let second_storage = second
            .reserve_organization_storage("org-second".to_string())
            .unwrap();
        first
            .mark_organization_storage_ready("org-first".to_string(), first_storage.clone())
            .unwrap();
        second
            .mark_organization_storage_ready("org-second".to_string(), second_storage.clone())
            .unwrap();

        let organization_directory = root.join("organizations");
        std::fs::create_dir_all(&organization_directory).unwrap();
        let first_path = organization_directory.join(format!("org-{first_storage}.sqlcipher"));
        let second_path = organization_directory.join(format!("org-{second_storage}.sqlcipher"));
        for path in [&first_path, &second_path] {
            std::fs::write(path, b"encrypted organization database fixture").unwrap();
            for suffix in ["-wal", "-shm", "-journal"] {
                std::fs::write(format!("{}{suffix}", path.display()), b"sidecar").unwrap();
            }
        }
        keys.organization_keys.lock().unwrap().extend([
            (first_storage.clone(), true),
            (second_storage.clone(), true),
        ]);

        assert_eq!(
            purge_catalogued_organization_storages(&first, &keys).unwrap(),
            1
        );
        assert!(first
            .catalogued_organization_storages_for_revoked_cleanup()
            .unwrap()
            .is_empty());
        assert_eq!(
            second
                .catalogued_organization_storages_for_revoked_cleanup()
                .unwrap()
                .len(),
            1
        );
        assert!(!database_artifacts_exist(&first_path.to_string_lossy()));
        assert!(!keys.has_organization_database_key(&first_storage).unwrap());
        assert!(database_artifacts_exist(&second_path.to_string_lossy()));
        assert!(keys.has_organization_database_key(&second_storage).unwrap());

        drop(first);
        drop(second);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn migration_checkpoint_phase_must_match_durable_journal_state() {
        assert_eq!(
            validated_migration_checkpoint(
                r#"{"phase":"planned","roomIds":["room-a"]}"#,
                "planned"
            )
            .unwrap(),
            vec!["room-a"]
        );
        assert_eq!(
            validated_migration_checkpoint(
                r#"{"phase":"copying","roomIds":["room-b","room-a"]}"#,
                "copying"
            )
            .unwrap(),
            vec!["room-a", "room-b"]
        );
        assert_eq!(
            validated_migration_checkpoint(
                r#"{"phase":"verified","roomIds":["room-a"]}"#,
                "verifying"
            )
            .unwrap(),
            vec!["room-a"]
        );
        assert_eq!(
            validated_migration_checkpoint(
                r#"{"phase":"cutover_pending_source_purge","roomIds":["room-a"]}"#,
                "cutover_pending_source_purge"
            )
            .unwrap(),
            vec!["room-a"]
        );
        assert!(validated_migration_checkpoint(
            r#"{"phase":"verified","roomIds":["room-a"]}"#,
            "cutover_pending_source_purge"
        )
        .is_err());
        assert!(validated_migration_checkpoint(
            r#"{"phase":"copying","roomIds":["room-a"]}"#,
            "planned"
        )
        .is_err());
        assert!(validated_migration_checkpoint(
            r#"{"phase":"planned","roomIds":["room-a"]}"#,
            "verifying"
        )
        .is_err());
        assert!(validated_migration_checkpoint(
            r#"{"phase":"planned","roomIds":["room-a"]}"#,
            "failed"
        )
        .is_err());
    }

    #[test]
    fn migration_checkpoint_rejects_ambiguous_room_ownership() {
        assert!(
            validated_migration_checkpoint(r#"{"phase":"planned","roomIds":[]}"#, "planned")
                .is_err()
        );
        assert!(validated_migration_checkpoint(
            r#"{"phase":"planned","roomIds":["room-a","room-a"]}"#,
            "planned"
        )
        .is_err());
        assert!(validated_migration_checkpoint(
            r#"{"phase":"planned","roomIds":["room-a",7]}"#,
            "planned"
        )
        .is_err());
        assert!(validated_migration_checkpoint(
            r#"{"phase":"planned","roomIds":["room-a"]}"#,
            "copying"
        )
        .is_err());
    }

    #[test]
    fn migration_ownership_preflight_rejects_unclassified_legacy_records() {
        let inventory = r#"{
            "formatVersion": 2,
            "classificationComplete": false,
            "roomIds": ["room-a"],
            "tables": [],
            "tableCount": 0,
            "ownership": [{"table":"openmls_psks","scope":"unclassified","rowCount":1,"ownershipProven":false}],
            "foreignKeyViolationCount": 0,
            "foreignKeyViolationSample": [],
            "safeToPartition": false
        }"#;
        let error = validate_legacy_migration_ownership(inventory)
            .expect_err("unclassified source state must block migration");
        assert!(error.contains("not fully classified"));
    }

    #[test]
    fn migration_ownership_preflight_accepts_room_and_reviewed_account_global_inventory() {
        let inventory = r#"{
            "formatVersion": 2,
            "databaseUserVersion": 1,
            "classificationComplete": true,
            "roomIds": ["room-a"],
            "tableCount": 3,
            "tables": [{
                "table":"client_inbox",
                "rowCount":2,
                "schemaFingerprint":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "schemaSupported":true,
                "ownershipProven":false
            }, {
                "table":"client_remote_config",
                "rowCount":0,
                "schemaFingerprint":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                "schemaSupported":true,
                "ownershipProven":false
            }, {
                "table":"client_meta",
                "rowCount":1,
                "schemaFingerprint":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
                "schemaSupported":true,
                "ownershipProven":false
            }],
            "ownership": [{
                "table":"client_inbox",
                "scope":"room",
                "roomId":"room-a",
                "rowCount":2,
                "ownershipProven":true
            }, {
                "table":"client_remote_config",
                "scope":"empty_known",
                "rowCount":0,
                "ownershipProven":true
            }, {
                "table":"client_meta",
                "scope":"account_global",
                "rowCount":1,
                "ownershipProven":true
            }],
            "foreignKeyViolationCount": 0,
            "foreignKeyViolationSample": [],
            "safeToPartition": true
        }"#;
        assert!(validate_legacy_migration_ownership(inventory).is_ok());
        let unreviewed_global = inventory.replace("client_meta", "unreviewed_global_table");
        assert!(
            validate_legacy_migration_ownership(&unreviewed_global).is_err(),
            "arbitrary tables must not gain account-global ownership by assertion"
        );
    }

    #[test]
    fn staging_preflight_allows_only_unassigned_openmls_encryption_keys() {
        let inventory = r#"{
            "formatVersion":2,
            "databaseUserVersion":1,
            "classificationComplete":false,
            "roomIds":["room-a"],
            "tableCount":2,
            "tables":[{
                "table":"client_rooms",
                "rowCount":1,
                "schemaFingerprint":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "schemaSupported":true,
                "ownershipProven":false
            },{
                "table":"openmls_encryption_keys",
                "rowCount":1,
                "schemaFingerprint":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                "schemaSupported":true,
                "ownershipProven":false
            }],
            "ownership":[{
                "table":"client_rooms",
                "scope":"room",
                "roomId":"room-a",
                "rowCount":1,
                "ownershipProven":true
            },{
                "table":"openmls_encryption_keys",
                "scope":"unassigned_key_material",
                "rowCount":1,
                "ownershipProven":false
            }],
            "foreignKeyViolationCount":0,
            "foreignKeyViolationSample":[],
            "safeToPartition":false
        }"#;
        assert!(validate_legacy_migration_ownership_for_staging(inventory).is_ok());
        assert!(
            validate_legacy_migration_ownership(inventory).is_err(),
            "unassigned source keys must still block final cutover"
        );

        for unassigned_table in ["openmls_psks", "openmls_key_packages"] {
            let unassigned_inventory =
                inventory.replace("openmls_encryption_keys", unassigned_table);
            assert!(
                validate_legacy_migration_ownership_for_staging(&unassigned_inventory).is_err(),
                "application-managed PSKs and KeyPackages must never use the provisional encryption-key exception"
            );
        }
    }

    #[test]
    fn migration_ownership_preflight_rejects_inconsistent_or_unknown_ownership() {
        let missing_room = r#"{
            "formatVersion": 2,
            "databaseUserVersion": 1,
            "classificationComplete": true,
            "roomIds": ["room-a"],
            "tableCount": 1,
            "tables": [{
                "table":"client_inbox",
                "rowCount":1,
                "schemaFingerprint":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "schemaSupported":true,
                "ownershipProven":true
            }],
            "ownership": [{
                "table":"client_inbox",
                "scope":"room",
                "roomId":"room-b",
                "rowCount":1,
                "ownershipProven":true
            }],
            "foreignKeyViolationCount": 0,
            "foreignKeyViolationSample": [],
            "safeToPartition": true
        }"#;
        assert!(validate_legacy_migration_ownership(missing_room).is_err());

        let unknown_scope = r#"{
            "formatVersion": 2,
            "databaseUserVersion": 1,
            "classificationComplete": true,
            "roomIds": ["room-a"],
            "tableCount": 1,
            "tables": [{
                "table":"client_inbox",
                "rowCount":1,
                "schemaFingerprint":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "schemaSupported":true,
                "ownershipProven":true
            }],
            "ownership": [{
                "table":"client_inbox",
                "scope":"future_scope",
                "rowCount":1,
                "ownershipProven":true
            }],
            "foreignKeyViolationCount": 0,
            "foreignKeyViolationSample": [],
            "safeToPartition": true
        }"#;
        assert!(validate_legacy_migration_ownership(unknown_scope).is_err());

        let unsupported_schema = r#"{
            "formatVersion": 2,
            "databaseUserVersion": 1,
            "classificationComplete": true,
            "roomIds": ["room-a"],
            "tableCount": 1,
            "tables": [{
                "table":"client_inbox",
                "rowCount":1,
                "schemaFingerprint":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "schemaSupported":false,
                "ownershipProven":true
            }],
            "ownership": [{
                "table":"client_inbox",
                "scope":"room",
                "roomId":"room-a",
                "rowCount":1,
                "ownershipProven":true
            }],
            "foreignKeyViolationCount": 0,
            "foreignKeyViolationSample": [],
            "safeToPartition": true
        }"#;
        assert!(validate_legacy_migration_ownership(unsupported_schema).is_err());

        let duplicate_rooms = r#"{
            "formatVersion": 2,
            "databaseUserVersion": 1,
            "classificationComplete": true,
            "roomIds": ["room-a","room-a"],
            "tableCount": 0,
            "tables": [],
            "ownership": [],
            "foreignKeyViolationCount": 0,
            "foreignKeyViolationSample": [],
            "safeToPartition": true
        }"#;
        assert!(validate_legacy_migration_ownership(duplicate_rooms).is_err());
    }

    #[test]
    fn migration_ownership_preflight_rejects_legacy_v1_even_if_marked_safe() {
        let legacy = r#"{
            "formatVersion": 1,
            "roomIds": ["room-a"],
            "ownership": [{"table":"client_inbox","scope":"room","roomId":"room-a","rowCount":1}],
            "safeToPartition": true
        }"#;
        let error = validate_legacy_migration_ownership(legacy)
            .expect_err("legacy inventory without schema proof must not authorize migration");
        assert!(error.contains("unsupported format"));
    }

    #[test]
    fn migration_ownership_preflight_rejects_incomplete_row_coverage() {
        let inventory = r#"{
            "formatVersion": 2,
            "databaseUserVersion": 1,
            "classificationComplete": true,
            "roomIds": ["room-a"],
            "tableCount": 1,
            "tables": [{
                "table":"client_inbox",
                "rowCount":2,
                "schemaFingerprint":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "schemaSupported":true,
                "ownershipProven":true
            }],
            "ownership": [{
                "table":"client_inbox",
                "scope":"room",
                "roomId":"room-a",
                "rowCount":1,
                "ownershipProven":true
            }],
            "foreignKeyViolationCount": 0,
            "foreignKeyViolationSample": [],
            "safeToPartition": true
        }"#;
        let error = validate_legacy_migration_ownership(inventory)
            .expect_err("every source row must have exactly one owner");
        assert!(error.contains("row coverage is incomplete"));
    }

    #[test]
    fn migration_ownership_preflight_rejects_foreign_key_violations() {
        let inventory = r#"{
            "formatVersion": 2,
            "databaseUserVersion": 1,
            "classificationComplete": true,
            "roomIds": ["room-a"],
            "tableCount": 1,
            "tables": [{
                "table":"client_inbox",
                "rowCount":1,
                "schemaFingerprint":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                "schemaSupported":true,
                "ownershipProven":true
            }],
            "ownership": [{
                "table":"client_inbox",
                "scope":"room",
                "roomId":"room-a",
                "rowCount":1,
                "ownershipProven":true
            }],
            "foreignKeyViolationCount": 1,
            "foreignKeyViolationSample": [{"table":"client_inbox","rowId":1,"parentTable":"client_rooms","foreignKeyId":0}],
            "safeToPartition": true
        }"#;
        let error = validate_legacy_migration_ownership(inventory)
            .expect_err("foreign-key violations must block migration");
        assert!(error.contains("foreign-key violations"));
    }

    #[test]
    fn pre_cutover_recovery_never_infers_application_copy_from_destination_group() {
        assert!(require_legacy_source_before_cutover(true).is_ok());
        let error = require_legacy_source_before_cutover(false)
            .expect_err("a missing legacy source cannot prove application-state copy completion");
        assert!(error.contains("before durable cutover"));
    }

    #[test]
    fn migration_recovery_runs_ownership_preflight_only_before_durable_cutover() {
        for state in ["planned", "copying", "verifying"] {
            assert_eq!(
                migration_requires_legacy_ownership_preflight(state).unwrap(),
                true,
                "legacy ownership must be proven while the source is authoritative"
            );
        }
        assert_eq!(
            migration_requires_legacy_ownership_preflight("cutover_pending_source_purge").unwrap(),
            false,
            "partial source cleanup must not strand a durably cut-over destination"
        );
        assert!(migration_requires_legacy_ownership_preflight("committed").is_err());
        assert!(migration_requires_legacy_ownership_preflight("failed").is_err());
    }

    #[test]
    fn pending_purge_barrier_fails_closed_for_nonempty_or_malformed_state() {
        assert!(!pending_organization_purge_barrier_active("[]").unwrap());
        assert!(pending_organization_purge_barrier_active(
            r#"[{"operationId":"purge_operation_0001"}]"#
        )
        .unwrap());
        assert!(pending_organization_purge_barrier_active("{}").is_err());
        assert!(pending_organization_purge_barrier_active("not-json").is_err());
    }
    use std::sync::atomic::{AtomicBool, Ordering};

    #[derive(Default)]
    struct TestKeyStore {
        deleted: AtomicBool,
    }

    impl KeyStore for TestKeyStore {
        fn has_database_key(&self, _scope: &str) -> Result<bool, String> {
            Ok(true)
        }

        fn existing_database_key(&self, _scope: &str) -> Result<Option<[u8; 32]>, String> {
            Ok(Some([7u8; 32]))
        }

        fn database_key(&self, _scope: &str) -> Result<[u8; 32], String> {
            Ok([7u8; 32])
        }

        fn delete_database_key(&self, _scope: &str) -> Result<(), String> {
            self.deleted.store(true, Ordering::SeqCst);
            Ok(())
        }

        fn delete_account_session_tokens(&self, _identity: &str) -> Result<(), String> {
            Ok(())
        }
    }

    fn fixture() -> (std::path::PathBuf, Arc<TestKeyStore>, MlsSession) {
        let root = std::env::temp_dir().join(format!(
            "inone-mls-session-lifecycle-{}-{}",
            std::process::id(),
            std::thread::current().name().unwrap_or("test")
        ));
        std::fs::create_dir_all(&root).unwrap();
        let database = root.join("device.sqlcipher");
        std::fs::write(&database, b"encrypted-database-fixture").unwrap();
        std::fs::write(format!("{}-wal", database.display()), b"wal").unwrap();
        std::fs::write(format!("{}-shm", database.display()), b"shm").unwrap();
        std::fs::write(format!("{}-journal", database.display()), b"journal").unwrap();
        let keys = Arc::new(TestKeyStore::default());
        let identity_scope = format!("user/{}", root.file_name().unwrap().to_string_lossy());
        let reservation = reserve_identity(&identity_scope).unwrap();
        let session = MlsSession {
            client: Mutex::new(None),
            base_url: "https://test.invalid".to_string(),
            organization_lifecycle: Mutex::new(()),
            organization_discovery_lock: Mutex::new(()),
            organization_clients: Mutex::new(HashMap::new()),
            database_path: database.to_string_lossy().into_owned(),
            user_id: "@test:inone.test".to_string(),
            device_id: "test-device".to_string(),
            identity_scope,
            keys: keys.clone(),
            control_keys: Arc::new(TestControlKeyStore::default()),
            identity_reservation: Mutex::new(Some(reservation)),
            cross_process_lock: Mutex::new(None),
        };
        (database, keys, session)
    }

    #[test]
    fn cross_process_lifecycle_lock_excludes_competing_database_owners() {
        let root = std::env::temp_dir().join(format!(
            "inone-cross-process-lock-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let directory = root.to_string_lossy().into_owned();
        let first = CrossProcessLifecycleLock::acquire_with_timeout(
            &directory,
            "user/device-lock-test",
            std::time::Duration::from_millis(20),
        )
        .unwrap();
        assert!(CrossProcessLifecycleLock::acquire_with_timeout(
            &directory,
            "user/device-lock-test",
            std::time::Duration::from_millis(20),
        )
        .is_err());
        drop(first);
        let second = CrossProcessLifecycleLock::acquire_with_timeout(
            &directory,
            "user/device-lock-test",
            std::time::Duration::from_millis(20),
        )
        .unwrap();
        drop(second);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn persistent_session_is_safe_for_frb_worker_thread_handoff() {
        fn assert_send_sync<T: Send + Sync>() {}
        assert_send_sync::<MlsSession>();
    }

    #[test]
    fn duplicate_active_identity_reservation_is_rejected_until_release() {
        let identity = "user/device-a1-reservation";
        let first = reserve_identity(identity).unwrap();
        assert!(reserve_identity(identity).is_err());
        drop(first);
        assert!(reserve_identity(identity).is_ok());
    }

    #[test]
    fn concurrent_reservations_allow_only_one_live_client_per_identity() {
        use std::sync::{mpsc, Barrier};

        let identity = "user/device-a1-concurrent-reservation";
        let start = Arc::new(Barrier::new(3));
        let release_winner = Arc::new(Barrier::new(2));
        let (tx, rx) = mpsc::channel();

        let mut handles = Vec::new();
        for _ in 0..2 {
            let start = start.clone();
            let release_winner = release_winner.clone();
            let tx = tx.clone();
            handles.push(std::thread::spawn(move || {
                start.wait();
                let reservation = reserve_identity(identity);
                let won = reservation.is_ok();
                tx.send(won).unwrap();
                if let Ok(reservation) = reservation {
                    release_winner.wait();
                    drop(reservation);
                }
            }));
        }
        drop(tx);
        start.wait();
        let outcomes = [rx.recv().unwrap(), rx.recv().unwrap()];
        assert_eq!(outcomes.iter().filter(|won| **won).count(), 1);
        release_winner.wait();
        for handle in handles {
            handle.join().unwrap();
        }
    }

    #[test]
    fn identity_and_database_directory_inputs_fail_closed() {
        assert!(validated_identity("", "device").is_err());
        assert!(validated_identity("user", "device/other").is_err());
        assert!(validated_identity("user/with/slash", "device").is_ok());
        assert!(normalized_database_directory("relative/path", true).is_err());
    }

    #[test]
    fn purge_refuses_key_cleanup_when_database_directory_is_missing() {
        let root = std::env::temp_dir().join(format!(
            "inone-mls-missing-purge-dir-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        let missing_directory = root.join("missing");
        let keys = TestKeyStore::default();

        let error = purge_database_directory(&missing_directory.to_string_lossy())
            .expect_err("missing lock directory must block protected-key cleanup");

        assert!(error.contains("cross-process lifecycle exclusion"));
        assert!(
            !keys.deleted.load(Ordering::SeqCst),
            "protected key must remain when cross-process exclusion cannot be proven"
        );
        assert!(!missing_directory.exists());
    }

    #[test]
    fn database_artifacts_include_all_sqlite_sidecars() {
        let root = std::env::temp_dir().join(format!(
            "inone-mls-artifact-check-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let database = root.join("device.sqlcipher").to_string_lossy().into_owned();
        assert!(!database_artifacts_exist(&database));
        std::fs::write(format!("{database}-wal"), b"wal").unwrap();
        assert!(database_artifacts_exist(&database));
        remove_database_files(&database).unwrap();
        assert!(!database_artifacts_exist(&database));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn logout_still_cleans_local_state_when_client_lock_is_poisoned() {
        let (database, keys, session) = fixture();
        let _ = catch_unwind(AssertUnwindSafe(|| {
            let _guard = session.client.lock().unwrap();
            panic!("poison the client lock for the regression test");
        }));

        assert!(session.logout().is_err());
        assert!(!database.exists());
        assert!(!std::path::PathBuf::from(format!("{}-wal", database.display())).exists());
        assert!(keys.deleted.load(Ordering::SeqCst));
    }

    #[test]
    fn logout_removes_database_sidecars_and_platform_key() {
        let (database, keys, session) = fixture();
        session.logout().unwrap();
        assert!(reserve_identity(&session.identity_scope).is_ok());
        assert!(!database.exists());
        assert!(!std::path::PathBuf::from(format!("{}-wal", database.display())).exists());
        assert!(!std::path::PathBuf::from(format!("{}-shm", database.display())).exists());
        assert!(!std::path::PathBuf::from(format!("{}-journal", database.display())).exists());
        assert!(keys.deleted.load(Ordering::SeqCst));
    }

    #[test]
    fn logout_attempts_key_deletion_even_when_database_file_cannot_be_removed() {
        let (database, keys, session) = fixture();
        std::fs::remove_file(&database).unwrap();
        std::fs::create_dir(&database).unwrap();

        let result = session.logout();

        assert!(
            result.is_err(),
            "the directory at the database path cannot be removed as a file"
        );
        assert!(
            keys.deleted.load(Ordering::SeqCst),
            "the platform key must still be deleted when database cleanup fails"
        );
        std::fs::remove_dir(&database).unwrap();
    }

    #[test]
    fn injected_key_store_reopens_real_sqlcipher_session_after_restart() {
        use std::io::{BufRead, BufReader, Read, Write};
        use std::net::TcpStream;
        use std::process::{Child, Command, Stdio};

        struct Engine(Child);
        impl Drop for Engine {
            fn drop(&mut self) {
                let _ = self.0.kill();
                let _ = self.0.wait();
            }
        }

        fn post_json(base: &str, path: &str, payload: serde_json::Value) -> serde_json::Value {
            let address = base
                .strip_prefix("http://")
                .expect("local HTTP test server");
            let body = payload.to_string();
            let mut stream = TcpStream::connect(address).expect("connect test engine");
            write!(
                stream,
                "POST {path} HTTP/1.1\r\nHost: {address}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            )
            .expect("write test request");
            let mut response = String::new();
            stream
                .read_to_string(&mut response)
                .expect("read test response");
            let (headers, response_body) = response
                .split_once("\r\n\r\n")
                .expect("HTTP response headers");
            assert!(
                headers.starts_with("HTTP/1.1 2") || headers.starts_with("HTTP/1.1 409"),
                "unexpected HTTP response: {headers}"
            );
            let body = if headers
                .lines()
                .any(|header| header.eq_ignore_ascii_case("transfer-encoding: chunked"))
            {
                let mut remaining = response_body;
                let mut decoded = Vec::new();
                loop {
                    let (size, rest) = remaining.split_once("\r\n").expect("chunk size line");
                    let size =
                        usize::from_str_radix(size.split(';').next().expect("chunk size"), 16)
                            .expect("valid chunk size");
                    remaining = rest;
                    if size == 0 {
                        break;
                    }
                    assert!(remaining.len() >= size + 2, "complete HTTP chunk");
                    decoded.extend_from_slice(&remaining.as_bytes()[..size]);
                    remaining = &remaining[size + 2..];
                }
                String::from_utf8(decoded).expect("UTF-8 JSON body")
            } else {
                response_body.to_string()
            };
            serde_json::from_str(&body).expect("JSON response")
        }

        let engine_dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../inone-development-archive-0.6.0/engine");
        let script = engine_dir.join("mobile-mls/mls-client/tests/engine/start-engine.mjs");
        assert!(
            engine_dir
                .join("node_modules/qrcode/package.json")
                .is_file(),
            "canonical Engine dependencies must be installed before starting the real test server"
        );
        let mut child = Command::new("node")
            .arg(script)
            .env("INONE_ENGINE_DIR", &engine_dir)
            .current_dir(&engine_dir)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit())
            .spawn()
            .expect("start real MLS test engine");
        let mut line = String::new();
        BufReader::new(child.stdout.take().expect("engine stdout"))
            .read_line(&mut line)
            .expect("read engine URL");
        let base = line
            .trim()
            .strip_prefix("URL=")
            .expect("engine URL prefix")
            .to_string();
        let _engine = Engine(child);

        let user = format!("@session-recovery-{}:inone.test", std::process::id());
        let device = format!("SESSION_RECOVERY_{}", std::process::id());
        let password = "session-recovery-test-password";
        let _ = post_json(
            &base,
            "/register",
            serde_json::json!({"userId": user, "password": password}),
        );
        let login = post_json(
            &base,
            "/login",
            serde_json::json!({"userId": user, "password": password, "deviceId": device}),
        );
        let access = login["token"].as_str().expect("access token").to_string();
        let refresh = login["refreshToken"]
            .as_str()
            .expect("refresh token")
            .to_string();

        let root = std::env::temp_dir().join(format!(
            "inone-session-reopen-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let directory = root.to_string_lossy().into_owned();
        let keys: Arc<dyn KeyStore> = Arc::new(mls_client::MemoryKeyStore::default());
        let control_keys: Arc<dyn ControlKeyStore> = Arc::new(TestControlKeyStore::default());

        let first = open_session_with_key_store(
            base.clone(),
            user.clone(),
            device.clone(),
            access,
            refresh,
            directory.clone(),
            Arc::clone(&keys),
            Arc::clone(&control_keys),
        )
        .expect("open session with injected test key store");
        assert_eq!(
            first
                .with_client(|client| client.available_key_packages())
                .unwrap(),
            0
        );
        first.close().expect("close first process session");

        let resumed = resume_session_with_key_store(
            base,
            user,
            device,
            directory,
            Arc::clone(&keys),
            Arc::clone(&control_keys),
        )
        .expect("resume SQLCipher session after process restart");
        assert_eq!(
            resumed
                .with_client(|client| client.available_key_packages())
                .unwrap(),
            0,
            "resumed session must authenticate against the real engine"
        );
        resumed.close().expect("close resumed session");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn close_releases_handle_without_deleting_persistent_session() {
        let (database, keys, session) = fixture();
        session.close().unwrap();
        assert!(reserve_identity(&session.identity_scope).is_ok());
        assert!(database.exists());
        assert!(!keys.deleted.load(Ordering::SeqCst));
        let _ = std::fs::remove_file(&database);
        let _ = std::fs::remove_file(format!("{}-wal", database.display()));
        let _ = std::fs::remove_file(format!("{}-shm", database.display()));
        let _ = std::fs::remove_file(format!("{}-journal", database.display()));
    }
    #[test]
    fn logout_after_close_cannot_purge_a_newer_session() {
        let (database, _keys, session) = fixture();
        session.close().unwrap();
        assert!(database.exists());
        assert!(session.logout().is_err());
        assert!(database.exists());
    }

    #[test]
    fn purge_removes_database_even_when_platform_key_store_initialization_fails() {
        let (database, keys, _session) = fixture();
        let database_path = database.to_string_lossy().into_owned();

        let result = cleanup_local_session_with_key_store(
            &database_path,
            "user/device",
            Err("protected store unavailable".to_string()),
        );

        let error = result.expect_err("key deletion must remain explicitly unconfirmed");
        assert!(error.contains("protected store unavailable"));
        assert!(
            !database.exists(),
            "encrypted database must still be removed"
        );
        for suffix in ["-wal", "-shm", "-journal"] {
            assert!(
                !std::path::PathBuf::from(format!("{}{}", database.display(), suffix)).exists(),
                "SQLite sidecar {suffix} must also be removed"
            );
        }
        assert!(
            !keys.deleted.load(Ordering::SeqCst),
            "a failed platform-store initialization cannot claim key deletion"
        );
    }

    struct MigrationTestEngine {
        child: std::process::Child,
        stdin: std::process::ChildStdin,
        stdout: std::io::BufReader<std::process::ChildStdout>,
        base: String,
    }

    impl MigrationTestEngine {
        fn start() -> Self {
            use std::io::{BufRead, BufReader};
            use std::process::{Command, Stdio};

            let engine_dir = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("../../inone-development-archive-0.6.0/engine");
            let script = engine_dir.join("mobile-mls/mls-client/tests/engine/start-engine.mjs");
            assert!(
                engine_dir.join("node_modules/qrcode/package.json").is_file(),
                "canonical Engine B dependencies must be installed before starting the real test server"
            );
            let mut child = Command::new("node")
                .arg(script)
                .env("INONE_ENGINE_DIR", &engine_dir)
                .current_dir(&engine_dir)
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::inherit())
                .spawn()
                .expect("start canonical Engine B test server");
            let stdin = child.stdin.take().expect("engine stdin");
            let mut stdout = BufReader::new(child.stdout.take().expect("engine stdout"));
            let mut line = String::new();
            stdout.read_line(&mut line).expect("read Engine B URL");
            let base = line
                .trim()
                .strip_prefix("URL=")
                .expect("Engine B URL prefix")
                .to_string();
            Self {
                child,
                stdin,
                stdout,
                base,
            }
        }

        fn command(&mut self, command: &str) -> String {
            use std::io::{BufRead, Write};
            writeln!(self.stdin, "{command}").expect("write Engine B test command");
            self.stdin.flush().expect("flush Engine B test command");
            let mut response = String::new();
            self.stdout
                .read_line(&mut response)
                .expect("read Engine B test response");
            response.trim().to_string()
        }
    }

    impl Drop for MigrationTestEngine {
        fn drop(&mut self) {
            use std::io::Write;

            // Ask the harness to close HTTP first and drop its isolated PostgreSQL
            // schema cleanly. A hard kill would leave per-test schemas behind.
            let _ = writeln!(self.stdin, "SHUTDOWN");
            let _ = self.stdin.flush();
            let _ = self.child.wait();
        }
    }

    fn migration_test_post_json(
        base: &str,
        path: &str,
        payload: serde_json::Value,
    ) -> serde_json::Value {
        use std::io::{Read, Write};
        use std::net::TcpStream;

        let address = base.strip_prefix("http://").expect("local Engine B URL");
        let body = payload.to_string();
        let mut stream = TcpStream::connect(address).expect("connect Engine B");
        write!(
            stream,
            "POST {path} HTTP/1.1\r\nHost: {address}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
        .expect("write Engine B HTTP request");
        let mut response = String::new();
        stream
            .read_to_string(&mut response)
            .expect("read Engine B HTTP response");
        let (headers, response_body) = response.split_once("\r\n\r\n").expect("HTTP headers");
        assert!(
            headers.starts_with("HTTP/1.1 2") || headers.starts_with("HTTP/1.1 409"),
            "unexpected Engine B HTTP status: {headers}"
        );
        let body = if headers
            .lines()
            .any(|header| header.eq_ignore_ascii_case("transfer-encoding: chunked"))
        {
            let mut remaining = response_body;
            let mut decoded = Vec::new();
            loop {
                let (size, rest) = remaining.split_once("\r\n").expect("HTTP chunk size");
                let size = usize::from_str_radix(size.split(';').next().expect("chunk size"), 16)
                    .expect("valid HTTP chunk size");
                remaining = rest;
                if size == 0 {
                    break;
                }
                assert!(remaining.len() >= size + 2, "complete HTTP chunk");
                decoded.extend_from_slice(&remaining.as_bytes()[..size]);
                remaining = &remaining[size + 2..];
            }
            String::from_utf8(decoded).expect("UTF-8 HTTP JSON")
        } else {
            response_body.to_string()
        };
        serde_json::from_str(&body).expect("Engine B JSON response")
    }

    fn migration_test_post_json_with_token(
        base: &str,
        path: &str,
        payload: serde_json::Value,
        token: &str,
    ) -> serde_json::Value {
        use std::io::{Read, Write};
        use std::net::TcpStream;

        let address = base.strip_prefix("http://").expect("local Engine B URL");
        let body = payload.to_string();
        let mut stream = TcpStream::connect(address).expect("connect Engine B");
        write!(
            stream,
            "POST {path} HTTP/1.1\r\nHost: {address}\r\nAuthorization: Bearer {token}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
            body.len()
        )
        .expect("write authenticated Engine B HTTP request");
        let mut response = String::new();
        stream
            .read_to_string(&mut response)
            .expect("read authenticated Engine B HTTP response");
        let (headers, response_body) = response.split_once("\r\n\r\n").expect("HTTP headers");
        assert!(
            headers.starts_with("HTTP/1.1 2"),
            "unexpected authenticated Engine B HTTP status: {headers}"
        );
        let body = if headers
            .lines()
            .any(|header| header.eq_ignore_ascii_case("transfer-encoding: chunked"))
        {
            let mut remaining = response_body;
            let mut decoded = Vec::new();
            loop {
                let (size, rest) = remaining.split_once("\r\n").expect("HTTP chunk size");
                let size = usize::from_str_radix(size.split(';').next().expect("chunk size"), 16)
                    .expect("valid HTTP chunk size");
                remaining = rest;
                if size == 0 {
                    break;
                }
                assert!(remaining.len() >= size + 2, "complete HTTP chunk");
                decoded.extend_from_slice(&remaining.as_bytes()[..size]);
                remaining = &remaining[size + 2..];
            }
            String::from_utf8(decoded).expect("UTF-8 HTTP JSON")
        } else {
            response_body.to_string()
        };
        serde_json::from_str(&body).expect("Engine B JSON response")
    }

    fn migration_test_open_session(
        base: &str,
        user_id: &str,
        device_id: &str,
        directory: &std::path::Path,
        keys: Arc<dyn KeyStore>,
        control_keys: Arc<dyn ControlKeyStore>,
    ) -> MlsSession {
        let password = "post-migration-acceptance-test-password";
        let _ = migration_test_post_json(
            base,
            "/register",
            serde_json::json!({ "userId": user_id, "password": password }),
        );
        let login = migration_test_post_json(
            base,
            "/login",
            serde_json::json!({
                "userId": user_id,
                "password": password,
                "deviceId": device_id
            }),
        );
        open_session_with_key_store(
            base.to_string(),
            user_id.to_string(),
            device_id.to_string(),
            login["token"].as_str().expect("access token").to_string(),
            login["refreshToken"]
                .as_str()
                .expect("refresh token")
                .to_string(),
            directory.to_string_lossy().into_owned(),
            keys,
            control_keys,
        )
        .expect("open real MLS session against Engine B")
    }

    fn migration_test_open_approved_session(
        base: &str,
        user_id: &str,
        device_id: &str,
        directory: &std::path::Path,
        keys: Arc<dyn KeyStore>,
        control_keys: Arc<dyn ControlKeyStore>,
        approver_token: &str,
    ) -> MlsSession {
        let password = "post-migration-acceptance-test-password";
        let _ = migration_test_post_json(
            base,
            "/register",
            serde_json::json!({ "userId": user_id, "password": password }),
        );
        let login = migration_test_post_json(
            base,
            "/login",
            serde_json::json!({
                "userId": user_id,
                "password": password,
                "deviceId": device_id
            }),
        );
        let (access_token, refresh_token) = if let Some(token) = login["token"].as_str() {
            (
                token.to_string(),
                login["refreshToken"]
                    .as_str()
                    .expect("refresh token")
                    .to_string(),
            )
        } else {
            let approval_id = login["approvalId"]
                .as_str()
                .expect("new device login returns approval ID");
            let code = login["code"]
                .as_str()
                .expect("new device login returns approval code");
            let poll_secret = login["pollSecret"]
                .as_str()
                .expect("new device login returns private poll secret");
            let approved = migration_test_post_json_with_token(
                base,
                &format!("/approvals/{approval_id}/approve"),
                serde_json::json!({ "code": code }),
                approver_token,
            );
            assert_eq!(approved["ok"], true, "existing device approves new device");
            let claim = migration_test_post_json(
                base,
                &format!("/approvals/{approval_id}/claim"),
                serde_json::json!({ "pollSecret": poll_secret }),
            );
            (
                claim["token"]
                    .as_str()
                    .expect("approved new device receives access token")
                    .to_string(),
                claim["refreshToken"]
                    .as_str()
                    .expect("approved new device receives refresh token")
                    .to_string(),
            )
        };
        open_session_with_key_store(
            base.to_string(),
            user_id.to_string(),
            device_id.to_string(),
            access_token,
            refresh_token,
            directory.to_string_lossy().into_owned(),
            keys,
            control_keys,
        )
        .expect("open approved real MLS session against Engine B")
    }

    fn migration_test_open_session_with_token(
        base: &str,
        user_id: &str,
        device_id: &str,
        directory: &std::path::Path,
        keys: Arc<dyn KeyStore>,
        control_keys: Arc<dyn ControlKeyStore>,
    ) -> (MlsSession, String) {
        let password = "post-migration-acceptance-test-password";
        let _ = migration_test_post_json(
            base,
            "/register",
            serde_json::json!({ "userId": user_id, "password": password }),
        );
        let login = migration_test_post_json(
            base,
            "/login",
            serde_json::json!({
                "userId": user_id,
                "password": password,
                "deviceId": device_id
            }),
        );
        let access_token = login["token"].as_str().expect("access token").to_string();
        let session = open_session_with_key_store(
            base.to_string(),
            user_id.to_string(),
            device_id.to_string(),
            access_token.clone(),
            login["refreshToken"]
                .as_str()
                .expect("refresh token")
                .to_string(),
            directory.to_string_lossy().into_owned(),
            keys,
            control_keys,
        )
        .expect("open real MLS session against Engine B");
        (session, access_token)
    }

    fn organization_storage_binding(
        session: &MlsSession,
        room_id: &str,
    ) -> (String, String, String) {
        let directory = std::path::Path::new(&session.database_path)
            .parent()
            .expect("session database directory")
            .to_string_lossy()
            .into_owned();
        // Resolve the authenticated grant before opening the control store;
        // with_client performs its own control-store barrier check.
        let grant = session
            .with_client(|personal| personal.organization_storage_grant(room_id))
            .expect("resolve authenticated organization storage grant");
        let control = session
            .open_control_store(directory)
            .expect("open encrypted organization control catalog");
        let catalog: serde_json::Value =
            serde_json::from_str(&control.organization_room_catalog_json().unwrap()).unwrap();
        let binding = catalog
            .as_array()
            .expect("organization room catalog array")
            .iter()
            .find(|row| row["roomId"].as_str() == Some(room_id))
            .expect("room has a durable organization storage binding");
        let org_id = binding["orgId"].as_str().unwrap().to_string();
        let storage_id = binding["storageId"].as_str().unwrap().to_string();
        let (_, database_path) = control
            .bind_ready_organization_storage(grant)
            .expect("resolve ready organization SQLCipher database path");
        drop(control);
        (org_id, storage_id, database_path)
    }

    struct MigratedOrganizationPair {
        engine: MigrationTestEngine,
        alice: MlsSession,
        bob: MlsSession,
        alice_user: String,
        bob_user: String,
        alice_device: String,
        bob_device: String,
        room_id: String,
        alice_directory: std::path::PathBuf,
        bob_directory: std::path::PathBuf,
        root: std::path::PathBuf,
        keys: Arc<dyn KeyStore>,
        control_keys: Arc<dyn ControlKeyStore>,
    }

    impl Drop for MigratedOrganizationPair {
        fn drop(&mut self) {
            let _ = self.alice.close();
            let _ = self.bob.close();
            let _ = std::fs::remove_dir_all(&self.root);
        }
    }

    fn create_two_party_current_fixtures(
        alice: &MlsSession,
        bob: &MlsSession,
        room_id: &str,
        root: &std::path::Path,
    ) -> (std::path::PathBuf, std::path::PathBuf) {
        use std::io::Write;

        let alice_signer = alice
            .keys
            .load_device_signing_identity(&alice.identity_scope)
            .expect("load Alice protected MLS signing identity")
            .expect("Alice protected MLS signing identity exists");
        let bob_signer = bob
            .keys
            .load_device_signing_identity(&bob.identity_scope)
            .expect("load Bob protected MLS signing identity")
            .expect("Bob protected MLS signing identity exists");
        let alice_signer_path = root.join("alice-legacy-signer.json");
        let bob_signer_path = root.join("bob-legacy-signer.json");
        std::fs::File::create(&alice_signer_path)
            .and_then(|mut file| file.write_all(&alice_signer))
            .expect("write Alice current-version signer input");
        std::fs::File::create(&bob_signer_path)
            .and_then(|mut file| file.write_all(&bob_signer))
            .expect("write Bob current-version signer input");

        let alice_fixture = root.join("alice-openmls-0.9.2.sqlcipher");
        let bob_fixture = root.join("bob-openmls-0.9.2.sqlcipher");
        let manifest = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../development/openmls-legacy-fixture/Cargo.toml");
        let generator = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(
            "../../development/openmls-legacy-fixture/target/debug/inone-openmls-092-fixture",
        );
        let mut command = if generator.is_file() {
            std::process::Command::new(generator)
        } else {
            let mut cargo = std::process::Command::new("cargo");
            cargo
                .arg("run")
                .arg("--locked")
                .arg("--manifest-path")
                .arg(manifest)
                .arg("--");
            cargo
        };
        let status = command
            .arg("--two-party")
            .arg(&alice_fixture)
            .arg(&bob_fixture)
            .arg(room_id)
            // OpenMLS credentials identify a device as user_id/device_id.
            // mls_users() folds those device credentials back to the server's
            // account-level membership IDs; bare user IDs make the local set empty.
            .arg(format!("{}/{}", alice.user_id, alice.device_id))
            .arg(format!("{}/{}", bob.user_id, bob.device_id))
            .arg(&alice_signer_path)
            .arg(&bob_signer_path)
            .status()
            .expect("run genuine OpenMLS 0.9.2 two-party fixture generator");
        assert!(
            status.success(),
            "genuine OpenMLS 0.9.2 two-party fixture generation failed: {status}"
        );
        (alice_fixture, bob_fixture)
    }

    fn create_three_party_current_fixtures(
        device_a: &MlsSession,
        device_b: &MlsSession,
        peer: &MlsSession,
        room_ids: &[String],
        root: &std::path::Path,
    ) -> [std::path::PathBuf; 3] {
        use std::io::Write;

        let sessions = [device_a, device_b, peer];
        let labels = ["device-a", "device-b", "peer"];
        let mut signer_paths = Vec::new();
        let mut identities = Vec::new();
        for (session, label) in sessions.into_iter().zip(labels) {
            let signer = session
                .keys
                .load_device_signing_identity(&session.identity_scope)
                .expect("load protected device MLS signing identity")
                .expect("protected device MLS signing identity exists");
            let signer_path = root.join(format!("{label}-legacy-signer.json"));
            std::fs::File::create(&signer_path)
                .and_then(|mut file| file.write_all(&signer))
                .expect("write protected current-version signer input");
            signer_paths.push(signer_path);
            identities.push(format!("{}/{}", session.user_id, session.device_id));
        }

        let fixtures = [
            root.join("device-a-openmls-0.9.2.sqlcipher"),
            root.join("device-b-openmls-0.9.2.sqlcipher"),
            root.join("peer-openmls-0.9.2.sqlcipher"),
        ];
        let manifest = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../development/openmls-legacy-fixture/Cargo.toml");
        let generator = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(
            "../../development/openmls-legacy-fixture/target/debug/inone-openmls-092-fixture",
        );
        let mut command = if generator.is_file() {
            std::process::Command::new(generator)
        } else {
            let mut cargo = std::process::Command::new("cargo");
            cargo
                .arg("run")
                .arg("--locked")
                .arg("--manifest-path")
                .arg(manifest)
                .arg("--");
            cargo
        };
        let status = command
            .arg("--three-party")
            .arg(&fixtures[0])
            .arg(&fixtures[1])
            .arg(&fixtures[2])
            .arg(room_ids.join(","))
            .arg(&identities[0])
            .arg(&identities[1])
            .arg(&identities[2])
            .arg(&signer_paths[0])
            .arg(&signer_paths[1])
            .arg(&signer_paths[2])
            .status()
            .expect("run genuine OpenMLS 0.9.2 three-party fixture generator");
        assert!(
            status.success(),
            "genuine shared three-party OpenMLS 0.9.2 fixture generation failed: {status}"
        );
        fixtures
    }

    fn install_current_provider_state(session: &MlsSession, fixture_path: &std::path::Path) {
        let database_key = session
            .keys
            .existing_database_key(&session.identity_scope)
            .expect("read existing personal SQLCipher key")
            .expect("personal SQLCipher key exists");
        let database_key_hex = database_key
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect::<String>();
        let fixture_key_hex = "31".repeat(32);
        let escaped_fixture_path = fixture_path.to_string_lossy().replace('\'', "''");
        let connection = rusqlite::Connection::open(&session.database_path)
            .expect("open closed personal SQLCipher database");
        connection
            .pragma_update(None, "key", format!("x'{database_key_hex}'"))
            .expect("unlock personal SQLCipher database");
        connection
            .query_row("SELECT COUNT(*) FROM sqlite_master", [], |row| {
                row.get::<_, i64>(0)
            })
            .expect("verify personal SQLCipher key");
        connection
            .execute_batch(&format!(
                "ATTACH DATABASE '{escaped_fixture_path}' AS legacy KEY \"x'{fixture_key_hex}'\";"
            ))
            .expect("attach genuine OpenMLS 0.9.2 fixture");
        for table in [
            "openmls_encryption_keys",
            "openmls_epoch_keys_pairs",
            "openmls_group_data",
            "openmls_key_packages",
            "openmls_own_leaf_nodes",
            "openmls_proposals",
            "openmls_psks",
        ] {
            connection
                .execute_batch(&format!(
                    "DELETE FROM main.{table}; INSERT INTO main.{table} SELECT * FROM legacy.{table};"
                ))
                .unwrap_or_else(|error| panic!("install legacy provider table {table}: {error}"));
        }
        let group_rows: i64 = connection
            .query_row("SELECT COUNT(*) FROM main.openmls_group_data", [], |row| {
                row.get(0)
            })
            .expect("verify copied current-version group state");
        assert!(
            group_rows > 0,
            "current provider state must contain a real MLS group"
        );
        connection
            .execute_batch("DETACH DATABASE legacy; PRAGMA wal_checkpoint(TRUNCATE);")
            .expect("detach current-version fixture and checkpoint personal database");
    }

    fn migrated_organization_pair() -> MigratedOrganizationPair {
        let mut engine = MigrationTestEngine::start();
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let suffix = format!("{}-{stamp}", std::process::id());
        let alice_user = format!("@mls-migration-{suffix}-alice:inone.test");
        let bob_user = format!("@mls-migration-{suffix}-bob:inone.test");
        let alice_device = format!("MIGRATION_ALICE_{suffix}");
        let bob_device = format!("MIGRATION_BOB_{suffix}");
        // The isolated OpenMLS 0.9.2 generator and both device stores use this
        // exact group ID. Each test owns a separate Engine B process/database.
        let room_id = "!legacy-openmls-0.9.2-room:inone.test".to_string();
        let org_id = format!("org-mls-migration-{suffix}");
        let root = std::env::temp_dir().join(format!("inone-post-migration-{suffix}"));
        let alice_directory = root.join("alice");
        let bob_directory = root.join("bob");
        std::fs::create_dir_all(&alice_directory).expect("create Alice SQLCipher directory");
        std::fs::create_dir_all(&bob_directory).expect("create Bob SQLCipher directory");
        let keys: Arc<dyn KeyStore> = Arc::new(mls_client::MemoryKeyStore::default());
        let control_keys: Arc<dyn ControlKeyStore> = Arc::new(TestControlKeyStore::default());

        let mut alice = migration_test_open_session(
            &engine.base,
            &alice_user,
            &alice_device,
            &alice_directory,
            Arc::clone(&keys),
            Arc::clone(&control_keys),
        );
        let mut bob = migration_test_open_session(
            &engine.base,
            &bob_user,
            &bob_device,
            &bob_directory,
            Arc::clone(&keys),
            Arc::clone(&control_keys),
        );
        bob.ensure_key_packages(1).expect("Bob key package");
        alice
            .create_room(room_id.clone())
            .expect("create genuine legacy personal MLS room");
        alice
            .invite(room_id.clone(), bob_user.clone())
            .expect("invite Bob through MLS");
        assert!(bob.sync().expect("process real MLS Welcome").is_empty());

        let provision = engine.command(&format!(
            "ORG_ROOM {room_id} {org_id} {alice_user} {bob_user}"
        ));
        assert_eq!(
            provision, "OK",
            "test-only server organization provisioning: {provision}"
        );

        // Replace the just-created 0.9.2 test groups with authentic, independent
        // OpenMLS 0.9.2 Alice/Bob stores at the same GroupId and epoch. This keeps
        // the integration test honest: the migration reader must load old storage,
        // not a current group mislabeled as legacy.
        alice
            .close()
            .expect("close Alice before installing legacy source");
        bob.close()
            .expect("close Bob before installing legacy source");
        let (alice_legacy_fixture, bob_legacy_fixture) =
            create_two_party_current_fixtures(&alice, &bob, &room_id, &root);
        install_current_provider_state(&alice, &alice_legacy_fixture);
        install_current_provider_state(&bob, &bob_legacy_fixture);
        alice = resume_migration_pair_member(
            &engine.base,
            &alice_user,
            &alice_device,
            &alice_directory,
            Arc::clone(&keys),
            Arc::clone(&control_keys),
        );
        bob = resume_migration_pair_member(
            &engine.base,
            &bob_user,
            &bob_device,
            &bob_directory,
            Arc::clone(&keys),
            Arc::clone(&control_keys),
        );

        assert!(
            matches!(
                alice.with_client(|client| client.room_storage_scope(&room_id)).unwrap(),
                RoomStorageScope::Organization { org_id: actual } if actual == org_id
            ),
            "the authenticated server endpoint must report the newly approved organization scope"
        );

        alice
            .sync()
            .expect("migrate Alice's genuine legacy MLS room");
        bob.sync().expect("migrate Bob's genuine legacy MLS room");
        for (label, session) in [("Alice", &alice), ("Bob", &bob)] {
            assert!(
                !session
                    .with_client(|client| client.has_local_room_state(&room_id))
                    .unwrap(),
                "{label} personal SQLCipher store must no longer own the migrated room"
            );
            assert!(
                session
                    .local_room_ids()
                    .expect("combined local room inventory")
                    .contains(&room_id),
                "{label} must retain the room through the organization store"
            );
        }

        MigratedOrganizationPair {
            engine,
            alice,
            bob,
            alice_user,
            bob_user,
            alice_device,
            bob_device,
            room_id,
            alice_directory,
            bob_directory,
            root,
            keys,
            control_keys,
        }
    }

    fn resume_migration_pair_member(
        base: &str,
        user_id: &str,
        device_id: &str,
        directory: &std::path::Path,
        keys: Arc<dyn KeyStore>,
        control_keys: Arc<dyn ControlKeyStore>,
    ) -> MlsSession {
        resume_session_with_key_store(
            base.to_string(),
            user_id.to_string(),
            device_id.to_string(),
            directory.to_string_lossy().into_owned(),
            keys,
            control_keys,
        )
        .expect("resume real SQLCipher MLS session after migration restart")
    }

    #[test]
    fn test_6_send_after_organization_migration_cutover_and_restart() {
        let mut pair = migrated_organization_pair();
        pair.alice.close().expect("close Alice before restart");
        pair.alice = resume_migration_pair_member(
            &pair.engine.base,
            &pair.alice_user,
            &pair.alice_device,
            &pair.alice_directory,
            Arc::clone(&pair.keys),
            Arc::clone(&pair.control_keys),
        );

        let message_id = "post-migration-send-6";
        let plaintext = "application message after organization cutover";
        let event_id = pair
            .alice
            .send_text_with_id(
                pair.room_id.clone(),
                plaintext.to_string(),
                message_id.to_string(),
            )
            .expect("send through the public MlsSession API after restart");
        let retry_event_id = pair
            .alice
            .send_text_with_id(
                pair.room_id.clone(),
                plaintext.to_string(),
                message_id.to_string(),
            )
            .expect("retry the same durable client message ID");
        assert_eq!(
            retry_event_id, event_id,
            "idempotent retry must return the original event ID"
        );

        assert!(
            !pair
                .alice
                .with_client(|client| client.has_local_room_state(&pair.room_id))
                .unwrap(),
            "send must not recreate the room in the personal SQLCipher store"
        );
        assert_eq!(
            pair.alice.organization_clients.lock().unwrap().len(),
            1,
            "the post-restart send must route through the catalogued organization client"
        );

        let raw = pair
            .engine
            .command(&format!("ROOM_EVENTS {}", pair.room_id));
        let events: Vec<serde_json::Value> =
            serde_json::from_str(&raw).expect("read actual encrypted room events from Engine B");
        assert_eq!(
            events.len(),
            1,
            "idempotent retry must not append a duplicate ciphertext event"
        );
        assert_eq!(events[0]["event_id"].as_str(), Some(event_id.as_str()));
        let ciphertext = events[0]["ciphertext"].as_str().expect("server ciphertext");
        assert!(!ciphertext.is_empty());
        assert!(
            !ciphertext.contains(plaintext),
            "server persistence must contain MLS ciphertext, never application plaintext"
        );
    }

    #[test]
    fn test_7_receive_after_organization_migration_cutover_and_restart() {
        let mut pair = migrated_organization_pair();
        pair.alice.close().expect("close Alice before restart");
        pair.bob.close().expect("close Bob before restart");
        pair.alice = resume_migration_pair_member(
            &pair.engine.base,
            &pair.alice_user,
            &pair.alice_device,
            &pair.alice_directory,
            Arc::clone(&pair.keys),
            Arc::clone(&pair.control_keys),
        );
        pair.bob = resume_migration_pair_member(
            &pair.engine.base,
            &pair.bob_user,
            &pair.bob_device,
            &pair.bob_directory,
            Arc::clone(&pair.keys),
            Arc::clone(&pair.control_keys),
        );

        let plaintext = "decrypted by Bob after organization migration restart";
        pair.alice
            .send_text_with_id(
                pair.room_id.clone(),
                plaintext.to_string(),
                "post-migration-receive-7".to_string(),
            )
            .expect("Alice sends a real MLS application message");
        let received = pair
            .bob
            .sync()
            .expect("Bob receives and decrypts server ciphertext");
        assert!(
            received.iter().any(|item| matches!(
                item,
                IncomingMessage::Text { room_id, text, .. }
                    if room_id == &pair.room_id && text == plaintext
            )),
            "Bob must decrypt the application payload through his organization SQLCipher store"
        );
        assert!(
            pair.bob.sync().expect("repeat sync").is_empty(),
            "processed event must be deduplicated"
        );
        let history = pair
            .bob
            .messages_for_room_json(pair.room_id.clone())
            .expect("durable organization inbox history");
        assert!(
            history.contains(plaintext),
            "decrypted history must persist in the organization store"
        );
        assert!(
            !pair
                .bob
                .with_client(|client| client.has_local_room_state(&pair.room_id))
                .unwrap(),
            "receive must not recreate the room in Bob's personal SQLCipher store"
        );

        pair.bob.close().expect("close Bob after receiving");
        pair.bob = resume_migration_pair_member(
            &pair.engine.base,
            &pair.bob_user,
            &pair.bob_device,
            &pair.bob_directory,
            Arc::clone(&pair.keys),
            Arc::clone(&pair.control_keys),
        );
        assert!(pair.bob.sync().expect("restart recovery sync").is_empty());
        let recovered_history = pair
            .bob
            .messages_for_room_json(pair.room_id.clone())
            .expect("read history after second restart");
        assert!(
            recovered_history.contains(plaintext),
            "decrypted inbox history and processed-event marker must survive another restart"
        );
    }
    #[test]
    fn test_8_native_inbox_ack_survives_session_restart_and_preserves_history() {
        let mut pair = migrated_organization_pair();
        let plaintext = "native inbox item must survive until explicit app ACK";
        let event_id = pair
            .alice
            .send_text_with_id(
                pair.room_id.clone(),
                plaintext.to_string(),
                "native-ack-restart-8".to_string(),
            )
            .expect("Alice sends a real MLS application message");

        let received = pair
            .bob
            .sync()
            .expect("Bob decrypts the message into the SQLCipher inbox");
        assert!(
            received.iter().any(|item| matches!(
                item,
                IncomingMessage::Text { room_id, event_id: received_id, text, .. }
                    if room_id == &pair.room_id
                        && received_id == &event_id
                        && text == plaintext
            )),
            "the public native session API must return the decrypted message"
        );
        let pending_before_restart = pair
            .bob
            .pending_incoming()
            .expect("read unacknowledged native inbox");
        assert!(
            pending_before_restart.iter().any(|item| matches!(
                item,
                IncomingMessage::Text { event_id: pending_id, text, .. }
                    if pending_id == &event_id && text == plaintext
            )),
            "decrypted message must remain pending until explicit ACK"
        );

        pair.bob.close().expect("close Bob before application ACK");
        pair.bob = resume_migration_pair_member(
            &pair.engine.base,
            &pair.bob_user,
            &pair.bob_device,
            &pair.bob_directory,
            Arc::clone(&pair.keys),
            Arc::clone(&pair.control_keys),
        );
        let recovered_pending = pair
            .bob
            .pending_incoming()
            .expect("read pending inbox after native session restart");
        assert!(
            recovered_pending.iter().any(|item| matches!(
                item,
                IncomingMessage::Text { event_id: pending_id, text, .. }
                    if pending_id == &event_id && text == plaintext
            )),
            "native close/resume must not lose an unacknowledged SQLCipher inbox item"
        );

        pair.bob
            .acknowledge_incoming(vec![event_id.clone()])
            .expect("application ACK commits through the native session API");
        assert!(
            pair.bob.pending_incoming().expect("read inbox after ACK").iter().all(
                |item| !matches!(item, IncomingMessage::Text { event_id: pending_id, .. } if pending_id == &event_id)
            ),
            "ACKed event must leave the pending inbox"
        );
        let history = pair
            .bob
            .messages_for_room_json(pair.room_id.clone())
            .expect("read durable message history after ACK");
        assert!(
            history.contains(plaintext),
            "ACK must not delete durable history"
        );

        pair.bob.close().expect("close Bob after durable ACK");
        pair.bob = resume_migration_pair_member(
            &pair.engine.base,
            &pair.bob_user,
            &pair.bob_device,
            &pair.bob_directory,
            Arc::clone(&pair.keys),
            Arc::clone(&pair.control_keys),
        );
        assert!(
            pair.bob
                .pending_incoming()
                .expect("read inbox after ACK restart")
                .iter()
                .all(|item| !matches!(item, IncomingMessage::Text { event_id: pending_id, .. } if pending_id == &event_id)),
            "durable ACK must not replay after another native session restart"
        );
        let recovered_history = pair
            .bob
            .messages_for_room_json(pair.room_id.clone())
            .expect("read history after ACK restart");
        assert!(
            recovered_history.contains(plaintext),
            "message history must remain available after ACK and restart"
        );
    }

    #[test]
    fn organization_leave_purges_two_devices_and_preserves_another_organization() {
        let mut engine = MigrationTestEngine::start();
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let suffix = format!("{}-{stamp}", std::process::id());
        let alice_user = format!("@org-leave-{suffix}-alice:inone.test");
        let bob_user = format!("@org-leave-{suffix}-bob:inone.test");
        let alice_device_a = format!("ORG_LEAVE_A_{suffix}");
        let alice_device_b = format!("ORG_LEAVE_B_{suffix}");
        let bob_device = format!("ORG_LEAVE_BOB_{suffix}");
        let org_a = format!("org-leave-a-{suffix}");
        let org_b = format!("org-leave-b-{suffix}");
        let room_a = format!("!org-leave-a-{suffix}:inone.test");
        let room_a2 = format!("!org-leave-a2-{suffix}:inone.test");
        let room_b = format!("!org-leave-b-{suffix}:inone.test");
        let root = std::env::temp_dir().join(format!("inone-org-leave-{suffix}"));
        let alice_a_dir = root.join("alice-device-a");
        let alice_b_dir = root.join("alice-device-b");
        let bob_dir = root.join("bob-device");
        for directory in [&alice_a_dir, &alice_b_dir, &bob_dir] {
            std::fs::create_dir_all(directory)
                .expect("create independent device database directory");
        }

        // Each device owns an independent protected-key store. Reuse the
        // corresponding store only when simulating a restart of that same device.
        let keys_a: Arc<dyn KeyStore> = Arc::new(mls_client::MemoryKeyStore::default());
        let keys_b: Arc<dyn KeyStore> = Arc::new(mls_client::MemoryKeyStore::default());
        let keys_bob: Arc<dyn KeyStore> = Arc::new(mls_client::MemoryKeyStore::default());
        let control_keys_a: Arc<dyn ControlKeyStore> = Arc::new(TestControlKeyStore::default());
        let control_keys_b: Arc<dyn ControlKeyStore> = Arc::new(TestControlKeyStore::default());
        let control_keys_bob: Arc<dyn ControlKeyStore> = Arc::new(TestControlKeyStore::default());
        let (mut alice_a, alice_a_token) = migration_test_open_session_with_token(
            &engine.base,
            &alice_user,
            &alice_device_a,
            &alice_a_dir,
            Arc::clone(&keys_a),
            Arc::clone(&control_keys_a),
        );
        let mut alice_b = migration_test_open_approved_session(
            &engine.base,
            &alice_user,
            &alice_device_b,
            &alice_b_dir,
            Arc::clone(&keys_b),
            Arc::clone(&control_keys_b),
            &alice_a_token,
        );
        let mut bob = migration_test_open_session(
            &engine.base,
            &bob_user,
            &bob_device,
            &bob_dir,
            Arc::clone(&keys_bob),
            Arc::clone(&control_keys_bob),
        );

        alice_a.ensure_key_packages(1).expect("device A KeyPackage");
        alice_b.ensure_key_packages(1).expect("device B KeyPackage");

        bob.create_room(room_a.clone())
            .expect("create first MLS room");
        bob.invite(room_a.clone(), alice_user.clone())
            .expect("invite both active Alice devices to first room");
        assert!(alice_a
            .sync()
            .expect("device A processes first Welcome")
            .is_empty());
        assert!(alice_b
            .sync()
            .expect("device B processes first Welcome")
            .is_empty());

        alice_a
            .ensure_key_packages(1)
            .expect("device A second KeyPackage");
        alice_b
            .ensure_key_packages(1)
            .expect("device B second KeyPackage");
        bob.create_room(room_a2.clone())
            .expect("create second room in organization A");
        bob.invite(room_a2.clone(), alice_user.clone())
            .expect("invite both Alice devices to second organization A room");
        assert!(alice_a
            .sync()
            .expect("device A processes second Welcome")
            .is_empty());
        assert!(alice_b
            .sync()
            .expect("device B processes second Welcome")
            .is_empty());

        alice_a
            .ensure_key_packages(1)
            .expect("device A third KeyPackage");
        alice_b
            .ensure_key_packages(1)
            .expect("device B third KeyPackage");
        bob.create_room(room_b.clone())
            .expect("create room in organization B");
        bob.invite(room_b.clone(), alice_user.clone())
            .expect("invite both Alice devices to organization B room");
        assert!(alice_a
            .sync()
            .expect("device A processes third Welcome")
            .is_empty());
        assert!(alice_b
            .sync()
            .expect("device B processes third Welcome")
            .is_empty());

        for (room_id, org_id) in [(&room_a, &org_a), (&room_a2, &org_a), (&room_b, &org_b)] {
            let provisioned = engine.command(&format!(
                "ORG_ROOM {room_id} {org_id} {bob_user} {alice_user}"
            ));
            assert_eq!(provisioned, "OK", "provision organization room scope");
        }
        // Replace current-version test groups with one shared, genuine
        // OpenMLS 0.9.2 group per room. The three independent SQLCipher stores
        // contain the same cryptographic group state, including both Alice
        // devices and the peer. This exercises the actual legacy migration
        // reader rather than relabeling 0.9.2 storage as legacy.
        alice_a
            .close()
            .expect("close device A before current-version fixture install");
        alice_b
            .close()
            .expect("close device B before current-version fixture install");
        bob.close()
            .expect("close peer before current-version fixture install");
        let legacy_rooms = [room_a.clone(), room_a2.clone(), room_b.clone()];
        let fixtures =
            create_three_party_current_fixtures(&alice_a, &alice_b, &bob, &legacy_rooms, &root);
        install_current_provider_state(&alice_a, &fixtures[0]);
        install_current_provider_state(&alice_b, &fixtures[1]);
        install_current_provider_state(&bob, &fixtures[2]);
        alice_a = resume_migration_pair_member(
            &engine.base,
            &alice_user,
            &alice_device_a,
            &alice_a_dir,
            Arc::clone(&keys_a),
            Arc::clone(&control_keys_a),
        );
        alice_b = resume_migration_pair_member(
            &engine.base,
            &alice_user,
            &alice_device_b,
            &alice_b_dir,
            Arc::clone(&keys_b),
            Arc::clone(&control_keys_b),
        );
        bob = resume_migration_pair_member(
            &engine.base,
            &bob_user,
            &bob_device,
            &bob_dir,
            Arc::clone(&keys_bob),
            Arc::clone(&control_keys_bob),
        );
        eprintln!(
            "ORG_LEAVE_DEVICE_A_PRE_MIGRATION_OWNERSHIP_INVENTORY={}",
            alice_a
                .with_client(|client| client.migration_ownership_inventory_json())
                .expect("collect device A pre-migration ownership inventory")
                .expect("serialize device A pre-migration ownership inventory")
        );
        alice_a
            .sync()
            .expect("device A migrates both genuine legacy organization rooms");
        alice_b
            .sync()
            .expect("device B migrates both genuine legacy organization rooms");
        bob.sync()
            .expect("peer migrates both genuine legacy organization rooms");
        assert_eq!(alice_a.organization_clients.lock().unwrap().len(), 2);
        assert_eq!(alice_b.organization_clients.lock().unwrap().len(), 2);

        let secret_a = "organization A data that must be purged";
        let secret_a2 = "second organization A room data that must be purged";
        let secret_b = "organization B data that must remain";
        bob.send_text_with_id(
            room_a.clone(),
            secret_a.to_string(),
            format!("leave-a-{suffix}"),
        )
        .expect("write real encrypted organization A message");
        bob.send_text_with_id(
            room_a2.clone(),
            secret_a2.to_string(),
            format!("leave-a2-{suffix}"),
        )
        .expect("write real encrypted second organization A message");
        bob.send_text_with_id(
            room_b.clone(),
            secret_b.to_string(),
            format!("leave-b-{suffix}"),
        )
        .expect("write real encrypted organization B message");
        alice_a
            .sync()
            .expect("device A receives both organization messages");
        alice_b
            .sync()
            .expect("device B receives both organization messages");
        assert!(alice_a
            .messages_for_room_json(room_a.clone())
            .unwrap()
            .contains(secret_a));
        assert!(alice_b
            .messages_for_room_json(room_a.clone())
            .unwrap()
            .contains(secret_a));
        assert!(alice_a
            .messages_for_room_json(room_a2.clone())
            .unwrap()
            .contains(secret_a2));
        assert!(alice_b
            .messages_for_room_json(room_a2.clone())
            .unwrap()
            .contains(secret_a2));
        assert!(alice_a
            .messages_for_room_json(room_b.clone())
            .unwrap()
            .contains(secret_b));
        assert!(alice_b
            .messages_for_room_json(room_b.clone())
            .unwrap()
            .contains(secret_b));

        let (device_a_org_a, device_a_storage_a, device_a_db_a) =
            organization_storage_binding(&alice_a, &room_a);
        let (_, device_a_storage_a2, _) = organization_storage_binding(&alice_a, &room_a2);
        let (_, device_a_storage_b, device_a_db_b) =
            organization_storage_binding(&alice_a, &room_b);
        let (device_b_org_a, device_b_storage_a, device_b_db_a) =
            organization_storage_binding(&alice_b, &room_a);
        let (_, device_b_storage_a2, _) = organization_storage_binding(&alice_b, &room_a2);
        let (_, device_b_storage_b, device_b_db_b) =
            organization_storage_binding(&alice_b, &room_b);
        assert_eq!(device_a_org_a, org_a);
        assert_ne!(
            device_a_storage_a, device_b_storage_a,
            "the two devices must have independent organization SQLCipher storage identities"
        );
        assert_ne!(
            device_a_db_a, device_b_db_a,
            "the two devices must use distinct organization SQLCipher database paths"
        );
        assert_eq!(device_a_storage_a, device_a_storage_a2);
        assert_eq!(device_b_storage_a, device_b_storage_a2);
        assert_eq!(device_b_org_a, org_a);
        for path in [
            &device_a_db_a,
            &device_a_db_b,
            &device_b_db_a,
            &device_b_db_b,
        ] {
            assert!(
                database_artifacts_exist(path),
                "organization SQLCipher DB exists before leave: {path}"
            );
        }

        // Device B is genuinely offline while A initiates leave and performs the
        // account-wide MLS self-removal Commit. Its SQLCipher DB/key must remain
        // until B reconnects and consumes its own durable device assignment.
        alice_b.close().expect("take device B offline");
        let leave = migration_test_post_json_with_token(
            &engine.base,
            &format!("/orgs/{org_a}/leave"),
            serde_json::json!({}),
            &alice_a_token,
        );
        let operation_id = leave["operationId"]
            .as_str()
            .expect("durable leave operation ID")
            .to_string();
        assert_eq!(leave["state"], "awaiting_mls");

        alice_a
            .remove_member(room_a.clone(), alice_user.clone())
            .expect("device A commits MLS removal in the first organization A room");
        // Simulate a crash after the first room Commit but before the complete
        // multi-room snapshot is proven. On restart, the target device must still
        // resolve the snapshotted storage scope, observe the first removal and
        // continue the remaining self-removal Commit in organization A.
        alice_a
            .close()
            .expect("stop device A after first room removal Commit");
        alice_a = resume_migration_pair_member(
            &engine.base,
            &alice_user,
            &alice_device_a,
            &alice_a_dir,
            Arc::clone(&keys_a),
            Arc::clone(&control_keys_a),
        );
        let recovered_rooms = alice_a
            .local_room_ids()
            .expect("restore purge snapshot rooms after restart");
        assert!(recovered_rooms.contains(&room_a));
        assert!(recovered_rooms.contains(&room_a2));
        assert!(recovered_rooms.contains(&room_b));
        assert!(
            !alice_a
                .members_of(room_a.clone())
                .unwrap()
                .iter()
                .any(|identity| identity.starts_with(&format!("{alice_user}/"))),
            "the first accepted self-removal Commit remains durable after restart"
        );
        assert!(
            alice_a
                .members_of(room_a2.clone())
                .unwrap()
                .iter()
                .any(|identity| identity.starts_with(&format!("{alice_user}/"))),
            "the second organization A room still requires its self-removal Commit"
        );
        alice_a
            .remove_member(room_a2.clone(), alice_user.clone())
            .expect("device A completes self-removal in the remaining organization A room");
        let mls_complete = migration_test_post_json_with_token(
            &engine.base,
            &format!("/org-purges/{operation_id}/mls-complete"),
            serde_json::json!({}),
            &alice_a_token,
        );
        assert_eq!(mls_complete["state"], "awaiting_device_purge");
        assert_eq!(mls_complete["pendingDevices"], 2);

        let staged_a = alice_a
            .stage_pending_organization_purges()
            .expect("device A persists its authenticated purge tombstone");
        assert_eq!(staged_a, vec![operation_id.clone()]);
        // Simulate process death after durable tombstone staging but before local
        // deletion/ACK. Restart must resume the same operation, not lose it.
        alice_a
            .close()
            .expect("stop device A after tombstone staging");
        alice_a = resume_migration_pair_member(
            &engine.base,
            &alice_user,
            &alice_device_a,
            &alice_a_dir,
            Arc::clone(&keys_a),
            Arc::clone(&control_keys_a),
        );
        assert_eq!(
            alice_a.stage_pending_organization_purges().unwrap(),
            vec![operation_id.clone()],
            "the staged operation must survive process restart"
        );
        assert_eq!(
            alice_a
                .acknowledge_organization_purges(vec![operation_id.clone()])
                .expect("device A deletes only organization A and ACKs"),
            vec![operation_id.clone()]
        );
        assert!(!database_artifacts_exist(&device_a_db_a));
        assert!(database_artifacts_exist(&device_a_db_b));
        assert!(!keys_a
            .has_database_key(&format!("org-db-v1-{device_a_storage_a}"))
            .unwrap());
        assert!(keys_a
            .has_database_key(&format!("org-db-v1-{device_a_storage_b}"))
            .unwrap());

        // Device B reconnects with its original persistent SQLCipher database.
        // It must discover the still-pending device assignment before attempting
        // any organization-room restoration, then erase its own organization A.
        alice_b = resume_migration_pair_member(
            &engine.base,
            &alice_user,
            &alice_device_b,
            &alice_b_dir,
            Arc::clone(&keys_b),
            Arc::clone(&control_keys_b),
        );
        assert_eq!(
            alice_b.stage_pending_organization_purges().unwrap(),
            vec![operation_id.clone()],
            "offline device B must discover its immutable assignment on reconnect"
        );
        assert_eq!(
            alice_b
                .acknowledge_organization_purges(vec![operation_id.clone()])
                .expect("device B deletes organization A and ACKs"),
            vec![operation_id]
        );
        assert!(!database_artifacts_exist(&device_b_db_a));
        assert!(database_artifacts_exist(&device_b_db_b));
        assert!(!keys_b
            .has_database_key(&format!("org-db-v1-{device_b_storage_a}"))
            .unwrap());
        assert!(keys_b
            .has_database_key(&format!("org-db-v1-{device_b_storage_b}"))
            .unwrap());

        assert!(
            alice_a.messages_for_room_json(room_a.clone()).is_err(),
            "device A cannot reopen or reuse the removed organization A room"
        );
        assert!(
            alice_a.messages_for_room_json(room_a2.clone()).is_err(),
            "device A cannot reopen or reuse the second removed organization A room"
        );
        assert!(
            alice_b.messages_for_room_json(room_a.clone()).is_err(),
            "offline device B cannot resurrect the removed organization A room"
        );
        assert!(
            alice_b.messages_for_room_json(room_a2.clone()).is_err(),
            "offline device B cannot resurrect the second removed organization A room"
        );
        assert!(alice_a
            .messages_for_room_json(room_b.clone())
            .unwrap()
            .contains(secret_b));
        assert!(alice_b
            .messages_for_room_json(room_b.clone())
            .unwrap()
            .contains(secret_b));

        alice_a.close().expect("close device A");
        alice_b.close().expect("close device B");
        bob.close().expect("close owner device");
        drop(engine);
        std::fs::remove_dir_all(root).expect("remove two-device integration test stores");
    }

    #[test]
    fn revoked_device_cleanup_removes_only_its_catalogued_organization_stores_and_keys() {
        let root = std::env::temp_dir().join(format!(
            "inone-revoked-org-purge-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let keys = TestControlKeyStore::default();
        let control_a = open_control_store_with_key_store(
            "@account-a:inone.test".to_string(),
            "device-a".to_string(),
            root.to_string_lossy().into_owned(),
            &keys,
        )
        .unwrap();
        let control_b = open_control_store_with_key_store(
            "@account-b:inone.test".to_string(),
            "device-b".to_string(),
            root.to_string_lossy().into_owned(),
            &keys,
        )
        .unwrap();
        let storage_a = control_a
            .reserve_organization_storage("org-a".to_string())
            .unwrap();
        let storage_b = control_b
            .reserve_organization_storage("org-b".to_string())
            .unwrap();
        control_a
            .mark_organization_storage_ready("org-a".to_string(), storage_a.clone())
            .unwrap();
        control_b
            .mark_organization_storage_ready("org-b".to_string(), storage_b.clone())
            .unwrap();
        let organization_dir = root.join("organizations");
        std::fs::create_dir_all(&organization_dir).unwrap();
        let path_a = organization_dir.join(format!("org-{storage_a}.sqlcipher"));
        let path_b = organization_dir.join(format!("org-{storage_b}.sqlcipher"));
        for path in [&path_a, &path_b] {
            std::fs::write(path, b"encrypted-fixture").unwrap();
            for suffix in ["-wal", "-shm", "-journal"] {
                std::fs::write(format!("{}{suffix}", path.display()), b"sidecar").unwrap();
            }
        }
        keys.organization_keys
            .lock()
            .unwrap()
            .insert(storage_a.clone(), true);
        keys.organization_keys
            .lock()
            .unwrap()
            .insert(storage_b.clone(), true);

        assert_eq!(
            purge_catalogued_organization_storages(&control_a, &keys).unwrap(),
            1
        );
        assert!(control_a
            .catalogued_organization_storages_for_revoked_cleanup()
            .unwrap()
            .is_empty());
        assert_eq!(
            control_b
                .catalogued_organization_storages_for_revoked_cleanup()
                .unwrap()
                .len(),
            1
        );
        assert!(!database_artifacts_exist(&path_a.to_string_lossy()));
        assert!(!keys.has_organization_database_key(&storage_a).unwrap());
        assert!(database_artifacts_exist(&path_b.to_string_lossy()));
        assert!(keys.has_organization_database_key(&storage_b).unwrap());

        drop(control_a);
        drop(control_b);
        std::fs::remove_dir_all(root).unwrap();
    }
}
