//! Ядро клиента InOne на Rust: вход, ключевые пакеты, группы MLS, сообщения, догон после отсутствия,
//! вход нового устройства по подтверждению и удаление отозванных устройств из групп.
//! База устройства зашифрована (SQLCipher). Ключ передаёт платформа: Keychain на iOS, Keystore на Android.
use std::borrow::Borrow;
use std::collections::{BTreeSet, HashMap, HashSet};
use std::io::Read;
use std::path::Path;
use std::sync::{Arc, Mutex, OnceLock, Weak};
use std::time::Duration;
use zeroize::{Zeroize, Zeroizing};

use base64::{engine::general_purpose::STANDARD as B64, Engine};
use openmls::prelude::tls_codec::{Deserialize, Serialize};
use openmls::prelude::*;
use openmls_basic_credential::SignatureKeyPair;
use openmls_rust_crypto::RustCrypto;
use openmls_sqlite_storage::{Codec, Connection, SqliteStorageProvider};
use openmls_traits::{
    crypto::OpenMlsCrypto, random::OpenMlsRand, storage::StorageProvider, types::HashType,
};
use rusqlite::{types::Value as SqlValue, OptionalExtension, Transaction};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use url::Url;

mod legacy_migration;

pub mod attachment_crypto;
pub mod remote_config;

const CIPHERSUITE: Ciphersuite = Ciphersuite::MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519;
/// Сколько прошлых эпох хранит группа (см. mls-bridge: по умолчанию OpenMLS не хранит ни одной).
const MAX_PAST_EPOCHS: usize = 16;
/// Serialize signer adoption/creation so concurrent client opens share one device identity.
static DEVICE_IDENTITY_ADOPTION_LOCK: Mutex<()> = Mutex::new(());

fn ensure_supported_welcome_ciphersuite(suite: Ciphersuite) -> Result<(), String> {
    if suite == CIPHERSUITE {
        Ok(())
    } else {
        Err("unsupported MLS ciphersuite; only X25519/Ed25519 is enabled".to_string())
    }
}

/// Serializes the exact KeyPackageRef values carried by a parsed Welcome.
/// This is read-only and deliberately does not look up or consume provider state.
fn welcome_key_package_refs(welcome: &Welcome) -> Result<Vec<Vec<u8>>, String> {
    let mut seen = HashSet::new();
    let mut references = Vec::with_capacity(welcome.secrets().len());
    for encrypted_group_secrets in welcome.secrets() {
        let reference = encrypted_group_secrets
            .new_member()
            .tls_serialize_detached()
            .map_err(text)?;
        if reference.is_empty() || !seen.insert(reference.clone()) {
            return Err("Welcome contains an empty or duplicate KeyPackage reference".to_string());
        }
        references.push(reference);
    }
    if references.is_empty() {
        return Err("Welcome contains no KeyPackage references".to_string());
    }
    Ok(references)
}

fn parse_signed_object_url(base_raw: &str, raw_url: &str) -> Result<Url, String> {
    let base = Url::parse(base_raw).map_err(text)?;
    let target = Url::parse(raw_url).map_err(text)?;

    // Check schemes before origin(): url <= 2.5.8 recursively evaluated nested blob: URLs.
    if !matches!(base.scheme(), "http" | "https") || !matches!(target.scheme(), "http" | "https") {
        return Err("signed object URL must use HTTP or HTTPS".to_string());
    }

    if base.origin() != target.origin()
        || !target.username().is_empty()
        || target.password().is_some()
        || target.fragment().is_some()
        || !target.path().starts_with("/objects/")
    {
        return Err(
            "signed object URL must remain on the authenticated API origin and /objects path"
                .to_string(),
        );
    }
    Ok(target)
}

/// Класс ошибки обработки сообщения (аудит, P0.1). Временная — событие не помечается обработанным,
/// повтор при следующей синхронизации. Постоянная — сообщение нельзя расшифровать, причина пишется в диагностику.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Failure {
    Transient,
    Permanent(&'static str),
}

pub(crate) fn classify_process_error<S>(e: &openmls::prelude::ProcessMessageError<S>) -> Failure {
    use openmls::prelude::ProcessMessageError as E;
    match e {
        E::StorageError(_) | E::LibraryError(_) => Failure::Transient,
        E::IncompatibleWireFormat => Failure::Permanent("несовместимый формат сообщения"),
        E::ValidationError(_) => Failure::Permanent("проверка сообщения не пройдена"),
        E::GroupStateError(_) => Failure::Permanent("состояние группы не подходит для сообщения"),
        E::InvalidCommit(_) => Failure::Permanent("недопустимый коммит"),
        E::UnauthorizedExternalApplicationMessage | E::UnauthorizedExternalCommitMessage => {
            Failure::Permanent("отправитель вне группы")
        }
        _ => Failure::Permanent("сообщение не поддерживается"),
    }
}

/// Что получено из комнаты при синхронизации.
#[derive(Debug, Clone, PartialEq)]
pub enum Incoming {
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

/// Server-verified routing scope for a room. Never construct this from Flutter input.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RoomStorageScope {
    Personal,
    Organization { org_id: String },
}

/// Capability proving that the authenticated server assigned a room to an organization.
/// Its fields are private so callers cannot manufacture a grant from Flutter input.
pub struct OrganizationStorageGrant {
    org_id: String,
}

/// Bound only after the encrypted account control catalog confirms a ready storage ID.
pub struct BoundOrganizationStorageGrant {
    org_id: String,
    storage_id: String,
}

impl BoundOrganizationStorageGrant {
    /// Opaque catalog identity used as the organization-client registry key.
    pub fn storage_id(&self) -> &str {
        &self.storage_id
    }

    /// Server-authenticated organization identity for native diagnostics only.
    pub fn organization_id(&self) -> &str {
        &self.org_id
    }
}

impl OrganizationStorageGrant {
    /// Returns the server-authenticated organization scope carried by this capability.
    /// The value is for native control-catalog lookup only; it is never a routing input
    /// accepted from Flutter.
    pub fn organization_id(&self) -> &str {
        &self.org_id
    }

    pub fn bind_catalog_storage_id(
        self,
        storage_id: &str,
    ) -> Result<BoundOrganizationStorageGrant, String> {
        if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("invalid opaque organization storage ID".to_string());
        }
        Ok(BoundOrganizationStorageGrant {
            org_id: self.org_id,
            storage_id: storage_id.to_string(),
        })
    }
}

fn parse_room_storage_scope(room_id: &str, response: &Value) -> Result<RoomStorageScope, String> {
    if response.get("roomId").and_then(Value::as_str) != Some(room_id) {
        return Err(
            "server room storage scope response does not match the requested room".to_string(),
        );
    }
    let scope = response
        .get("scope")
        .and_then(Value::as_object)
        .ok_or_else(|| "server room storage scope is missing".to_string())?;
    match scope.get("type").and_then(Value::as_str) {
        Some("personal") if scope.get("orgId").is_none() => Ok(RoomStorageScope::Personal),
        Some("organization") => {
            let org_id = scope
                .get("orgId")
                .and_then(Value::as_str)
                .filter(|value| {
                    !value.trim().is_empty()
                        && value.len() <= 256
                        && !value.chars().any(char::is_control)
                        && *value != "org-default"
                })
                .ok_or_else(|| {
                    "server returned an invalid organization storage scope".to_string()
                })?;
            Ok(RoomStorageScope::Organization {
                org_id: org_id.to_string(),
            })
        }
        _ => Err("server returned an unsupported room storage scope".to_string()),
    }
}

fn welcome_scope_matches(expected: &RoomStorageScope, actual: &RoomStorageScope) -> bool {
    expected == actual
}

fn welcome_scope_query(scope: &RoomStorageScope) -> String {
    match scope {
        RoomStorageScope::Personal => "scope=personal".to_string(),
        RoomStorageScope::Organization { org_id } => {
            format!("scope=organization&orgId={}", urlencoding::encode(org_id))
        }
    }
}

fn welcome_scope_payload(scope: &RoomStorageScope) -> Value {
    match scope {
        RoomStorageScope::Personal => json!({ "type": "personal" }),
        RoomStorageScope::Organization { org_id } => {
            json!({ "type": "organization", "orgId": org_id })
        }
    }
}

/// Кодек хранилища OpenMLS: JSON.
#[derive(Default)]
pub struct JsonCodec;

impl Codec for JsonCodec {
    type Error = serde_json::Error;
    fn to_vec<T: serde::Serialize>(value: &T) -> Result<Vec<u8>, Self::Error> {
        serde_json::to_vec(value)
    }
    fn from_slice<T: serde::de::DeserializeOwned>(slice: &[u8]) -> Result<T, Self::Error> {
        serde_json::from_slice(slice)
    }
}

/// Провайдер OpenMLS устройства: криптография в памяти процесса, состояние групп — в зашифрованной базе.
pub struct DeviceProvider<ConnectionRef = Arc<Connection>>
where
    ConnectionRef: Borrow<Connection>,
{
    crypto: Arc<RustCrypto>,
    storage: SqliteStorageProvider<JsonCodec, ConnectionRef>,
}

impl<ConnectionRef> DeviceProvider<ConnectionRef>
where
    ConnectionRef: Borrow<Connection>,
{
    fn new(crypto: Arc<RustCrypto>, connection: ConnectionRef) -> Self {
        Self {
            crypto,
            storage: SqliteStorageProvider::new(connection),
        }
    }
}

impl<ConnectionRef> OpenMlsProvider for DeviceProvider<ConnectionRef>
where
    ConnectionRef: Borrow<Connection>,
{
    type CryptoProvider = RustCrypto;
    type RandProvider = RustCrypto;
    type StorageProvider = SqliteStorageProvider<JsonCodec, ConnectionRef>;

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

struct TransactionConnection<'a, 'conn>(&'a rusqlite::Transaction<'conn>);

impl Borrow<Connection> for TransactionConnection<'_, '_> {
    fn borrow(&self) -> &Connection {
        self.0
    }
}

struct Group {
    mls: MlsGroup,
    /// Эпоха, с которой устройство вошло в группу: более ранние сообщения оно не читает.
    join_epoch: u64,
}

struct SessionTokens(String, String);

static ACCOUNT_SESSION_REGISTRY: OnceLock<Mutex<HashMap<String, Weak<Mutex<SessionTokens>>>>> =
    OnceLock::new();

fn serialize_session_tokens(tokens: &SessionTokens) -> Result<Zeroizing<Vec<u8>>, String> {
    Ok(Zeroizing::new(
        serde_json::to_vec(&(1u8, tokens.0.as_str(), tokens.1.as_str())).map_err(text)?,
    ))
}

fn deserialize_session_tokens(serialized: &[u8]) -> Result<SessionTokens, String> {
    if serialized.is_empty() || serialized.len() > 16 * 1024 {
        return Err("protected account session has an invalid size".to_string());
    }
    let (version, access, refresh): (u8, String, String) = serde_json::from_slice(serialized)
        .map_err(|_| "protected account session is malformed".to_string())?;
    if version != 1 {
        return Err("protected account session uses an unsupported version".to_string());
    }
    if access.is_empty() || refresh.is_empty() {
        return Err("protected account session is incomplete".to_string());
    }
    Ok(SessionTokens(access, refresh))
}

impl Drop for SessionTokens {
    fn drop(&mut self) {
        self.0.zeroize();
        self.1.zeroize();
    }
}

/// Read-only snapshot of the KeyPackage references addressed by one pending Welcome.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PendingWelcomeKeyPackageRefs {
    pub welcome_id: i64,
    pub room_id: String,
    pub references: Vec<Vec<u8>>,
}

pub struct Client {
    base: String,
    /// Access/refresh tokens are retained only in Rust and zeroized when replaced or dropped.
    tokens: Arc<Mutex<SessionTokens>>,
    session_store: Option<Arc<dyn KeyStore>>,
    session_identity: Option<String>,
    persist_session_tokens_in_database: bool,
    user_id: String,
    device_id: String,
    /// Immutable partition authority for this SQLCipher/OpenMLS client.
    welcome_scope: RoomStorageScope,
    agent: ureq::Agent,
    crypto: Arc<RustCrypto>,
    provider: DeviceProvider<Arc<Connection>>,
    /// Соединение с той же базой для собственных таблиц клиента (комнаты, обработанные события, метаданные).
    meta: Arc<Connection>,
    signer: SignatureKeyPair,
    credential: CredentialWithKey,
    groups: HashMap<String, Group>,
    processed: HashSet<String>,
    /// Сообщения, полученные при отправке из очереди: их забирает приложение через take_incoming().
    inbox: Vec<Incoming>,
}

// SAFETY: rusqlite::Connection is Send but not Sync. Client's connection Arcs
// are private implementation details: every alias (the OpenMLS provider,
// metadata handle, and transaction-scoped providers) stays inside this Client
// and is accessed only during one exclusive Client operation. Client is not
// Sync, so shared concurrent access is impossible. The Flutter bridge stores
// Client only behind MlsSession::client's Mutex, which serializes every call.
unsafe impl Send for Client {}

fn text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

// Debug-build-only process-kill hook used by integration tests to prove rollback
// across an actual process boundary. It is absent from optimized production builds.
#[cfg(debug_assertions)]
fn crash_at_test_failpoint(point: &str) {
    if std::env::var("INONE_MLS_TEST_CRASH_POINT").ok().as_deref() == Some(point) {
        eprintln!("INONE_MLS_TEST_CRASH_POINT_REACHED={point}");
        std::process::abort();
    }
}

#[cfg(not(debug_assertions))]
#[inline(always)]
fn crash_at_test_failpoint(_: &str) {}

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// Открывает зашифрованную базу. Неверный ключ сразу даёт ошибку.
fn open_db(path: &str, key: &[u8; 32]) -> Result<Connection, String> {
    let conn = Connection::open(path).map_err(text)?;
    conn.pragma_update(None, "key", format!("x'{}'", hex_encode(key)))
        .map_err(text)?;
    conn.query_row("SELECT count(*) FROM sqlite_master", [], |r| {
        r.get::<_, i64>(0)
    })
    .map_err(text)?;
    Ok(conn)
}

const MAX_PENDING_INBOX_ITEMS: i64 = 10_000;
const MAX_PENDING_INBOX_BYTES: i64 = 32 * 1024 * 1024;
const ACKNOWLEDGED_INBOX_RETENTION_MS: i64 = 30 * 24 * 60 * 60 * 1000;

fn insert_incoming_record(db: &Connection, incoming: &Incoming) -> Result<(), String> {
    let (event_id, room_id, kind, body): (&str, &str, &str, Option<String>) = match incoming {
        Incoming::Text {
            room_id,
            event_id,
            text,
            ..
        } => (event_id, room_id, "text", Some(text.clone())),
        Incoming::Attachment {
            room_id,
            event_id,
            file_id,
            name,
            mime_type,
            size,
            ..
        } => (
            event_id,
            room_id,
            "text",
            Some(
                serde_json::to_string(&json!({
                    "fileId": file_id,
                    "name": name,
                    "mimeType": mime_type,
                    "size": size,
                }))
                .map_err(text)?,
            ),
        ),
        Incoming::Unreadable {
            room_id, event_id, ..
        } => (event_id, room_id, "unreadable", None),
    };
    let exists: bool = db
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM client_inbox WHERE event_id = ?1)",
            [event_id],
            |row| row.get(0),
        )
        .map_err(text)?;
    if exists {
        return Ok(());
    }

    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64;
    crash_at_test_failpoint("before_inbox_retention_cleanup");
    db.execute(
        "DELETE FROM client_inbox
         WHERE acknowledged = 1 AND acknowledged_at IS NOT NULL AND acknowledged_at < ?1",
        [now - ACKNOWLEDGED_INBOX_RETENTION_MS],
    )
    .map_err(text)?;
    crash_at_test_failpoint("after_inbox_retention_cleanup");

    let (pending_count, pending_bytes): (i64, i64) = db
        .query_row(
            "SELECT COUNT(*), COALESCE(SUM(LENGTH(CAST(body AS BLOB))), 0)
             FROM client_inbox WHERE acknowledged = 0",
            [],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .map_err(text)?;
    let body_bytes = body.as_ref().map_or(0, |value| value.len()) as i64;
    if pending_count >= MAX_PENDING_INBOX_ITEMS
        || pending_bytes.saturating_add(body_bytes) > MAX_PENDING_INBOX_BYTES
    {
        return Err(
            "durable inbox capacity reached; event remains unprocessed for retry".to_string(),
        );
    }

    crash_at_test_failpoint("before_inbox_insert");
    db.execute(
        "INSERT OR IGNORE INTO client_inbox (event_id, room_id, kind, body, acknowledged, created_at)
         VALUES (?1, ?2, ?3, ?4, 0, ?5)",
        rusqlite::params![event_id, room_id, kind, body, now],
    )
    .map_err(text)?;
    crash_at_test_failpoint("after_inbox_insert");
    Ok(())
}

fn insert_attachment_manifest(
    db: &Connection,
    incoming: &Incoming,
    manifest: &[u8],
    direction: &str,
    client_message_id: Option<&str>,
) -> Result<(), String> {
    let Incoming::Attachment {
        room_id,
        event_id,
        file_id,
        ..
    } = incoming
    else {
        return Err("attachment manifest requires an attachment inbox item".to_string());
    };
    if !matches!(direction, "incoming" | "outgoing") {
        return Err("invalid attachment direction".to_string());
    }
    let created_at = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64;
    db.execute(
        "INSERT INTO client_attachments
         (file_id, room_id, event_id, manifest, direction, client_message_id, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT(file_id) DO UPDATE SET
           direction = excluded.direction,
           client_message_id = excluded.client_message_id
         WHERE client_attachments.room_id = excluded.room_id
           AND client_attachments.event_id = excluded.event_id
           AND client_attachments.manifest = excluded.manifest",
        rusqlite::params![
            file_id,
            room_id,
            event_id,
            manifest,
            direction,
            client_message_id,
            created_at
        ],
    )
    .map_err(text)?;
    let stored: (String, String, Vec<u8>, String, Option<String>) = db
        .query_row(
            "SELECT room_id, event_id, manifest, direction, client_message_id
             FROM client_attachments WHERE file_id = ?1",
            [file_id],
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
        .map_err(text)?;
    if stored.0 != *room_id
        || stored.1 != *event_id
        || stored.2.as_slice() != manifest
        || stored.3 != direction
        || stored.4.as_deref() != client_message_id
    {
        return Err("attachment fileId is already bound to a different local event".to_string());
    }
    Ok(())
}

fn incoming_from_row(
    event_id: String,
    room_id: String,
    kind: String,
    body: Option<String>,
    client_message_id: Option<String>,
    file_id: Option<String>,
    manifest: Option<Vec<u8>>,
) -> Result<Incoming, String> {
    let mine = client_message_id.is_some();
    if let Some(file_id) = file_id {
        if !matches!(kind.as_str(), "text" | "unreadable") {
            return Err(format!(
                "attachment index references an invalid inbox kind: {kind}"
            ));
        }
        // The encrypted manifest index is authoritative for attachment metadata.
        // client_inbox.body is a denormalized display cache and can predate a
        // recovered/idempotent handoff; never use it to bind file identity.
        let manifest = manifest.ok_or("в индексе вложения отсутствует manifest")?;
        let parsed = attachment_crypto::parse_manifest(&manifest, &file_id, &room_id)?;
        return Ok(Incoming::Attachment {
            room_id,
            event_id,
            file_id,
            name: parsed.name.clone(),
            mime_type: parsed.mime_type.clone(),
            size: parsed.size,
            mine,
        });
    }
    match kind.as_str() {
        "text" => Ok(Incoming::Text {
            room_id,
            event_id,
            text: body.ok_or("в сохранённом сообщении отсутствует текст")?,
            mine,
        }),
        "unreadable" => Ok(Incoming::Unreadable {
            room_id,
            event_id,
            mine,
        }),
        _ => Err(format!("неизвестный тип локального сообщения: {kind}")),
    }
}

fn insert_processed_event(db: &Connection, event_id: &str) -> Result<(), String> {
    crash_at_test_failpoint("before_processed_marker_insert");
    db.execute(
        "INSERT OR IGNORE INTO client_processed (event_id) VALUES (?1)",
        [event_id],
    )
    .map_err(text)?;
    crash_at_test_failpoint("after_processed_marker_insert");
    Ok(())
}

fn insert_undecryptable_record(
    db: &Connection,
    event_id: &str,
    room_id: &str,
    reason: &str,
) -> Result<(), String> {
    crash_at_test_failpoint("before_undecryptable_marker_insert");
    db.execute(
        "INSERT OR IGNORE INTO client_undecryptable (event_id, room_id, reason)
         VALUES (?1, ?2, ?3)",
        rusqlite::params![event_id, room_id, reason],
    )
    .map_err(text)?;
    crash_at_test_failpoint("after_undecryptable_marker_insert");
    Ok(())
}

fn request(
    agent: &ureq::Agent,
    base: &str,
    token: &str,
    method: &str,
    path: &str,
    body: Option<Value>,
) -> Result<Value, String> {
    let url = format!("{base}{path}");
    let mut req = agent.request(method, &url);
    if !token.is_empty() {
        req = req.set("authorization", &format!("Bearer {token}"));
    }
    let res = match body {
        Some(b) => req.send_json(b),
        None => req.call(),
    };
    match res {
        Ok(r) => r.into_json::<Value>().map_err(text),
        Err(ureq::Error::Status(code, r)) => Err(format!(
            "{method} {path} -> {code} {}",
            r.into_string().unwrap_or_default()
        )),
        Err(e) => Err(format!("сеть: {e}")),
    }
}

fn register(agent: &ureq::Agent, base: &str, user_id: &str, password: &str) -> Result<(), String> {
    match request(
        agent,
        base,
        "",
        "POST",
        "/register",
        Some(json!({ "userId": user_id, "password": password })),
    ) {
        Ok(_) => Ok(()),
        Err(e) if e.contains("-> 409") => Ok(()),
        Err(e) => Err(e),
    }
}

fn organization_key_alias(storage_id: &str) -> Result<String, String> {
    if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("invalid opaque organization storage ID".to_string());
    }
    Ok(format!("org-db-v1-{storage_id}"))
}

/// Ключ базы устройства. Платформа хранит его в Keychain (iOS) или Keystore (Android).
pub trait KeyStore: Send + Sync {
    /// Checks for an existing key without creating or replacing key material.
    fn has_database_key(&self, scope: &str) -> Result<bool, String>;
    /// Loads an existing key only. A missing key must never be recreated during resume.
    fn existing_database_key(&self, scope: &str) -> Result<Option<[u8; 32]>, String>;
    /// Loads an existing key or creates one for a new encrypted database.
    fn database_key(&self, scope: &str) -> Result<[u8; 32], String>;
    /// Removes the platform-protected key after the encrypted database is deleted.
    fn delete_database_key(&self, scope: &str) -> Result<(), String>;

    /// Loads the account/device-scoped serialized OpenMLS signing identity.
    fn load_device_signing_identity(&self, _identity: &str) -> Result<Option<Vec<u8>>, String> {
        Ok(None)
    }

    /// Persists a serialized signing identity once; replacement is forbidden.
    fn save_device_signing_identity(
        &self,
        _identity: &str,
        _serialized: &[u8],
    ) -> Result<(), String> {
        Err("protected shared device identity storage is unavailable".to_string())
    }

    /// Loads the account/device-scoped opaque session token pair from protected storage.
    fn load_account_session_tokens(&self, _identity: &str) -> Result<Option<Vec<u8>>, String> {
        Ok(None)
    }

    /// Atomically replaces the protected account/device session token pair.
    fn save_account_session_tokens(
        &self,
        _identity: &str,
        _serialized: &[u8],
    ) -> Result<(), String> {
        Err("protected account session storage is unavailable".to_string())
    }

    /// Removes the protected account/device session token pair on logout.
    fn delete_account_session_tokens(&self, _identity: &str) -> Result<(), String> {
        Err("protected account session storage is unavailable".to_string())
    }

    /// Organization databases use a random opaque catalog storage ID, never an org/user/device ID.
    /// Existing files may only load an existing key; a missing key is a hard failure.
    fn organization_database_key(
        &self,
        storage_id: &str,
        database_exists: bool,
    ) -> Result<[u8; 32], String> {
        let alias = organization_key_alias(storage_id)?;
        if database_exists {
            return self.existing_database_key(&alias)?.ok_or_else(|| {
                "organization SQLCipher database exists but its protected key is missing; refusing to regenerate it".to_string()
            });
        }
        self.database_key(&alias)
    }

    /// A protected organization key may be removed only after the DB and all SQLite sidecars.
    fn delete_organization_database_key(
        &self,
        storage_id: &str,
        database_path: &str,
    ) -> Result<(), String> {
        let path = std::path::Path::new(database_path);
        let base = path.to_string_lossy();
        if ["", "-wal", "-shm", "-journal"]
            .iter()
            .any(|suffix| std::path::Path::new(&format!("{base}{suffix}")).exists())
        {
            return Err("organization SQLCipher database or sidecars still exist; refusing to delete its protected key".to_string());
        }
        let alias = organization_key_alias(storage_id)?;
        self.delete_database_key(&alias)
    }
}

/// Хранилище ключей в памяти: только для тестов.
#[derive(Default)]
pub struct MemoryKeyStore {
    keys: std::sync::Mutex<HashMap<String, [u8; 32]>>,
    device_identities: std::sync::Mutex<HashMap<String, Vec<u8>>>,
    account_sessions: std::sync::Mutex<HashMap<String, Vec<u8>>>,
}

impl Drop for MemoryKeyStore {
    fn drop(&mut self) {
        let keys = match self.keys.get_mut() {
            Ok(keys) => keys,
            Err(poisoned) => poisoned.into_inner(),
        };
        for key in keys.values_mut() {
            key.zeroize();
        }
        let identities = match self.device_identities.get_mut() {
            Ok(identities) => identities,
            Err(poisoned) => poisoned.into_inner(),
        };
        for identity in identities.values_mut() {
            identity.zeroize();
        }
        let sessions = match self.account_sessions.get_mut() {
            Ok(sessions) => sessions,
            Err(poisoned) => poisoned.into_inner(),
        };
        for session in sessions.values_mut() {
            session.zeroize();
        }
    }
}

impl KeyStore for MemoryKeyStore {
    fn has_database_key(&self, scope: &str) -> Result<bool, String> {
        Ok(self.keys.lock().map_err(text)?.contains_key(scope))
    }
    fn existing_database_key(&self, scope: &str) -> Result<Option<[u8; 32]>, String> {
        Ok(self.keys.lock().map_err(text)?.get(scope).copied())
    }
    fn database_key(&self, scope: &str) -> Result<[u8; 32], String> {
        let mut keys = self.keys.lock().map_err(text)?;
        if let Some(key) = keys.get(scope) {
            return Ok(*key);
        }
        let key = RustCrypto::default().random_array::<32>().map_err(text)?;
        keys.insert(scope.to_string(), key);
        Ok(key)
    }

    fn delete_database_key(&self, scope: &str) -> Result<(), String> {
        if let Some(mut key) = self.keys.lock().map_err(text)?.remove(scope) {
            key.zeroize();
        }
        Ok(())
    }
    fn load_device_signing_identity(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        Ok(self
            .device_identities
            .lock()
            .map_err(text)?
            .get(identity)
            .cloned())
    }
    fn save_device_signing_identity(
        &self,
        identity: &str,
        serialized: &[u8],
    ) -> Result<(), String> {
        if serialized.is_empty() || serialized.len() > 4096 {
            return Err("serialized MLS device identity has an invalid size".to_string());
        }
        let mut identities = self.device_identities.lock().map_err(text)?;
        match identities.get(identity) {
            Some(existing) if existing.as_slice() == serialized => Ok(()),
            Some(_) => Err(
                "protected MLS device identity already exists with different key material"
                    .to_string(),
            ),
            None => {
                identities.insert(identity.to_string(), serialized.to_vec());
                Ok(())
            }
        }
    }

    fn load_account_session_tokens(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        Ok(self
            .account_sessions
            .lock()
            .map_err(text)?
            .get(identity)
            .cloned())
    }

    fn save_account_session_tokens(&self, identity: &str, serialized: &[u8]) -> Result<(), String> {
        if serialized.is_empty() || serialized.len() > 16 * 1024 {
            return Err("serialized account session has an invalid size".to_string());
        }
        let mut sessions = self.account_sessions.lock().map_err(text)?;
        if let Some(mut previous) = sessions.insert(identity.to_string(), serialized.to_vec()) {
            previous.zeroize();
        }
        Ok(())
    }

    fn delete_account_session_tokens(&self, identity: &str) -> Result<(), String> {
        if let Some(mut session) = self.account_sessions.lock().map_err(text)?.remove(identity) {
            session.zeroize();
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ApiFailureKind {
    Transport,
    RetryableHttp,
    AuthSession,
    AccessDenied,
    ResourceDeleted,
    Contract,
    Other,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ApiFailure {
    kind: ApiFailureKind,
    status: Option<u16>,
    code: Option<String>,
}

/// Converts the legacy transport string into a typed API failure at the client boundary.
/// Callers can branch on status/code without confusing authorization with MLS corruption.
fn classify_api_failure(error: &str) -> ApiFailure {
    if error.starts_with("сеть:") {
        return ApiFailure {
            kind: ApiFailureKind::Transport,
            status: None,
            code: None,
        };
    }
    if error.starts_with("ошибка контракта ответа:") {
        return ApiFailure {
            kind: ApiFailureKind::Contract,
            status: None,
            code: None,
        };
    }

    let Some(separator) = error.find(" -> ") else {
        return ApiFailure {
            kind: ApiFailureKind::Other,
            status: None,
            code: None,
        };
    };
    let response = &error[separator + 4..];
    let status_text: String = response
        .chars()
        .take_while(|character| character.is_ascii_digit())
        .collect();
    let status = status_text.parse::<u16>().ok();
    let body_code = response.find('{').and_then(|start| {
        serde_json::from_str::<Value>(&response[start..])
            .ok()
            .and_then(|body| {
                body.get("code")
                    .or_else(|| body.get("error"))
                    .and_then(Value::as_str)
                    .map(str::to_string)
            })
    });
    let kind = match status {
        Some(401) => ApiFailureKind::AuthSession,
        Some(403) => ApiFailureKind::AccessDenied,
        Some(404) => ApiFailureKind::ResourceDeleted,
        Some(429) | Some(500..=599) => ApiFailureKind::RetryableHttp,
        _ => ApiFailureKind::Other,
    };
    ApiFailure {
        kind,
        status,
        code: body_code,
    }
}

/// Ошибка временная (нет сети, 429, 5xx): её имеет смысл повторить позже.
pub fn is_retryable(err: &str) -> bool {
    matches!(
        classify_api_failure(err).kind,
        ApiFailureKind::Transport | ApiFailureKind::RetryableHttp
    )
}

fn is_access_failure(err: &str) -> bool {
    matches!(
        classify_api_failure(err).kind,
        ApiFailureKind::AuthSession
            | ApiFailureKind::AccessDenied
            | ApiFailureKind::ResourceDeleted
    )
}

const MAX_BACKOFF: Duration = Duration::from_secs(300);

/// Повторяет операцию при временных ошибках: паузы удваиваются, но не больше пяти минут.
pub fn with_retry<T>(
    attempts: u32,
    base: Duration,
    mut op: impl FnMut() -> Result<T, String>,
) -> Result<T, String> {
    let mut delay = base;
    let mut attempt = 1;
    loop {
        match op() {
            Ok(value) => return Ok(value),
            Err(e) if attempt < attempts && is_retryable(&e) => {
                std::thread::sleep(delay);
                delay = (delay * 2).min(MAX_BACKOFF);
                attempt += 1;
            }
            Err(e) => return Err(e),
        }
    }
}

/// Вход первого устройства аккаунта (или устройства, которое уже подтверждено).
pub fn connect(
    base: &str,
    user_id: &str,
    password: &str,
    device_id: &str,
    db_path: &str,
    keys: &dyn KeyStore,
) -> Result<Client, String> {
    let agent = ureq::AgentBuilder::new().build();
    register(&agent, base, user_id, password)?;
    let login = request(
        &agent,
        base,
        "",
        "POST",
        "/login",
        Some(json!({ "userId": user_id, "password": password, "deviceId": device_id })),
    )?;
    let tokens = SessionTokens(
        login["token"]
            .as_str()
            .ok_or("сервер не вернул токен: нужно подтверждение с другого устройства")?
            .to_string(),
        login["refreshToken"]
            .as_str()
            .ok_or("сервер не вернул токен обновления")?
            .to_string(),
    );
    let scope = format!("{user_id}/{device_id}");
    let allow_identity_creation = !database_artifacts_exist(db_path);
    let db_key = session_database_key(&scope, db_path, keys)?;
    build_client(
        agent,
        base,
        tokens,
        user_id,
        device_id,
        db_path,
        &db_key,
        keys,
        allow_identity_creation,
        true,
    )
}

/// Вход нового устройства аккаунта: подтверждается существующим устройством `approver`.
pub fn connect_with_approval(
    base: &str,
    user_id: &str,
    password: &str,
    device_id: &str,
    db_path: &str,
    keys: &dyn KeyStore,
    approver: &Client,
) -> Result<Client, String> {
    let agent = ureq::AgentBuilder::new().build();
    register(&agent, base, user_id, password)?;
    let login = request(
        &agent,
        base,
        "",
        "POST",
        "/login",
        Some(
            json!({ "userId": user_id, "password": password, "deviceId": device_id, "label": device_id, "platform": "mobile" }),
        ),
    )?;
    let tokens = match login["token"].as_str() {
        Some(t) => (
            t.to_string(),
            login["refreshToken"]
                .as_str()
                .ok_or("сервер не вернул токен обновления")?
                .to_string(),
        ),
        None => {
            let approval_id = login["approvalId"]
                .as_str()
                .ok_or("сервер не вернул запрос подтверждения")?
                .to_string();
            let code = login["code"]
                .as_str()
                .ok_or("нет кода подтверждения")?
                .to_string();
            let poll = login["pollSecret"]
                .as_str()
                .ok_or("нет секрета опроса")?
                .to_string();
            approver.call(
                "POST",
                &format!("/approvals/{}/approve", urlencoding::encode(&approval_id)),
                Some(json!({ "code": code })),
            )?;
            let mut pair = None;
            for _ in 0..5 {
                let claim = request(
                    &agent,
                    base,
                    "",
                    "POST",
                    &format!("/approvals/{}/claim", urlencoding::encode(&approval_id)),
                    Some(json!({ "pollSecret": poll })),
                )?;
                match claim["status"].as_str() {
                    Some("approved") => {
                        pair = Some((
                            claim["token"].as_str().map(String::from),
                            claim["refreshToken"].as_str().map(String::from),
                        ));
                        break;
                    }
                    Some("pending") => continue,
                    other => return Err(format!("вход отклонён: {other:?}")),
                }
            }
            let (t, r) = pair.ok_or("подтверждение входа не пришло")?;
            (
                t.ok_or("сервер не вернул токен")?,
                r.ok_or("сервер не вернул токен обновления")?,
            )
        }
    };
    let tokens = SessionTokens(tokens.0, tokens.1);
    let scope = format!("{user_id}/{device_id}");
    let allow_identity_creation = !database_artifacts_exist(db_path);
    let db_key = session_database_key(&scope, db_path, keys)?;
    build_client(
        agent,
        base,
        tokens,
        user_id,
        device_id,
        db_path,
        &db_key,
        keys,
        allow_identity_creation,
        true,
    )
}

fn session_database_key(
    scope: &str,
    db_path: &str,
    keys: &dyn KeyStore,
) -> Result<Zeroizing<[u8; 32]>, String> {
    let has_key = keys.has_database_key(scope)?;
    let existing_key = keys.existing_database_key(scope)?;
    match (has_key, existing_key) {
        (true, Some(key)) => Ok(Zeroizing::new(key)),
        (true, None) => Err(
            "защищённое хранилище сообщило о ключе, но не вернуло его".to_string(),
        ),
        (false, Some(mut key)) => {
            key.zeroize();
            Err("защищённое хранилище вернуло ключ без признака его наличия".to_string())
        }
        (false, None) if Path::new(db_path).is_file() => Err(
            "файл SQLCipher существует, но защищённый ключ отсутствует; автоматическая генерация нового ключа запрещена"
                .to_string(),
        ),
        (false, None) => Ok(Zeroizing::new(keys.database_key(scope)?)),
    }
}

fn database_artifacts_exist(database_path: &str) -> bool {
    ["", "-wal", "-shm", "-journal"]
        .iter()
        .any(|suffix| Path::new(&format!("{database_path}{suffix}")).exists())
}

fn validate_session_base(base: &str) -> Result<(), String> {
    let base = base.trim();
    let local_http = cfg!(debug_assertions)
        && (base.starts_with("http://127.0.0.1:")
            || base.starts_with("http://localhost:")
            || base.starts_with("http://[::1]:"));
    if !(base.starts_with("https://") || local_http)
        || base.contains('@')
        || base.contains('#')
        || base.contains('?')
    {
        return Err(
            "адрес MLS API должен быть HTTPS (HTTP разрешён только для loopback в debug) и не содержать credentials/query/fragment"
                .to_string(),
        );
    }
    Ok(())
}

fn store_session_tokens(meta: &Connection, tokens: &SessionTokens) -> Result<(), String> {
    if tokens.0.is_empty() || tokens.1.is_empty() {
        return Err("пара токенов сессии не может быть пустой".to_string());
    }
    let serialized =
        Zeroizing::new(serde_json::to_vec(&(tokens.0.as_str(), tokens.1.as_str())).map_err(text)?);
    meta.execute(
        "INSERT INTO client_meta (key, value) VALUES ('session_tokens', ?1) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        [serialized.as_slice()],
    )
    .map_err(text)?;
    Ok(())
}

fn load_session_tokens(meta: &Connection) -> Result<SessionTokens, String> {
    let serialized: Zeroizing<Vec<u8>> = Zeroizing::new(
        meta.query_row(
            "SELECT value FROM client_meta WHERE key = 'session_tokens'",
            [],
            |row| row.get(0),
        )
        .map_err(|_| "в базе нет сохранённой MLS-сессии; выполните вход заново".to_string())?,
    );
    let (access, refresh): (String, String) = serde_json::from_slice(serialized.as_slice())
        .map_err(|_| "сохранённая сессия повреждена; выполните вход заново".to_string())?;
    if access.is_empty() || refresh.is_empty() {
        return Err("сохранённая сессия неполная; выполните вход заново".to_string());
    }
    Ok(SessionTokens(access, refresh))
}

fn zeroize_json_value(value: &mut Value) {
    match value {
        Value::String(value) => value.zeroize(),
        Value::Array(values) => values.iter_mut().for_each(zeroize_json_value),
        Value::Object(values) => values.values_mut().for_each(zeroize_json_value),
        _ => {}
    }
}

/// Adopts an already authenticated mobile session without resetting MLS state.
pub fn connect_with_session(
    base: &str,
    user_id: &str,
    device_id: &str,
    access_token: &str,
    refresh_token: &str,
    db_path: &str,
    keys: &dyn KeyStore,
) -> Result<Client, String> {
    validate_session_base(base)?;
    if user_id.trim().is_empty()
        || device_id.trim().is_empty()
        || access_token.is_empty()
        || refresh_token.is_empty()
    {
        return Err("user_id, device_id, access_token и refresh_token обязательны".to_string());
    }
    let scope = format!("{user_id}/{device_id}");
    let allow_identity_creation = !database_artifacts_exist(db_path);
    let tokens = SessionTokens(access_token.to_string(), refresh_token.to_string());
    let db_key = session_database_key(&scope, db_path, keys)?;
    let agent = ureq::AgentBuilder::new().redirects(0).build();
    build_client(
        agent,
        base.trim(),
        tokens,
        user_id,
        device_id,
        db_path,
        &db_key,
        keys,
        allow_identity_creation,
        true,
    )
}

/// Reopens an existing SQLCipher session. It never creates a replacement database key.
pub fn resume_with_session(
    base: &str,
    user_id: &str,
    device_id: &str,
    db_path: &str,
    keys: &dyn KeyStore,
) -> Result<Client, String> {
    validate_session_base(base)?;
    if user_id.trim().is_empty() || device_id.trim().is_empty() {
        return Err("user_id и device_id обязательны".to_string());
    }
    if !Path::new(db_path).is_file() {
        return Err("сохранённая MLS-сессия не найдена на этом устройстве".to_string());
    }
    let scope = format!("{user_id}/{device_id}");
    let db_key = Zeroizing::new(keys.existing_database_key(&scope)?.ok_or_else(|| {
        "ключ SQLCipher сохранённой MLS-сессии отсутствует; создание нового ключа запрещено"
            .to_string()
    })?);
    let meta = open_db(db_path, &db_key)?;
    let has_meta: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'client_meta')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_meta {
        return Err("в базе нет сохранённой MLS-сессии".to_string());
    }
    let tokens = load_session_tokens(&meta)?;
    drop(meta);
    let agent = ureq::AgentBuilder::new().redirects(0).build();
    build_client(
        agent,
        base.trim(),
        tokens,
        user_id,
        device_id,
        db_path,
        &db_key,
        keys,
        false,
        true,
    )
}

/// Attaches a device-scoped session coordinator shared by every personal/organization
/// MLS client opened for this account and device in the current process.
fn shared_account_session_tokens(
    identity: &str,
    initial: SessionTokens,
    store: &dyn KeyStore,
) -> Result<Arc<Mutex<SessionTokens>>, String> {
    if identity.trim().is_empty() || identity.len() > 512 || identity.chars().any(char::is_control)
    {
        return Err("invalid account/device session identity".to_string());
    }
    let registry = ACCOUNT_SESSION_REGISTRY.get_or_init(|| Mutex::new(HashMap::new()));
    let mut sessions = registry.lock().map_err(text)?;
    sessions.retain(|_, session| session.strong_count() > 0);
    if let Some(shared) = sessions.get(identity).and_then(Weak::upgrade) {
        return Ok(shared);
    }
    let tokens = match store.load_account_session_tokens(identity)? {
        Some(serialized) => {
            let serialized = Zeroizing::new(serialized);
            deserialize_session_tokens(serialized.as_slice())?
        }
        None => {
            let serialized = serialize_session_tokens(&initial)?;
            store.save_account_session_tokens(identity, serialized.as_slice())?;
            initial
        }
    };
    let shared = Arc::new(Mutex::new(tokens));
    sessions.insert(identity.to_string(), Arc::downgrade(&shared));
    Ok(shared)
}

fn attach_account_session_coordinator(
    mut client: Client,
    store: Arc<dyn KeyStore>,
) -> Result<Client, String> {
    let identity = format!("{}/{}", client.user_id, client.device_id);
    let initial = {
        let tokens = client.tokens.lock().map_err(text)?;
        SessionTokens(tokens.0.clone(), tokens.1.clone())
    };
    client.tokens = shared_account_session_tokens(&identity, initial, store.as_ref())?;
    client.session_store = Some(store);
    client.session_identity = Some(identity);
    Ok(client)
}

/// Opens an MLS client backed by the shared account/device session coordinator.
pub fn connect_with_session_coordinated(
    base: &str,
    user_id: &str,
    device_id: &str,
    access_token: &str,
    refresh_token: &str,
    db_path: &str,
    keys: Arc<dyn KeyStore>,
) -> Result<Client, String> {
    let client = connect_with_session(
        base,
        user_id,
        device_id,
        access_token,
        refresh_token,
        db_path,
        keys.as_ref(),
    )?;
    attach_account_session_coordinator(client, keys)
}

/// Resumes an MLS client using the shared protected account/device token pair.
/// If this is an upgrade from the legacy build, the encrypted DB token pair is adopted once.
pub fn resume_with_session_coordinated(
    base: &str,
    user_id: &str,
    device_id: &str,
    db_path: &str,
    keys: Arc<dyn KeyStore>,
) -> Result<Client, String> {
    validate_session_base(base)?;
    if user_id.trim().is_empty() || device_id.trim().is_empty() {
        return Err("user_id и device_id обязательны".to_string());
    }
    if !Path::new(db_path).is_file() {
        return Err("сохранённая MLS-сессия не найдена на этом устройстве".to_string());
    }
    let identity = format!("{user_id}/{device_id}");
    let db_key = Zeroizing::new(keys.existing_database_key(&identity)?.ok_or_else(|| {
        "ключ SQLCipher сохранённой MLS-сессии отсутствует; создание нового ключа запрещено"
            .to_string()
    })?);
    let meta = open_db(db_path, &db_key)?;
    let has_meta: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'client_meta')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_meta {
        return Err("в базе нет сохранённой MLS-сессии".to_string());
    }
    let tokens = match keys.load_account_session_tokens(&identity)? {
        Some(serialized) => {
            let serialized = Zeroizing::new(serialized);
            deserialize_session_tokens(serialized.as_slice())?
        }
        None => {
            let legacy = load_session_tokens(&meta)?;
            let serialized = serialize_session_tokens(&legacy)?;
            keys.save_account_session_tokens(&identity, serialized.as_slice())?;
            legacy
        }
    };
    drop(meta);
    let agent = ureq::AgentBuilder::new().redirects(0).build();
    let client = build_client(
        agent,
        base.trim(),
        tokens,
        user_id,
        device_id,
        db_path,
        &db_key,
        keys.as_ref(),
        false,
        true,
    )?;
    attach_account_session_coordinator(client, keys)
}

/// Opens a separate organization SQLCipher/OpenMLS client while reusing the
/// account/device signing identity and protected session coordinator.
pub fn open_organization_client(
    base: &str,
    user_id: &str,
    device_id: &str,
    grant: BoundOrganizationStorageGrant,
    db_path: &str,
    keys: Arc<dyn KeyStore>,
) -> Result<Client, String> {
    validate_session_base(base)?;
    if user_id.trim().is_empty() || device_id.trim().is_empty() {
        return Err("user_id и device_id обязательны".to_string());
    }
    if grant.org_id.trim().is_empty() {
        return Err("organization storage grant has no organization identity".to_string());
    }
    let storage_id = grant.storage_id;
    let expected_filename = format!("org-{storage_id}.sqlcipher");
    let database_path = Path::new(db_path);
    if !database_path.is_absolute()
        || database_path.file_name().and_then(|name| name.to_str())
            != Some(expected_filename.as_str())
    {
        return Err(
            "organization database path must use its opaque storage ID filename".to_string(),
        );
    }

    let identity = format!("{user_id}/{device_id}");
    let database_exists = database_artifacts_exist(db_path);
    let db_key = Zeroizing::new(keys.organization_database_key(&storage_id, database_exists)?);
    let serialized_tokens = Zeroizing::new(keys.load_account_session_tokens(&identity)?.ok_or(
        "protected account/device session is missing; organization database cannot be opened",
    )?);
    let tokens = deserialize_session_tokens(serialized_tokens.as_slice())?;
    let agent = ureq::AgentBuilder::new().redirects(0).build();
    let mut client = build_client(
        agent,
        base.trim(),
        tokens,
        user_id,
        device_id,
        db_path,
        &db_key,
        keys.as_ref(),
        false,
        false,
    )?;
    client.welcome_scope = RoomStorageScope::Organization {
        org_id: grant.org_id.clone(),
    };
    attach_account_session_coordinator(client, keys)
}

fn build_client(
    agent: ureq::Agent,
    base: &str,
    tokens: SessionTokens,
    user_id: &str,
    device_id: &str,
    db_path: &str,
    db_key: &[u8; 32],
    keys: &dyn KeyStore,
    allow_identity_creation: bool,
    persist_session_tokens_in_database: bool,
) -> Result<Client, String> {
    // OpenMLS migrations require an owned mutable connection. Run them before
    // sharing the long-lived connection used by OpenMLS and the client journal.
    let mut migration_storage =
        SqliteStorageProvider::<JsonCodec, Connection>::new(open_db(db_path, db_key)?);
    migration_storage.run_migrations().map_err(text)?;
    drop(migration_storage);

    // One shared connection makes MLS state transitions and their journal rows
    // part of the same SQLite transaction.
    let connection = Arc::new(open_db(db_path, db_key)?);
    let crypto = Arc::new(RustCrypto::default());
    let provider = DeviceProvider::new(Arc::clone(&crypto), Arc::clone(&connection));
    let meta = connection;
    meta.execute_batch(
        "CREATE TABLE IF NOT EXISTS client_meta (key TEXT PRIMARY KEY, value BLOB NOT NULL);
         CREATE TABLE IF NOT EXISTS client_rooms (room_id TEXT PRIMARY KEY, join_epoch INTEGER NOT NULL);
         CREATE TABLE IF NOT EXISTS client_processed (event_id TEXT PRIMARY KEY);
         CREATE TABLE IF NOT EXISTS client_processed_room_owners (event_id TEXT PRIMARY KEY, room_id TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS client_inbox (
           seq INTEGER PRIMARY KEY AUTOINCREMENT,
           event_id TEXT NOT NULL UNIQUE,
           room_id TEXT NOT NULL,
           kind TEXT NOT NULL CHECK (kind IN ('text', 'unreadable')),
           body TEXT,
           payload BLOB,
           acknowledged INTEGER NOT NULL DEFAULT 0 CHECK (acknowledged IN (0, 1)),
           created_at INTEGER NOT NULL,
           acknowledged_at INTEGER,
           direction TEXT NOT NULL DEFAULT 'incoming' CHECK (direction IN ('incoming', 'outgoing')),
           client_message_id TEXT,
           CHECK ((kind = 'text' AND body IS NOT NULL) OR (kind = 'unreadable' AND body IS NULL))
         );
         CREATE INDEX IF NOT EXISTS idx_client_inbox_pending ON client_inbox(acknowledged, seq);
         CREATE TABLE IF NOT EXISTS client_undecryptable (event_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, reason TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS client_desync (room_id TEXT PRIMARY KEY, reason TEXT NOT NULL);
         CREATE TABLE IF NOT EXISTS client_waiting_for_commit (room_id TEXT PRIMARY KEY, expected_epoch INTEGER NOT NULL, event_ids TEXT NOT NULL, updated_at INTEGER NOT NULL);
         CREATE TABLE IF NOT EXISTS client_commit_quarantine (room_id TEXT NOT NULL, epoch INTEGER NOT NULL, commit_hash TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (room_id, epoch, commit_hash));
         CREATE TABLE IF NOT EXISTS client_welcome_receipts (
           welcome_id INTEGER PRIMARY KEY,
           room_id TEXT NOT NULL,
           welcome BLOB NOT NULL,
           outcome TEXT NOT NULL CHECK (outcome IN ('joined', 'quarantined')),
           reason TEXT,
           created_at INTEGER NOT NULL,
           acked_at INTEGER
         );
         CREATE TABLE IF NOT EXISTS client_outbox (
           local_id TEXT PRIMARY KEY,
           room_id TEXT NOT NULL,
           body TEXT NOT NULL,
           payload BLOB,
           seq INTEGER NOT NULL,
           mls_message BLOB,
           mls_epoch INTEGER
         );
                   CREATE TABLE IF NOT EXISTS client_attachments (
            file_id TEXT PRIMARY KEY,
            room_id TEXT NOT NULL,
            event_id TEXT NOT NULL UNIQUE,
            manifest BLOB NOT NULL,
            direction TEXT NOT NULL CHECK (direction IN ('incoming', 'outgoing')),
            client_message_id TEXT,
            created_at INTEGER NOT NULL
          );
          CREATE UNIQUE INDEX IF NOT EXISTS idx_client_attachments_message_id
            ON client_attachments(client_message_id) WHERE client_message_id IS NOT NULL;
          CREATE TABLE IF NOT EXISTS client_attachment_outbox (
            client_message_id TEXT PRIMARY KEY,
            room_id TEXT NOT NULL,
            file_id TEXT NOT NULL,
            manifest BLOB NOT NULL,
            ciphertext_sha256 TEXT NOT NULL,
            ciphertext_size INTEGER NOT NULL,
            ciphertext BLOB NOT NULL,
            created_at INTEGER NOT NULL,
            uploaded INTEGER NOT NULL DEFAULT 0,
            mls_message BLOB,
            mls_epoch INTEGER
          );
          CREATE TABLE IF NOT EXISTS client_remote_config (id INTEGER PRIMARY KEY CHECK (id = 1), etag TEXT NOT NULL, body TEXT NOT NULL, fetched_at INTEGER NOT NULL);
         CREATE TABLE IF NOT EXISTS client_key_package_claims (room_id TEXT NOT NULL, user_id TEXT NOT NULL, claim_id TEXT NOT NULL, PRIMARY KEY (room_id, user_id));
          CREATE TABLE IF NOT EXISTS client_membership_commits (
            operation_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, base_epoch INTEGER NOT NULL,
            fingerprint TEXT NOT NULL, payload TEXT NOT NULL, claim_ids TEXT NOT NULL, created_at INTEGER NOT NULL
          );
          CREATE UNIQUE INDEX IF NOT EXISTS client_membership_commits_one_per_room ON client_membership_commits (room_id);
          CREATE TABLE IF NOT EXISTS client_invite_intents (
            operation_id TEXT PRIMARY KEY,
            room_id TEXT NOT NULL,
            target_user_id TEXT NOT NULL,
            state TEXT NOT NULL CHECK (state IN ('claim_pending', 'commit_pending')),
            created_at INTEGER NOT NULL,
            is_join_request INTEGER NOT NULL DEFAULT 0 CHECK (is_join_request IN (0, 1)),
            UNIQUE (room_id, target_user_id)
          )",
    )
    .map_err(text)?;

    let has_join_request_intent: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_invite_intents') WHERE name = 'is_join_request')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_join_request_intent {
        meta.execute_batch(
            "ALTER TABLE client_invite_intents ADD COLUMN is_join_request INTEGER NOT NULL DEFAULT 0 CHECK (is_join_request IN (0, 1))",
        )
        .map_err(text)?;
    }

    // Upgrade databases created by earlier Engine B builds without replacing any
    // existing inbox/outbox rows or OpenMLS storage.
    let has_inbox_direction: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_inbox') WHERE name = 'direction')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_inbox_direction {
        meta.execute_batch(
            "ALTER TABLE client_inbox ADD COLUMN direction TEXT NOT NULL DEFAULT 'incoming' CHECK (direction IN ('incoming', 'outgoing'))",
        )
        .map_err(text)?;
    }
    let has_client_message_id: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_inbox') WHERE name = 'client_message_id')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_client_message_id {
        meta.execute_batch("ALTER TABLE client_inbox ADD COLUMN client_message_id TEXT")
            .map_err(text)?;
    }
    let has_inbox_payload: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_inbox') WHERE name = 'payload')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_inbox_payload {
        meta.execute_batch("ALTER TABLE client_inbox ADD COLUMN payload BLOB")
            .map_err(text)?;
    }
    let has_outbox_payload: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_outbox') WHERE name = 'payload')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_outbox_payload {
        meta.execute_batch("ALTER TABLE client_outbox ADD COLUMN payload BLOB")
            .map_err(text)?;
    }
    let has_attachment_ciphertext: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_attachment_outbox') WHERE name = 'ciphertext')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_attachment_ciphertext {
        meta.execute_batch("ALTER TABLE client_attachment_outbox ADD COLUMN ciphertext BLOB")
            .map_err(text)?;
    }
    let has_attachment_created_at: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_attachment_outbox') WHERE name = 'created_at')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_attachment_created_at {
        meta.execute_batch(
            "ALTER TABLE client_attachment_outbox ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0",
        )
        .map_err(text)?;
    }
    let has_outbox_mls_message: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_outbox') WHERE name = 'mls_message')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_outbox_mls_message {
        meta.execute_batch("ALTER TABLE client_outbox ADD COLUMN mls_message BLOB")
            .map_err(text)?;
    }
    let has_outbox_mls_epoch: bool = meta
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM pragma_table_info('client_outbox') WHERE name = 'mls_epoch')",
            [],
            |row| row.get(0),
        )
        .map_err(text)?;
    if !has_outbox_mls_epoch {
        meta.execute_batch("ALTER TABLE client_outbox ADD COLUMN mls_epoch INTEGER")
            .map_err(text)?;
    }
    meta.execute_batch(
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_client_inbox_client_message_id
         ON client_inbox(client_message_id) WHERE client_message_id IS NOT NULL",
    )
    .map_err(text)?;

    let _identity_guard = DEVICE_IDENTITY_ADOPTION_LOCK
        .lock()
        .map_err(|error| format!("shared MLS device identity lock: {error}"))?;
    let stored_public: Option<Vec<u8>> = meta
        .query_row(
            "SELECT value FROM client_meta WHERE key = 'signer_public'",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(text)?;
    let legacy_signer = match stored_public.as_deref() {
        Some(public) => Some(
            SignatureKeyPair::read(
                provider.storage(),
                public,
                CIPHERSUITE.signature_algorithm(),
            )
            .ok_or("legacy device signing key is missing from the existing MLS database")?,
        ),
        None => None,
    };
    let identity_scope = format!("{user_id}/{device_id}");
    let signer = match keys.load_device_signing_identity(&identity_scope)? {
        Some(serialized) => {
            if serialized.is_empty() || serialized.len() > 4096 {
                return Err("protected MLS device identity has an invalid size".to_string());
            }
            let serialized = Zeroizing::new(serialized);
            let signer: SignatureKeyPair = serde_json::from_slice(serialized.as_slice())
                .map_err(|_| "protected MLS device identity is malformed".to_string())?;
            if signer.signature_scheme() != CIPHERSUITE.signature_algorithm() {
                return Err(
                    "protected MLS device identity uses an unexpected signature scheme".to_string(),
                );
            }
            if stored_public
                .as_deref()
                .is_some_and(|public| public != signer.public())
            {
                return Err(
                    "protected MLS device identity conflicts with the legacy public key"
                        .to_string(),
                );
            }
            if let Some(legacy) = legacy_signer.as_ref() {
                let legacy_bytes = Zeroizing::new(serde_json::to_vec(legacy).map_err(text)?);
                if legacy.public() != signer.public()
                    || legacy.signature_scheme() != signer.signature_scheme()
                    || legacy_bytes.as_slice() != serialized.as_slice()
                {
                    return Err(
                        "protected MLS device identity conflicts with the legacy signing key"
                            .to_string(),
                    );
                }
            }
            if SignatureKeyPair::read(
                provider.storage(),
                signer.public(),
                CIPHERSUITE.signature_algorithm(),
            )
            .is_none()
            {
                signer.store(provider.storage()).map_err(text)?;
            }
            if stored_public.is_none() {
                meta.execute(
                    "INSERT INTO client_meta (key, value) VALUES ('signer_public', ?1)",
                    [signer.to_public_vec()],
                )
                .map_err(text)?;
            }
            signer
        }
        None => {
            let adopted = match legacy_signer {
                Some(legacy) => legacy,
                None if allow_identity_creation => {
                    SignatureKeyPair::new(CIPHERSUITE.signature_algorithm()).map_err(text)?
                }
                None => {
                    return Err(
                        "shared MLS device identity is missing and no legacy signer can be adopted; refusing to generate a replacement"
                            .to_string(),
                    )
                }
            };
            let serialized = Zeroizing::new(serde_json::to_vec(&adopted).map_err(text)?);
            keys.save_device_signing_identity(&identity_scope, serialized.as_slice())?;
            let read_back = Zeroizing::new(
                keys.load_device_signing_identity(&identity_scope)?
                    .ok_or("protected MLS device identity was not readable after persistence")?,
            );
            let verified: SignatureKeyPair = serde_json::from_slice(read_back.as_slice())
                .map_err(|_| "protected MLS device identity read-back is malformed".to_string())?;
            if verified.public() != adopted.public()
                || verified.signature_scheme() != adopted.signature_scheme()
                || verified.signature_scheme() != CIPHERSUITE.signature_algorithm()
                || read_back.as_slice() != serialized.as_slice()
            {
                return Err(
                    "protected MLS device identity read-back does not match the adopted key"
                        .to_string(),
                );
            }
            if SignatureKeyPair::read(
                provider.storage(),
                verified.public(),
                CIPHERSUITE.signature_algorithm(),
            )
            .is_none()
            {
                verified.store(provider.storage()).map_err(text)?;
            }
            if stored_public.is_none() {
                meta.execute(
                    "INSERT INTO client_meta (key, value) VALUES ('signer_public', ?1)",
                    [verified.to_public_vec()],
                )
                .map_err(text)?;
            }
            verified
        }
    };
    drop(_identity_guard);
    let credential = CredentialWithKey {
        credential: BasicCredential::new(format!("{user_id}/{device_id}").into_bytes()).into(),
        signature_key: signer.to_public_vec().into(),
    };

    let mut groups = HashMap::new();
    let mut stmt = meta
        .prepare("SELECT room_id, join_epoch FROM client_rooms")
        .map_err(text)?;
    let rows: Vec<(String, i64)> = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(text)?
        .collect::<Result<_, _>>()
        .map_err(text)?;
    drop(stmt);
    for (room_id, join_epoch) in rows {
        let mls = MlsGroup::load(provider.storage(), &GroupId::from_slice(room_id.as_bytes()))
            .map_err(text)?
            .ok_or_else(|| format!("состояние группы {room_id} не найдено"))?;
        groups.insert(
            room_id,
            Group {
                mls,
                join_epoch: join_epoch as u64,
            },
        );
    }
    let mut processed = HashSet::new();
    let mut stmt = meta
        .prepare("SELECT event_id FROM client_processed")
        .map_err(text)?;
    for id in stmt
        .query_map([], |r| r.get::<_, String>(0))
        .map_err(text)?
    {
        processed.insert(id.map_err(text)?);
    }
    drop(stmt);

    if persist_session_tokens_in_database {
        store_session_tokens(&meta, &tokens)?;
    }

    Ok(Client {
        base: base.to_string(),
        tokens: Arc::new(Mutex::new(tokens)),
        session_store: None,
        session_identity: None,
        persist_session_tokens_in_database,
        user_id: user_id.to_string(),
        device_id: device_id.to_string(),
        welcome_scope: RoomStorageScope::Personal,
        agent,
        crypto,
        provider,
        meta,
        signer,
        credential,
        groups,
        processed,
        inbox: Vec::new(),
    })
}

/// Проверяет фактические Add/Remove proposals до merge staged commit.
/// Legacy epochs without metadata (changes = NULL) remain readable but are not metadata-verified.
fn verify_staged_membership_metadata(
    group: &MlsGroup,
    staged: &StagedCommit,
    metadata: &Value,
) -> Result<(), String> {
    let changes = metadata
        .get("changes")
        .filter(|v| !v.is_null())
        .ok_or_else(|| "P0.2: отсутствуют metadata changes".to_string())?;
    let string_set = |value: &Value, key: &str| -> Result<BTreeSet<String>, String> {
        value
            .get(key)
            .and_then(Value::as_array)
            .ok_or_else(|| format!("P0.2: поле {key} отсутствует или не массив"))?
            .iter()
            .map(|v| {
                v.as_str()
                    .map(str::to_string)
                    .ok_or_else(|| format!("P0.2: поле {key} содержит не строку"))
            })
            .collect()
    };
    let expected_adds = string_set(changes, "adds")?;
    let expected_removes = string_set(changes, "removes")?;
    let expected_remove_devices = string_set(changes, "removeDevices")?;

    let recipients = metadata
        .get("welcomeRecipients")
        .and_then(Value::as_array)
        .ok_or_else(|| "P0.2: welcomeRecipients отсутствует или не массив".to_string())?;
    let mut expected_welcome_identities = Vec::with_capacity(recipients.len());
    for recipient in recipients {
        let user = recipient
            .get("userId")
            .and_then(Value::as_str)
            .ok_or_else(|| "P0.2: Welcome recipient без userId".to_string())?;
        let device = recipient
            .get("deviceId")
            .and_then(Value::as_str)
            .ok_or_else(|| "P0.2: Welcome recipient без deviceId".to_string())?;
        expected_welcome_identities.push(format!("{user}/{device}"));
    }
    expected_welcome_identities.sort();

    let mut actual_add_identities: Vec<String> = staged
        .add_proposals()
        .map(|proposal| {
            String::from_utf8_lossy(
                proposal
                    .add_proposal()
                    .key_package()
                    .leaf_node()
                    .credential()
                    .serialized_content(),
            )
            .to_string()
        })
        .collect();
    actual_add_identities.sort();
    if actual_add_identities != expected_welcome_identities {
        return Err(format!(
            "P0.2: Add proposals не совпадают с Welcome recipients (actual={actual_add_identities:?}, expected={expected_welcome_identities:?})"
        ));
    }

    let actual_add_users: BTreeSet<String> = actual_add_identities
        .iter()
        .map(|identity| {
            identity
                .rsplit_once('/')
                .map(|(user, _)| user.to_string())
                .ok_or_else(|| "P0.2: credential Add имеет неверный формат user/device".to_string())
        })
        .collect::<Result<_, _>>()?;
    if actual_add_users != expected_adds {
        return Err(format!(
            "P0.2: Add users не совпадают с server changes (actual={actual_add_users:?}, expected={expected_adds:?})"
        ));
    }

    let before: BTreeSet<String> = group
        .members()
        .map(|member| String::from_utf8_lossy(member.credential.serialized_content()).to_string())
        .collect();
    let mut actual_remove_identities = Vec::new();
    for proposal in staged.remove_proposals() {
        let index = proposal.remove_proposal().removed();
        let member = group.member_at(index).ok_or_else(|| {
            format!("P0.2: Remove proposal ссылается на отсутствующий pre-merge leaf {index:?}")
        })?;
        actual_remove_identities
            .push(String::from_utf8_lossy(member.credential.serialized_content()).to_string());
    }

    let mut actual_after = before.clone();
    for identity in &actual_remove_identities {
        if !actual_after.remove(identity) {
            return Err(format!(
                "P0.2: Remove proposal удаляет отсутствующий identity {identity}"
            ));
        }
    }
    for identity in &actual_add_identities {
        if !actual_after.insert(identity.clone()) {
            return Err(format!(
                "P0.2: Add proposal повторно добавляет identity {identity}"
            ));
        }
    }
    let users = |identities: &BTreeSet<String>| -> Result<BTreeSet<String>, String> {
        identities
            .iter()
            .map(|identity| {
                identity
                    .rsplit_once('/')
                    .map(|(user, _)| user.to_string())
                    .ok_or_else(|| "P0.2: credential имеет неверный формат user/device".to_string())
            })
            .collect()
    };
    let before_users = users(&before)?;
    let actual_after_users = users(&actual_after)?;
    let mut expected_after_users = before_users;
    for user in &expected_removes {
        expected_after_users.remove(user);
    }
    for user in &expected_adds {
        expected_after_users.insert(user.clone());
    }
    if actual_after_users != expected_after_users {
        return Err(format!(
            "P0.2: итоговый MLS membership не совпадает с changes (actual={actual_after_users:?}, expected={expected_after_users:?})"
        ));
    }

    let mut actual_remove_devices: Vec<String> = actual_remove_identities
        .iter()
        .filter_map(|identity| {
            let (user, device) = identity.rsplit_once('/')?;
            if expected_removes.contains(user) {
                None
            } else {
                Some(device.to_string())
            }
        })
        .collect();
    actual_remove_devices.sort();
    let mut expected_remove_devices: Vec<String> = expected_remove_devices.into_iter().collect();
    expected_remove_devices.sort();
    if actual_remove_devices != expected_remove_devices {
        return Err(format!(
            "P0.2: Remove device proposals не совпадают с changes.removeDevices (actual={actual_remove_devices:?}, expected={expected_remove_devices:?})"
        ));
    }
    Ok(())
}

fn membership_commit_fingerprint(
    provider: &DeviceProvider<Arc<Connection>>,
    room_id: &str,
    operation_id: &str,
    base_epoch: u64,
    payload: &Value,
    staged: &StagedCommit,
) -> Result<String, String> {
    let staged_epoch = staged.epoch().as_u64();
    if staged_epoch != base_epoch.saturating_add(1) {
        return Err(format!(
            "membership fingerprint epoch mismatch: base={base_epoch}, staged={staged_epoch}"
        ));
    }
    let staged_value = serde_json::to_value(staged).map_err(text)?;
    let staged_bytes = serde_json::to_vec(&staged_value).map_err(text)?;
    let payload_value = serde_json::to_value(payload).map_err(text)?;
    let payload_bytes = serde_json::to_vec(&payload_value).map_err(text)?;
    let base_bytes = base_epoch.to_be_bytes();
    let staged_epoch_bytes = staged_epoch.to_be_bytes();
    let parts: [&[u8]; 6] = [
        room_id.as_bytes(),
        operation_id.as_bytes(),
        &base_bytes,
        &staged_epoch_bytes,
        &staged_bytes,
        &payload_bytes,
    ];
    let mut input = b"inone-membership-staged-commit-v1\0".to_vec();
    for part in parts {
        input.extend_from_slice(&(part.len() as u64).to_be_bytes());
        input.extend_from_slice(part);
    }
    let digest = provider
        .crypto()
        .hash(HashType::Sha2_256, &input)
        .map_err(text)?;
    Ok(hex_encode(&digest))
}

fn response_error_code(error: &str) -> Option<String> {
    let start = error.find('{')?;
    let body: Value = serde_json::from_str(&error[start..]).ok()?;
    body.get("code")
        .or_else(|| body.get("error"))
        .and_then(Value::as_str)
        .map(str::to_string)
}

/// A policy rejection for a pure account-removal Commit is definitive: the server
/// has not accepted the Commit, so the staged local proposal can be safely discarded.
/// A join request removed by a moderator is a definitive pre-commit rejection.
/// Release its still-reserved KeyPackages before clearing the durable local proposal.
fn is_join_request_not_pending_rejection(payload: &Value, error: &str) -> bool {
    let target = payload["joinRequestUserId"].as_str();
    let adds = payload["changes"]["adds"].as_array();
    target.is_some()
        && adds.is_some_and(|items| items.len() == 1 && items[0].as_str() == target)
        && payload["keyPackageClaimId"].as_str().is_some()
        && response_error_code(error).as_deref() == Some("join_request_not_pending")
}

fn is_account_removal_policy_rejection(payload: &Value, error: &str) -> bool {
    let changes = &payload["changes"];
    let removes_account = changes["removes"]
        .as_array()
        .is_some_and(|items| !items.is_empty());
    let no_adds = changes["adds"].as_array().is_some_and(Vec::is_empty);
    let no_device_removals = changes["removeDevices"]
        .as_array()
        .is_some_and(Vec::is_empty);
    if !(removes_account && no_adds && no_device_removals) {
        return false;
    }
    let code = response_error_code(error).unwrap_or_default();
    matches!(
        code.as_str(),
        "an admin cannot remove another admin" | "owner cannot be removed"
    ) || code.starts_with("missing capability: remove_members")
        || code.starts_with("not a member: ")
}

/// Copies one explicitly room-owned client table between independently keyed databases.
/// Identifiers and column lists are compile-time constants supplied by the migration inventory.
#[rustfmt::skip]
fn copy_room_table(
    source: &Connection,
    destination: &rusqlite::Transaction<'_>,
    table: &str,
    columns: &[&str],
    order_by: Option<&str>,
    room_id: &str,
) -> Result<(), String> {
    let column_list = columns.join(", ");
    let ordering = order_by.map(|column| format!(" ORDER BY {column}")).unwrap_or_default();
    let select = format!("SELECT {column_list} FROM {table} WHERE room_id = ?1{ordering}");
    let mut statement = source.prepare(&select)
        .map_err(|error| format!("prepare source room migration for {table}: {error}"))?;
    let source_rows = statement.query_map([room_id], |row| {
        (0..columns.len()).map(|index| row.get::<_, rusqlite::types::Value>(index))
            .collect::<rusqlite::Result<Vec<_>>>()
    }).map_err(|error| format!("read source room migration for {table}: {error}"))?
      .collect::<rusqlite::Result<Vec<_>>>()
      .map_err(|error| format!("decode source room migration for {table}: {error}"))?;
    drop(statement);

    if !source_rows.is_empty() {
        let placeholders = (1..=columns.len()).map(|index| format!("?{index}")).collect::<Vec<_>>().join(", ");
        let insert = format!("INSERT OR IGNORE INTO {table} ({column_list}) VALUES ({placeholders})");
        let mut insert_statement = destination.prepare(&insert)
            .map_err(|error| format!("prepare destination room migration for {table}: {error}"))?;
        for row in &source_rows {
            insert_statement.execute(rusqlite::params_from_iter(row.iter()))
                .map_err(|error| format!("copy source room row into {table}: {error}"))?;
        }
    }

    let destination_select = format!("SELECT {column_list} FROM {table} WHERE room_id = ?1{ordering}");
    let mut statement = destination.prepare(&destination_select)
        .map_err(|error| format!("prepare destination room verification for {table}: {error}"))?;
    let destination_rows = statement.query_map([room_id], |row| {
        (0..columns.len()).map(|index| row.get::<_, rusqlite::types::Value>(index))
            .collect::<rusqlite::Result<Vec<_>>>()
    }).map_err(|error| format!("read destination room verification for {table}: {error}"))?
      .collect::<rusqlite::Result<Vec<_>>>()
      .map_err(|error| format!("decode destination room verification for {table}: {error}"))?;

    let mut expected = source_rows;
    let mut actual = destination_rows;
    expected.sort_by_key(|row| format!("{row:?}"));
    actual.sort_by_key(|row| format!("{row:?}"));
    if actual != expected {
        return Err(format!("room migration verification failed for {table}"));
    }
    Ok(())
}

fn legacy_migration_schema_supported(table: &str, columns: &HashSet<String>) -> bool {
    if table == "inone_legacy_migration_receipts" {
        let legacy: HashSet<String> = ["group_id", "receipt_version", "source_bundle_sha256"]
            .into_iter()
            .map(str::to_string)
            .collect();
        let versioned: HashSet<String> = [
            "group_id",
            "receipt_version",
            "source_bundle_sha256",
            "destination_fingerprint_version",
            "destination_state_sha256",
            "migration_id",
            "destination_storage_id",
        ]
        .into_iter()
        .map(str::to_string)
        .collect();
        return columns == &legacy || columns == &versioned;
    }
    let expected: &[&str] = match table {
        "client_meta" => &["key", "value"],
        "client_rooms" => &["room_id", "join_epoch"],
        "client_processed" => &["event_id"],
        "client_processed_room_owners" => &["event_id", "room_id"],
        "client_inbox" => &[
            "seq",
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
        "client_undecryptable" => &["event_id", "room_id", "reason"],
        "client_desync" => &["room_id", "reason"],
        "client_waiting_for_commit" => &["room_id", "expected_epoch", "event_ids", "updated_at"],
        "client_commit_quarantine" => &["room_id", "epoch", "commit_hash", "reason", "created_at"],
        "client_welcome_receipts" => &[
            "welcome_id",
            "room_id",
            "welcome",
            "outcome",
            "reason",
            "created_at",
            "acked_at",
        ],
        "client_outbox" => &[
            "local_id",
            "room_id",
            "body",
            "payload",
            "seq",
            "mls_message",
            "mls_epoch",
        ],
        "client_attachments" => &[
            "file_id",
            "room_id",
            "event_id",
            "manifest",
            "direction",
            "client_message_id",
            "created_at",
        ],
        "client_attachment_outbox" => &[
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
        "client_remote_config" => &["id", "etag", "body", "fetched_at"],
        "client_key_package_claims" => &["room_id", "user_id", "claim_id"],
        "client_membership_commits" => &[
            "operation_id",
            "room_id",
            "base_epoch",
            "fingerprint",
            "payload",
            "claim_ids",
            "created_at",
        ],
        "client_invite_intents" => &[
            "operation_id",
            "room_id",
            "target_user_id",
            "state",
            "created_at",
            "is_join_request",
        ],
        "inone_legacy_migration_key_ownership" => &[
            "migration_id",
            "destination_storage_id",
            "group_id",
            "public_key",
        ],
        "inone_legacy_source_key_manifests" => &[
            "migration_id",
            "destination_storage_id",
            "group_id",
            "source_bundle_sha256",
            "imported_key_count",
        ],
        "inone_legacy_source_key_ownership" => &[
            "migration_id",
            "destination_storage_id",
            "group_id",
            "public_key",
        ],
        "inone_legacy_migration_receipts" => &[
            "group_id",
            "receipt_version",
            "source_bundle_sha256",
            "destination_fingerprint_version",
            "destination_state_sha256",
            "migration_id",
            "destination_storage_id",
        ],
        "registered_vc_emulation_epochs" => &["provider_version", "group_id", "registration"],
        "vc_emulation_bindings" => &["provider_version", "group_id", "bindings"],
        "vc_emulation_group_secrets" => {
            &["provider_version", "epoch_id", "secret_type", "vc_secret"]
        }
        "vc_operation_trees" => &["provider_version", "epoch_id", "operation_tree"],
        "vc_retained_key_package_material" => {
            &["provider_version", "key_package_ref", "epoch_id", "record"]
        }
        "openmls_encryption_keys" => &["provider_version", "public_key", "key_pair"],
        "openmls_epoch_keys_pairs" => &[
            "provider_version",
            "group_id",
            "epoch_id",
            "leaf_index",
            "key_pairs",
        ],
        "openmls_group_data" => &["provider_version", "group_id", "data_type", "group_data"],
        "openmls_key_packages" => &["provider_version", "key_package_ref", "key_package"],
        "openmls_own_leaf_nodes" => &["provider_version", "id", "group_id", "leaf_node"],
        "openmls_proposals" => &["provider_version", "group_id", "proposal_ref", "proposal"],
        "openmls_psks" => &["provider_version", "psk_id", "psk_bundle"],
        "openmls_signature_keys" => &["provider_version", "public_key", "signature_key"],
        "openmls_sqlite_storage_migrations" => &["version", "name", "applied_on", "checksum"],
        _ => return false,
    };
    columns.len() == expected.len() && expected.iter().all(|column| columns.contains(*column))
}

fn legacy_migration_schema_types_supported(table: &str, columns: &[(String, String)]) -> bool {
    let expected: &[(&str, &str)] = match table {
        "client_meta" => &[("key", "TEXT"), ("value", "BLOB")],
        "client_rooms" => &[("room_id", "TEXT"), ("join_epoch", "INTEGER")],
        "client_processed" => &[("event_id", "TEXT")],
        "client_processed_room_owners" => &[("event_id", "TEXT"), ("room_id", "TEXT")],
        "client_inbox" => &[
            ("seq", "INTEGER"),
            ("event_id", "TEXT"),
            ("room_id", "TEXT"),
            ("kind", "TEXT"),
            ("body", "TEXT"),
            ("payload", "BLOB"),
            ("acknowledged", "INTEGER"),
            ("created_at", "INTEGER"),
            ("acknowledged_at", "INTEGER"),
            ("direction", "TEXT"),
            ("client_message_id", "TEXT"),
        ],
        "client_undecryptable" => &[
            ("event_id", "TEXT"),
            ("room_id", "TEXT"),
            ("reason", "TEXT"),
        ],
        "client_desync" => &[("room_id", "TEXT"), ("reason", "TEXT")],
        "client_waiting_for_commit" => &[
            ("room_id", "TEXT"),
            ("expected_epoch", "INTEGER"),
            ("event_ids", "TEXT"),
            ("updated_at", "INTEGER"),
        ],
        "client_commit_quarantine" => &[
            ("room_id", "TEXT"),
            ("epoch", "INTEGER"),
            ("commit_hash", "TEXT"),
            ("reason", "TEXT"),
            ("created_at", "INTEGER"),
        ],
        "client_welcome_receipts" => &[
            ("welcome_id", "INTEGER"),
            ("room_id", "TEXT"),
            ("welcome", "BLOB"),
            ("outcome", "TEXT"),
            ("reason", "TEXT"),
            ("created_at", "INTEGER"),
            ("acked_at", "INTEGER"),
        ],
        "client_outbox" => &[
            ("local_id", "TEXT"),
            ("room_id", "TEXT"),
            ("body", "TEXT"),
            ("payload", "BLOB"),
            ("seq", "INTEGER"),
            ("mls_message", "BLOB"),
            ("mls_epoch", "INTEGER"),
        ],
        "client_attachments" => &[
            ("file_id", "TEXT"),
            ("room_id", "TEXT"),
            ("event_id", "TEXT"),
            ("manifest", "BLOB"),
            ("direction", "TEXT"),
            ("client_message_id", "TEXT"),
            ("created_at", "INTEGER"),
        ],
        "client_attachment_outbox" => &[
            ("client_message_id", "TEXT"),
            ("room_id", "TEXT"),
            ("file_id", "TEXT"),
            ("manifest", "BLOB"),
            ("ciphertext_sha256", "TEXT"),
            ("ciphertext_size", "INTEGER"),
            ("ciphertext", "BLOB"),
            ("created_at", "INTEGER"),
            ("uploaded", "INTEGER"),
            ("mls_message", "BLOB"),
            ("mls_epoch", "INTEGER"),
        ],
        "client_remote_config" => &[
            ("id", "INTEGER"),
            ("etag", "TEXT"),
            ("body", "TEXT"),
            ("fetched_at", "INTEGER"),
        ],
        "client_key_package_claims" => &[
            ("room_id", "TEXT"),
            ("user_id", "TEXT"),
            ("claim_id", "TEXT"),
        ],
        "client_membership_commits" => &[
            ("operation_id", "TEXT"),
            ("room_id", "TEXT"),
            ("base_epoch", "INTEGER"),
            ("fingerprint", "TEXT"),
            ("payload", "TEXT"),
            ("claim_ids", "TEXT"),
            ("created_at", "INTEGER"),
        ],
        "client_invite_intents" => &[
            ("operation_id", "TEXT"),
            ("room_id", "TEXT"),
            ("target_user_id", "TEXT"),
            ("state", "TEXT"),
            ("created_at", "INTEGER"),
            ("is_join_request", "INTEGER"),
        ],
        "inone_legacy_migration_key_ownership" | "inone_legacy_source_key_ownership" => &[
            ("migration_id", "TEXT"),
            ("destination_storage_id", "TEXT"),
            ("group_id", "BLOB"),
            ("public_key", "BLOB"),
        ],
        "inone_legacy_source_key_manifests" => &[
            ("migration_id", "TEXT"),
            ("destination_storage_id", "TEXT"),
            ("group_id", "BLOB"),
            ("source_bundle_sha256", "TEXT"),
            ("imported_key_count", "INTEGER"),
        ],
        "inone_legacy_migration_receipts" if columns.len() == 3 => &[
            ("group_id", "BLOB"),
            ("receipt_version", "INTEGER"),
            ("source_bundle_sha256", "TEXT"),
        ],
        "inone_legacy_migration_receipts" => &[
            ("group_id", "BLOB"),
            ("receipt_version", "INTEGER"),
            ("source_bundle_sha256", "TEXT"),
            ("destination_fingerprint_version", "INTEGER"),
            ("destination_state_sha256", "TEXT"),
            ("migration_id", "TEXT"),
            ("destination_storage_id", "TEXT"),
        ],
        "registered_vc_emulation_epochs" => &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("registration", "BLOB"),
        ],
        "vc_emulation_bindings" => &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("bindings", "BLOB"),
        ],
        "vc_emulation_group_secrets" => &[
            ("provider_version", "INTEGER"),
            ("epoch_id", "BLOB"),
            ("secret_type", "TEXT"),
            ("vc_secret", "BLOB"),
        ],
        "vc_operation_trees" => &[
            ("provider_version", "INTEGER"),
            ("epoch_id", "BLOB"),
            ("operation_tree", "BLOB"),
        ],
        "vc_retained_key_package_material" => &[
            ("provider_version", "INTEGER"),
            ("key_package_ref", "BLOB"),
            ("epoch_id", "BLOB"),
            ("record", "BLOB"),
        ],
        "openmls_encryption_keys" => &[
            ("provider_version", "INTEGER"),
            ("public_key", "BLOB"),
            ("key_pair", "BLOB"),
        ],
        "openmls_epoch_keys_pairs" => &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("epoch_id", "BLOB"),
            ("leaf_index", "INTEGER"),
            ("key_pairs", "BLOB"),
        ],
        "openmls_group_data" => &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("data_type", "TEXT"),
            ("group_data", "BLOB"),
        ],
        "openmls_key_packages" => &[
            ("provider_version", "INTEGER"),
            ("key_package_ref", "BLOB"),
            ("key_package", "BLOB"),
        ],
        "openmls_own_leaf_nodes" => &[
            ("provider_version", "INTEGER"),
            ("id", "INTEGER"),
            ("group_id", "BLOB"),
            ("leaf_node", "BLOB"),
        ],
        "openmls_proposals" => &[
            ("provider_version", "INTEGER"),
            ("group_id", "BLOB"),
            ("proposal_ref", "BLOB"),
            ("proposal", "BLOB"),
        ],
        "openmls_psks" => &[
            ("provider_version", "INTEGER"),
            ("psk_id", "BLOB"),
            ("psk_bundle", "BLOB"),
        ],
        "openmls_signature_keys" => &[
            ("provider_version", "INTEGER"),
            ("public_key", "BLOB"),
            ("signature_key", "BLOB"),
        ],
        "openmls_sqlite_storage_migrations" => &[
            ("version", "INT4"),
            ("name", "VARCHAR(255)"),
            ("applied_on", "VARCHAR(255)"),
            ("checksum", "VARCHAR(255)"),
        ],
        _ => return false,
    };
    columns.len() == expected.len()
        && columns.iter().zip(expected).all(
            |((name, declared_type), (expected_name, expected_type))| {
                name == expected_name && declared_type == expected_type
            },
        )
}

fn legacy_migration_account_global_table(table: &str) -> bool {
    matches!(
        table,
        "client_meta"
            | "client_remote_config"
            | "openmls_key_packages"
            | "openmls_signature_keys"
            | "openmls_sqlite_storage_migrations"
    )
}

fn legacy_migration_unassigned_key_table(table: &str) -> bool {
    matches!(table, "openmls_encryption_keys" | "openmls_psks")
}

fn ensure_no_unassigned_openmls_key_material(
    transaction: &Transaction<'_>,
    tables: &[String],
) -> Result<(), String> {
    // KeyPackageBundles are device-global inventory. Room migration never copies
    // or deletes them; they remain in the personal provider. PSKs are different:
    // without a reviewed room binding, a non-empty PSK table still blocks purge.
    for name in ["openmls_psks"] {
        if tables.iter().any(|table| table == name) {
            let quoted = format!("\"{}\"", name.replace('"', "\"\""));
            let count: i64 = transaction
                .query_row(&format!("SELECT COUNT(*) FROM {quoted}"), [], |row| {
                    row.get(0)
                })
                .map_err(|error| {
                    format!("inspect unassigned provider key material {name}: {error}")
                })?;
            if count > 0 {
                return Err(
                    "legacy database contains unassigned OpenMLS key material; refusing organization purge until key ownership is resolved"
                        .to_string(),
                );
            }
        }
    }
    Ok(())
}

fn ensure_no_unowned_virtual_client_state(
    transaction: &Transaction<'_>,
    tables: &[String],
) -> Result<(), String> {
    for name in [
        "vc_emulation_group_secrets",
        "vc_emulation_bindings",
        "vc_operation_trees",
        "vc_retained_key_package_material",
        "registered_vc_emulation_epochs",
    ] {
        if tables.iter().any(|table| table == name) {
            let count: i64 = transaction
                .query_row(&format!("SELECT COUNT(*) FROM \"{name}\""), [], |row| {
                    row.get(0)
                })
                .map_err(|error| {
                    format!("inspect virtual-client purge dependency {name}: {error}")
                })?;
            if count > 0 {
                return Err(
                    "legacy database contains virtual-client provider state with unresolved epoch ownership; refusing room purge"
                        .to_string(),
                );
            }
        }
    }
    Ok(())
}

fn legacy_migration_source_key_metadata_table(table: &str) -> bool {
    matches!(
        table,
        "inone_legacy_source_key_manifests" | "inone_legacy_source_key_ownership"
    )
}

#[rustfmt::skip]
    fn copy_room_client_state_in_transaction(
        source: &Connection,
        destination: &Connection,
        transaction: &Transaction<'_>,
        room_id: &str,
    ) -> Result<(), String> {
        if room_id.trim().is_empty() || room_id.len() > 255 || room_id.chars().any(char::is_control) {
            return Err("room migration requires a valid room ID".to_string());
        }
        if std::ptr::eq(source, destination) {
            return Err("room migration source and destination must be different databases".to_string());
        }
        let tables: &[(&str, &[&str], Option<&str>)] = &[
            ("client_rooms", &["room_id", "join_epoch"], None),
            ("client_processed_room_owners", &["event_id", "room_id"], None),
            ("client_inbox", &["event_id", "room_id", "kind", "body", "payload", "acknowledged", "created_at", "acknowledged_at", "direction", "client_message_id"], Some("seq")),
            ("client_undecryptable", &["event_id", "room_id", "reason"], None),
            ("client_desync", &["room_id", "reason"], None),
            ("client_waiting_for_commit", &["room_id", "expected_epoch", "event_ids", "updated_at"], None),
            ("client_commit_quarantine", &["room_id", "epoch", "commit_hash", "reason", "created_at"], None),
            ("client_welcome_receipts", &["welcome_id", "room_id", "welcome", "outcome", "reason", "created_at", "acked_at"], None),
            ("client_outbox", &["local_id", "room_id", "body", "payload", "seq", "mls_message", "mls_epoch"], Some("seq")),
            ("client_attachments", &["file_id", "room_id", "event_id", "manifest", "direction", "client_message_id", "created_at"], None),
            ("client_attachment_outbox", &["client_message_id", "room_id", "file_id", "manifest", "ciphertext_sha256", "ciphertext_size", "ciphertext", "created_at", "uploaded", "mls_message", "mls_epoch"], None),
            ("client_key_package_claims", &["room_id", "user_id", "claim_id"], None),
            ("client_membership_commits", &["operation_id", "room_id", "base_epoch", "fingerprint", "payload", "claim_ids", "created_at"], None),
            ("client_invite_intents", &["operation_id", "room_id", "target_user_id", "state", "created_at", "is_join_request"], None),
        ];
        for (table, columns, order_by) in tables {
            copy_room_table(source, transaction, table, columns, *order_by, room_id)?;
        }

        // client_processed has no room_id. Its explicit owner sidecar is copied
        // above; inbox, unreadable, attachment and owner rows prove event scope.
        let mut room_event_ids = HashSet::new();
        for query in [
            "SELECT event_id FROM client_inbox WHERE room_id = ?1",
            "SELECT event_id FROM client_undecryptable WHERE room_id = ?1",
            "SELECT event_id FROM client_attachments WHERE room_id = ?1",
            "SELECT event_id FROM client_processed_room_owners WHERE room_id = ?1",
        ] {
            let mut statement = source.prepare(query)
                .map_err(|error| format!("prepare room event ownership query: {error}"))?;
            let ids = statement.query_map([room_id], |row| row.get::<_, String>(0))
                .map_err(|error| format!("read room event ownership: {error}"))?
                .collect::<rusqlite::Result<Vec<_>>>()
                .map_err(|error| format!("decode room event ownership: {error}"))?;
            room_event_ids.extend(ids);
        }
        for event_id in room_event_ids {
            let processed: bool = source.query_row(
                "SELECT EXISTS(SELECT 1 FROM client_processed WHERE event_id = ?1)",
                [&event_id], |row| row.get(0),
            ).map_err(|error| format!("inspect processed room event: {error}"))?;
            if processed {
                transaction.execute(
                    "INSERT OR IGNORE INTO client_processed (event_id) VALUES (?1)",
                    [&event_id],
                ).map_err(|error| format!("copy processed room event: {error}"))?;
                let verified: bool = transaction.query_row(
                    "SELECT EXISTS(SELECT 1 FROM client_processed WHERE event_id = ?1)",
                    [&event_id], |row| row.get(0),
                ).map_err(|error| format!("verify processed room event: {error}"))?;
                if !verified {
                    return Err("processed room event migration verification failed".to_string());
                }
            }
        }
        Ok(())
    }

fn validate_source_encryption_key_schema(connection: &Connection) -> Result<(), String> {
    let mut statement = connection
        .prepare("PRAGMA table_info(\"openmls_encryption_keys\")")
        .map_err(|error| format!("inspect source OpenMLS encryption-key schema: {error}"))?;
    let columns = statement
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, i64>(3)?,
                row.get::<_, i64>(5)?,
            ))
        })
        .map_err(|error| format!("query source OpenMLS encryption-key schema: {error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("decode source OpenMLS encryption-key schema: {error}"))?;
    let actual: Vec<(&str, &str)> = columns
        .iter()
        .map(|(name, kind, _, _)| (name.as_str(), kind.as_str()))
        .collect();
    let expected = [
        ("provider_version", "INTEGER"),
        ("public_key", "BLOB"),
        ("key_pair", "BLOB"),
    ];
    if actual != expected
        || columns
            .iter()
            .any(|(name, _, not_null, _)| name != "public_key" && *not_null != 1)
        || columns
            .iter()
            .find(|(name, _, _, _)| name == "public_key")
            .map(|(_, _, _, pk)| *pk)
            != Some(1)
    {
        return Err(format!(
            "unknown source OpenMLS encryption-key schema or ownership key: {actual:?}"
        ));
    }
    let null_public_keys: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM openmls_encryption_keys WHERE public_key IS NULL",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("check source OpenMLS encryption-key ownership keys: {error}"))?;
    if null_public_keys != 0 {
        return Err(
            "source OpenMLS encryption-key table contains a NULL ownership key".to_string(),
        );
    }
    Ok(())
}

fn validate_source_key_manifest_schema(connection: &Connection) -> Result<(), String> {
    for (table, expected_columns, expected_primary_key) in [
        (
            "inone_legacy_source_key_manifests",
            &[
                ("migration_id", "TEXT"),
                ("destination_storage_id", "TEXT"),
                ("group_id", "BLOB"),
                ("source_bundle_sha256", "TEXT"),
                ("imported_key_count", "INTEGER"),
            ][..],
            &["migration_id", "destination_storage_id", "group_id"][..],
        ),
        (
            "inone_legacy_source_key_ownership",
            &[
                ("migration_id", "TEXT"),
                ("destination_storage_id", "TEXT"),
                ("group_id", "BLOB"),
                ("public_key", "BLOB"),
            ][..],
            &[
                "migration_id",
                "destination_storage_id",
                "group_id",
                "public_key",
            ][..],
        ),
    ] {
        let quoted = format!("\"{table}\"");
        let mut statement = connection
            .prepare(&format!("PRAGMA table_info({quoted})"))
            .map_err(|error| format!("inspect source key ownership schema {table}: {error}"))?;
        let columns = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, i64>(3)?,
                    row.get::<_, i64>(5)?,
                ))
            })
            .map_err(|error| format!("query source key ownership schema {table}: {error}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("decode source key ownership schema {table}: {error}"))?;
        let actual_columns: Vec<(&str, &str)> = columns
            .iter()
            .map(|(name, kind, _, _)| (name.as_str(), kind.as_str()))
            .collect();
        if actual_columns != expected_columns {
            return Err(format!(
                "unknown source key ownership columns for {table}: {actual_columns:?}"
            ));
        }
        if columns.iter().any(|(_, _, not_null, _)| *not_null != 1) {
            return Err(format!(
                "source key ownership table {table} has nullable columns"
            ));
        }
        let mut actual_primary_key: Vec<(i64, String)> = columns
            .iter()
            .filter(|(_, _, _, position)| *position > 0)
            .map(|(name, _, _, position)| (*position, name.clone()))
            .collect();
        actual_primary_key.sort_by_key(|(position, _)| *position);
        let actual_primary_key: Vec<&str> = actual_primary_key
            .iter()
            .map(|(_, name)| name.as_str())
            .collect();
        if actual_primary_key != expected_primary_key {
            return Err(format!(
                "unknown source key ownership primary key for {table}: {actual_primary_key:?}"
            ));
        }
    }
    Ok(())
}

fn count_invalid_source_key_manifests(
    connection: &Connection,
    rooms: &HashSet<String>,
) -> Result<i64, String> {
    let manifests = {
        let mut statement = connection
            .prepare(
                "SELECT migration_id, destination_storage_id, group_id,
                        source_bundle_sha256, imported_key_count,
                        (SELECT COUNT(*) FROM inone_legacy_source_key_ownership AS owned
                         WHERE owned.migration_id = manifest.migration_id
                           AND owned.destination_storage_id = manifest.destination_storage_id
                           AND owned.group_id = manifest.group_id)
                 FROM inone_legacy_source_key_manifests AS manifest
                 ORDER BY migration_id, destination_storage_id, group_id",
            )
            .map_err(|error| format!("prepare source key manifest integrity check: {error}"))?;
        let rows = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Vec<u8>>(2)?,
                    row.get::<_, String>(3)?,
                    row.get::<_, i64>(4)?,
                    row.get::<_, i64>(5)?,
                ))
            })
            .map_err(|error| format!("query source key manifest integrity: {error}"))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("read source key manifest integrity: {error}"))?
    };
    Ok(manifests
        .iter()
        .filter(
            |(migration_id, destination_storage_id, group_id, digest, imported, actual)| {
                migration_id.len() != 32
                    || !migration_id.bytes().all(|byte| byte.is_ascii_hexdigit())
                    || destination_storage_id.len() != 64
                    || !destination_storage_id
                        .bytes()
                        .all(|byte| byte.is_ascii_hexdigit())
                    || group_id.is_empty()
                    || String::from_utf8(group_id.clone())
                        .ok()
                        .is_none_or(|room_id| !rooms.contains(&room_id))
                    || digest.len() != 64
                    || !digest.bytes().all(|byte| byte.is_ascii_hexdigit())
                    || *imported < 0
                    || imported != actual
            },
        )
        .count() as i64)
}

fn record_legacy_source_key_ownership(
    source: &Connection,
    migration_id: &str,
    destination_storage_id: &str,
    receipt: &legacy_migration::GroupMigrationReceipt,
) -> Result<(), String> {
    if migration_id.len() != 32 || !migration_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("source key ownership requires a valid migration ID".to_string());
    }
    if destination_storage_id.len() != 64
        || !destination_storage_id
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit())
    {
        return Err("source key ownership requires a valid destination storage ID".to_string());
    }
    if receipt.group_id.is_empty()
        || receipt.source_bundle_sha256.len() != 64
        || !receipt
            .source_bundle_sha256
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit())
    {
        return Err("source key ownership receipt identity is invalid".to_string());
    }
    if receipt.encryption_key_public_keys.iter().any(Vec::is_empty)
        || receipt
            .encryption_key_public_keys
            .windows(2)
            .any(|keys| keys[0] >= keys[1])
    {
        return Err(
            "source key ownership receipt contains invalid or non-canonical keys".to_string(),
        );
    }

    let transaction = source
        .unchecked_transaction()
        .map_err(|error| format!("begin source encryption-key ownership manifest: {error}"))?;
    transaction
        .execute_batch(
            "CREATE TABLE IF NOT EXISTS inone_legacy_source_key_manifests (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                source_bundle_sha256 TEXT NOT NULL,
                imported_key_count INTEGER NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id)
            );
            CREATE TABLE IF NOT EXISTS inone_legacy_source_key_ownership (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                public_key BLOB NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id, public_key)
            );",
        )
        .map_err(|error| format!("create source encryption-key ownership manifest: {error}"))?;
    validate_source_key_manifest_schema(&transaction)?;

    let source_key_table_exists: bool = transaction
        .query_row(
            "SELECT EXISTS(
                SELECT 1 FROM sqlite_master
                WHERE type = 'table' AND name = 'openmls_encryption_keys'
            )",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("inspect source OpenMLS encryption-key table: {error}"))?;
    if !receipt.encryption_key_public_keys.is_empty() && !source_key_table_exists {
        return Err(
            "source OpenMLS encryption-key table is missing for imported group keys".to_string(),
        );
    }
    if source_key_table_exists {
        validate_source_encryption_key_schema(&transaction)?;
    }

    for public_key in &receipt.encryption_key_public_keys {
        let source_count: i64 = transaction
            .query_row(
                "SELECT COUNT(*) FROM openmls_encryption_keys WHERE public_key = ?1",
                [public_key],
                |row| row.get(0),
            )
            .map_err(|error| format!("verify source imported encryption key: {error}"))?;
        if source_count != 1 {
            return Err(
                "imported destination encryption key has no unique source provider record"
                    .to_string(),
            );
        }
        let other_owner_count: i64 = transaction
            .query_row(
                "SELECT COUNT(*) FROM inone_legacy_source_key_ownership
                 WHERE public_key = ?1
                   AND (migration_id != ?2 OR destination_storage_id != ?3 OR group_id != ?4)",
                rusqlite::params![
                    public_key,
                    migration_id,
                    destination_storage_id,
                    receipt.group_id
                ],
                |row| row.get(0),
            )
            .map_err(|error| format!("check source encryption-key ownership conflicts: {error}"))?;
        if other_owner_count != 0 {
            return Err(
                "source OpenMLS encryption key is already owned by another migration or group"
                    .to_string(),
            );
        }
    }

    let other_manifest_count: i64 = transaction
        .query_row(
            "SELECT COUNT(*) FROM inone_legacy_source_key_manifests
             WHERE group_id = ?1
               AND (migration_id != ?2 OR destination_storage_id != ?3)",
            rusqlite::params![receipt.group_id, migration_id, destination_storage_id],
            |row| row.get(0),
        )
        .map_err(|error| format!("check source key manifest migration conflicts: {error}"))?;
    if other_manifest_count != 0 {
        return Err(
            "source group already has a key manifest for another migration or destination"
                .to_string(),
        );
    }

    let existing_manifest: Option<(String, i64)> = transaction
        .query_row(
            "SELECT source_bundle_sha256, imported_key_count
             FROM inone_legacy_source_key_manifests
             WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3",
            rusqlite::params![migration_id, destination_storage_id, receipt.group_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|error| format!("read existing source key ownership manifest: {error}"))?;
    if let Some((digest, count)) = existing_manifest {
        if digest != receipt.source_bundle_sha256
            || count != receipt.encryption_key_public_keys.len() as i64
        {
            return Err(
                "existing source key ownership manifest differs from migration receipt".to_string(),
            );
        }
        let existing_keys = {
            let mut statement = transaction
                .prepare(
                    "SELECT public_key FROM inone_legacy_source_key_ownership
                     WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3
                     ORDER BY public_key",
                )
                .map_err(|error| format!("prepare existing source key ownership rows: {error}"))?;
            let rows = statement
                .query_map(
                    rusqlite::params![migration_id, destination_storage_id, receipt.group_id],
                    |row| row.get::<_, Vec<u8>>(0),
                )
                .map_err(|error| format!("query existing source key ownership rows: {error}"))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("decode existing source key ownership rows: {error}"))?
        };
        if existing_keys != receipt.encryption_key_public_keys {
            return Err(
                "existing source key ownership rows differ from destination import".to_string(),
            );
        }
    } else {
        let orphaned_rows: i64 = transaction
            .query_row(
                "SELECT COUNT(*) FROM inone_legacy_source_key_ownership WHERE group_id = ?1",
                [&receipt.group_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("inspect orphaned source key ownership rows: {error}"))?;
        if orphaned_rows != 0 {
            return Err(
                "source has orphaned key ownership rows without a migration manifest".to_string(),
            );
        }
        transaction
            .execute(
                "INSERT INTO inone_legacy_source_key_manifests
                    (migration_id, destination_storage_id, group_id, source_bundle_sha256, imported_key_count)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                rusqlite::params![
                    migration_id,
                    destination_storage_id,
                    receipt.group_id,
                    receipt.source_bundle_sha256,
                    receipt.encryption_key_public_keys.len() as i64
                ],
            )
            .map_err(|error| format!("persist source key ownership manifest header: {error}"))?;
        for public_key in &receipt.encryption_key_public_keys {
            transaction
                .execute(
                    "INSERT INTO inone_legacy_source_key_ownership
                        (migration_id, destination_storage_id, group_id, public_key)
                     VALUES (?1, ?2, ?3, ?4)",
                    rusqlite::params![
                        migration_id,
                        destination_storage_id,
                        receipt.group_id,
                        public_key
                    ],
                )
                .map_err(|error| format!("persist source key ownership row: {error}"))?;
        }
    }

    let manifest_key_count: i64 = transaction
        .query_row(
            "SELECT COUNT(*) FROM inone_legacy_source_key_ownership
             WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3",
            rusqlite::params![migration_id, destination_storage_id, receipt.group_id],
            |row| row.get(0),
        )
        .map_err(|error| format!("verify source key ownership manifest count: {error}"))?;
    if manifest_key_count != receipt.encryption_key_public_keys.len() as i64 {
        return Err(
            "source key ownership manifest count does not match destination import".to_string(),
        );
    }

    transaction
        .commit()
        .map_err(|error| format!("commit source encryption-key ownership manifest: {error}"))
}

fn append_source_encryption_key_ownership_inventory(
    transaction: &Transaction<'_>,
    rooms: &HashSet<String>,
    ownership: &mut Vec<Value>,
) -> Result<(), String> {
    let manifest_table_count: i64 = transaction
        .query_row(
            "SELECT
                EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'inone_legacy_source_key_manifests')
                + EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'inone_legacy_source_key_ownership')",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("inspect source encryption-key ownership manifests: {error}"))?;
    if manifest_table_count == 1 {
        return Err("source encryption-key ownership manifest schema is incomplete".to_string());
    }
    validate_source_encryption_key_schema(transaction)?;
    if manifest_table_count == 0 {
        let row_count: i64 = transaction
            .query_row("SELECT COUNT(*) FROM openmls_encryption_keys", [], |row| {
                row.get(0)
            })
            .map_err(|error| format!("count unassigned source OpenMLS encryption keys: {error}"))?;
        if row_count > 0 {
            ownership.push(json!({
                "table": "openmls_encryption_keys",
                "scope": "unassigned_key_material",
                "rowCount": row_count,
                "ownershipProven": false,
                "evidence": "source encryption keys have no migration-bound source ownership manifest"
            }));
        }
        return Ok(());
    }

    validate_source_key_manifest_schema(transaction)?;
    let invalid_manifest_count = count_invalid_source_key_manifests(transaction, rooms)?;
    let orphan_manifest_keys: i64 = transaction
        .query_row(
            "SELECT COUNT(*) FROM inone_legacy_source_key_ownership AS owned
             LEFT JOIN inone_legacy_source_key_manifests AS manifest
               ON manifest.migration_id = owned.migration_id
              AND manifest.destination_storage_id = owned.destination_storage_id
              AND manifest.group_id = owned.group_id
             WHERE manifest.group_id IS NULL",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("inspect orphan source key ownership rows: {error}"))?;
    let missing_source_keys: i64 = transaction
        .query_row(
            "SELECT COUNT(*) FROM inone_legacy_source_key_ownership AS owned
             LEFT JOIN openmls_encryption_keys AS source_key
               ON source_key.public_key = owned.public_key
             WHERE source_key.public_key IS NULL",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("inspect missing source encryption-key records: {error}"))?;
    let duplicate_key_owners: i64 = transaction
        .query_row(
            "SELECT COUNT(*) FROM (
                SELECT public_key FROM inone_legacy_source_key_ownership
                GROUP BY public_key HAVING COUNT(*) != 1
             )",
            [],
            |row| row.get(0),
        )
        .map_err(|error| format!("inspect duplicate source encryption-key owners: {error}"))?;
    let manifests_valid = invalid_manifest_count == 0
        && orphan_manifest_keys == 0
        && missing_source_keys == 0
        && duplicate_key_owners == 0;

    let mut statement = transaction
        .prepare("SELECT public_key FROM openmls_encryption_keys ORDER BY public_key")
        .map_err(|error| format!("prepare source encryption-key ownership inventory: {error}"))?;
    let keys = statement
        .query_map([], |row| row.get::<_, Vec<u8>>(0))
        .map_err(|error| format!("query source encryption-key ownership inventory: {error}"))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("read source encryption-key ownership inventory: {error}"))?;
    drop(statement);

    for public_key in keys {
        let owners = {
            let mut owner_statement = transaction
                .prepare(
                    "SELECT owned.group_id, manifest.imported_key_count,
                            manifest.source_bundle_sha256,
                            (SELECT COUNT(*) FROM inone_legacy_source_key_ownership AS sibling
                             WHERE sibling.migration_id = owned.migration_id
                               AND sibling.destination_storage_id = owned.destination_storage_id
                               AND sibling.group_id = owned.group_id)
                     FROM inone_legacy_source_key_ownership AS owned
                     JOIN inone_legacy_source_key_manifests AS manifest
                       ON manifest.migration_id = owned.migration_id
                      AND manifest.destination_storage_id = owned.destination_storage_id
                      AND manifest.group_id = owned.group_id
                     WHERE owned.public_key = ?1",
                )
                .map_err(|error| format!("prepare source encryption-key owner lookup: {error}"))?;
            let rows = owner_statement
                .query_map([&public_key], |row| {
                    Ok((
                        row.get::<_, Vec<u8>>(0)?,
                        row.get::<_, i64>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, i64>(3)?,
                    ))
                })
                .map_err(|error| format!("query source encryption-key owner lookup: {error}"))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("read source encryption-key owner lookup: {error}"))?
        };

        let owner = if owners.len() == 1 {
            let (group_id, imported_key_count, digest, actual_key_count) = &owners[0];
            let room_id = String::from_utf8(group_id.clone()).ok();
            let valid = manifests_valid
                && *imported_key_count == *actual_key_count
                && digest.len() == 64
                && digest.bytes().all(|byte| byte.is_ascii_hexdigit())
                && room_id.as_ref().is_some_and(|room| rooms.contains(room));
            valid.then_some(room_id).flatten()
        } else {
            None
        };
        let proven = owner.is_some();
        ownership.push(json!({
            "table": "openmls_encryption_keys",
            "scope": if proven { "room" } else { "unassigned_key_material" },
            "roomId": owner,
            "rowCount": 1,
            "ownershipProven": proven,
            "evidence": if proven {
                "source public key maps to exactly one migration-bound manifest for a known GroupId and its complete key count"
            } else {
                "source public key has no unique, complete, migration-bound owner in the source manifest"
            }
        }));
    }

    if !manifests_valid {
        ownership.push(json!({
            "table": "inone_legacy_source_key_manifests",
            "scope": "unassigned_key_material",
            "rowCount": invalid_manifest_count + orphan_manifest_keys + missing_source_keys + duplicate_key_owners,
            "ownershipProven": false,
            "evidence": "source key manifest has missing, orphaned, incomplete, or multiply-owned records"
        }));
    }
    Ok(())
}

impl Client {
    /// Idempotently copies only client-owned records for one room to a separately
    /// opened organization client. Account metadata, tokens, remote config and
    /// OpenMLS provider tables are deliberately excluded.
    pub fn migrate_room_client_state_to(
        &self,
        destination: &Client,
        room_id: &str,
    ) -> Result<(), String> {
        if room_id.trim().is_empty() || room_id.len() > 255 || room_id.chars().any(char::is_control)
        {
            return Err("room migration requires a valid room ID".to_string());
        }
        if Arc::ptr_eq(&self.meta, &destination.meta) {
            return Err(
                "room migration source and destination must be different databases".to_string(),
            );
        }
        destination.verify_storage_ready()?;
        let transaction = destination
            .meta
            .unchecked_transaction()
            .map_err(|error| format!("begin destination room migration transaction: {error}"))?;
        self.migrate_room_client_state_in_transaction(destination, &transaction, room_id)?;
        transaction
            .commit()
            .map_err(|error| format!("commit destination room migration transaction: {error}"))?;
        Ok(())
    }

    #[rustfmt::skip]
    fn migrate_room_client_state_in_transaction(
        &self,
        destination: &Client,
        transaction: &Transaction<'_>,
        room_id: &str,
    ) -> Result<(), String> {
        copy_room_client_state_in_transaction(
            &self.meta,
            &destination.meta,
            transaction,
            room_id,
        )
    }

    /// Migrates one legacy OpenMLS group and its room-owned application state.
    /// The caller retains the source until the journaled route cutover is verified.
    #[rustfmt::skip]
    pub fn migrate_legacy_room_to(
        &self,
        destination: &mut Client,
        room_id: &str,
        migration_id: &str,
        destination_storage_id: &str,
    ) -> Result<String, String> {
        if room_id.trim().is_empty() || room_id.len() > 255 || room_id.chars().any(char::is_control) {
            return Err("legacy room migration requires a valid room ID".to_string());
        }
        if Arc::ptr_eq(&self.meta, &destination.meta) {
            return Err("legacy room migration source and destination must be different databases".to_string());
        }
        destination.verify_storage_ready()?;
        let transaction = destination.meta.unchecked_transaction()
            .map_err(|error| format!("begin atomic MLS and application room migration: {error}"))?;
        let receipt = legacy_migration::migrate_source_group_in_transaction(
            &self.meta,
            &destination.meta,
            &transaction,
            migration_id,
            destination_storage_id,
            room_id.as_bytes(),
        )?;
        self.migrate_room_client_state_in_transaction(destination, &transaction, room_id)?;
        transaction.commit()
            .map_err(|error| format!("commit atomic MLS and application room migration: {error}"))?;

        // The destination Client was opened before the import, so its in-memory
        // group map does not yet contain the newly committed OpenMLS group.
        // Reload from the destination provider before the caller verifies epoch
        // and membership. If reload fails, the source remains authoritative and
        // a retry can safely reuse the idempotent destination migration receipt.
        destination.reload_group(room_id)?;
        record_legacy_source_key_ownership(
            &self.meta,
            migration_id,
            destination_storage_id,
            &receipt,
        )?;
        serde_json::to_string(&serde_json::json!({
            "groupId": hex_encode(&receipt.group_id),
            "epoch": receipt.epoch,
            "memberCount": receipt.member_signature_keys.len(),
        })).map_err(|error| format!("serialize verified room migration receipt: {error}"))
    }

    /// Verifies the client-owned schema after a new or resumed organization store is opened.
    /// OpenMLS migrations have already completed in build_client before this check is reachable.
    pub fn verify_storage_ready(&self) -> Result<(), String> {
        let required = [
            "client_meta",
            "client_rooms",
            "client_processed",
            "client_processed_room_owners",
            "client_inbox",
            "client_undecryptable",
            "client_desync",
            "client_waiting_for_commit",
            "client_commit_quarantine",
            "client_welcome_receipts",
            "client_outbox",
            "client_attachments",
            "client_attachment_outbox",
            "client_remote_config",
            "client_key_package_claims",
            "client_membership_commits",
            "client_invite_intents",
        ];
        for table in required {
            let exists: bool = self
                .meta
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1)",
                    [table],
                    |row| row.get(0),
                )
                .map_err(|error| {
                    format!("verify organization client schema table {table}: {error}")
                })?;
            if !exists {
                return Err(format!(
                    "organization client schema is incomplete: missing {table}"
                ));
            }
        }
        self.meta
            .query_row("PRAGMA quick_check(1)", [], |row| {
                let result: String = row.get(0)?;
                Ok(result)
            })
            .map_err(|error| format!("verify organization SQLCipher database integrity: {error}"))
            .and_then(|result| {
                if result == "ok" {
                    Ok(())
                } else {
                    Err("organization SQLCipher database integrity check failed".to_string())
                }
            })
    }

    /// Deletes only records explicitly owned by one room. Global provider
    /// records are never guessed or deleted. Unsupported virtual-client state
    /// blocks the purge until its epoch ownership can be proven.
    pub fn purge_room_state(&mut self, room_id: &str) -> Result<usize, String> {
        self.purge_room_state_internal(room_id, None, None)
    }

    pub fn purge_room_state_for_migration(
        &mut self,
        room_id: &str,
        migration_id: &str,
        destination_storage_id: &str,
    ) -> Result<usize, String> {
        self.purge_room_state_internal(room_id, Some(migration_id), Some(destination_storage_id))
    }

    fn purge_room_state_internal(
        &mut self,
        room_id: &str,
        migration_id: Option<&str>,
        destination_storage_id: Option<&str>,
    ) -> Result<usize, String> {
        if room_id.trim().is_empty() || room_id.len() > 255 || room_id.chars().any(char::is_control)
        {
            return Err("invalid room ID for MLS purge".to_string());
        }
        // OpenMLS' JsonCodec persists GroupId as serde_json bytes. Older client
        // metadata and migration manifests use raw UTF-8 room IDs, so room
        // ownership checks and cleanup must recognize both reviewed encodings.
        let provider_group_id = serde_json::to_vec(&GroupId::from_slice(room_id.as_bytes()))
            .map_err(|error| format!("encode OpenMLS GroupId for room purge: {error}"))?;

        self.meta
            .pragma_update(None, "secure_delete", "ON")
            .map_err(|error| format!("enable secure deletion for room purge: {error}"))?;
        let transaction = self
            .meta
            .unchecked_transaction()
            .map_err(|error| format!("begin room-scoped MLS purge: {error}"))?;
        let mut names_statement = transaction
            .prepare(
                "SELECT name FROM sqlite_master
                 WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
                 ORDER BY name",
            )
            .map_err(|error| format!("prepare room purge table inventory: {error}"))?;
        let names = names_statement
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|error| format!("query room purge table inventory: {error}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("read room purge table inventory: {error}"))?;
        drop(names_statement);

        ensure_no_unassigned_openmls_key_material(&transaction, &names)?;

        let encryption_key_table_exists =
            names.iter().any(|table| table == "openmls_encryption_keys");
        let encryption_key_count: i64 = if encryption_key_table_exists {
            transaction
                .query_row("SELECT COUNT(*) FROM openmls_encryption_keys", [], |row| {
                    row.get(0)
                })
                .map_err(|error| format!("inspect source OpenMLS encryption keys: {error}"))?
        } else {
            0
        };
        if encryption_key_count > 0 && migration_id.is_none() {
            return Err(
                "legacy database contains unassigned OpenMLS encryption keys; migration-bound ownership is required for purge"
                    .to_string(),
            );
        }
        if let (Some(migration_id), Some(destination_storage_id)) =
            (migration_id, destination_storage_id)
        {
            if migration_id.len() != 32
                || !migration_id.bytes().all(|byte| byte.is_ascii_hexdigit())
                || destination_storage_id.len() != 64
                || !destination_storage_id
                    .bytes()
                    .all(|byte| byte.is_ascii_hexdigit())
            {
                return Err(
                    "invalid migration identity for source encryption-key purge".to_string()
                );
            }
            if !names
                .iter()
                .any(|table| table == "inone_legacy_source_key_manifests")
                || !names
                    .iter()
                    .any(|table| table == "inone_legacy_source_key_ownership")
            {
                return Err(
                    "source encryption-key ownership manifest is missing; refusing purge"
                        .to_string(),
                );
            }
            validate_source_key_manifest_schema(&transaction)?;

            let current_manifest: Option<(String, i64)> = transaction
                .query_row(
                    "SELECT source_bundle_sha256, imported_key_count
                     FROM inone_legacy_source_key_manifests
                     WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3",
                    rusqlite::params![migration_id, destination_storage_id, room_id.as_bytes()],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(|error| {
                    format!("read source key ownership manifest for purge: {error}")
                })?;
            let Some((source_digest, imported_key_count)) = current_manifest else {
                return Err(
                    "source key ownership manifest for this migration and group is missing"
                        .to_string(),
                );
            };
            if source_digest.len() != 64
                || !source_digest.bytes().all(|byte| byte.is_ascii_hexdigit())
            {
                return Err(
                    "source key ownership manifest has an invalid source digest".to_string()
                );
            }
            let current_manifest_count: i64 = transaction
                .query_row(
                    "SELECT COUNT(*) FROM inone_legacy_source_key_manifests WHERE group_id = ?1",
                    [room_id.as_bytes()],
                    |row| row.get(0),
                )
                .map_err(|error| format!("count source key manifests for group purge: {error}"))?;
            if current_manifest_count != 1 {
                return Err(
                    "source group has multiple migration key manifests; refusing purge".to_string(),
                );
            }
            let current_key_count: i64 = transaction
                .query_row(
                    "SELECT COUNT(*) FROM inone_legacy_source_key_ownership
                     WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3",
                    rusqlite::params![migration_id, destination_storage_id, room_id.as_bytes()],
                    |row| row.get(0),
                )
                .map_err(|error| format!("count source key ownership rows for purge: {error}"))?;
            if current_key_count != imported_key_count {
                return Err(
                    "source key ownership count differs from destination import receipt"
                        .to_string(),
                );
            }

            let known_rooms: HashSet<String> = {
                let mut statement = transaction
                    .prepare("SELECT room_id FROM client_rooms")
                    .map_err(|error| format!("prepare source room IDs for key purge: {error}"))?;
                let rows = statement
                    .query_map([], |row| row.get::<_, String>(0))
                    .map_err(|error| format!("query source room IDs for key purge: {error}"))?;
                rows.collect::<Result<HashSet<_>, _>>()
                    .map_err(|error| format!("read source room IDs for key purge: {error}"))?
            };
            let invalid_manifest_count =
                count_invalid_source_key_manifests(&transaction, &known_rooms)?;
            let orphan_manifest_keys: i64 = transaction
                .query_row(
                    "SELECT COUNT(*) FROM inone_legacy_source_key_ownership AS owned
                     LEFT JOIN inone_legacy_source_key_manifests AS manifest
                       ON manifest.migration_id = owned.migration_id
                      AND manifest.destination_storage_id = owned.destination_storage_id
                      AND manifest.group_id = owned.group_id
                     WHERE manifest.group_id IS NULL",
                    [],
                    |row| row.get(0),
                )
                .map_err(|error| {
                    format!("inspect orphan source key ownership before purge: {error}")
                })?;
            let missing_source_keys: i64 = if encryption_key_table_exists {
                transaction
                    .query_row(
                        "SELECT COUNT(*) FROM inone_legacy_source_key_ownership AS owned
                         LEFT JOIN openmls_encryption_keys AS source_key
                           ON source_key.public_key = owned.public_key
                         WHERE source_key.public_key IS NULL",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(|error| format!("inspect missing source keys before purge: {error}"))?
            } else {
                current_key_count
            };
            let duplicate_key_owners: i64 = transaction
                .query_row(
                    "SELECT COUNT(*) FROM (
                        SELECT public_key FROM inone_legacy_source_key_ownership
                        GROUP BY public_key HAVING COUNT(*) != 1
                     )",
                    [],
                    |row| row.get(0),
                )
                .map_err(|error| {
                    format!("inspect duplicate source key owners before purge: {error}")
                })?;
            let unowned_source_keys: i64 = if encryption_key_table_exists {
                transaction
                    .query_row(
                        "SELECT COUNT(*) FROM openmls_encryption_keys AS source_key
                         WHERE NOT EXISTS (
                            SELECT 1 FROM inone_legacy_source_key_ownership AS owned
                            WHERE owned.public_key = source_key.public_key
                         )",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(|error| {
                        format!("inspect unowned source encryption keys before purge: {error}")
                    })?
            } else {
                0
            };
            if invalid_manifest_count != 0
                || orphan_manifest_keys != 0
                || missing_source_keys != 0
                || duplicate_key_owners != 0
                || unowned_source_keys != 0
            {
                return Err(
                    "source encryption-key inventory contains unowned, missing, orphaned, or multiply-owned records; refusing purge"
                        .to_string(),
                );
            }
        } else if encryption_key_count > 0 {
            return Err(
                "source encryption-key ownership is not migration-bound; refusing purge"
                    .to_string(),
            );
        }

        ensure_no_unowned_virtual_client_state(&transaction, &names)?;

        // client_processed has no room_id. If a marker cannot be tied to a
        // surviving inbox, unreadable-event, or attachment row, its ownership
        // is unknowable. Do not ACK a purge while such markers remain.
        let unresolved_processed: i64 = transaction
            .query_row(
                "SELECT COUNT(*) FROM client_processed AS processed
                 WHERE NOT EXISTS (
                   SELECT 1 FROM client_inbox WHERE event_id = processed.event_id
                 )
                 AND NOT EXISTS (
                   SELECT 1 FROM client_undecryptable WHERE event_id = processed.event_id
                 )
                 AND NOT EXISTS (
                   SELECT 1 FROM client_attachments WHERE event_id = processed.event_id
                 )
                 AND NOT EXISTS (
                   SELECT 1
                   FROM client_processed_room_owners AS owner
                   JOIN client_rooms AS room ON room.room_id = owner.room_id
                   WHERE owner.event_id = processed.event_id
                 )",
                [],
                |row| row.get(0),
            )
            .map_err(|error| format!("inspect unassigned processed-event markers: {error}"))?;
        if unresolved_processed > 0 {
            return Err(
                "legacy database contains unassigned processed-event markers; refusing room purge until event ownership is resolved"
                    .to_string(),
            );
        }

        let event_ids = {
            let mut statement = transaction
                .prepare(
                    "SELECT event_id FROM client_inbox WHERE room_id = ?1
                     UNION
                     SELECT event_id FROM client_undecryptable WHERE room_id = ?1
                     UNION
                     SELECT event_id FROM client_attachments WHERE room_id = ?1
                     UNION
                     SELECT event_id FROM client_processed_room_owners WHERE room_id = ?1",
                )
                .map_err(|error| format!("prepare room event ID inventory: {error}"))?;
            let rows = statement
                .query_map([room_id], |row| row.get::<_, String>(0))
                .map_err(|error| format!("query room event ID inventory: {error}"))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("read room event ID inventory: {error}"))?
        };
        let mut deleted_rows = 0usize;
        if let (Some(migration_id), Some(destination_storage_id)) =
            (migration_id, destination_storage_id)
        {
            if names.iter().any(|table| table == "openmls_encryption_keys") {
                let removed = transaction
                    .execute(
                        "DELETE FROM openmls_encryption_keys
                         WHERE public_key IN (
                            SELECT public_key FROM inone_legacy_source_key_ownership
                            WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3
                         )",
                        rusqlite::params![migration_id, destination_storage_id, room_id.as_bytes()],
                    )
                    .map_err(|error| format!("delete migration-owned source encryption keys: {error}"))?;
                deleted_rows += removed;
            }
        }

        // Remove event-dedup markers only when their corresponding room-owned
        // payload is still present and can be identified before the room rows go.
        transaction
            .execute(
                "DELETE FROM client_processed
                 WHERE event_id IN (
                   SELECT event_id FROM client_inbox WHERE room_id = ?1
                   UNION
                   SELECT event_id FROM client_undecryptable WHERE room_id = ?1
                   UNION
                   SELECT event_id FROM client_attachments WHERE room_id = ?1
                   UNION
                   SELECT event_id FROM client_processed_room_owners WHERE room_id = ?1
                 )",
                [room_id],
            )
            .map_err(|error| format!("delete room event deduplication markers: {error}"))?;

        for name in names {
            let quoted = format!("\"{}\"", name.replace('"', "\"\""));
            let mut columns_statement = transaction
                .prepare(&format!("PRAGMA table_xinfo({quoted})"))
                .map_err(|error| format!("inspect room purge table {name}: {error}"))?;
            let columns = columns_statement
                .query_map([], |row| row.get::<_, String>(1))
                .map_err(|error| format!("query room purge columns for {name}: {error}"))?
                .collect::<Result<HashSet<_>, _>>()
                .map_err(|error| format!("read room purge columns for {name}: {error}"))?;
            drop(columns_statement);

            let has_group_id = columns.contains("group_id");
            let has_room_id = columns.contains("room_id");
            let changed = match (has_group_id, has_room_id) {
                (true, true) => transaction.execute(
                    &format!("DELETE FROM {quoted} WHERE group_id IN (?1, ?2) OR room_id = ?3"),
                    rusqlite::params![room_id.as_bytes(), provider_group_id, room_id],
                ),
                (true, false) => transaction.execute(
                    &format!("DELETE FROM {quoted} WHERE group_id IN (?1, ?2)"),
                    rusqlite::params![room_id.as_bytes(), provider_group_id],
                ),
                (false, true) => transaction.execute(
                    &format!("DELETE FROM {quoted} WHERE room_id = ?1"),
                    [room_id],
                ),
                (false, false) => continue,
            }
            .map_err(|error| format!("delete room-owned MLS rows from {name}: {error}"))?;
            deleted_rows = deleted_rows
                .checked_add(changed)
                .ok_or_else(|| "room purge deleted-row count overflow".to_string())?;
        }

        transaction
            .commit()
            .map_err(|error| format!("commit room-scoped MLS purge: {error}"))?;

        self.groups.remove(room_id);
        for event_id in event_ids {
            self.processed.remove(&event_id);
        }
        self.inbox.retain(|message| match message {
            Incoming::Text {
                room_id: stored, ..
            }
            | Incoming::Attachment {
                room_id: stored, ..
            }
            | Incoming::Unreadable {
                room_id: stored, ..
            } => stored != room_id,
        });

        let (busy, _log_frames, _checkpointed_frames): (i64, i64, i64) = self
            .meta
            .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?))
            })
            .map_err(|error| format!("checkpoint MLS database after room purge: {error}"))?;
        if busy != 0 {
            return Err(
                "MLS WAL checkpoint is busy; room purge cannot be acknowledged".to_string(),
            );
        }
        if self.has_local_room_state(room_id)? {
            return Err(
                "room-owned MLS rows remain after purge; refusing acknowledgement".to_string(),
            );
        }
        Ok(deleted_rows)
    }

    /// Detects any persisted legacy state owned by a room. GroupId is
    /// derived from room_id bytes in this client; any matching provider/client
    /// row blocks first-time provisioning until migration has moved that state.
    pub fn has_local_room_state(&self, room_id: &str) -> Result<bool, String> {
        if room_id.trim().is_empty() || room_id.len() > 255 || room_id.chars().any(char::is_control)
        {
            return Err("invalid room ID for legacy MLS state check".to_string());
        }
        if self.groups.contains_key(room_id) {
            return Ok(true);
        }
        let transaction = self
            .meta
            .unchecked_transaction()
            .map_err(|error| format!("begin legacy room-state check: {error}"))?;
        let mut statement = transaction
            .prepare(
                "SELECT name FROM sqlite_master
                 WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
                 ORDER BY name",
            )
            .map_err(|error| format!("prepare legacy room-state table scan: {error}"))?;
        let names = statement
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|error| format!("query legacy room-state tables: {error}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("read legacy room-state tables: {error}"))?;
        drop(statement);

        for name in names {
            let quoted = format!("\"{}\"", name.replace('"', "\"\""));
            let mut columns_statement = transaction
                .prepare(&format!("PRAGMA table_info({quoted})"))
                .map_err(|error| format!("inspect legacy room-state table {name}: {error}"))?;
            let columns = columns_statement
                .query_map([], |row| row.get::<_, String>(1))
                .map_err(|error| format!("query legacy room-state columns {name}: {error}"))?
                .collect::<Result<HashSet<_>, _>>()
                .map_err(|error| format!("read legacy room-state columns {name}: {error}"))?;
            drop(columns_statement);

            let exists_sql = if columns.contains("group_id") {
                Some(format!(
                    "SELECT EXISTS(SELECT 1 FROM {quoted} WHERE group_id IN (?1, ?2))"
                ))
            } else if columns.contains("room_id") {
                Some(format!(
                    "SELECT EXISTS(SELECT 1 FROM {quoted} WHERE room_id = ?1)"
                ))
            } else {
                None
            };
            if let Some(sql) = exists_sql {
                let exists: bool = if columns.contains("group_id") {
                    let provider_group_id =
                        serde_json::to_vec(&GroupId::from_slice(room_id.as_bytes())).map_err(
                            |error| format!("encode OpenMLS GroupId for room-state check: {error}"),
                        )?;
                    transaction.query_row(
                        &sql,
                        rusqlite::params![room_id.as_bytes(), provider_group_id],
                        |row| row.get(0),
                    )
                } else {
                    transaction.query_row(&sql, [room_id], |row| row.get(0))
                }
                .map_err(|error| format!("check legacy room state in {name}: {error}"))?;
                if exists {
                    transaction
                        .commit()
                        .map_err(|error| format!("finish legacy room-state check: {error}"))?;
                    return Ok(true);
                }
            }
        }
        transaction
            .commit()
            .map_err(|error| format!("finish legacy room-state check: {error}"))?;
        Ok(false)
    }

    /// Returns a metadata-only inventory of every persisted table. No row values,
    /// MLS secrets, credentials, message bodies, or key material are exported.
    /// This is the first migration-planning primitive; it deliberately does not
    /// infer room ownership for provider records whose keys are not room-scoped.
    pub fn storage_inventory_json(&self) -> Result<String, String> {
        let transaction = self
            .meta
            .unchecked_transaction()
            .map_err(|error| format!("begin consistent MLS storage inventory: {error}"))?;
        let mut statement = transaction
            .prepare(
                "SELECT name FROM sqlite_master
                 WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
                 ORDER BY name",
            )
            .map_err(|error| format!("prepare MLS storage inventory: {error}"))?;
        let names = statement
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|error| format!("query MLS storage inventory: {error}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("read MLS storage inventory: {error}"))?;
        drop(statement);

        let mut tables = Vec::with_capacity(names.len());
        for name in names {
            // Identifiers originate from sqlite_master, not from a caller.
            let quoted = format!("\"{}\"", name.replace('"', "\"\""));
            let count_sql = format!("SELECT COUNT(*) FROM {quoted}");
            let row_count: i64 = transaction
                .query_row(&count_sql, [], |row| row.get(0))
                .map_err(|error| format!("count MLS storage table {name}: {error}"))?;
            let pragma_sql = format!("PRAGMA table_info({quoted})");
            let mut columns_statement = transaction
                .prepare(&pragma_sql)
                .map_err(|error| format!("inspect MLS storage table {name}: {error}"))?;
            let columns = columns_statement
                .query_map([], |row| row.get::<_, String>(1))
                .map_err(|error| format!("read MLS storage columns {name}: {error}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("collect MLS storage columns {name}: {error}"))?;
            tables.push(json!({
                "name": name,
                "rowCount": row_count,
                "columns": columns
            }));
        }
        transaction
            .commit()
            .map_err(|error| format!("finish consistent MLS storage inventory: {error}"))?;
        serde_json::to_string(&json!({
            "formatVersion": 1,
            "metadataOnly": true,
            "tables": tables
        }))
        .map_err(|error| format!("serialize MLS storage inventory: {error}"))
    }

    /// Read-only, versioned schema and ownership inventory for migration planning.
    /// Column names are evidence candidates only; they never prove row ownership.
    pub fn migration_ownership_inventory_json(&self) -> Result<String, String> {
        let transaction = self
            .meta
            .unchecked_transaction()
            .map_err(|error| format!("begin MLS ownership inventory: {error}"))?;
        let mut room_statement = transaction
            .prepare("SELECT room_id FROM client_rooms ORDER BY room_id")
            .map_err(|error| format!("prepare MLS room ownership inventory: {error}"))?;
        let rooms = room_statement
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|error| format!("query MLS room ownership inventory: {error}"))?
            .collect::<Result<HashSet<_>, _>>()
            .map_err(|error| format!("read MLS room ownership inventory: {error}"))?;
        drop(room_statement);

        // OpenMLS' JsonCodec stores GroupId keys as serde_json bytes, while
        // InOne migration receipts/manifests store the same room ID as raw UTF-8.
        // Resolve both reviewed encodings against the authenticated local room
        // inventory. A byte representation that collides across rooms is
        // deliberately ambiguous and can never prove ownership.
        let mut group_id_room_lookup = HashMap::<Vec<u8>, String>::new();
        let mut ambiguous_group_id_encodings = HashSet::<Vec<u8>>::new();
        for room_id in &rooms {
            let provider_group_id = serde_json::to_vec(&GroupId::from_slice(room_id.as_bytes()))
                .map_err(|error| {
                    format!("encode current OpenMLS GroupId for ownership inventory: {error}")
                })?;
            for encoded in [room_id.as_bytes().to_vec(), provider_group_id] {
                if let Some(existing_room) = group_id_room_lookup.get(&encoded) {
                    if existing_room != room_id {
                        ambiguous_group_id_encodings.insert(encoded.clone());
                    }
                } else {
                    group_id_room_lookup.insert(encoded, room_id.clone());
                }
            }
        }

        let mut names_statement = transaction
            .prepare(
                "SELECT name FROM sqlite_master
                 WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
                 ORDER BY name",
            )
            .map_err(|error| format!("prepare MLS ownership table inventory: {error}"))?;
        let names = names_statement
            .query_map([], |row| row.get::<_, String>(0))
            .map_err(|error| format!("query MLS ownership table inventory: {error}"))?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|error| format!("read MLS ownership table inventory: {error}"))?;
        drop(names_statement);

        let source_key_manifest_tables = names
            .iter()
            .filter(|name| legacy_migration_source_key_metadata_table(name))
            .count();
        if source_key_manifest_tables == 1 {
            return Err(
                "source encryption-key ownership manifest schema is incomplete".to_string(),
            );
        }
        if source_key_manifest_tables == 2 {
            validate_source_key_manifest_schema(&transaction)?;
            if !names.iter().any(|name| name == "openmls_encryption_keys") {
                let orphaned_key_rows: i64 = transaction
                    .query_row(
                        "SELECT
                            (SELECT COUNT(*) FROM inone_legacy_source_key_ownership)
                            + (SELECT COUNT(*) FROM inone_legacy_source_key_manifests
                               WHERE imported_key_count != 0)",
                        [],
                        |row| row.get(0),
                    )
                    .map_err(|error| format!("verify empty source key manifests: {error}"))?;
                let invalid_manifests = count_invalid_source_key_manifests(&transaction, &rooms)?;
                if orphaned_key_rows != 0 || invalid_manifests != 0 {
                    return Err("source key manifests are orphaned or invalid while the OpenMLS key table is missing".to_string());
                }
            }
        }

        let mut tables = Vec::new();
        let mut ownership = Vec::new();
        for name in names {
            let quoted = format!("\"{}\"", name.replace('"', "\"\""));
            let create_sql: Option<String> = transaction
                .query_row(
                    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?1",
                    [&name],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|error| format!("read schema SQL for {name}: {error}"))?;

            let mut columns_statement = transaction
                .prepare(&format!("PRAGMA table_xinfo({quoted})"))
                .map_err(|error| format!("inspect ownership columns for {name}: {error}"))?;
            let column_rows = columns_statement
                .query_map([], |row| {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, i64>(3)?,
                        row.get::<_, Option<String>>(4)?,
                        row.get::<_, i64>(5)?,
                        row.get::<_, i64>(6)?,
                    ))
                })
                .map_err(|error| format!("query ownership columns for {name}: {error}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("read ownership columns for {name}: {error}"))?;
            drop(columns_statement);
            let columns: HashSet<String> =
                column_rows.iter().map(|column| column.1.clone()).collect();
            let column_metadata: Vec<Value> = column_rows
                .iter()
                .map(
                    |(
                        cid,
                        column_name,
                        declared_type,
                        not_null,
                        default_value,
                        primary_key,
                        hidden,
                    )| {
                        json!({
                            "cid": cid,
                            "name": column_name,
                            "declaredType": declared_type,
                            "notNull": not_null != &0,
                            "defaultValue": default_value,
                            "primaryKeyOrdinal": primary_key,
                            "hidden": hidden
                        })
                    },
                )
                .collect();

            let mut indexes_statement = transaction
                .prepare(&format!("PRAGMA index_list({quoted})"))
                .map_err(|error| format!("inspect indexes for {name}: {error}"))?;
            let index_rows = indexes_statement
                .query_map([], |row| {
                    Ok((
                        row.get::<_, i64>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, i64>(2)?,
                        row.get::<_, String>(3)?,
                        row.get::<_, i64>(4)?,
                    ))
                })
                .map_err(|error| format!("query indexes for {name}: {error}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("read indexes for {name}: {error}"))?;
            drop(indexes_statement);
            let mut indexes = Vec::new();
            for (sequence, index_name, unique, origin, partial) in index_rows {
                let index_quoted = format!("\"{}\"", index_name.replace('"', "\"\""));
                let mut index_info_statement = transaction
                    .prepare(&format!("PRAGMA index_xinfo({index_quoted})"))
                    .map_err(|error| format!("inspect index {index_name}: {error}"))?;
                let index_columns = index_info_statement
                    .query_map([], |row| {
                        Ok(json!({
                            "sequence": row.get::<_, i64>(0)?,
                            "columnId": row.get::<_, i64>(1)?,
                            "name": row.get::<_, Option<String>>(2)?,
                            "descending": row.get::<_, i64>(3)? != 0,
                            "collation": row.get::<_, Option<String>>(4)?,
                            "isKeyColumn": row.get::<_, i64>(5)? != 0
                        }))
                    })
                    .map_err(|error| format!("query index columns for {index_name}: {error}"))?
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|error| format!("read index columns for {index_name}: {error}"))?;
                drop(index_info_statement);
                indexes.push(json!({
                    "sequence": sequence,
                    "name": index_name,
                    "unique": unique != 0,
                    "origin": origin,
                    "partial": partial != 0,
                    "columns": index_columns
                }));
            }

            let mut foreign_keys_statement = transaction
                .prepare(&format!("PRAGMA foreign_key_list({quoted})"))
                .map_err(|error| format!("inspect foreign keys for {name}: {error}"))?;
            let foreign_keys = foreign_keys_statement
                .query_map([], |row| {
                    Ok(json!({
                        "id": row.get::<_, i64>(0)?,
                        "sequence": row.get::<_, i64>(1)?,
                        "referencedTable": row.get::<_, String>(2)?,
                        "fromColumn": row.get::<_, Option<String>>(3)?,
                        "toColumn": row.get::<_, Option<String>>(4)?,
                        "onUpdate": row.get::<_, String>(5)?,
                        "onDelete": row.get::<_, String>(6)?,
                        "match": row.get::<_, String>(7)?
                    }))
                })
                .map_err(|error| format!("query foreign keys for {name}: {error}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("read foreign keys for {name}: {error}"))?;
            drop(foreign_keys_statement);

            let mut triggers_statement = transaction
                .prepare(
                    "SELECT name, sql FROM sqlite_master
                     WHERE type = 'trigger' AND tbl_name = ?1
                     ORDER BY name",
                )
                .map_err(|error| format!("inspect triggers for {name}: {error}"))?;
            let triggers = triggers_statement
                .query_map([&name], |row| {
                    Ok(json!({
                        "name": row.get::<_, String>(0)?,
                        "sql": row.get::<_, Option<String>>(1)?
                    }))
                })
                .map_err(|error| format!("query triggers for {name}: {error}"))?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|error| format!("read triggers for {name}: {error}"))?;
            drop(triggers_statement);

            let row_count: i64 = transaction
                .query_row(&format!("SELECT COUNT(*) FROM {quoted}"), [], |row| {
                    row.get(0)
                })
                .map_err(|error| format!("count rows for {name}: {error}"))?;

            let ownership_candidate = if columns.contains("group_id") {
                "group_id_column_only"
            } else if columns.contains("room_id") {
                "room_id_column_only"
            } else {
                "no_room_or_group_column"
            };
            let schema_shape = json!({
                "createSql": create_sql,
                "columns": column_metadata,
                "indexes": indexes,
                "foreignKeys": foreign_keys,
                "triggers": triggers
            });
            let schema_bytes = serde_json::to_vec(&schema_shape)
                .map_err(|error| format!("serialize schema fingerprint for {name}: {error}"))?;
            let schema_digest = Sha256::digest(&schema_bytes);
            let schema_fingerprint = schema_digest
                .iter()
                .map(|byte| format!("{byte:02x}"))
                .collect::<String>();
            let declared_columns = column_rows
                .iter()
                .map(|column| (column.1.clone(), column.2.trim().to_ascii_uppercase()))
                .collect::<Vec<_>>();
            let schema_supported = legacy_migration_schema_supported(&name, &columns)
                && legacy_migration_schema_types_supported(&name, &declared_columns);
            tables.push(json!({
                "table": name.clone(),
                "rowCount": row_count,
                "schemaFingerprint": schema_fingerprint,
                "ownershipCandidate": ownership_candidate,
                "schemaSupported": schema_supported,
                "ownershipProven": false,
                "schema": schema_shape
            }));

            if row_count == 0 {
                ownership.push(json!({
                    "table": name.clone(),
                    "scope": if schema_supported { "empty_known" } else { "empty_unclassified" },
                    "rowCount": 0,
                    "ownershipProven": schema_supported,
                    "evidence": if schema_supported {
                        "empty table matches an explicitly supported client/OpenMLS schema"
                    } else {
                        "empty table has no reviewed schema classification"
                    }
                }));
                continue;
            }

            // Migration manifests are metadata, not room-owned provider rows.
            // Their group_id binds the manifest to a migration record but does
            // not make the manifest itself part of the room's purgeable state.
            // Keep this classification ahead of the generic group_id branch.
            if legacy_migration_source_key_metadata_table(&name) && schema_supported {
                ownership.push(json!({
                    "table": name.clone(),
                    "scope": "migration_metadata",
                    "rowCount": row_count,
                    "ownershipProven": true,
                    "evidence": "migration-bound source key metadata; schema and key-count integrity are verified against the OpenMLS provider inventory"
                }));
                continue;
            }

            if columns.contains("group_id") {
                let sql = format!(
                    "SELECT typeof(group_id), group_id, COUNT(*) FROM {quoted} GROUP BY group_id"
                );
                let mut statement = transaction
                    .prepare(&sql)
                    .map_err(|error| format!("prepare group ownership for {name}: {error}"))?;
                let rows = statement
                    .query_map([], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, SqlValue>(1)?,
                            row.get::<_, i64>(2)?,
                        ))
                    })
                    .map_err(|error| format!("query group ownership for {name}: {error}"))?;
                for row in rows {
                    let (storage_type, group_id_value, row_count) =
                        row.map_err(|error| format!("read group ownership for {name}: {error}"))?;
                    let group_id = match (storage_type.as_str(), group_id_value) {
                        ("blob", SqlValue::Blob(bytes)) => bytes,
                        _ => {
                            ownership.push(json!({
                                "table": name.clone(),
                                "scope": "unclassified_group_id_type",
                                "rowCount": row_count,
                                "ownershipProven": false,
                                "evidence": "group_id is not stored as a non-null BLOB"
                            }));
                            continue;
                        }
                    };
                    let room_id = if ambiguous_group_id_encodings.contains(&group_id) {
                        None
                    } else {
                        group_id_room_lookup.get(&group_id).cloned()
                    };
                    let known_room = room_id.is_some();
                    let group_id_hex = group_id
                        .iter()
                        .map(|byte| format!("{byte:02x}"))
                        .collect::<String>();
                    ownership.push(json!({
                        "table": name.clone(),
                        "scope": if known_room && schema_supported { "room" } else { "unmapped_group" },
                        "roomId": if known_room && schema_supported { room_id } else { None::<String> },
                        "groupIdHex": if known_room && schema_supported { None::<String> } else { Some(group_id_hex) },
                        "rowCount": row_count,
                        "ownershipProven": known_room && schema_supported,
                        "evidence": if known_room && schema_supported {
                            "group_id matches a unique known room using a reviewed raw or canonical OpenMLS JSON encoding"
                        } else if ambiguous_group_id_encodings.contains(&group_id) {
                            "group_id encoding collides across known rooms"
                        } else {
                            "group_id is not mapped to a known room or the table schema is unsupported"
                        }
                    }));
                }
            } else if columns.contains("room_id") {
                let sql = format!(
                    "SELECT typeof(room_id), room_id, COUNT(*) FROM {quoted} GROUP BY room_id"
                );
                let mut statement = transaction
                    .prepare(&sql)
                    .map_err(|error| format!("prepare room ownership for {name}: {error}"))?;
                let rows = statement
                    .query_map([], |row| {
                        Ok((
                            row.get::<_, String>(0)?,
                            row.get::<_, SqlValue>(1)?,
                            row.get::<_, i64>(2)?,
                        ))
                    })
                    .map_err(|error| format!("query room ownership for {name}: {error}"))?;
                for row in rows {
                    let (storage_type, room_id_value, row_count) =
                        row.map_err(|error| format!("read room ownership for {name}: {error}"))?;
                    let room_id = match (storage_type.as_str(), room_id_value) {
                        ("text", SqlValue::Text(value)) => value,
                        _ => {
                            ownership.push(json!({
                                "table": name.clone(),
                                "scope": "unclassified_room_id_type",
                                "rowCount": row_count,
                                "ownershipProven": false,
                                "evidence": "room_id is not stored as non-null TEXT"
                            }));
                            continue;
                        }
                    };
                    let known_room = rooms.contains(&room_id);
                    ownership.push(json!({
                        "table": name.clone(),
                        "scope": if known_room && schema_supported { "room" } else { "unmapped_room" },
                        "roomId": room_id,
                        "rowCount": row_count,
                        "ownershipProven": known_room && schema_supported,
                        "evidence": if known_room && schema_supported {
                            "supported client table explicitly stores the owning room_id"
                        } else {
                            "room_id is not mapped to a known room or the table schema is unsupported"
                        }
                    }));
                }
            } else if name == "client_processed" && schema_supported {
                let processed_ids = transaction
                    .prepare("SELECT event_id FROM client_processed ORDER BY event_id")
                    .map_err(|error| format!("prepare processed-event IDs for {name}: {error}"))?
                    .query_map([], |row| row.get::<_, String>(0))
                    .map_err(|error| format!("query processed-event IDs for {name}: {error}"))?
                    .collect::<Result<Vec<_>, _>>()
                    .map_err(|error| format!("read processed-event IDs for {name}: {error}"))?;
                for event_id in processed_ids {
                    let mut owner_statement = transaction
                        .prepare(
                            "SELECT room_id FROM client_inbox WHERE event_id = ?1
                             UNION
                             SELECT room_id FROM client_undecryptable WHERE event_id = ?1
                             UNION
                             SELECT room_id FROM client_attachments WHERE event_id = ?1
                             UNION
                             SELECT room_id FROM client_processed_room_owners WHERE event_id = ?1",
                        )
                        .map_err(|error| {
                            format!("prepare processed-event owner lookup: {error}")
                        })?;
                    let owners = owner_statement
                        .query_map([&event_id], |row| row.get::<_, String>(0))
                        .map_err(|error| format!("query processed-event owner lookup: {error}"))?
                        .collect::<Result<HashSet<_>, _>>()
                        .map_err(|error| format!("read processed-event owner lookup: {error}"))?;
                    drop(owner_statement);
                    let owner = (owners.len() == 1)
                        .then(|| owners.iter().next().cloned())
                        .flatten();
                    let proven = owner
                        .as_ref()
                        .is_some_and(|room_id| rooms.contains(room_id));
                    ownership.push(json!({
                        "table": name.clone(),
                        "scope": if proven { "room" } else { "unclassified_processed_event" },
                        "roomId": if proven { owner } else { None::<String> },
                        "rowCount": 1,
                        "ownershipProven": proven,
                        "evidence": if proven {
                            "processed event ID resolves to exactly one room across inbox, undecryptable, attachment and explicit processed-owner records"
                        } else {
                            "processed event ID has no unique room owner in durable event records"
                        }
                    }));
                }
            } else if legacy_migration_account_global_table(&name) && schema_supported {
                ownership.push(json!({
                    "table": name.clone(),
                    "scope": "account_global",
                    "rowCount": row_count,
                    "ownershipProven": true,
                    "evidence": "explicitly allowlisted account/device metadata, device-global OpenMLS KeyPackage inventory, or signing identity; retained outside room migration"
                }));
            } else if name == "openmls_encryption_keys" && schema_supported {
                append_source_encryption_key_ownership_inventory(
                    &transaction,
                    &rooms,
                    &mut ownership,
                )?;
            } else if legacy_migration_unassigned_key_table(&name) && schema_supported {
                ownership.push(json!({
                    "table": name.clone(),
                    "scope": "unassigned_key_material",
                    "rowCount": row_count,
                    "ownershipProven": false,
                    "evidence": "unassigned OpenMLS key material has no proven room assignment and blocks destructive source cleanup"
                }));
            } else {
                ownership.push(json!({
                    "table": name.clone(),
                    "scope": "unclassified",
                    "rowCount": row_count,
                    "ownershipProven": false,
                    "evidence": "non-empty table has no reviewed room or account-global ownership rule"
                }));
            }
        }

        let user_version: i64 = transaction
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .map_err(|error| format!("read MLS database user_version: {error}"))?;
        let mut foreign_key_check_statement = transaction
            .prepare("PRAGMA foreign_key_check")
            .map_err(|error| format!("prepare MLS foreign key check: {error}"))?;
        let foreign_key_rows = foreign_key_check_statement
            .query_map([], |row| {
                Ok(json!({
                    "table": row.get::<_, String>(0)?,
                    "rowId": row.get::<_, Option<i64>>(1)?,
                    "parentTable": row.get::<_, String>(2)?,
                    "foreignKeyId": row.get::<_, i64>(3)?
                }))
            })
            .map_err(|error| format!("query MLS foreign key check: {error}"))?;
        let mut foreign_key_violation_count = 0u64;
        let mut foreign_key_violations = Vec::new();
        for row in foreign_key_rows {
            let violation = row.map_err(|error| format!("read MLS foreign key check: {error}"))?;
            foreign_key_violation_count = foreign_key_violation_count.saturating_add(1);
            if foreign_key_violations.len() < 50 {
                foreign_key_violations.push(violation);
            }
        }
        drop(foreign_key_check_statement);

        let mut room_ids = rooms.into_iter().collect::<Vec<_>>();
        room_ids.sort();
        for table in &mut tables {
            let table_name = table
                .get("table")
                .and_then(Value::as_str)
                .ok_or_else(|| "ownership table report has no table name".to_string())?;
            let expected_rows = table
                .get("rowCount")
                .and_then(Value::as_u64)
                .ok_or_else(|| "ownership table report has an invalid row count".to_string())?;
            let entries: Vec<&Value> = ownership
                .iter()
                .filter(|entry| entry.get("table").and_then(Value::as_str) == Some(table_name))
                .collect();
            let classified_rows = entries.iter().try_fold(0u64, |total, entry| {
                total.checked_add(entry.get("rowCount").and_then(Value::as_u64)?)
            });
            let proven = table.get("schemaSupported").and_then(Value::as_bool) == Some(true)
                && entries.iter().all(|entry| {
                    entry.get("ownershipProven").and_then(Value::as_bool) == Some(true)
                })
                && classified_rows == Some(expected_rows)
                && !entries.is_empty();
            table["ownershipProven"] = json!(proven);
        }
        let classification_complete = tables.iter().all(|table| {
            table.get("schemaSupported").and_then(Value::as_bool) == Some(true)
                && table.get("ownershipProven").and_then(Value::as_bool) == Some(true)
        });
        let safe_to_partition = classification_complete
            && foreign_key_violation_count == 0
            && foreign_key_violations.is_empty();
        let table_count = tables.len();
        transaction
            .commit()
            .map_err(|error| format!("finish MLS ownership inventory: {error}"))?;
        serde_json::to_string(&json!({
            "formatVersion": 2,
            "databaseUserVersion": user_version,
            "roomIds": room_ids,
            "tableCount": table_count,
            "tables": tables,
            "ownership": ownership,
            "foreignKeyViolationCount": foreign_key_violation_count,
            "foreignKeyViolationSample": foreign_key_violations,
            "classificationComplete": classification_complete,
            "safeToPartition": safe_to_partition
        }))
        .map_err(|error| format!("serialize MLS ownership inventory: {error}"))
    }

    /// Вызов API. Если токен доступа истёк, токен обновляется и запрос повторяется один раз.
    fn call(&self, method: &str, path: &str, body: Option<Value>) -> Result<Value, String> {
        let attempted_token = Zeroizing::new(self.tokens.lock().map_err(text)?.0.clone());
        match request(
            &self.agent,
            &self.base,
            attempted_token.as_str(),
            method,
            path,
            body.clone(),
        ) {
            Err(error) if classify_api_failure(&error).code.as_deref() == Some("token_expired") => {
                self.renew_after_rejection(Some(attempted_token.as_str()))?;
                self.call_once(method, path, body)
            }
            other => other,
        }
    }

    fn call_once(&self, method: &str, path: &str, body: Option<Value>) -> Result<Value, String> {
        let token = Zeroizing::new(self.tokens.lock().map_err(text)?.0.clone());
        request(&self.agent, &self.base, token.as_str(), method, path, body)
    }

    fn same_origin_url(&self, raw_url: &str) -> Result<Url, String> {
        parse_signed_object_url(&self.base, raw_url)
    }

    /// Upload capability URLs are unauthenticated and never receive the bearer token.
    fn upload_signed_bytes(&self, raw_url: &str, ciphertext: &[u8]) -> Result<(), String> {
        let url = self.same_origin_url(raw_url)?;
        match self
            .agent
            .put(url.as_str())
            .set("content-type", "application/octet-stream")
            .send_bytes(ciphertext)
        {
            Ok(_) => Ok(()),
            Err(ureq::Error::Status(code, response)) => Err(format!(
                "signed upload -> {code} {}",
                response.into_string().unwrap_or_default()
            )),
            Err(error) => Err(format!("сеть: {error}")),
        }
    }

    /// Download capability URLs are device-bound and require the active bearer token.
    fn download_signed_bytes(&self, raw_url: &str, max_bytes: u64) -> Result<Vec<u8>, String> {
        let url = self.same_origin_url(raw_url)?;
        for attempt in 0..2 {
            let token = Zeroizing::new(self.tokens.lock().map_err(text)?.0.clone());
            let authorization = Zeroizing::new(format!("Bearer {}", token.as_str()));
            let response = self
                .agent
                .get(url.as_str())
                .set("authorization", authorization.as_str())
                .call();
            match response {
                Ok(response) => {
                    let mut bytes = Vec::new();
                    response
                        .into_reader()
                        .take(max_bytes.saturating_add(1))
                        .read_to_end(&mut bytes)
                        .map_err(text)?;
                    if bytes.len() as u64 > max_bytes {
                        return Err("signed file download exceeded the manifest ciphertext size"
                            .to_string());
                    }
                    return Ok(bytes);
                }
                Err(ureq::Error::Status(401, response)) if attempt == 0 => {
                    let _ = response.into_string();
                    self.renew()?;
                }
                Err(ureq::Error::Status(code, response)) => {
                    return Err(format!(
                        "signed download -> {code} {}",
                        response.into_string().unwrap_or_default()
                    ));
                }
                Err(error) => return Err(format!("сеть: {error}")),
            }
        }
        Err("signed download remained unauthorized after token refresh".to_string())
    }

    fn reserve_attachment_upload(
        &self,
        room_id: &str,
        ciphertext: &[u8],
    ) -> Result<(String, String), String> {
        let response = self.call(
            "POST",
            "/files",
            Some(json!({
                "kind": "file",
                "size": ciphertext.len(),
                "sha256": attachment_crypto::sha256_hex(ciphertext),
                "roomId": room_id,
            })),
        )?;
        let file_id = response
            .get("fileId")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or("file reservation did not return fileId")?
            .to_string();
        let upload_url = response
            .get("uploadUrl")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or("file reservation did not return uploadUrl")?
            .to_string();
        self.same_origin_url(&upload_url)?;
        Ok((file_id, upload_url))
    }

    /// Rotates the refresh token and persists the complete replacement before updating memory.
    fn renew(&self) -> Result<(), String> {
        self.renew_after_rejection(None)
    }

    /// A 401-triggered refresh is skipped when another organization client has
    /// already rotated the rejected access token while this request was in flight.
    fn renew_after_rejection(&self, rejected_access_token: Option<&str>) -> Result<(), String> {
        let mut tokens = self.tokens.lock().map_err(text)?;
        if tokens.1.is_empty() {
            return Err("сессия MLS завершена; требуется повторный вход".to_string());
        }
        if rejected_access_token.is_some_and(|rejected| tokens.0 != rejected) {
            return Ok(());
        }
        if let (Some(store), Some(identity)) = (
            self.session_store.as_ref(),
            self.session_identity.as_deref(),
        ) {
            if let Some(serialized) = store.load_account_session_tokens(identity)? {
                let serialized = Zeroizing::new(serialized);
                let latest = deserialize_session_tokens(serialized.as_slice())?;
                if latest.1 != tokens.1 || latest.0 != tokens.0 {
                    *tokens = latest;
                }
            }
        }
        if rejected_access_token.is_some_and(|rejected| tokens.0 != rejected) {
            return Ok(());
        }
        let refresh = Zeroizing::new(tokens.1.clone());
        let mut response = request(
            &self.agent,
            &self.base,
            "",
            "POST",
            "/token/refresh",
            Some(json!({ "refreshToken": refresh.as_str() })),
        )?;
        let next_pair = (|| -> Result<SessionTokens, String> {
            Ok(SessionTokens(
                response["token"]
                    .as_str()
                    .ok_or("сервер не вернул токен")?
                    .to_string(),
                response["refreshToken"]
                    .as_str()
                    .ok_or("сервер не вернул токен обновления")?
                    .to_string(),
            ))
        })();
        zeroize_json_value(&mut response);
        let next_pair = next_pair?;
        // The protected account/device store is canonical and shared by every organization
        // client. Persist there before updating the in-memory coordinator or DB cache.
        if let (Some(store), Some(identity)) = (
            self.session_store.as_ref(),
            self.session_identity.as_deref(),
        ) {
            let serialized = serialize_session_tokens(&next_pair)?;
            store.save_account_session_tokens(identity, serialized.as_slice())?;
            // Protected storage is authoritative. Keep the live coordinator on the
            // rotated pair even if updating the legacy per-database cache subsequently fails.
            *tokens = SessionTokens(next_pair.0.clone(), next_pair.1.clone());
        }
        if self.persist_session_tokens_in_database {
            store_session_tokens(&self.meta, &next_pair)?;
        }
        *tokens = next_pair;
        Ok(())
    }

    pub fn access_token_snapshot(&self) -> Result<String, String> {
        let tokens = self.tokens.lock().map_err(text)?;
        if tokens.0.is_empty() {
            return Err("сессия MLS завершена; требуется повторный вход".to_string());
        }
        Ok(tokens.0.clone())
    }

    pub fn refresh_session(&self) -> Result<String, String> {
        self.renew()?;
        self.access_token_snapshot()
    }

    /// Logout always clears the persisted and in-memory token pair, even if the server is offline.
    pub fn logout(&self) -> Result<(), String> {
        if !self.persist_session_tokens_in_database {
            return Err(
                "organization MLS clients cannot terminate the shared account session; close the organization client instead"
                    .to_string(),
            );
        }
        let server_result = match self.call("POST", "/logout", Some(json!({}))) {
            Ok(mut response) => {
                zeroize_json_value(&mut response);
                Ok(())
            }
            Err(error) => Err(error),
        };
        let database_result = self
            .meta
            .execute("DELETE FROM client_meta WHERE key = 'session_tokens'", [])
            .map(|_| ())
            .map_err(text);
        let protected_result = match (
            self.session_store.as_ref(),
            self.session_identity.as_deref(),
        ) {
            (Some(store), Some(identity)) => store.delete_account_session_tokens(identity),
            _ => Ok(()),
        };
        let local_result = match (database_result, protected_result) {
            (Ok(()), Ok(())) => Ok(()),
            (Err(error), Ok(())) | (Ok(()), Err(error)) => Err(error),
            (Err(database), Err(protected)) => Err(format!(
                "{database}; protected session cleanup: {protected}"
            )),
        };
        let empty = SessionTokens(String::new(), String::new());
        match self.tokens.lock() {
            Ok(mut tokens) => *tokens = empty,
            Err(poisoned) => *poisoned.into_inner() = empty,
        }
        match (server_result, local_result) {
            (Ok(()), Ok(())) => Ok(()),
            (Err(server), Ok(())) => Err(format!(
                "ошибка выхода на сервере; локальные токены очищены: {server}"
            )),
            (Ok(()), Err(local)) => Err(format!(
                "выход на сервере выполнен; не удалось удалить локальные токены: {local}"
            )),
            (Err(server), Err(local)) => Err(format!(
                "ошибка выхода на сервере: {server}; не удалось удалить локальные токены: {local}"
            )),
        }
    }

    /// Идентификатор этого устройства на сервере.
    pub fn device_id(&self) -> &str {
        &self.device_id
    }

    /// Участники группы по протоколу, по пользователям (устройства объединяются).
    fn mls_users(&self, room_id: &str) -> Result<std::collections::BTreeSet<String>, String> {
        Ok(self
            .members_of(room_id)?
            .into_iter()
            .filter_map(|id| id.rsplit_once('/').map(|(user, _)| user.to_string()))
            .collect())
    }

    /// Участники комнаты по серверу. Если сервер больше не считает устройство участником, список пуст.
    fn server_users(&self, room_id: &str) -> Result<std::collections::BTreeSet<String>, String> {
        let body = match self.call(
            "GET",
            &format!("/rooms/{}/members", urlencoding::encode(room_id)),
            None,
        ) {
            Ok(body) => body,
            Err(e) if e.contains("not a member") => return Ok(std::collections::BTreeSet::new()),
            Err(e) => return Err(e),
        };
        let list = body["members"]
            .as_array()
            .ok_or("ответ без списка участников")?;
        list.iter()
            .map(|m| {
                m.as_str()
                    .map(str::to_string)
                    .ok_or_else(|| "участник не строка".to_string())
            })
            .collect()
    }

    /// Сверка состава (аудит, P0.2): сервер и протокол должны называть одних и тех же участников.
    /// Расхождение фиксируется и приостанавливает отправку в комнату до выравнивания.
    fn check_consistency(&mut self, room_id: &str) -> Result<(), String> {
        let mls = self.mls_users(room_id)?;
        let server = self.server_users(room_id)?;
        if mls == server {
            let recovery_required: bool = self.meta.query_row(
                "SELECT EXISTS(SELECT 1 FROM client_desync WHERE room_id = ?1 AND reason LIKE 'RecoveryRequired:%')",
                [room_id],
                |row| row.get(0),
            ).map_err(text)?;
            if !recovery_required {
                self.meta
                    .execute("DELETE FROM client_desync WHERE room_id = ?1", [room_id])
                    .map_err(text)?;
            }
            return Ok(());
        }
        let only_server: Vec<&String> = server.difference(&mls).collect();
        let only_mls: Vec<&String> = mls.difference(&server).collect();
        let reason =
            format!("на сервере без группы: {only_server:?}; в группе без сервера: {only_mls:?}");
        self.meta
            .execute(
                "INSERT INTO client_desync (room_id, reason) VALUES (?1, ?2) ON CONFLICT(room_id) DO UPDATE SET reason = excluded.reason",
                [room_id, reason.as_str()],
            )
            .map_err(text)?;
        Ok(())
    }

    /// Пометка комнаты как требующей восстановления состояния (RecoveryRequired): отправка приостанавливается.
    fn record_desync(&mut self, room_id: &str, reason: &str) -> Result<(), String> {
        let durable_reason = if reason.starts_with("RecoveryRequired:") {
            reason.to_string()
        } else {
            format!("RecoveryRequired: {reason}")
        };
        self.meta
            .execute(
                "INSERT INTO client_desync (room_id, reason) VALUES (?1, ?2) ON CONFLICT(room_id) DO UPDATE SET reason = excluded.reason",
                [room_id, durable_reason.as_str()],
            )
            .map_err(text)?;
        self.clear_waiting_for_commit(room_id)?;
        Ok(())
    }

    fn set_waiting_for_commit(
        &mut self,
        room_id: &str,
        expected_epoch: u64,
        event_ids: &[String],
    ) -> Result<(), String> {
        let event_ids = serde_json::to_string(event_ids).map_err(text)?;
        let updated_at = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        self.meta.execute(
            "INSERT INTO client_waiting_for_commit (room_id, expected_epoch, event_ids, updated_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(room_id) DO UPDATE SET expected_epoch = excluded.expected_epoch, event_ids = excluded.event_ids, updated_at = excluded.updated_at",
            rusqlite::params![room_id, expected_epoch as i64, event_ids, updated_at],
        ).map_err(text)?;
        Ok(())
    }

    fn waiting_for_commit(&self, room_id: &str) -> Result<Option<(u64, String)>, String> {
        use rusqlite::OptionalExtension;
        self.meta.query_row(
            "SELECT expected_epoch, event_ids FROM client_waiting_for_commit WHERE room_id = ?1",
            [room_id],
            |row| Ok((row.get::<_, i64>(0)? as u64, row.get::<_, String>(1)?)),
        ).optional().map_err(text)
    }

    fn clear_waiting_for_commit(&mut self, room_id: &str) -> Result<(), String> {
        self.meta
            .execute(
                "DELETE FROM client_waiting_for_commit WHERE room_id = ?1",
                [room_id],
            )
            .map_err(text)?;
        Ok(())
    }

    fn quarantine_commit(
        &mut self,
        room_id: &str,
        epoch: u64,
        bytes: &[u8],
        reason: &str,
    ) -> Result<(), String> {
        let digest = self
            .provider
            .crypto()
            .hash(HashType::Sha2_256, bytes)
            .map_err(text)?;
        let commit_hash = hex_encode(&digest);
        let durable_reason =
            format!("RecoveryRequired: Commit epoch {epoch} quarantined: {reason}");
        let created_at = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        let tx = self.meta.unchecked_transaction().map_err(|error| {
            format!(
                "временная ошибка локального хранилища при карантине Commit: {}",
                text(error)
            )
        })?;
        tx.execute(
            "INSERT OR IGNORE INTO client_commit_quarantine (room_id, epoch, commit_hash, reason, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![room_id, epoch as i64, commit_hash, reason, created_at],
        ).map_err(|error| format!("временная ошибка локального хранилища при карантине Commit: {}", text(error)))?;
        tx.execute(
            "INSERT INTO client_desync (room_id, reason) VALUES (?1, ?2) ON CONFLICT(room_id) DO UPDATE SET reason = excluded.reason",
            [room_id, durable_reason.as_str()],
        ).map_err(|error| format!("временная ошибка локального хранилища при карантине Commit: {}", text(error)))?;
        tx.execute(
            "DELETE FROM client_waiting_for_commit WHERE room_id = ?1",
            [room_id],
        )
        .map_err(|error| {
            format!(
                "временная ошибка локального хранилища при карантине Commit: {}",
                text(error)
            )
        })?;
        tx.commit().map_err(|error| {
            format!(
                "временная ошибка локального хранилища при фиксации карантина Commit: {}",
                text(error)
            )
        })?;
        Ok(())
    }

    fn commit_is_quarantined(
        &self,
        room_id: &str,
        epoch: u64,
        bytes: &[u8],
    ) -> Result<Option<String>, String> {
        use rusqlite::OptionalExtension;
        let digest = self
            .provider
            .crypto()
            .hash(HashType::Sha2_256, bytes)
            .map_err(text)?;
        let commit_hash = hex_encode(&digest);
        self.meta.query_row(
            "SELECT reason FROM client_commit_quarantine WHERE room_id = ?1 AND epoch = ?2 AND commit_hash = ?3",
            rusqlite::params![room_id, epoch as i64, commit_hash],
            |row| row.get(0),
        ).optional().map_err(text)
    }

    pub fn quarantined_commit_reason(
        &self,
        room_id: &str,
        epoch: u64,
    ) -> Result<Option<String>, String> {
        use rusqlite::OptionalExtension;
        self.meta.query_row(
            "SELECT reason FROM client_commit_quarantine WHERE room_id = ?1 AND epoch = ?2 ORDER BY created_at LIMIT 1",
            rusqlite::params![room_id, epoch as i64],
            |row| row.get(0),
        ).optional().map_err(text)
    }

    /// Причина приостановки отправки в комнату, если она рассинхронизирована.
    pub fn desync_reason(&self, room_id: &str) -> Result<Option<String>, String> {
        use rusqlite::OptionalExtension;
        let desync: Option<String> = self
            .meta
            .query_row(
                "SELECT reason FROM client_desync WHERE room_id = ?1",
                [room_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(text)?;
        if desync
            .as_deref()
            .is_some_and(|reason| reason.starts_with("RecoveryRequired:"))
        {
            return Ok(desync);
        }
        if let Some((expected_epoch, event_ids)) = self.waiting_for_commit(room_id)? {
            return Ok(Some(format!("WaitingForCommit: ожидается Commit для эпохи {expected_epoch}; события {event_ids}")));
        }
        Ok(desync)
    }

    fn record_unreadable(
        &mut self,
        room_id: &str,
        event_id: &str,
        reason: &str,
    ) -> Result<(), String> {
        self.meta
            .execute("INSERT OR IGNORE INTO client_undecryptable (event_id, room_id, reason) VALUES (?1, ?2, ?3)", [event_id, room_id, reason])
            .map_err(text)?;
        Ok(())
    }

    /// Нечитаемые события с причинами (для поддержки и отладки): (событие, комната, причина).
    pub fn undecryptable(&self) -> Result<Vec<(String, String, String)>, String> {
        let mut stmt = self
            .meta
            .prepare("SELECT event_id, room_id, reason FROM client_undecryptable ORDER BY event_id")
            .map_err(text)?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })
            .map_err(text)?;
        rows.collect::<Result<Vec<_>, _>>().map_err(text)
    }

    fn mark_processed(&mut self, room_id: &str, event_id: &str) -> Result<(), String> {
        // Events from epochs before this member joined are intentionally not
        // exposed as inbox messages. Persist their room ownership separately so
        // migration and purge can classify the dedup marker without guessing.
        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        transaction
            .execute(
                "INSERT OR IGNORE INTO client_processed (event_id) VALUES (?1)",
                [event_id],
            )
            .map_err(text)?;
        transaction.execute(
            "INSERT OR IGNORE INTO client_processed_room_owners (event_id, room_id) VALUES (?1, ?2)",
            rusqlite::params![event_id, room_id],
        ).map_err(text)?;
        let owner: String = transaction
            .query_row(
                "SELECT room_id FROM client_processed_room_owners WHERE event_id = ?1",
                [event_id],
                |row| row.get(0),
            )
            .map_err(text)?;
        if owner != room_id {
            return Err("processed event is already bound to a different room".to_string());
        }
        transaction.commit().map_err(text)?;
        self.processed.insert(event_id.to_string());
        Ok(())
    }

    /// Публикует ключевые пакеты этого устройства (не больше 50 за раз).
    pub fn upload_key_packages(&mut self, count: usize) -> Result<(), String> {
        let mut packages = Vec::with_capacity(count);
        for _ in 0..count {
            let bundle = KeyPackage::builder()
                .build(
                    CIPHERSUITE,
                    &self.provider,
                    &self.signer,
                    self.credential.clone(),
                )
                .map_err(text)?;
            packages.push(
                B64.encode(
                    bundle
                        .key_package()
                        .tls_serialize_detached()
                        .map_err(text)?,
                ),
            );
        }
        self.call(
            "POST",
            "/mls/key-packages",
            Some(json!({ "packages": packages })),
        )?;
        Ok(())
    }

    /// Публикует резервный ключевой пакет: им приглашают, когда обычные закончились.
    pub fn upload_last_resort(&mut self) -> Result<(), String> {
        let bundle = KeyPackage::builder()
            .build(
                CIPHERSUITE,
                &self.provider,
                &self.signer,
                self.credential.clone(),
            )
            .map_err(text)?;
        let package = B64.encode(
            bundle
                .key_package()
                .tls_serialize_detached()
                .map_err(text)?,
        );
        self.call(
            "POST",
            "/mls/key-packages/last-resort",
            Some(json!({ "package": package })),
        )?;
        Ok(())
    }

    /// Сколько обычных ключевых пакетов осталось на сервере для этого устройства.
    pub fn available_key_packages(&self) -> Result<u64, String> {
        let r = self.call("GET", "/mls/key-packages/count", None)?;
        r["available"]
            .as_u64()
            .ok_or_else(|| "сервер не вернул счётчик".to_string())
    }

    /// Доводит запас обычных пакетов до `target` и обновляет резервный пакет.
    pub fn ensure_key_packages(&mut self, target: u64) -> Result<(), String> {
        let have = self.available_key_packages()?;
        if have < target {
            let need = (target - have).min(50) as usize;
            self.upload_key_packages(need)?;
        }
        self.upload_last_resort()
    }

    /// Создаёт комнату на сервере и группу MLS на этом устройстве (эпоха 0).
    pub fn create_room(&mut self, room_id: &str) -> Result<(), String> {
        self.ensure_writable()?;
        self.call(
            "POST",
            "/rooms",
            Some(json!({ "roomId": room_id, "members": [self.user_id] })),
        )?;
        // This API intentionally creates personal rooms only. Verify the server's
        // persisted ownership before writing any local MLS state; an unexpected
        // organization assignment must never land in the personal SQLCipher store.
        match self.room_storage_scope(room_id)? {
            RoomStorageScope::Personal => {}
            RoomStorageScope::Organization { .. } => {
                return Err(
                    "personal MLS room creation received an organization storage scope; refusing to write group state"
                        .to_string(),
                );
            }
        }
        let config = MlsGroupCreateConfig::builder()
            .ciphersuite(CIPHERSUITE)
            .use_ratchet_tree_extension(true)
            .max_past_epochs(MAX_PAST_EPOCHS)
            .build();
        let mls = MlsGroup::new_with_group_id(
            &self.provider,
            &self.signer,
            &config,
            GroupId::from_slice(room_id.as_bytes()),
            self.credential.clone(),
        )
        .map_err(text)?;
        self.meta
            .execute(
                "INSERT OR REPLACE INTO client_rooms (room_id, join_epoch) VALUES (?1, 0)",
                [room_id],
            )
            .map_err(text)?;
        self.groups
            .insert(room_id.to_string(), Group { mls, join_epoch: 0 });
        Ok(())
    }

    fn server_epoch(&self, room_id: &str) -> Result<u64, String> {
        let r = self.call(
            "GET",
            &format!("/mls/groups/{}/epoch", urlencoding::encode(room_id)),
            None,
        )?;
        r["epoch"]
            .as_u64()
            .ok_or_else(|| "сервер не вернул эпоху".to_string())
    }

    fn reload_group(&mut self, room_id: &str) -> Result<(), String> {
        let join_epoch: i64 = self
            .meta
            .query_row(
                "SELECT join_epoch FROM client_rooms WHERE room_id = ?1",
                [room_id],
                |row| row.get(0),
            )
            .map_err(text)?;
        let mls = MlsGroup::load(
            self.provider.storage(),
            &GroupId::from_slice(room_id.as_bytes()),
        )
        .map_err(text)?
        .ok_or_else(|| format!("состояние группы {room_id} не найдено"))?;
        self.groups.insert(
            room_id.to_string(),
            Group {
                mls,
                join_epoch: join_epoch as u64,
            },
        );
        Ok(())
    }

    fn flush_pending_membership_commits(&mut self) -> Result<usize, String> {
        let rows: Vec<(String, String, i64, String, String, String)> = {
            let mut stmt = self
                .meta
                .prepare(
                    "SELECT operation_id, room_id, base_epoch, fingerprint, payload, claim_ids
                 FROM client_membership_commits ORDER BY created_at, operation_id",
                )
                .map_err(text)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                    ))
                })
                .map_err(text)?;
            rows.collect::<Result<_, _>>().map_err(text)?
        };
        let mut stale_cleared = 0usize;
        for (operation_id, room_id, base_i64, fingerprint, payload_json, claim_ids_json) in rows {
            let base_epoch = u64::try_from(base_i64).map_err(text)?;
            let payload: Value = serde_json::from_str(&payload_json).map_err(text)?;
            let claim_ids: Vec<String> = serde_json::from_str(&claim_ids_json).map_err(text)?;
            if payload["clientOperationId"].as_str() != Some(operation_id.as_str())
                || payload["epoch"].as_u64() != Some(base_epoch)
                || payload["keyPackageClaimId"]
                    .as_str()
                    .is_some_and(|claim_id| claim_id != operation_id)
            {
                let reason = "membership journal payload does not match its operation identity";
                self.record_desync(&room_id, reason)?;
                return Err(format!("RecoveryRequired: {reason}"));
            }
            let actual = {
                let group = self.groups.get(&room_id).ok_or_else(|| {
                    format!("RecoveryRequired: journal room {room_id} is not loaded")
                })?;
                let staged = group.mls.pending_commit().ok_or_else(|| {
                    format!("RecoveryRequired: pending StagedCommit missing for {operation_id}")
                })?;
                membership_commit_fingerprint(
                    &self.provider,
                    &room_id,
                    &operation_id,
                    base_epoch,
                    &payload,
                    staged,
                )?
            };
            if actual != fingerprint {
                let reason = format!(
                    "pending StagedCommit fingerprint mismatch for operation {operation_id}"
                );
                self.record_desync(&room_id, &reason)?;
                return Err(format!("RecoveryRequired: {reason}"));
            }

            let response = self.call(
                "POST",
                &format!("/mls/groups/{}/commits", urlencoding::encode(&room_id)),
                Some(payload.clone()),
            );
            match response {
                Ok(response) => {
                    let accepted_epoch = response["epoch"]
                        .as_u64()
                        .ok_or("сервер не вернул epoch для membership commit")?;
                    if accepted_epoch != base_epoch.saturating_add(1) {
                        let reason = format!("server accepted operation {operation_id} at unexpected epoch {accepted_epoch}");
                        self.record_desync(&room_id, &reason)?;
                        return Err(format!("RecoveryRequired: {reason}"));
                    }
                    // Server acceptance is durable before local merge. A crash here must replay
                    // the exact operation ID/fingerprint and receive the original epoch receipt.
                    crash_at_test_failpoint("after_outbound_membership_commit_server_acceptance");
                    let tx = self.meta.unchecked_transaction().map_err(text)?;
                    let mut integrity_error: Option<String> = None;
                    let settlement = (|| -> Result<(), String> {
                        let group = self
                            .groups
                            .get_mut(&room_id)
                            .ok_or("membership journal room disappeared")?;
                        let staged = group
                            .mls
                            .pending_commit()
                            .ok_or("pending StagedCommit disappeared before merge")?;
                        let actual = membership_commit_fingerprint(
                            &self.provider,
                            &room_id,
                            &operation_id,
                            base_epoch,
                            &payload,
                            staged,
                        )?;
                        if actual != fingerprint {
                            let reason = format!("pending StagedCommit fingerprint changed before merge for {operation_id}");
                            integrity_error = Some(reason.clone());
                            return Err(reason);
                        }
                        group
                            .mls
                            .merge_pending_commit(&self.provider)
                            .map_err(text)?;
                        crash_at_test_failpoint("after_outbound_membership_commit_local_merge");
                        if group.mls.epoch().as_u64() != accepted_epoch {
                            let reason = format!("merged local epoch {} differs from accepted server epoch {accepted_epoch}", group.mls.epoch().as_u64());
                            integrity_error = Some(reason.clone());
                            return Err(reason);
                        }
                        tx.execute(
                            "DELETE FROM client_membership_commits WHERE operation_id = ?1",
                            [&operation_id],
                        )
                        .map_err(text)?;
                        tx.execute(
                            "DELETE FROM client_invite_intents WHERE operation_id = ?1",
                            [&operation_id],
                        )
                        .map_err(text)?;
                        for claim_id in &claim_ids {
                            tx.execute(
                                "DELETE FROM client_key_package_claims WHERE room_id = ?1 AND claim_id = ?2",
                                rusqlite::params![room_id, claim_id],
                            ).map_err(text)?;
                        }
                        crash_at_test_failpoint(
                            "after_outbound_membership_commit_journal_settlement",
                        );
                        Ok(())
                    })();
                    if let Err(error) = settlement {
                        let _ = tx.rollback();
                        self.reload_group(&room_id)?;
                        if let Some(reason) = integrity_error {
                            self.record_desync(&room_id, &reason)?;
                            return Err(format!("RecoveryRequired: {reason}"));
                        }
                        return Err(format!("временная ошибка локального хранилища при завершении membership commit: {error}"));
                    }
                    crash_at_test_failpoint("before_outbound_membership_commit_transaction_commit");
                    if let Err(error) = tx.commit() {
                        self.reload_group(&room_id)?;
                        return Err(format!("временная ошибка локального хранилища при фиксации membership commit: {}", text(error)));
                    }
                    crash_at_test_failpoint("after_outbound_membership_commit_transaction_commit");
                }
                Err(error) if response_error_code(&error).as_deref() == Some("epoch_outdated") => {
                    let tx = self.meta.unchecked_transaction().map_err(text)?;
                    let mut integrity_error: Option<String> = None;
                    let clearing = (|| -> Result<(), String> {
                        let group = self
                            .groups
                            .get_mut(&room_id)
                            .ok_or("membership journal room disappeared")?;
                        let staged = group
                            .mls
                            .pending_commit()
                            .ok_or("pending StagedCommit disappeared before stale clear")?;
                        let actual = membership_commit_fingerprint(
                            &self.provider,
                            &room_id,
                            &operation_id,
                            base_epoch,
                            &payload,
                            staged,
                        )?;
                        if actual != fingerprint {
                            let reason = format!("pending StagedCommit fingerprint changed before stale clear for {operation_id}");
                            integrity_error = Some(reason.clone());
                            return Err(reason);
                        }
                        group
                            .mls
                            .clear_pending_commit(self.provider.storage())
                            .map_err(text)?;
                        tx.execute(
                            "DELETE FROM client_membership_commits WHERE operation_id = ?1",
                            [&operation_id],
                        )
                        .map_err(text)?;
                        tx.execute(
                            "UPDATE client_invite_intents SET state = 'claim_pending' WHERE operation_id = ?1",
                            [&operation_id],
                        )
                        .map_err(text)?;
                        Ok(())
                    })();
                    if let Err(error) = clearing {
                        let _ = tx.rollback();
                        self.reload_group(&room_id)?;
                        if let Some(reason) = integrity_error {
                            self.record_desync(&room_id, &reason)?;
                            return Err(format!("RecoveryRequired: {reason}"));
                        }
                        return Err(format!("временная ошибка локального хранилища при очистке stale membership commit: {error}"));
                    }
                    if let Err(error) = tx.commit() {
                        self.reload_group(&room_id)?;
                        return Err(format!("временная ошибка локального хранилища при фиксации stale membership commit: {}", text(error)));
                    }
                    stale_cleared += 1;
                }
                Err(error) if is_account_removal_policy_rejection(&payload, &error) => {
                    // The server definitively rejected this account-removal proposal before
                    // mlsApplyCommit. Clear only the matching verified staged proposal so a
                    // capability/role race cannot strand the room behind a permanent journal row.
                    let tx = self.meta.unchecked_transaction().map_err(text)?;
                    let mut integrity_error: Option<String> = None;
                    let clearing = (|| -> Result<(), String> {
                        let group = self
                            .groups
                            .get_mut(&room_id)
                            .ok_or("membership journal room disappeared")?;
                        let staged = group.mls.pending_commit().ok_or(
                            "pending StagedCommit missing during rejected account removal",
                        )?;
                        let actual = membership_commit_fingerprint(
                            &self.provider,
                            &room_id,
                            &operation_id,
                            base_epoch,
                            &payload,
                            staged,
                        )?;
                        if actual != fingerprint {
                            let reason = format!("pending StagedCommit fingerprint mismatch while clearing rejected account removal {operation_id}");
                            integrity_error = Some(reason.clone());
                            return Err(reason);
                        }
                        group
                            .mls
                            .clear_pending_commit(self.provider.storage())
                            .map_err(text)?;
                        tx.execute(
                            "DELETE FROM client_membership_commits WHERE operation_id = ?1",
                            [&operation_id],
                        )
                        .map_err(text)?;
                        Ok(())
                    })();
                    if let Err(clear_error) = clearing {
                        let _ = tx.rollback();
                        self.reload_group(&room_id)?;
                        if let Some(reason) = integrity_error {
                            self.record_desync(&room_id, &reason)?;
                            return Err(format!("RecoveryRequired: {reason}"));
                        }
                        return Err(format!("temporary local storage error while clearing rejected account removal: {clear_error}"));
                    }
                    if let Err(commit_error) = tx.commit() {
                        self.reload_group(&room_id)?;
                        return Err(format!("temporary local storage error while committing rejected account removal cleanup: {}", text(commit_error)));
                    }
                    return Err(error);
                }
                Err(error) if is_join_request_not_pending_rejection(&payload, &error) => {
                    let target_user_id = payload["joinRequestUserId"]
                        .as_str()
                        .ok_or("join approval payload has no target user")?
                        .to_string();
                    let claim_id = payload["keyPackageClaimId"]
                        .as_str()
                        .ok_or("join approval payload has no KeyPackage claim ID")?
                        .to_string();
                    let staged_fingerprint = {
                        let group = self
                            .groups
                            .get(&room_id)
                            .ok_or("membership journal room disappeared")?;
                        let staged = group
                            .mls
                            .pending_commit()
                            .ok_or("pending StagedCommit missing during rejected join approval")?;
                        membership_commit_fingerprint(
                            &self.provider,
                            &room_id,
                            &operation_id,
                            base_epoch,
                            &payload,
                            staged,
                        )?
                    };
                    if staged_fingerprint != fingerprint {
                        let reason = format!("pending StagedCommit fingerprint mismatch while clearing rejected join approval {operation_id}");
                        self.record_desync(&room_id, &reason)?;
                        return Err(format!("RecoveryRequired: {reason}"));
                    }
                    let released = self.call(
                        "DELETE",
                        &format!(
                            "/mls/key-packages/claims/{}",
                            urlencoding::encode(&claim_id)
                        ),
                        None,
                    )?;
                    if released["released"].as_bool().is_none() {
                        return Err("server did not confirm release of KeyPackage claim for rejected join approval".to_string());
                    }
                    let tx = self.meta.unchecked_transaction().map_err(text)?;
                    let clearing = (|| -> Result<(), String> {
                        let group = self
                            .groups
                            .get_mut(&room_id)
                            .ok_or("membership journal room disappeared")?;
                        let staged = group.mls.pending_commit().ok_or("pending StagedCommit disappeared during rejected join approval cleanup")?;
                        let actual = membership_commit_fingerprint(
                            &self.provider,
                            &room_id,
                            &operation_id,
                            base_epoch,
                            &payload,
                            staged,
                        )?;
                        if actual != fingerprint {
                            return Err("pending StagedCommit fingerprint changed during rejected join approval cleanup".to_string());
                        }
                        group
                            .mls
                            .clear_pending_commit(self.provider.storage())
                            .map_err(text)?;
                        tx.execute(
                            "DELETE FROM client_membership_commits WHERE operation_id = ?1",
                            [&operation_id],
                        )
                        .map_err(text)?;
                        tx.execute(
                            "DELETE FROM client_invite_intents WHERE operation_id = ?1",
                            [&operation_id],
                        )
                        .map_err(text)?;
                        tx.execute(
                            "DELETE FROM client_key_package_claims WHERE room_id = ?1 AND user_id = ?2 AND claim_id = ?3",
                            rusqlite::params![room_id, target_user_id, claim_id],
                        ).map_err(text)?;
                        Ok(())
                    })();
                    if let Err(clear_error) = clearing {
                        let _ = tx.rollback();
                        self.reload_group(&room_id)?;
                        let reason = format!(
                            "failed to clear rejected join approval {operation_id}: {clear_error}"
                        );
                        self.record_desync(&room_id, &reason)?;
                        return Err(format!("RecoveryRequired: {reason}"));
                    }
                    if let Err(commit_error) = tx.commit() {
                        self.reload_group(&room_id)?;
                        return Err(format!("local storage error while committing rejected join approval cleanup: {}", text(commit_error)));
                    }
                    return Err(error);
                }
                Err(error)
                    if response_error_code(&error).as_deref() == Some("operation_id_reused") =>
                {
                    self.record_desync(
                        &room_id,
                        &format!("server rejected reused membership operation ID {operation_id}"),
                    )?;
                    return Err(error);
                }
                Err(error)
                    if matches!(
                        response_error_code(&error).as_deref(),
                        Some(
                            "claim_committed"
                                | "claim_missing"
                                | "claim_released"
                                | "claim_room_mismatch"
                                | "claim_mismatch"
                        )
                    ) =>
                {
                    let reason = format!("server KeyPackage claim conflict for membership operation {operation_id}: {error}");
                    self.record_desync(&room_id, &reason)?;
                    return Err(format!("RecoveryRequired: {reason}"));
                }
                Err(error) => return Err(error),
            }
        }
        Ok(stale_cleared)
    }

    /// Приглашает пользователя: KeyPackage claim intent сохраняется до подтверждения Commit сервером.
    fn ensure_invite_intent(
        &mut self,
        room_id: &str,
        user_id: &str,
        is_join_request: bool,
    ) -> Result<(String, String), String> {
        let existing: Option<(String, String, bool)> = match self.meta.query_row(
            "SELECT operation_id, state, is_join_request FROM client_invite_intents WHERE room_id = ?1 AND target_user_id = ?2",
            rusqlite::params![room_id, user_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get::<_, i64>(2)? != 0)),
        ) {
            Ok(row) => Some(row),
            Err(rusqlite::Error::QueryReturnedNoRows) => None,
            Err(error) => return Err(text(error)),
        };
        if let Some((operation_id, state, existing_is_join_request)) = existing {
            if existing_is_join_request != is_join_request {
                return Err(
                    "an invite intent already exists for this user with a different operation type"
                        .to_string(),
                );
            }
            return Ok((operation_id, state));
        }
        let operation_id = hex_encode(&self.provider.rand().random_vec(16).map_err(text)?);
        let created_at = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        self.meta.execute(
            "INSERT INTO client_invite_intents (operation_id, room_id, target_user_id, state, created_at, is_join_request)
             VALUES (?1, ?2, ?3, 'claim_pending', ?4, ?5)",
            rusqlite::params![operation_id, room_id, user_id, created_at, if is_join_request { 1_i64 } else { 0_i64 }],
        ).map_err(text)?;
        Ok((operation_id, "claim_pending".to_string()))
    }

    fn resume_claim_pending_invite(
        &mut self,
        room_id: &str,
        user_id: &str,
        operation_id: &str,
        is_join_request: bool,
    ) -> Result<bool, String> {
        let state: String = self
            .meta
            .query_row(
                "SELECT state FROM client_invite_intents WHERE operation_id = ?1",
                [operation_id],
                |row| row.get(0),
            )
            .map_err(text)?;
        if state != "claim_pending" {
            return Ok(false);
        }
        let claimed = match self.call(
            "POST",
            &format!("/mls/key-packages/{}/claims", urlencoding::encode(user_id)),
            Some(json!({ "claimId": operation_id, "roomId": room_id })),
        ) {
            Ok(value) => value,
            Err(error) => {
                if matches!(
                    response_error_code(&error).as_deref(),
                    Some("claim_committed" | "claim_released" | "claim_room_mismatch")
                ) {
                    let reason = format!(
                        "invite intent {operation_id} conflicts with server reservation: {error}"
                    );
                    self.record_desync(room_id, &reason)?;
                    return Err(format!("RecoveryRequired: {reason}"));
                }
                return Err(error);
            }
        };
        if claimed["claimId"].as_str() != Some(operation_id)
            || claimed["roomId"].as_str() != Some(room_id)
        {
            let reason =
                format!("server returned a different reservation identity for {operation_id}");
            self.record_desync(room_id, &reason)?;
            return Err(format!("RecoveryRequired: {reason}"));
        }
        let packages = claimed["packages"]
            .as_array()
            .ok_or("нет поля packages")?
            .clone();
        if packages.is_empty() {
            let released = self.call(
                "DELETE",
                &format!(
                    "/mls/key-packages/claims/{}",
                    urlencoding::encode(operation_id)
                ),
                None,
            )?;
            if released["released"].as_bool().is_none() {
                return Err("сервер не подтвердил release пустого KeyPackage claim".to_string());
            }
            self.meta
                .execute(
                    "DELETE FROM client_invite_intents WHERE operation_id = ?1",
                    [operation_id],
                )
                .map_err(text)?;
            return Err(format!("у {user_id} нет ключевых пакетов"));
        }

        let mut key_packages = Vec::with_capacity(packages.len());
        let mut devices = Vec::with_capacity(packages.len());
        for package in &packages {
            let bytes = B64
                .decode(package["package"].as_str().ok_or("пакет не строка")?)
                .map_err(text)?;
            let key_package = KeyPackageIn::tls_deserialize_exact(&bytes)
                .map_err(text)?
                .validate(self.provider.crypto(), ProtocolVersion::Mls10)
                .map_err(text)?;
            key_packages.push(key_package);
            devices.push(
                package["deviceId"]
                    .as_str()
                    .ok_or("нет deviceId")?
                    .to_string(),
            );
        }
        devices.sort();
        devices.dedup();

        let tx = self.meta.unchecked_transaction().map_err(text)?;
        let staged = (|| -> Result<(), String> {
            let group = self
                .groups
                .get_mut(room_id)
                .ok_or("комната не создана на этом устройстве")?;
            let base_epoch = group.mls.epoch().as_u64();
            let (commit, welcome, _) = group
                .mls
                .add_members(&self.provider, &self.signer, &key_packages)
                .map_err(text)?;
            let commit_bytes = commit.tls_serialize_detached().map_err(text)?;
            let welcome_bytes = welcome.tls_serialize_detached().map_err(text)?;
            let welcome_b64 = B64.encode(&welcome_bytes);
            let welcomes: Vec<Value> = devices.iter()
                .map(|device| json!({ "userId": user_id, "deviceId": device, "welcome": welcome_b64 }))
                .collect();
            let changes = json!({ "adds": [user_id], "removes": [], "removeDevices": [] });
            let mut payload = json!({
                "epoch": base_epoch,
                "commit": B64.encode(&commit_bytes),
                "changes": changes,
                "welcomes": welcomes,
                "clientOperationId": operation_id,
                "keyPackageClaimId": operation_id,
            });
            if is_join_request {
                payload["joinRequestUserId"] = json!(user_id);
            }
            let recipients: Vec<Value> = devices
                .iter()
                .map(|device| json!({ "userId": user_id, "deviceId": device }))
                .collect();
            let metadata = json!({ "changes": changes, "welcomeRecipients": recipients });
            let pending = group
                .mls
                .pending_commit()
                .ok_or("OpenMLS did not retain the staged membership commit")?;
            verify_staged_membership_metadata(&group.mls, pending, &metadata)?;
            let fingerprint = membership_commit_fingerprint(
                &self.provider,
                room_id,
                operation_id,
                base_epoch,
                &payload,
                pending,
            )?;
            let claim_ids = serde_json::to_string(&vec![operation_id.to_string()]).map_err(text)?;
            let payload_json = serde_json::to_string(&payload).map_err(text)?;
            let created_at = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as i64;
            tx.execute(
                "INSERT INTO client_membership_commits (operation_id, room_id, base_epoch, fingerprint, payload, claim_ids, created_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                rusqlite::params![operation_id, room_id, base_epoch as i64, fingerprint, payload_json, claim_ids, created_at],
            ).map_err(text)?;
            tx.execute(
                "UPDATE client_invite_intents SET state = 'commit_pending' WHERE operation_id = ?1",
                [operation_id],
            )
            .map_err(text)?;
            Ok(())
        })();
        if let Err(error) = staged {
            let _ = tx.rollback();
            self.reload_group(room_id)?;
            return Err(error);
        }
        if let Err(error) = tx.commit() {
            self.reload_group(room_id)?;
            return Err(format!(
                "не удалось зафиксировать staged membership journal: {}",
                text(error)
            ));
        }
        // The durable StagedCommit and its stable operation receipt now survive restart.
        crash_at_test_failpoint("after_membership_commit_journal_commit");
        if self.flush_pending_membership_commits()? > 0 {
            let mut incoming = Vec::new();
            self.sync_room(room_id, &mut incoming, true)?;
            self.inbox.extend(incoming);
            return Ok(false);
        }
        Ok(true)
    }

    fn resume_claim_pending_invites(&mut self) -> Result<(), String> {
        let intents: Vec<(String, String, String, bool)> = {
            let mut stmt = self
                .meta
                .prepare(
                    "SELECT operation_id, room_id, target_user_id, is_join_request FROM client_invite_intents
                 WHERE state = 'claim_pending' ORDER BY created_at, operation_id",
                )
                .map_err(text)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get::<_, i64>(3)? != 0,
                    ))
                })
                .map_err(text)?;
            rows.collect::<Result<_, _>>().map_err(text)?
        };
        for (operation_id, room_id, user_id, is_join_request) in intents {
            let mut completed = false;
            for attempt in 0..3 {
                if self.resume_claim_pending_invite(
                    &room_id,
                    &user_id,
                    &operation_id,
                    is_join_request,
                )? {
                    completed = true;
                    break;
                }
                if attempt == 2 {
                    return Err(format!("epoch_outdated: invite intent {operation_id} exhausted safe rebase attempts"));
                }
            }
            if !completed {
                return Err(format!("invite intent {operation_id} remains pending"));
            }
        }
        Ok(())
    }

    pub fn cancel_invite(&mut self, room_id: &str, user_id: &str) -> Result<(), String> {
        let intent: Option<(String, String)> = match self.meta.query_row(
            "SELECT operation_id, state FROM client_invite_intents WHERE room_id = ?1 AND target_user_id = ?2",
            rusqlite::params![room_id, user_id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ) {
            Ok(row) => Some(row),
            Err(rusqlite::Error::QueryReturnedNoRows) => None,
            Err(error) => return Err(text(error)),
        };
        let Some((operation_id, state)) = intent else {
            return Ok(());
        };
        if state == "commit_pending" {
            self.flush_pending_membership_commits()?;
            let next_state: Option<String> = match self.meta.query_row(
                "SELECT state FROM client_invite_intents WHERE operation_id = ?1",
                [&operation_id],
                |row| row.get(0),
            ) {
                Ok(value) => Some(value),
                Err(rusqlite::Error::QueryReturnedNoRows) => None,
                Err(error) => return Err(text(error)),
            };
            match next_state.as_deref() {
                None => return Ok(()),
                Some("commit_pending") => {
                    return Err("membership commit остаётся staged; reservation нельзя release до ACK/replay".to_string());
                }
                Some("claim_pending") => {}
                Some(other) => return Err(format!("unknown invite intent state: {other}")),
            }
        }
        let result = self.call(
            "DELETE",
            &format!(
                "/mls/key-packages/claims/{}",
                urlencoding::encode(&operation_id)
            ),
            None,
        )?;
        if result["released"].as_bool().is_none() {
            return Err("сервер не подтвердил release KeyPackage claim".to_string());
        }
        let tx = self.meta.unchecked_transaction().map_err(text)?;
        tx.execute(
            "DELETE FROM client_invite_intents WHERE operation_id = ?1",
            [&operation_id],
        )
        .map_err(text)?;
        tx.execute(
            "DELETE FROM client_key_package_claims WHERE room_id = ?1 AND user_id = ?2",
            rusqlite::params![room_id, user_id],
        )
        .map_err(text)?;
        tx.commit().map_err(text)?;
        Ok(())
    }

    fn invite_with_mode(
        &mut self,
        room_id: &str,
        user_id: &str,
        is_join_request: bool,
    ) -> Result<(), String> {
        self.ensure_writable()?;
        if let Some(reason) = self.desync_reason(room_id)? {
            return Err(format!("комната требует восстановления: {reason}"));
        }
        self.flush_pending_membership_commits()?;
        let (operation_id, state) = self.ensure_invite_intent(room_id, user_id, is_join_request)?;
        if state == "commit_pending" {
            self.flush_pending_membership_commits()?;
            let next_state: Option<String> = match self.meta.query_row(
                "SELECT state FROM client_invite_intents WHERE operation_id = ?1",
                [&operation_id],
                |row| row.get(0),
            ) {
                Ok(value) => Some(value),
                Err(rusqlite::Error::QueryReturnedNoRows) => None,
                Err(error) => return Err(text(error)),
            };
            match next_state.as_deref() {
                None => return Ok(()),
                Some("claim_pending") => {}
                Some("commit_pending") => {
                    let reason =
                        format!("commit_pending invite {operation_id} has no resolvable ACK");
                    self.record_desync(room_id, &reason)?;
                    return Err(format!("RecoveryRequired: {reason}"));
                }
                Some(other) => return Err(format!("unknown invite intent state: {other}")),
            }
        }
        for attempt in 0..3 {
            if self.resume_claim_pending_invite(room_id, user_id, &operation_id, is_join_request)? {
                return Ok(());
            }
            if attempt == 2 {
                return Err(format!(
                    "epoch_outdated: invite {operation_id} exhausted safe rebase attempts"
                ));
            }
        }
        Err("invite не удалось применить".to_string())
    }

    pub fn invite(&mut self, room_id: &str, user_id: &str) -> Result<(), String> {
        self.invite_with_mode(room_id, user_id, false)
    }

    /// Approves a pending room join request through the durable MLS Add Commit + Welcome flow.
    pub fn approve_join_request(&mut self, room_id: &str, user_id: &str) -> Result<(), String> {
        self.invite_with_mode(room_id, user_id, true)
    }

    /// Отправляет UTF-8 текст в комнату. Устройство должно быть на эпохе сервера.
    pub fn send_text(&mut self, room_id: &str, plaintext: &str) -> Result<String, String> {
        let id = hex_encode(&self.provider.rand().random_vec(16).map_err(text)?);
        self.send_text_with_id(room_id, plaintext, &id)
    }

    /// Отправляет UTF-8 текст с durable idempotency: точное MLS-сообщение
    /// и sender ratchet фиксируются в SQLCipher до обращения к серверу.
    pub fn send_text_with_id(
        &mut self,
        room_id: &str,
        plaintext: &str,
        client_message_id: &str,
    ) -> Result<String, String> {
        self.send_application_payload_with_id(room_id, plaintext.as_bytes(), client_message_id)
    }

    fn create_and_persist_outbox_message(
        &mut self,
        room_id: &str,
        client_message_id: &str,
        plaintext: &[u8],
    ) -> Result<Vec<u8>, String> {
        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        let created = {
            let transactional_provider = DeviceProvider::new(
                Arc::clone(&self.provider.crypto),
                TransactionConnection(&transaction),
            );
            let group = self
                .groups
                .get_mut(room_id)
                .ok_or("комната не создана на этом устройстве")?;
            let epoch = group.mls.epoch().as_u64();
            let result = group
                .mls
                .create_message(&transactional_provider, &self.signer, plaintext)
                .map_err(text)
                .and_then(|message| message.tls_serialize_detached().map_err(text));
            result.map(|bytes| (bytes, epoch))
        };
        let (message, epoch) = match created {
            Ok(created) => created,
            Err(error) => {
                drop(transaction);
                self.reload_group(room_id)?;
                return Err(error);
            }
        };
        let changed = match transaction.execute(
            "UPDATE client_outbox
             SET mls_message = ?2, mls_epoch = ?3
             WHERE local_id = ?1 AND room_id = ?4 AND payload = ?5 AND mls_message IS NULL",
            rusqlite::params![client_message_id, message, epoch as i64, room_id, plaintext],
        ) {
            Ok(changed) => changed,
            Err(error) => {
                drop(transaction);
                self.reload_group(room_id)?;
                return Err(text(error));
            }
        };
        if changed != 1 {
            drop(transaction);
            self.reload_group(room_id)?;
            return Err("outbox operation changed before MLS message persistence".to_string());
        }
        crash_at_test_failpoint("outbox_before_message_commit");
        if let Err(error) = transaction.commit() {
            self.reload_group(room_id)?;
            return Err(text(error));
        }
        crash_at_test_failpoint("outbox_after_message_commit");
        Ok(message)
    }

    fn persist_outgoing_message(
        &mut self,
        client_message_id: &str,
        room_id: &str,
        payload: &[u8],
        event_id: &str,
    ) -> Result<(), String> {
        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        let created_at = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        let (kind, body) = match std::str::from_utf8(payload) {
            Ok(text) => ("text", Some(text)),
            Err(_) => ("unreadable", None),
        };
        let inserted = transaction
            .execute(
                "INSERT INTO client_inbox
                 (event_id, room_id, kind, body, payload, acknowledged, created_at, acknowledged_at, direction, client_message_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, NULL, 'outgoing', ?7)
                 ON CONFLICT(event_id) DO UPDATE SET
                   acknowledged = 1,
                   acknowledged_at = NULL,
                   direction = 'outgoing',
                   client_message_id = excluded.client_message_id,
                   payload = excluded.payload
                 WHERE client_inbox.room_id = excluded.room_id
                   AND client_inbox.kind = excluded.kind
                   AND client_inbox.body IS excluded.body
                   AND (client_inbox.client_message_id IS NULL
                        OR client_inbox.client_message_id = excluded.client_message_id)
                   AND (client_inbox.payload IS NULL OR client_inbox.payload = excluded.payload)",
                rusqlite::params![
                    event_id,
                    room_id,
                    kind,
                    body,
                    payload,
                    created_at,
                    client_message_id
                ],
            )
            .map_err(text)?;
        if inserted != 1 {
            return Err("server event ID conflicts with a different local message".to_string());
        }
        transaction
            .execute(
                "INSERT OR IGNORE INTO client_processed (event_id) VALUES (?1)",
                [event_id],
            )
            .map_err(text)?;
        let removed = transaction
            .execute(
                "DELETE FROM client_outbox
                 WHERE local_id = ?1 AND room_id = ?2 AND payload = ?3 AND mls_message IS NOT NULL",
                rusqlite::params![client_message_id, room_id, payload],
            )
            .map_err(text)?;
        if removed != 1 {
            return Err(
                "durable outgoing message journal disappeared before completion".to_string(),
            );
        }
        transaction.commit().map_err(text)?;
        self.processed.insert(event_id.to_string());
        Ok(())
    }

    /// Persist the sender ratchet and exact attachment MLS ciphertext in one SQLCipher transaction.
    fn create_and_persist_attachment_mls_message(
        &mut self,
        room_id: &str,
        operation_id: &str,
        file_id: &str,
        manifest: &[u8],
        epoch: u64,
    ) -> Result<Vec<u8>, String> {
        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        let created = {
            let transactional_provider = DeviceProvider::new(
                Arc::clone(&self.provider.crypto),
                TransactionConnection(&transaction),
            );
            let group = self
                .groups
                .get_mut(room_id)
                .ok_or("комната не создана на этом устройстве")?;
            let current_epoch = group.mls.epoch().as_u64();
            if current_epoch != epoch {
                drop(transactional_provider);
                drop(transaction);
                return Err("MLS room epoch changed before attachment encryption".to_string());
            }
            group
                .mls
                .create_message(&transactional_provider, &self.signer, manifest)
                .map_err(text)
                .and_then(|message| message.tls_serialize_detached().map_err(text))
        };
        let message = match created {
            Ok(message) => message,
            Err(error) => {
                drop(transaction);
                self.reload_group(room_id)?;
                return Err(error);
            }
        };
        let changed = match transaction.execute(
            "UPDATE client_attachment_outbox
             SET mls_message = ?4, mls_epoch = ?5
             WHERE client_message_id = ?1 AND room_id = ?2 AND file_id = ?3
               AND uploaded = 1
               AND (mls_message IS NULL OR mls_epoch IS NULL OR mls_epoch != ?5)",
            rusqlite::params![operation_id, room_id, file_id, message, epoch as i64],
        ) {
            Ok(changed) => changed,
            Err(error) => {
                drop(transaction);
                self.reload_group(room_id)?;
                return Err(text(error));
            }
        };
        if changed != 1 {
            drop(transaction);
            self.reload_group(room_id)?;
            return Err("attachment outbox changed before MLS message persistence".to_string());
        }
        crash_at_test_failpoint("attachment_before_mls_message_commit");
        if let Err(error) = transaction.commit() {
            self.reload_group(room_id)?;
            return Err(text(error));
        }
        crash_at_test_failpoint("attachment_after_mls_message_commit");
        Ok(message)
    }

    /// Encrypts attachment bytes before upload; only ciphertext and its digest reach the file service.
    /// The manifest (including file key and nonce) is sent only inside an MLS application message.
    pub fn send_attachment(
        &mut self,
        room_id: &str,
        name: &str,
        mime_type: &str,
        plaintext: &[u8],
    ) -> Result<String, String> {
        let random_id = self.provider.rand().random_array::<16>().map_err(text)?;
        self.send_attachment_with_id(room_id, name, mime_type, plaintext, &hex_encode(&random_id))
    }

    /// Retries with the same ID reuse the same file key/nonce, manifest, and MLS ciphertext.
    pub fn send_attachment_with_id(
        &mut self,
        room_id: &str,
        name: &str,
        mime_type: &str,
        plaintext: &[u8],
        client_message_id: &str,
    ) -> Result<String, String> {
        self.ensure_writable()?;
        if room_id.trim().is_empty()
            || client_message_id.is_empty()
            || client_message_id.len() > 60
            || !client_message_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("clientMessageId must contain 1-60 letters, digits, _ or -".to_string());
        }
        if name.is_empty()
            || name.len() > 255
            || name.chars().any(char::is_control)
            || name.contains('/')
            || name.contains('\\')
        {
            return Err("invalid attachment display name".to_string());
        }
        if mime_type.is_empty() || mime_type.len() > 127 || mime_type.chars().any(char::is_control)
        {
            return Err("invalid attachment MIME type".to_string());
        }
        if plaintext.is_empty() || plaintext.len() as u64 > 250 * 1024 * 1024 - 16 {
            return Err(
                "attachment size must be between 1 byte and 250 MiB minus the GCM tag".to_string(),
            );
        }

        let operation_id = format!("att_{client_message_id}");
        if self.flush_pending_membership_commits()? > 0 {
            self.sync()?;
        }
        if let Some(reason) = self.desync_reason(room_id)? {
            return Err(format!(
                "комната рассинхронизирована и требует восстановления: {reason}"
            ));
        }

        let completed: Option<(String, String, String, Vec<u8>)> = self
            .meta
            .query_row(
                "SELECT room_id, file_id, event_id, manifest
                 FROM client_attachments
                 WHERE client_message_id = ?1 AND direction = 'outgoing'",
                [&operation_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .optional()
            .map_err(text)?;
        if let Some((stored_room, stored_file_id, event_id, stored_manifest)) = completed {
            if stored_room != room_id {
                return Err("clientMessageId is already completed for a different room".to_string());
            }
            let stored_manifest = Zeroizing::new(stored_manifest);
            let manifest = attachment_crypto::parse_manifest(
                stored_manifest.as_slice(),
                &stored_file_id,
                room_id,
            )?;
            if manifest.name != name
                || manifest.mime_type != mime_type
                || manifest.size != plaintext.len() as u64
                || manifest.sha256 != attachment_crypto::sha256_hex(plaintext)
            {
                return Err(
                    "clientMessageId retry payload does not match the completed attachment"
                        .to_string(),
                );
            }
            return Ok(event_id);
        }

        if let Some(reason) = self.desync_reason(room_id)? {
            return Err(format!(
                "комната рассинхронизирована и требует восстановления: {reason}"
            ));
        }
        let initial_server_epoch = self.server_epoch(room_id)?;
        let initial_local_epoch = self
            .groups
            .get(room_id)
            .ok_or("комната не создана на этом устройстве")?
            .mls
            .epoch()
            .as_u64();
        if initial_local_epoch != initial_server_epoch {
            return Err(format!(
                "устройство на эпохе {initial_local_epoch}, сервер на {initial_server_epoch}: сначала синхронизация"
            ));
        }

        let existing: Option<(String, String, Vec<u8>, String, i64, bool)> = self
            .meta
            .query_row(
                "SELECT room_id, file_id, manifest, ciphertext_sha256, ciphertext_size, uploaded
                 FROM client_attachment_outbox WHERE client_message_id = ?1",
                [&operation_id],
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
            .optional()
            .map_err(text)?;

        let file_id: String;
        let mut upload_url: Option<String> = None;
        let manifest_payload: Zeroizing<Vec<u8>>;
        let ciphertext: Zeroizing<Vec<u8>>;
        let mut already_uploaded = false;

        if let Some((
            stored_room,
            stored_file_id,
            stored_manifest,
            stored_hash,
            stored_size,
            uploaded,
        )) = existing
        {
            if stored_room != room_id {
                return Err("clientMessageId is already reserved for a different room".to_string());
            }
            let stored_manifest = Zeroizing::new(stored_manifest);
            let parsed = attachment_crypto::parse_manifest(
                stored_manifest.as_slice(),
                &stored_file_id,
                room_id,
            )?;
            if parsed.name != name
                || parsed.mime_type != mime_type
                || parsed.size != plaintext.len() as u64
                || parsed.sha256 != attachment_crypto::sha256_hex(plaintext)
            {
                return Err(
                    "clientMessageId retry payload does not match the persisted attachment"
                        .to_string(),
                );
            }
            ciphertext = Zeroizing::new(attachment_crypto::encrypt(
                plaintext,
                &parsed.key,
                &parsed.nonce,
                room_id,
            )?);
            if attachment_crypto::sha256_hex(ciphertext.as_slice()) != stored_hash
                || ciphertext.len() as i64 != stored_size
            {
                return Err(
                    "persisted attachment retry ciphertext does not match its SQLCipher journal"
                        .to_string(),
                );
            }
            if uploaded {
                file_id = stored_file_id;
                manifest_payload = Zeroizing::new(stored_manifest.to_vec());
                already_uploaded = true;
            } else {
                // The previous signed URL may have expired; reserve a fresh object but reuse key/nonce.
                let (new_file_id, new_upload_url) =
                    self.reserve_attachment_upload(room_id, ciphertext.as_slice())?;
                let new_manifest = Zeroizing::new(attachment_crypto::build_manifest(
                    &new_file_id,
                    room_id,
                    name,
                    mime_type,
                    plaintext,
                    ciphertext.as_slice(),
                    &parsed.key,
                    &parsed.nonce,
                )?);
                let changed = self
                    .meta
                    .execute(
                        "UPDATE client_attachment_outbox
                         SET file_id = ?2, manifest = ?3, ciphertext_sha256 = ?4,
                             ciphertext_size = ?5, uploaded = 0, mls_message = NULL, mls_epoch = NULL
                         WHERE client_message_id = ?1 AND room_id = ?6",
                        rusqlite::params![
                            operation_id,
                            new_file_id,
                            new_manifest.as_slice(),
                            attachment_crypto::sha256_hex(ciphertext.as_slice()),
                            ciphertext.len() as i64,
                            room_id
                        ],
                    )
                    .map_err(text)?;
                if changed != 1 {
                    return Err(
                        "attachment retry journal changed during upload reservation".to_string()
                    );
                }
                file_id = new_file_id;
                upload_url = Some(new_upload_url);
                manifest_payload = new_manifest;
            }
        } else {
            let key = Zeroizing::new(self.provider.rand().random_array::<32>().map_err(text)?);
            let nonce = Zeroizing::new(self.provider.rand().random_array::<12>().map_err(text)?);
            ciphertext = Zeroizing::new(attachment_crypto::encrypt(
                plaintext, &key, &nonce, room_id,
            )?);
            let ciphertext_hash = attachment_crypto::sha256_hex(ciphertext.as_slice());
            let (reserved_file_id, reserved_upload_url) =
                self.reserve_attachment_upload(room_id, ciphertext.as_slice())?;
            let manifest = Zeroizing::new(attachment_crypto::build_manifest(
                &reserved_file_id,
                room_id,
                name,
                mime_type,
                plaintext,
                ciphertext.as_slice(),
                &key,
                &nonce,
            )?);
            self.meta
                .execute(
                    "INSERT INTO client_attachment_outbox
                     (client_message_id, room_id, file_id, manifest, ciphertext_sha256,
                      ciphertext_size, ciphertext, created_at, uploaded)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0)",
                    rusqlite::params![
                        operation_id,
                        room_id,
                        reserved_file_id,
                        manifest.as_slice(),
                        ciphertext_hash,
                        ciphertext.len() as i64,
                        ciphertext.as_slice(),
                        std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as i64
                    ],
                )
                .map_err(text)?;
            file_id = reserved_file_id;
            upload_url = Some(reserved_upload_url);
            manifest_payload = manifest;
        }

        if !already_uploaded {
            let signed_upload_url = upload_url
                .as_deref()
                .ok_or("attachment upload URL is missing for an unuploaded outbox item")?;
            self.upload_signed_bytes(signed_upload_url, ciphertext.as_slice())?;
            self.call(
                "POST",
                &format!("/files/{}/complete", urlencoding::encode(&file_id)),
                Some(json!({})),
            )?;
            let changed = self
                .meta
                .execute(
                    "UPDATE client_attachment_outbox
                     SET uploaded = 1
                     WHERE client_message_id = ?1 AND file_id = ?2 AND uploaded = 0",
                    rusqlite::params![operation_id, file_id],
                )
                .map_err(text)?;
            if changed != 1 {
                return Err("attachment outbox disappeared after successful upload".to_string());
            }
        }

        let mut server_epoch = self.server_epoch(room_id)?;
        let mut local_epoch = self
            .groups
            .get(room_id)
            .ok_or("комната не создана на этом устройстве")?
            .mls
            .epoch()
            .as_u64();
        if local_epoch != server_epoch {
            self.sync()?;
            server_epoch = self.server_epoch(room_id)?;
            local_epoch = self
                .groups
                .get(room_id)
                .ok_or("комната не создана на этом устройстве")?
                .mls
                .epoch()
                .as_u64();
        }
        if local_epoch != server_epoch {
            return Err(format!(
                "устройство на эпохе {local_epoch}, сервер на {server_epoch}: вложение сохранено в очереди, сначала синхронизация"
            ));
        }
        let expected_epoch = i64::try_from(server_epoch)
            .map_err(|_| "MLS epoch exceeds the persistent attachment journal range".to_string())?;
        let persisted_message: (Option<Vec<u8>>, Option<i64>) = self
            .meta
            .query_row(
                "SELECT mls_message, mls_epoch FROM client_attachment_outbox
                 WHERE client_message_id = ?1 AND room_id = ?2 AND file_id = ?3 AND uploaded = 1",
                rusqlite::params![operation_id, room_id, file_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(text)?
            .ok_or_else(|| {
                "attachment outbox disappeared before MLS message persistence".to_string()
            })?;
        let mls_message = match persisted_message {
            (Some(bytes), Some(epoch)) if !bytes.is_empty() && epoch == expected_epoch => {
                Zeroizing::new(bytes)
            }
            _ => Zeroizing::new(self.create_and_persist_attachment_mls_message(
                room_id,
                &operation_id,
                &file_id,
                manifest_payload.as_slice(),
                server_epoch,
            )?),
        };

        let response = self.call(
            "POST",
            &format!("/mls/groups/{}/messages", urlencoding::encode(room_id)),
            Some(json!({
                "message": B64.encode(mls_message.as_slice()),
                "kind": "text",
                "forwarded": false,
                "clientMessageId": operation_id,
                "fileId": file_id,
            })),
        )?;
        let event_id = response
            .get("event_id")
            .and_then(Value::as_str)
            .filter(|value| !value.trim().is_empty())
            .ok_or("сервер не вернул event_id для вложения")?
            .to_string();

        let incoming = Incoming::Attachment {
            room_id: room_id.to_string(),
            event_id: event_id.clone(),
            file_id: file_id.clone(),
            name: name.to_string(),
            mime_type: mime_type.to_string(),
            size: plaintext.len() as u64,
            mine: true,
        };
        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        insert_incoming_record(&transaction, &incoming)?;
        let tagged = transaction
            .execute(
                "UPDATE client_inbox
                 SET client_message_id = ?1, acknowledged = 1, acknowledged_at = NULL
                 WHERE event_id = ?2 AND room_id = ?3",
                rusqlite::params![operation_id, event_id, room_id],
            )
            .map_err(text)?;
        if tagged != 1 {
            return Err("could not tag outgoing attachment direction in local history".to_string());
        }
        insert_attachment_manifest(
            &transaction,
            &incoming,
            manifest_payload.as_slice(),
            "outgoing",
            Some(&operation_id),
        )?;
        // A recovery sync can quarantine this server-committed event before the
        // durable outbox has enough information to reconstruct its attachment.
        // Once the idempotent outgoing operation is confirmed and its manifest is
        // committed locally, that authenticated local record supersedes the stale
        // unreadable inbox placeholder and diagnostic.
        let attachment_body = serde_json::to_string(&json!({
            "fileId": file_id,
            "name": name,
            "mimeType": mime_type,
            "size": plaintext.len() as u64,
        }))
        .map_err(text)?;
        let normalized = transaction
            .execute(
                "UPDATE client_inbox SET kind = 'text', body = ?1
                 WHERE event_id = ?2 AND room_id = ?3 AND client_message_id = ?4",
                rusqlite::params![attachment_body, event_id, room_id, operation_id],
            )
            .map_err(text)?;
        if normalized != 1 {
            return Err(
                "could not normalize recovered outgoing attachment inbox record".to_string(),
            );
        }
        transaction
            .execute(
                "DELETE FROM client_undecryptable WHERE event_id = ?1",
                [&event_id],
            )
            .map_err(text)?;
        let removed = transaction
            .execute(
                "DELETE FROM client_attachment_outbox WHERE client_message_id = ?1 AND file_id = ?2",
                rusqlite::params![operation_id, file_id],
            )
            .map_err(text)?;
        if removed != 1 {
            return Err("attachment outbox disappeared before local history commit".to_string());
        }
        crash_at_test_failpoint("attachment_before_history_commit");
        transaction.commit().map_err(text)?;
        crash_at_test_failpoint("attachment_after_history_commit");
        self.reconcile_outgoing_attachment_handoff(incoming);
        self.processed.insert(event_id.clone());
        Ok(event_id)
    }

    /// Reconciles an outgoing attachment with any copy queued by a recovery sync.
    /// The durable SQLCipher attachment record is authoritative for sender direction.
    fn reconcile_outgoing_attachment_handoff(&mut self, mut incoming: Incoming) {
        let (event_id, file_id) = match &mut incoming {
            Incoming::Attachment {
                event_id,
                file_id,
                mine,
                ..
            } => {
                // The durable outgoing SQLCipher record is authoritative even
                // when recovery did not already enqueue an inbox copy.
                *mine = true;
                (event_id.clone(), file_id.clone())
            }
            _ => return,
        };
        let mut handoff_present = false;
        self.inbox.retain_mut(|item| {
            if let Incoming::Attachment {
                event_id: queued_event_id,
                file_id: queued_file_id,
                mine,
                ..
            } = item
            {
                if queued_event_id == &event_id || queued_file_id == &file_id {
                    if handoff_present {
                        return false;
                    }
                    *queued_event_id = event_id.clone();
                    *queued_file_id = file_id.clone();
                    *mine = true;
                    handoff_present = true;
                }
            }
            true
        });
        if !handoff_present {
            self.inbox.push(incoming);
        }
    }

    /// Resolves an attachment's owning room from this client's encrypted metadata.
    /// Used by the native multi-store router; caller-provided room IDs are not trusted.
    pub fn attachment_room_id(&self, file_id: &str) -> Result<Option<String>, String> {
        if file_id.trim().is_empty() || file_id.len() > 128 {
            return Err("invalid attachment fileId".to_string());
        }
        self.meta
            .query_row(
                "SELECT room_id FROM client_attachments WHERE file_id = ?1",
                [file_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(text)
    }

    /// Fetches the encrypted object only for the active authenticated device, then verifies and decrypts locally.
    pub fn download_attachment(&self, file_id: &str) -> Result<Vec<u8>, String> {
        if file_id.trim().is_empty() || file_id.len() > 128 {
            return Err("invalid attachment fileId".to_string());
        }
        let (room_id, manifest_bytes): (String, Vec<u8>) = self
            .meta
            .query_row(
                "SELECT room_id, manifest FROM client_attachments WHERE file_id = ?1",
                [file_id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map_err(text)?
            .ok_or_else(|| {
                "attachment manifest is not available in the encrypted local inbox".to_string()
            })?;
        let manifest_bytes = Zeroizing::new(manifest_bytes);
        let manifest =
            attachment_crypto::parse_manifest(manifest_bytes.as_slice(), file_id, &room_id)?;
        for attempt in 0..2 {
            let link = self.call(
                "GET",
                &format!("/files/{}/url", urlencoding::encode(file_id)),
                None,
            )?;
            let download_url = link
                .get("downloadUrl")
                .and_then(Value::as_str)
                .filter(|value| !value.trim().is_empty())
                .ok_or("file link response did not return downloadUrl")?;
            match self.download_signed_bytes(download_url, manifest.ciphertext_size) {
                Ok(ciphertext) => return attachment_crypto::decrypt(&ciphertext, &manifest),
                Err(error) if attempt == 0 && error.contains("signed download -> 403") => {
                    // Refresh the short-lived capability once; revoked devices still fail closed.
                    continue;
                }
                Err(error) => return Err(error),
            }
        }
        Err("could not obtain a valid signed attachment download".to_string())
    }

    /// Sends an opaque MLS application payload with a stable operation ID.
    /// Exact plaintext bytes and the sender ratchet are persisted before network I/O.
    pub fn send_application_payload_with_id(
        &mut self,
        room_id: &str,
        payload: &[u8],
        client_message_id: &str,
    ) -> Result<String, String> {
        if room_id.trim().is_empty()
            || client_message_id.is_empty()
            || client_message_id.len() > 64
            || !client_message_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("invalid room ID or clientMessageId".to_string());
        }
        self.ensure_writable()?;
        let text_body = std::str::from_utf8(payload).ok();
        let display_body = text_body
            .map(str::to_string)
            .unwrap_or_else(|| format!("opaque:{}", B64.encode(payload)));

        let completed: Option<(String, String, Option<String>, Option<Vec<u8>>, String)> = self
            .meta
            .query_row(
                "SELECT room_id, kind, body, payload, event_id
                 FROM client_inbox WHERE client_message_id = ?1",
                [client_message_id],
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
            .optional()
            .map_err(text)?;
        if let Some((stored_room, kind, body, stored_payload, event_id)) = completed {
            let same_payload = stored_payload
                .as_deref()
                .map(|stored| stored == payload)
                .unwrap_or_else(|| text_body.is_some_and(|text| body.as_deref() == Some(text)));
            let expected_kind = if text_body.is_some() {
                "text"
            } else {
                "unreadable"
            };
            if stored_room != room_id || kind != expected_kind || !same_payload {
                return Err(
                    "clientMessageId is already completed with a different room or payload"
                        .to_string(),
                );
            }
            return Ok(event_id);
        }

        if self.flush_pending_membership_commits()? > 0 {
            self.sync()?;
        }
        if let Some(reason) = self.desync_reason(room_id)? {
            return Err(format!(
                "комната рассинхронизирована, отправка приостановлена: {reason}"
            ));
        }

        let existing: Option<(String, String, Option<Vec<u8>>, Option<Vec<u8>>)> = self
            .meta
            .query_row(
                "SELECT room_id, body, payload, mls_message
                 FROM client_outbox WHERE local_id = ?1",
                [client_message_id],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
            )
            .optional()
            .map_err(text)?;
        let persisted_message = if let Some((stored_room, stored_body, stored_payload, message)) =
            existing
        {
            let same_payload = stored_payload
                .as_deref()
                .map(|stored| stored == payload)
                .unwrap_or_else(|| text_body.is_some_and(|text| stored_body == text));
            if stored_room != room_id || !same_payload {
                return Err(
                    "clientMessageId is already reserved for a different room or payload"
                        .to_string(),
                );
            }
            if stored_payload.is_none() {
                self.meta
                    .execute(
                        "UPDATE client_outbox SET payload = ?2 WHERE local_id = ?1 AND payload IS NULL",
                        rusqlite::params![client_message_id, payload],
                    )
                    .map_err(text)?;
            }
            message
        } else {
            self.meta
                .execute(
                    "INSERT INTO client_outbox (local_id, room_id, body, payload, seq)
                     VALUES (?1, ?2, ?3, ?4, (SELECT COALESCE(MAX(seq), 0) + 1 FROM client_outbox))",
                    rusqlite::params![client_message_id, room_id, display_body, payload],
                )
                .map_err(text)?;
            None
        };

        let message = match persisted_message {
            Some(message) => message,
            None => {
                let server_epoch = self.server_epoch(room_id)?;
                let local_epoch = self
                    .groups
                    .get(room_id)
                    .ok_or("комната не создана на этом устройстве")?
                    .mls
                    .epoch()
                    .as_u64();
                if local_epoch != server_epoch {
                    return Err(format!(
                        "устройство на эпохе {local_epoch}, сервер на {server_epoch}: сначала синхронизация"
                    ));
                }
                self.create_and_persist_outbox_message(room_id, client_message_id, payload)?
            }
        };

        let response = self.call(
            "POST",
            &format!("/mls/groups/{}/messages", urlencoding::encode(room_id)),
            Some(json!({
                "message": B64.encode(&message),
                "kind": "text",
                "forwarded": false,
                "clientMessageId": client_message_id
            })),
        )?;
        let event_id = response["event_id"]
            .as_str()
            .ok_or("сервер не вернул event_id")?
            .to_string();
        self.persist_outgoing_message(client_message_id, room_id, payload, &event_id)?;
        Ok(event_id)
    }

    fn insert_welcome_receipt(
        db: &Connection,
        welcome_id: i64,
        room_id: &str,
        bytes: &[u8],
        outcome: &str,
        reason: Option<&str>,
    ) -> Result<(), String> {
        db.execute(
            "INSERT OR IGNORE INTO client_welcome_receipts (welcome_id, room_id, welcome, outcome, reason, created_at, acked_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, NULL)",
            rusqlite::params![
                welcome_id,
                room_id,
                bytes,
                outcome,
                reason,
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_millis() as i64
            ],
        ).map_err(text)?;
        let existing: (String, Vec<u8>, String) = db.query_row(
            "SELECT room_id, welcome, outcome FROM client_welcome_receipts WHERE welcome_id = ?1",
            [welcome_id],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
        ).map_err(text)?;
        if existing.0 != room_id || existing.1 != bytes || existing.2 != outcome {
            return Err(format!(
                "Welcome receipt identity collision for id {welcome_id}"
            ));
        }
        Ok(())
    }

    fn persist_welcome_receipt(
        &mut self,
        welcome_id: i64,
        room_id: &str,
        bytes: &[u8],
        outcome: &str,
        reason: Option<&str>,
    ) -> Result<(), String> {
        let tx = self.meta.unchecked_transaction().map_err(text)?;
        Self::insert_welcome_receipt(&tx, welcome_id, room_id, bytes, outcome, reason)?;
        tx.commit().map_err(text)?;
        Ok(())
    }

    pub fn welcome_receipt_status(
        &self,
        welcome_id: i64,
    ) -> Result<Option<(String, Option<String>, bool)>, String> {
        use rusqlite::OptionalExtension;
        self.meta
            .query_row(
                "SELECT outcome, reason, acked_at FROM client_welcome_receipts WHERE welcome_id = ?1",
                [welcome_id],
                |row| {
                    let outcome: String = row.get(0)?;
                    let reason: Option<String> = row.get(1)?;
                    let acked_at: Option<i64> = row.get(2)?;
                    Ok((outcome, reason, acked_at.is_some()))
                },
            )
            .optional()
            .map_err(text)
    }

    fn welcome_scope_query(&self) -> String {
        welcome_scope_query(&self.welcome_scope)
    }

    fn welcome_scope_payload(&self) -> Value {
        welcome_scope_payload(&self.welcome_scope)
    }

    fn welcome_room_matches_scope(&self, room_id: &str) -> Result<bool, String> {
        let actual = self.room_storage_scope(room_id)?;
        Ok(welcome_scope_matches(&self.welcome_scope, &actual))
    }

    fn ack_welcome(&mut self, welcome_id: i64) -> Result<(), String> {
        use rusqlite::OptionalExtension;
        let room_id: Option<String> = self
            .meta
            .query_row(
                "SELECT room_id FROM client_welcome_receipts WHERE welcome_id = ?1",
                [welcome_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(text)?;
        let room_id =
            room_id.ok_or_else(|| "Welcome ACK has no durable local receipt".to_string())?;
        if !self.welcome_room_matches_scope(&room_id)? {
            return Err("refusing Welcome ACK from a different storage scope".to_string());
        }
        let response = self.call(
            "POST",
            &format!("/mls/welcomes/{welcome_id}/ack"),
            Some(json!({ "scope": self.welcome_scope_payload() })),
        );
        if let Err(error) = response {
            // 404 means the server already accepted the ACK (or the row is no longer pending).
            if !error.contains(" -> 404") {
                return Err(error);
            }
        }
        self.meta.execute(
            "UPDATE client_welcome_receipts SET acked_at = ?2 WHERE welcome_id = ?1 AND acked_at IS NULL",
            rusqlite::params![
                welcome_id,
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_millis() as i64
            ],
        ).map_err(text)?;
        Ok(())
    }

    fn retry_pending_welcome_acks(&mut self) -> Result<(), String> {
        let ids: Vec<i64> = {
            let mut statement = self.meta.prepare(
                "SELECT welcome_id FROM client_welcome_receipts WHERE acked_at IS NULL ORDER BY created_at, welcome_id"
            ).map_err(text)?;
            let rows = statement.query_map([], |row| row.get(0)).map_err(text)?;
            rows.collect::<Result<Vec<_>, _>>().map_err(text)?
        };
        for welcome_id in ids {
            // Leave the durable receipt pending if the ACK cannot be confirmed.
            let _ = self.ack_welcome(welcome_id);
        }
        Ok(())
    }

    /// Reads pending Welcome KeyPackage references without ACKing or mutating either store.
    /// The session coordinator uses this snapshot to locate device-global source material.
    pub fn pending_welcome_key_package_refs(
        &mut self,
    ) -> Result<Vec<PendingWelcomeKeyPackageRefs>, String> {
        let pending_path = format!("/mls/welcomes?{}", self.welcome_scope_query());
        let pending = self.call("GET", &pending_path, None)?;
        let mut snapshots = Vec::new();
        for row in pending["welcomes"].as_array().cloned().unwrap_or_default() {
            let Some(welcome_id) = row["id"].as_i64() else {
                continue;
            };
            let Some(room_id) = row["roomId"].as_str().filter(|id| !id.trim().is_empty()) else {
                continue;
            };
            if !self.welcome_room_matches_scope(room_id)? {
                continue;
            }
            let Some(encoded) = row["welcome"].as_str() else {
                continue;
            };
            let Ok(bytes) = B64.decode(encoded) else {
                continue;
            };
            let Ok(message) = MlsMessageIn::tls_deserialize_exact(&bytes) else {
                continue;
            };
            let MlsMessageBodyIn::Welcome(welcome) = message.extract() else {
                continue;
            };
            let references = welcome_key_package_refs(&welcome)?;
            snapshots.push(PendingWelcomeKeyPackageRefs {
                welcome_id,
                room_id: room_id.to_string(),
                references,
            });
        }
        Ok(snapshots)
    }

    /// Входит в группы по Welcome. Permanent failures first commit a durable receipt, then ACK.
    /// GroupAlreadyExists and indeterminate Library/Storage failures are never ACKed or quarantined.
    fn join_welcomes(&mut self) -> Result<(), String> {
        self.retry_pending_welcome_acks()?;
        let pending_path = format!("/mls/welcomes?{}", self.welcome_scope_query());
        let pending = self.call("GET", &pending_path, None)?;
        for row in pending["welcomes"].as_array().cloned().unwrap_or_default() {
            let Some(welcome_id) = row["id"].as_i64() else {
                continue;
            };
            let Some(room_id) = row["roomId"].as_str().filter(|id| !id.trim().is_empty()) else {
                continue;
            };
            // Defense in depth: never persist, quarantine, join, or ACK a Welcome
            // unless the authenticated server classifies its room in this client's store.
            if !self.welcome_room_matches_scope(room_id)? {
                continue;
            }
            let encoded = row["welcome"].as_str().unwrap_or_default();
            let bytes = match B64.decode(encoded) {
                Ok(bytes) => bytes,
                Err(error) => {
                    let raw = encoded.as_bytes();
                    if self
                        .persist_welcome_receipt(
                            welcome_id,
                            room_id,
                            raw,
                            "quarantined",
                            Some(&format!("Welcome base64 is malformed: {error}")),
                        )
                        .is_ok()
                    {
                        let _ = self.ack_welcome(welcome_id);
                    }
                    continue;
                }
            };

            let existing: Option<(String, Vec<u8>, String, Option<i64>)> = {
                use rusqlite::OptionalExtension;
                self.meta.query_row(
                    "SELECT room_id, welcome, outcome, acked_at FROM client_welcome_receipts WHERE welcome_id = ?1",
                    [welcome_id],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
                ).optional().map_err(text)?
            };
            if let Some((stored_room, stored_welcome, _outcome, acked_at)) = existing {
                if stored_room != room_id || stored_welcome != bytes {
                    self.record_desync(room_id, "Welcome receipt identity collision")?;
                    continue;
                }
                if acked_at.is_none() {
                    let _ = self.ack_welcome(welcome_id);
                }
                continue;
            }

            // A second Welcome for a room already joined by this client is a replay,
            // even if OpenMLS now reports NoMatchingKeyPackage because the original
            // KeyPackage was consumed. Detect it before attempting to decrypt/claim keys.
            // Keep the server item pending and make the room require explicit recovery.
            // The durable client_rooms row is authoritative even if the in-memory
            // group cache is temporarily absent. A replay must never be interpreted
            // as a fresh join merely because the cache lookup misses.
            let locally_joined: bool = self
                .meta
                .query_row(
                    "SELECT EXISTS(SELECT 1 FROM client_rooms WHERE room_id = ?1)",
                    [room_id],
                    |row| row.get(0),
                )
                .map_err(text)?;
            if locally_joined || self.groups.contains_key(room_id) {
                self.record_desync(
                    room_id,
                    "Duplicate Welcome for an already joined room; retain Welcome without ACK for explicit recovery",
                )?;
                continue;
            }

            let message = match MlsMessageIn::tls_deserialize_exact(&bytes) {
                Ok(message) => message,
                Err(error) => {
                    if self
                        .persist_welcome_receipt(
                            welcome_id,
                            room_id,
                            &bytes,
                            "quarantined",
                            Some(&format!("Malformed Welcome encoding: {error}")),
                        )
                        .is_ok()
                    {
                        let _ = self.ack_welcome(welcome_id);
                    }
                    continue;
                }
            };
            let welcome = match message.extract() {
                MlsMessageBodyIn::Welcome(welcome) => welcome,
                _ => {
                    if self
                        .persist_welcome_receipt(
                            welcome_id,
                            room_id,
                            &bytes,
                            "quarantined",
                            Some("Server item is not an MLS Welcome"),
                        )
                        .is_ok()
                    {
                        let _ = self.ack_welcome(welcome_id);
                    }
                    continue;
                }
            };
            let serialized_key_package_refs = welcome_key_package_refs(&welcome)?;
            if serialized_key_package_refs.len() != welcome.secrets().len() {
                continue;
            }
            // Resolve the exact KeyPackage references from the parsed Welcome without
            // mutating storage. An organization provider must not quarantine or ACK a
            // Welcome whose one-time device KeyPackage still resides in the personal store.
            let mut matching_key_packages = 0usize;
            for encrypted_group_secrets in welcome.secrets() {
                let key_package_ref = encrypted_group_secrets.new_member();
                let key_package: Option<openmls::key_packages::KeyPackageBundle> = self
                    .provider
                    .storage()
                    .key_package(&key_package_ref)
                    .map_err(text)?;
                if key_package.is_some() {
                    matching_key_packages += 1;
                }
            }
            if matching_key_packages != 1 {
                // Missing or ambiguous ownership is recoverable only after the session-level
                // transfer coordinator proves the exact source bundle. Keep the server item
                // pending and do not ACK it.
                continue;
            }

            let join_config = MlsGroupJoinConfig::builder()
                .use_ratchet_tree_extension(true)
                .max_past_epochs(MAX_PAST_EPOCHS)
                .build();
            // Welcome processing consumes a KeyPackage as well as materializing the
            // group. Both operations must use the same SQL transaction as the room
            // index and receipt, otherwise a crash can consume the KeyPackage while
            // rolling back the group and make the server Welcome impossible to replay.
            let transaction = self.meta.unchecked_transaction().map_err(text)?;
            let transactional_provider = DeviceProvider::new(
                Arc::clone(&self.provider.crypto),
                TransactionConnection(&transaction),
            );
            let staged = match StagedWelcome::new_from_welcome(
                &transactional_provider,
                &join_config,
                welcome,
                None,
            ) {
                Ok(staged) => staged,
                Err(error) => {
                    drop(transactional_provider);
                    drop(transaction);
                    match error {
                        WelcomeError::GroupAlreadyExists => {
                            self.record_desync(
                                room_id,
                                "GroupAlreadyExists while replaying Welcome; retain Welcome without ACK for explicit recovery",
                            )?;
                        }
                        WelcomeError::LibraryError(_) | WelcomeError::StorageError(_) => {
                            // Indeterminate: keep the server Welcome pending and do not quarantine.
                        }
                        other => {
                            if self
                                .persist_welcome_receipt(
                                    welcome_id,
                                    room_id,
                                    &bytes,
                                    "quarantined",
                                    Some(&format!("Permanent Welcome error: {other:?}")),
                                )
                                .is_ok()
                            {
                                let _ = self.ack_welcome(welcome_id);
                            }
                        }
                    }
                    continue;
                }
            };
            if ensure_supported_welcome_ciphersuite(staged.group_context().ciphersuite()).is_err() {
                drop(staged);
                drop(transactional_provider);
                drop(transaction);
                if self
                    .persist_welcome_receipt(
                        welcome_id,
                        room_id,
                        &bytes,
                        "quarantined",
                        Some("Unsupported MLS ciphersuite; only X25519/Ed25519 is enabled"),
                    )
                    .is_ok()
                {
                    let _ = self.ack_welcome(welcome_id);
                }
                continue;
            }
            let mls = match staged.into_group(&transactional_provider) {
                Ok(group) => group,
                Err(error) => {
                    drop(transactional_provider);
                    drop(transaction);
                    match error {
                        WelcomeError::GroupAlreadyExists => {
                            self.record_desync(
                                room_id,
                                "GroupAlreadyExists while materializing Welcome; retain Welcome without ACK for explicit recovery",
                            )?;
                        }
                        WelcomeError::LibraryError(_) | WelcomeError::StorageError(_) => {
                            // Indeterminate storage errors leave the server Welcome pending.
                        }
                        other => {
                            if self
                                .persist_welcome_receipt(
                                    welcome_id,
                                    room_id,
                                    &bytes,
                                    "quarantined",
                                    Some(&format!(
                                        "Permanent Welcome materialization error: {other:?}"
                                    )),
                                )
                                .is_ok()
                            {
                                let _ = self.ack_welcome(welcome_id);
                            }
                        }
                    }
                    continue;
                }
            };
            drop(transactional_provider);

            let actual_room = String::from_utf8_lossy(mls.group_id().as_slice()).to_string();
            if actual_room != room_id {
                drop(mls);
                drop(transaction);
                self.record_desync(
                    room_id,
                    &format!("Welcome group ID mismatch: server={room_id}, MLS={actual_room}"),
                )?;
                if self
                    .persist_welcome_receipt(
                        welcome_id,
                        room_id,
                        &bytes,
                        "quarantined",
                        Some("Welcome group ID does not match server room ID"),
                    )
                    .is_ok()
                {
                    let _ = self.ack_welcome(welcome_id);
                }
                continue;
            }

            let join_epoch = mls.epoch().as_u64();
            crash_at_test_failpoint("after_welcome_group_materialization");
            if transaction
                .execute(
                    "INSERT OR REPLACE INTO client_rooms (room_id, join_epoch) VALUES (?1, ?2)",
                    (&room_id, join_epoch as i64),
                )
                .is_err()
            {
                drop(mls);
                drop(transaction);
                continue;
            }
            crash_at_test_failpoint("after_welcome_room_index_write");
            if Self::insert_welcome_receipt(
                &transaction,
                welcome_id,
                room_id,
                &bytes,
                "joined",
                None,
            )
            .is_err()
            {
                drop(mls);
                drop(transaction);
                continue;
            }
            crash_at_test_failpoint("after_welcome_receipt_write");
            crash_at_test_failpoint("before_welcome_transaction_commit");
            if transaction.commit().is_err() {
                drop(mls);
                continue;
            }
            crash_at_test_failpoint("after_welcome_transaction_commit");

            self.groups
                .insert(room_id.to_string(), Group { mls, join_epoch });
            // The durable receipt is committed before the network ACK. A lost ACK is
            // replayed from retry_pending_welcome_acks() after process restart.
            let _ = self.ack_welcome(welcome_id);
        }
        Ok(())
    }

    /// Читает комнату: сообщения идут по эпохам, коммит N -> N+1 применяется после сообщений эпохи N.
    /// Обработка одного события комнаты (аудит, P0.1 и P0.3): расшифровка, постоянная или временная ошибка.
    fn process_event(
        &mut self,
        room_id: &str,
        event_id: &str,
        bytes: &[u8],
        outer_file_id: Option<&str>,
        out: &mut Vec<Incoming>,
    ) -> Result<(), String> {
        let parsed = MlsMessageIn::tls_deserialize_exact(bytes)
            .ok()
            .and_then(|message| message.try_into_protocol_message().ok());
        let Some(protocol) = parsed else {
            let incoming = Incoming::Unreadable {
                room_id: room_id.to_string(),
                event_id: event_id.to_string(),
                mine: false,
            };
            let transaction = self.meta.unchecked_transaction().map_err(text)?;
            if let Err(error) = insert_incoming_record(&transaction, &incoming)
                .and_then(|_| insert_processed_event(&transaction, event_id))
                .and_then(|_| {
                    insert_undecryptable_record(
                        &transaction,
                        event_id,
                        room_id,
                        "сообщение не разбирается",
                    )?;
                    Ok(())
                })
            {
                drop(transaction);
                return Err(format!(
                    "временная ошибка сохранения unreadable inbox item: {error}"
                ));
            }
            transaction.commit().map_err(|error| {
                format!(
                    "временная ошибка фиксации unreadable inbox item: {}",
                    text(error)
                )
            })?;
            self.processed.insert(event_id.to_string());
            out.push(incoming);
            return Ok(());
        };

        // MLS ratchet state, durable inbox content and processed marker share one
        // SQLCipher transaction. If the process dies before commit, all three roll back.
        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        let transactional_provider = DeviceProvider::new(
            Arc::clone(&self.provider.crypto),
            TransactionConnection(&transaction),
        );
        let processed_result = {
            let group = self
                .groups
                .get_mut(room_id)
                .ok_or("комната не создана на этом устройстве")?;
            group.mls.process_message(&transactional_provider, protocol)
        };
        // At this point OpenMLS has written the receive-ratchet state, while
        // the durable inbox and processed marker are deliberately not written yet.
        crash_at_test_failpoint("after_application_mls_write");
        drop(transactional_provider);

        match processed_result {
            Ok(processed) => {
                let (incoming, unreadable_reason, attachment_manifest) = match processed
                    .into_content()
                {
                    ProcessedMessageContent::ApplicationMessage(app) => {
                        let payload = Zeroizing::new(app.into_bytes());
                        if attachment_crypto::is_attachment_manifest(payload.as_slice()) {
                            match outer_file_id {
                                    Some(file_id) => match attachment_crypto::parse_manifest(
                                        payload.as_slice(),
                                        file_id,
                                        room_id,
                                    ) {
                                        Ok(manifest) => (
                                            Incoming::Attachment {
                                                room_id: room_id.to_string(),
                                                event_id: event_id.to_string(),
                                                file_id: manifest.file_id.clone(),
                                                name: manifest.name.clone(),
                                                mime_type: manifest.mime_type.clone(),
                                                size: manifest.size,
                                                mine: false,
                                            },
                                            None,
                                            Some(payload),
                                        ),
                                        Err(_) => (
                                            Incoming::Unreadable {
                                                room_id: room_id.to_string(),
                                                event_id: event_id.to_string(),
                                                mine: false,
                                            },
                                            Some("attachment manifest failed validation or outer binding"),
                                            None,
                                        ),
                                    },
                                    None => (
                                        Incoming::Unreadable {
                                            room_id: room_id.to_string(),
                                            event_id: event_id.to_string(),
                                            mine: false,
                                        },
                                        Some("attachment manifest is missing its outer file reference"),
                                        None,
                                    ),
                                }
                        } else if outer_file_id.is_some() {
                            (
                                    Incoming::Unreadable {
                                        room_id: room_id.to_string(),
                                        event_id: event_id.to_string(),
                                        mine: false,
                                    },
                                    Some("outer file reference is not bound to an MLS attachment manifest"),
                                    None,
                                )
                        } else {
                            match String::from_utf8(payload.to_vec()) {
                                Ok(text) => (
                                    Incoming::Text {
                                        room_id: room_id.to_string(),
                                        event_id: event_id.to_string(),
                                        text,
                                        mine: false,
                                    },
                                    None,
                                    None,
                                ),
                                Err(_) => (
                                    Incoming::Unreadable {
                                        room_id: room_id.to_string(),
                                        event_id: event_id.to_string(),
                                        mine: false,
                                    },
                                    Some("application payload is not valid UTF-8"),
                                    None,
                                ),
                            }
                        }
                    }
                    _ => (
                        Incoming::Unreadable {
                            room_id: room_id.to_string(),
                            event_id: event_id.to_string(),
                            mine: false,
                        },
                        Some("MLS message is not an application message"),
                        None,
                    ),
                };

                if let Err(error) = insert_incoming_record(&transaction, &incoming)
                    .and_then(|_| {
                        if let Some(manifest) = attachment_manifest.as_deref() {
                            insert_attachment_manifest(
                                &transaction,
                                &incoming,
                                manifest,
                                "incoming",
                                None,
                            )?;
                        }
                        insert_processed_event(&transaction, event_id)
                    })
                    .and_then(|_| {
                        if let Some(reason) = unreadable_reason {
                            insert_undecryptable_record(&transaction, event_id, room_id, reason)?;
                        }
                        Ok(())
                    })
                {
                    drop(transaction);
                    self.reload_group(room_id)?;
                    return Err(format!(
                        "временная ошибка сохранения MLS inbox, повтор позже: {error}"
                    ));
                }

                crash_at_test_failpoint("before_application_transaction_commit");
                if let Err(error) = transaction.commit() {
                    self.reload_group(room_id)?;
                    return Err(format!(
                        "временная ошибка фиксации MLS inbox, повтор позже: {}",
                        text(error)
                    ));
                }
                crash_at_test_failpoint("after_application_transaction_commit");
                self.processed.insert(event_id.to_string());
                out.push(incoming);
            }
            Err(error) => match classify_process_error(&error) {
                Failure::Transient => {
                    drop(transaction);
                    self.reload_group(room_id)?;
                    return Err(format!("временная ошибка обработки, повтор позже: {error}"));
                }
                Failure::Permanent(reason) => {
                    drop(transaction);
                    self.reload_group(room_id)?;
                    let incoming = Incoming::Unreadable {
                        room_id: room_id.to_string(),
                        event_id: event_id.to_string(),
                        mine: false,
                    };
                    let quarantine = self.meta.unchecked_transaction().map_err(text)?;
                    if let Err(error) = insert_incoming_record(&quarantine, &incoming) {
                        drop(quarantine);
                        return Err(format!(
                            "временная ошибка сохранения unreadable inbox item: {error}"
                        ));
                    }
                    if let Err(error) =
                        insert_undecryptable_record(&quarantine, event_id, room_id, reason)
                    {
                        drop(quarantine);
                        return Err(format!(
                            "временная ошибка сохранения unreadable diagnostic: {}",
                            error
                        ));
                    }
                    if let Err(error) = insert_processed_event(&quarantine, event_id) {
                        drop(quarantine);
                        return Err(format!(
                            "временная ошибка сохранения processed marker: {error}"
                        ));
                    }
                    quarantine.commit().map_err(|error| {
                        format!(
                            "временная ошибка фиксации unreadable inbox item: {}",
                            text(error)
                        )
                    })?;
                    self.processed.insert(event_id.to_string());
                    out.push(incoming);
                }
            },
        }
        Ok(())
    }

    fn sync_room(
        &mut self,
        room_id: &str,
        out: &mut Vec<Incoming>,
        include_application_events: bool,
    ) -> Result<(), String> {
        let mut pending: Vec<(u64, String, Vec<u8>, Option<String>)> = Vec::new();
        if include_application_events {
            let events = self
                .call(
                    "GET",
                    &format!("/rooms/{}/events", urlencoding::encode(room_id)),
                    None,
                )
                .map_err(|error| {
                    if is_retryable(&error) {
                        format!("временная ошибка загрузки событий: {error}")
                    } else {
                        error
                    }
                })?;
            for ev in events["events"].as_array().cloned().unwrap_or_default() {
                let event_id = ev
                    .get("event_id")
                    .and_then(Value::as_str)
                    .filter(|id| !id.trim().is_empty())
                    .map(str::to_string)
                    .ok_or_else(|| {
                        "ошибка контракта ответа: event_id отсутствует, не строка или пустой"
                            .to_string()
                    })?;
                let content = ev
                    .get("content")
                    .and_then(Value::as_object)
                    .ok_or_else(|| {
                        "ошибка контракта ответа: event content отсутствует или не объект"
                            .to_string()
                    })?;
                let file_ref = content.get("file");
                let legacy_file_ref = content.get("fileId");
                if let (Some(Value::String(file)), Some(Value::String(legacy))) =
                    (file_ref, legacy_file_ref)
                {
                    if file != legacy {
                        return Err(
                            "ошибка контракта ответа: file и fileId содержат разные идентификаторы"
                                .to_string(),
                        );
                    }
                }
                let outer_file_id = match file_ref.or(legacy_file_ref) {
                    Some(Value::String(file_id)) if !file_id.trim().is_empty() => {
                        Some(file_id.clone())
                    }
                    Some(_) => return Err(
                        "ошибка контракта ответа: event content.file должен быть непустой строкой"
                            .to_string(),
                    ),
                    None => None,
                };
                let Some(mls_b64) = ev["content"]["mls"].as_str() else {
                    continue;
                };
                if self.processed.contains(&event_id) {
                    continue;
                }
                // Malformed base64 or TLS payloads are persisted through the same durable
                // inbox transaction as every other unreadable event.
                let Ok(bytes) = B64.decode(mls_b64) else {
                    self.process_event(room_id, &event_id, &[], outer_file_id.as_deref(), out)?;
                    continue;
                };
                let parsed = MlsMessageIn::tls_deserialize_exact(&bytes)
                    .ok()
                    .and_then(|message| message.try_into_protocol_message().ok());
                let Some(protocol) = parsed else {
                    self.process_event(room_id, &event_id, &bytes, outer_file_id.as_deref(), out)?;
                    continue;
                };
                pending.push((protocol.epoch().as_u64(), event_id, bytes, outer_file_id));
            }
        }
        let current = self
            .groups
            .get(room_id)
            .ok_or("комната не создана на этом устройстве")?
            .mls
            .epoch()
            .as_u64();
        let commits = self
            .call(
                "GET",
                &format!(
                    "/mls/groups/{}/commits?since={current}",
                    urlencoding::encode(room_id)
                ),
                None,
            )
            .map_err(|error| {
                if is_retryable(&error) {
                    format!("временная ошибка загрузки Commit: {error}")
                } else {
                    error
                }
            })?;
        let commits: Vec<(u64, Vec<u8>, Value)> = commits["commits"]
            .as_array()
            .cloned()
            .unwrap_or_default()
            .iter()
            .map(|c| {
                Ok((
                    c["epoch"].as_u64().ok_or("нет эпохи")?,
                    B64.decode(c["commit"].as_str().ok_or("коммит не строка")?)
                        .map_err(text)?,
                    json!({
                        "changes": c.get("changes").cloned().unwrap_or(Value::Null),
                        "welcomeRecipients": c.get("welcomeRecipients").cloned().unwrap_or(Value::Null),
                    }),
                ))
            })
            .collect::<Result<_, String>>()?;

        let join_epoch = self.groups[room_id].join_epoch;
        let before_join: Vec<String> = pending
            .iter()
            .filter(|(e, _, _, _)| *e < join_epoch)
            .map(|(_, id, _, _)| id.clone())
            .collect();
        for event_id in before_join {
            self.mark_processed(room_id, &event_id)?;
        }
        loop {
            let epoch = self.groups[room_id].mls.epoch().as_u64();
            let ready: Vec<(String, Vec<u8>, Option<String>)> = pending
                .iter()
                .filter(|(e, id, _, _)| *e == epoch && !self.processed.contains(id))
                .map(|(_, id, bytes, file_id)| (id.clone(), bytes.clone(), file_id.clone()))
                .collect();
            for (event_id, bytes, outer_file_id) in ready {
                self.process_event(room_id, &event_id, &bytes, outer_file_id.as_deref(), out)?;
            }
            let Some((commit_epoch, commit, metadata)) =
                commits.iter().find(|(e, _, _)| *e == epoch + 1)
            else {
                break;
            };
            if let Some(reason) = self.commit_is_quarantined(room_id, *commit_epoch, commit)? {
                self.record_desync(
                    room_id,
                    &format!("Commit epoch {commit_epoch} already quarantined: {reason}"),
                )?;
                return Err(format!(
                    "RecoveryRequired: Commit epoch {commit_epoch} is quarantined"
                ));
            }
            let parsed = MlsMessageIn::tls_deserialize_exact(commit)
                .map_err(text)
                .and_then(|message| message.try_into_protocol_message().map_err(text));
            let protocol = match parsed {
                Ok(protocol) => protocol,
                Err(error) => {
                    let reason = format!("Commit encoding is invalid: {error}");
                    self.quarantine_commit(room_id, *commit_epoch, commit, &reason)?;
                    return Err(format!("RecoveryRequired: {reason}"));
                }
            };
            // Commit processing and merge must use the same SQLCipher transaction
            // as the OpenMLS storage provider. Otherwise a crash can persist the new
            // epoch while the client has not durably completed the corresponding sync.
            let transaction = self.meta.unchecked_transaction().map_err(text)?;
            let transactional_provider = DeviceProvider::new(
                Arc::clone(&self.provider.crypto),
                TransactionConnection(&transaction),
            );
            let processed_result = {
                let group = self
                    .groups
                    .get_mut(room_id)
                    .ok_or("комната не создана на этом устройстве")?;
                group.mls.process_message(&transactional_provider, protocol)
            };
            let processed = match processed_result {
                Ok(processed) => processed,
                Err(error) => {
                    drop(transactional_provider);
                    drop(transaction);
                    self.reload_group(room_id)?;
                    match classify_process_error(&error) {
                        Failure::Transient => {
                            return Err(format!(
                                "временная ошибка обработки Commit, повтор позже: {error}"
                            ));
                        }
                        Failure::Permanent(classification) => {
                            let reason = format!("{classification}: {error}");
                            self.quarantine_commit(room_id, *commit_epoch, commit, &reason)?;
                            return Err(format!("RecoveryRequired: {reason}"));
                        }
                    }
                }
            };
            let staged = match processed.into_content() {
                ProcessedMessageContent::StagedCommitMessage(staged) => staged,
                _ => {
                    drop(transactional_provider);
                    drop(transaction);
                    self.reload_group(room_id)?;
                    let reason = "серверная запись не является MLS StagedCommit";
                    self.quarantine_commit(room_id, *commit_epoch, commit, reason)?;
                    return Err(format!("RecoveryRequired: {reason}"));
                }
            };
            if !metadata["changes"].is_null() {
                let verification = {
                    let group = self
                        .groups
                        .get(room_id)
                        .ok_or("комната не создана на этом устройстве")?;
                    verify_staged_membership_metadata(&group.mls, staged.as_ref(), metadata)
                };
                if let Err(reason) = verification {
                    drop(transactional_provider);
                    drop(transaction);
                    self.reload_group(room_id)?;
                    self.quarantine_commit(room_id, *commit_epoch, commit, &reason)?;
                    return Err(format!("RecoveryRequired: {reason}"));
                }
            }
            let merge = {
                let group = self
                    .groups
                    .get_mut(room_id)
                    .ok_or("комната не создана на этом устройстве")?;
                group
                    .mls
                    .merge_staged_commit(&transactional_provider, *staged)
            };
            drop(transactional_provider);
            if let Err(error) = merge {
                drop(transaction);
                self.reload_group(room_id)?;
                return Err(format!(
                    "временная ошибка слияния Commit, повтор позже: {error}"
                ));
            }
            // OpenMLS has merged the new epoch inside the still-open transaction.
            // A forced process exit here must roll the epoch back on disk.
            crash_at_test_failpoint("after_inbound_commit_merge");
            if let Err(error) = transaction.commit() {
                self.reload_group(room_id)?;
                return Err(format!(
                    "временная ошибка фиксации MLS Commit, повтор позже: {}",
                    text(error)
                ));
            }
            // A separate-process restart must observe the fully committed epoch.
            // This failpoint is debug-only and deliberately sits strictly after COMMIT.
            crash_at_test_failpoint("after_inbound_commit_transaction_commit");
        }

        // Опоздавшие события (аудит, P0.3): их эпоха уже пройдена. Внутри окна пробуем расшифровать,
        // за пределами окна — явная постоянная ошибка с причиной, а не молчаливый пропуск.
        let final_epoch = self.groups[room_id].mls.epoch().as_u64();
        let late: Vec<(String, Vec<u8>, u64, Option<String>)> = pending
            .iter()
            .filter(|(epoch, id, _, _)| *epoch < final_epoch && !self.processed.contains(id))
            .map(|(epoch, id, bytes, file_id)| (id.clone(), bytes.clone(), *epoch, file_id.clone()))
            .collect();
        for (event_id, bytes, epoch, outer_file_id) in late {
            if final_epoch - epoch > MAX_PAST_EPOCHS as u64 {
                self.record_unreadable(
                    room_id,
                    &event_id,
                    "вне окна эпох: нужна пересинхронизация по приглашению",
                )?;
                self.mark_processed(room_id, &event_id)?;
                out.push(Incoming::Unreadable {
                    room_id: room_id.to_string(),
                    event_id: event_id.clone(),
                    mine: false,
                });
            } else {
                self.process_event(room_id, &event_id, &bytes, outer_file_id.as_deref(), out)?;
            }
        }

        // Future-epoch events are not corrupt: they are waiting for the missing
        // Commit. Persist this room-scoped state and retry it on the next sync.
        let future_event_ids: Vec<String> = pending
            .iter()
            .filter(|(epoch, event_id, _, _)| {
                *epoch > final_epoch && !self.processed.contains(event_id)
            })
            .map(|(_, event_id, _, _)| event_id.clone())
            .collect();
        if !future_event_ids.is_empty() {
            self.set_waiting_for_commit(room_id, final_epoch.saturating_add(1), &future_event_ids)?;
        } else if let Some((expected_epoch, _)) = self.waiting_for_commit(room_id)? {
            let commit_available = commits.iter().any(|(epoch, _, _)| *epoch == expected_epoch);
            if final_epoch >= expected_epoch || commit_available {
                self.clear_waiting_for_commit(room_id)?;
            }
        }
        Ok(())
    }

    /// Полная синхронизация: вход по приветствиям и чтение всех комнат устройства.
    pub fn sync(&mut self) -> Result<Vec<Incoming>, String> {
        self.flush_pending_membership_commits()?;
        self.resume_claim_pending_invites()?;
        self.join_welcomes()?;
        let rooms: Vec<String> = self.groups.keys().cloned().collect();
        let mut out = Vec::new();
        for room in rooms {
            match self.sync_room(&room, &mut out, true) {
                Ok(()) => self.check_consistency(&room)?,
                // Сервер больше не пускает устройство в комнату: это расхождение состава, а не причина остановить все комнаты.
                Err(e) if e.contains("not a member") => self.check_consistency(&room)?,
                // Некорректный event identity — ошибка контракта ответа, а не повреждение MLS room.
                Err(e) if classify_api_failure(&e).kind == ApiFailureKind::Contract => continue,
                // Сетевые/HTTP и локальные временные ошибки возвращаются вызывающему коду без MLS-карантина.
                Err(e)
                    if e.contains("временная ошибка")
                        || is_retryable(&e)
                        || is_access_failure(&e) =>
                {
                    return Err(e)
                }
                // Постоянная ошибка относится только к этой комнате; остальные комнаты продолжают синхронизацию.
                Err(e) => {
                    self.record_desync(&room, &format!("требуется восстановление состояния: {e}"))?
                }
            }
        }
        Ok(out)
    }

    /// Ставит текст в очередь отправки: он уйдёт, когда появится связь. Возвращает локальный номер.
    pub fn enqueue_text(&mut self, room_id: &str, plaintext: &str) -> Result<String, String> {
        let local_id = hex_encode(&self.provider.rand().random_vec(16).map_err(text)?);
        self.meta
            .execute(
                "INSERT INTO client_outbox (local_id, room_id, body, seq) VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(seq), 0) + 1 FROM client_outbox))",
                (&local_id, room_id, plaintext),
            )
            .map_err(text)?;
        Ok(local_id)
    }

    /// Local MLS rooms restored from the persistent SQLCipher-backed client.
    pub fn local_room_ids(&self) -> Vec<String> {
        let mut room_ids = self.groups.keys().cloned().collect::<Vec<_>>();
        room_ids.sort();
        room_ids
    }

    /// Pending text and attachment bubbles for restoring the UI after process restart.
    /// Attachment keys remain inside the encrypted manifest and are never returned here.
    pub fn pending_outbox_for_room_json(&self, room_id: &str) -> Result<String, String> {
        if room_id.trim().is_empty() || room_id.len() > 255 {
            return Err("invalid MLS room id".to_string());
        }
        let mut pending = Vec::new();
        {
            let mut statement = self
                .meta
                .prepare(
                    "SELECT local_id, body, payload FROM client_outbox
                     WHERE room_id = ?1 ORDER BY seq",
                )
                .map_err(text)?;
            let rows = statement
                .query_map([room_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Option<Vec<u8>>>(2)?,
                    ))
                })
                .map_err(text)?;
            for row in rows {
                let (local_id, body, payload) = row.map_err(text)?;
                let opaque = body.starts_with("opaque:");
                pending.push(json!({
                    "local_id": local_id,
                    "room_id": room_id,
                    "kind": if opaque { "opaque" } else { "text" },
                    "text": if opaque { Value::Null } else { Value::String(body) },
                    "payload_bytes": payload.as_ref().map_or(0, Vec::len),
                }));
            }
        }
        {
            let mut statement = self
                .meta
                .prepare(
                    "SELECT client_message_id, file_id, manifest, uploaded
                     FROM client_attachment_outbox
                     WHERE room_id = ?1 ORDER BY created_at, client_message_id",
                )
                .map_err(text)?;
            let rows = statement
                .query_map([room_id], |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, Vec<u8>>(2)?,
                        row.get::<_, bool>(3)?,
                    ))
                })
                .map_err(text)?;
            for row in rows {
                let (operation_id, file_id, manifest_bytes, uploaded) = row.map_err(text)?;
                let manifest_bytes = Zeroizing::new(manifest_bytes);
                let manifest =
                    attachment_crypto::parse_manifest(&manifest_bytes, &file_id, room_id)?;
                pending.push(json!({
                    "local_id": operation_id,
                    "room_id": room_id,
                    "kind": "attachment",
                    "file_id": file_id,
                    "name": manifest.name.clone(),
                    "mime_type": manifest.mime_type.clone(),
                    "size": manifest.size,
                    "uploaded": uploaded,
                }));
            }
        }
        serde_json::to_string(&pending).map_err(text)
    }

    /// Сколько сообщений ждут отправки.
    pub fn outbox_len(&self) -> Result<u64, String> {
        let n: i64 = self
            .meta
            .query_row(
                "SELECT (SELECT COUNT(*) FROM client_outbox)
                      + (SELECT COUNT(*) FROM client_attachment_outbox)",
                [],
                |row| row.get(0),
            )
            .map_err(text)?;
        Ok(n as u64)
    }

    /// Отправляет очередь по порядку. Без связи ничего не теряет: возвращает 0, очередь остаётся.
    pub fn flush_outbox(&mut self) -> Result<usize, String> {
        if self.cached_remote_config().maintenance {
            return Ok(0); // очередь не трогаем: сообщения уйдут после обслуживания
        }
        let items: Vec<(String, String, String, Option<Vec<u8>>)> = {
            let mut stmt = self
                .meta
                .prepare("SELECT local_id, room_id, body, payload FROM client_outbox ORDER BY seq")
                .map_err(text)?;
            let rows = stmt
                .query_map([], |row| {
                    Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?))
                })
                .map_err(text)?;
            rows.collect::<Result<_, _>>().map_err(text)?
        };
        let attachment_count: i64 = self
            .meta
            .query_row("SELECT COUNT(*) FROM client_attachment_outbox", [], |row| {
                row.get(0)
            })
            .map_err(text)?;
        if items.is_empty() && attachment_count == 0 {
            return Ok(0);
        }
        match self.sync() {
            Ok(got) => self.inbox.extend(got),
            Err(e) if is_retryable(&e) => return Ok(0),
            Err(e) => return Err(e),
        }
        let mut sent = 0;
        for (local_id, room_id, body, payload) in items {
            let result = match payload {
                Some(payload) => {
                    self.send_application_payload_with_id(&room_id, &payload, &local_id)
                }
                None => self.send_text_with_id(&room_id, &body, &local_id),
            };
            match result {
                Ok(_) => {
                    self.meta
                        .execute("DELETE FROM client_outbox WHERE local_id = ?1", [&local_id])
                        .map_err(text)?;
                    sent += 1;
                }
                Err(e) if is_retryable(&e) => break,
                Err(e) => return Err(e),
            }
        }
        sent += self.flush_attachment_outbox()?;
        Ok(sent)
    }

    /// Retries durable attachment uploads from ciphertext stored in SQLCipher.
    /// The original plaintext file is reconstructed only in zeroizing memory.
    fn flush_attachment_outbox(&mut self) -> Result<usize, String> {
        let items: Vec<(String, String, String, Vec<u8>, String, i64, Vec<u8>)> = {
            let mut statement = self
                .meta
                .prepare(
                    "SELECT client_message_id, room_id, file_id, manifest, ciphertext_sha256,
                        ciphertext_size, ciphertext
                 FROM client_attachment_outbox ORDER BY created_at, client_message_id",
                )
                .map_err(text)?;
            let rows = statement
                .query_map([], |row| {
                    Ok((
                        row.get(0)?,
                        row.get(1)?,
                        row.get(2)?,
                        row.get(3)?,
                        row.get(4)?,
                        row.get(5)?,
                        row.get(6)?,
                    ))
                })
                .map_err(text)?;
            rows.collect::<Result<_, _>>().map_err(text)?
        };
        let mut sent = 0;
        for (
            operation_id,
            room_id,
            file_id,
            manifest_bytes,
            stored_hash,
            stored_size,
            ciphertext,
        ) in items
        {
            let Some(client_message_id) = operation_id.strip_prefix("att_") else {
                return Err("attachment outbox contains an invalid operation ID".to_string());
            };
            let manifest_bytes = Zeroizing::new(manifest_bytes);
            let manifest = attachment_crypto::parse_manifest(&manifest_bytes, &file_id, &room_id)?;
            if attachment_crypto::sha256_hex(&ciphertext) != stored_hash
                || ciphertext.len() as i64 != stored_size
                || manifest.ciphertext_size != stored_size as u64
                || manifest.ciphertext_sha256 != stored_hash
            {
                return Err(
                    "encrypted attachment outbox failed its ciphertext integrity check".to_string(),
                );
            }
            let plaintext = Zeroizing::new(attachment_crypto::decrypt(&ciphertext, &manifest)?);
            match self.send_attachment_with_id(
                &room_id,
                &manifest.name,
                &manifest.mime_type,
                plaintext.as_slice(),
                client_message_id,
            ) {
                Ok(event_id) => {
                    // Rebuild the sender bubble from the committed SQLCipher record.
                    // This also covers the idempotent-completed fast path, where the
                    // send method can return before publishing an in-memory handoff.
                    let completed: Option<(String, Vec<u8>)> = self
                        .meta
                        .query_row(
                            "SELECT file_id, manifest FROM client_attachments
                             WHERE client_message_id = ?1 AND direction = 'outgoing'",
                            [&operation_id],
                            |row| Ok((row.get(0)?, row.get(1)?)),
                        )
                        .optional()
                        .map_err(text)?;
                    let (stored_file_id, stored_manifest) = completed.ok_or_else(|| {
                        "completed attachment outbox has no durable outgoing history record"
                            .to_string()
                    })?;
                    let stored_manifest = Zeroizing::new(stored_manifest);
                    let stored = attachment_crypto::parse_manifest(
                        stored_manifest.as_slice(),
                        &stored_file_id,
                        &room_id,
                    )?;
                    self.reconcile_outgoing_attachment_handoff(Incoming::Attachment {
                        room_id: room_id.clone(),
                        event_id,
                        file_id: stored_file_id,
                        name: stored.name.clone(),
                        mime_type: stored.mime_type.clone(),
                        size: stored.size,
                        mine: true,
                    });
                    sent += 1;
                }
                Err(error) if is_retryable(&error) => break,
                Err(error) if error.contains("комната рассинхронизирована") => {
                    continue
                }
                Err(error) => return Err(error),
            }
        }
        Ok(sent)
    }

    /// Returns pending incoming events from encrypted SQLCipher storage. Items are not
    /// consumed; the application must acknowledge them only after durable handoff.
    pub fn pending_incoming(&self) -> Result<Vec<Incoming>, String> {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        self.meta
            .execute(
                "DELETE FROM client_inbox
                 WHERE acknowledged = 1 AND acknowledged_at IS NOT NULL AND acknowledged_at < ?1",
                [now - ACKNOWLEDGED_INBOX_RETENTION_MS],
            )
            .map_err(text)?;
        let mut statement = self
            .meta
            .prepare(
                "SELECT i.event_id, i.room_id, i.kind,
                        i.body, i.client_message_id, a.file_id, a.manifest
                 FROM client_inbox i
                 LEFT JOIN client_attachments a ON a.event_id = i.event_id
                 WHERE i.acknowledged = 0 ORDER BY i.seq",
            )
            .map_err(text)?;
        let rows = statement
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, Option<String>>(4)?,
                    row.get::<_, Option<String>>(5)?,
                    row.get::<_, Option<Vec<u8>>>(6)?,
                ))
            })
            .map_err(text)?;
        rows.map(|row| {
            let (event_id, room_id, kind, body, client_message_id, file_id, manifest) =
                row.map_err(text)?;
            incoming_from_row(
                event_id,
                room_id,
                kind,
                body,
                client_message_id,
                file_id,
                manifest,
            )
        })
        .collect()
    }

    /// Returns all locally persisted, decrypted history for one room, including acknowledged items.
    /// The inbox journal remains the source of truth; reading history never consumes or ACKs events.
    pub fn messages_for_room(&self, room_id: &str) -> Result<Vec<Incoming>, String> {
        let mut statement = self
            .meta
            .prepare(
                "SELECT i.event_id, i.room_id, i.kind,
                        i.body, i.client_message_id, a.file_id, a.manifest
                 FROM client_inbox i
                 LEFT JOIN client_attachments a ON a.event_id = i.event_id
                 WHERE i.room_id = ?1 ORDER BY i.seq",
            )
            .map_err(text)?;
        let rows = statement
            .query_map([room_id], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, String>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, Option<String>>(4)?,
                    row.get::<_, Option<String>>(5)?,
                    row.get::<_, Option<Vec<u8>>>(6)?,
                ))
            })
            .map_err(text)?;
        rows.map(|row| {
            let (event_id, room_id, kind, body, client_message_id, file_id, manifest) =
                row.map_err(text)?;
            incoming_from_row(
                event_id,
                room_id,
                kind,
                body,
                client_message_id,
                file_id,
                manifest,
            )
        })
        .collect()
    }

    /// Acknowledges inbox items after the application has durably accepted them.
    /// Unknown IDs are harmless; repeated ACKs are idempotent.
    pub fn acknowledge_incoming(&mut self, event_ids: &[String]) -> Result<(), String> {
        if event_ids.len() > 500 {
            return Err("too many inbox acknowledgements in one batch".to_string());
        }
        if event_ids.is_empty() {
            return Ok(());
        }
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis() as i64;
        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        for event_id in event_ids {
            transaction
                .execute(
                    "UPDATE client_inbox SET acknowledged = 1, acknowledged_at = ?2
                     WHERE event_id = ?1 AND acknowledged = 0",
                    rusqlite::params![event_id, now],
                )
                .map_err(text)?;
        }
        crash_at_test_failpoint("before_inbox_ack_transaction_commit");
        transaction.commit().map_err(text)?;
        crash_at_test_failpoint("after_inbox_ack_transaction_commit");
        Ok(())
    }

    /// Забирает сообщения, которые пришли при синхронизации из очереди отправки.
    pub fn take_incoming(&mut self) -> Vec<Incoming> {
        std::mem::take(&mut self.inbox)
    }

    /// Синхронизация с повторами: при сбоях сети ждёт всё дольше, но не дольше `attempts` попыток.
    pub fn sync_retrying(
        &mut self,
        attempts: u32,
        base: Duration,
    ) -> Result<Vec<Incoming>, String> {
        with_retry(attempts, base, || self.sync())
    }

    /// Эпоха, которую знает устройство, для комнаты.
    pub fn local_epoch(&self, room_id: &str) -> Option<u64> {
        self.groups.get(room_id).map(|g| g.mls.epoch().as_u64())
    }

    /// Участники группы по их устройствам (`пользователь/устройство`).
    pub fn members_of(&self, room_id: &str) -> Result<Vec<String>, String> {
        let group = self
            .groups
            .get(room_id)
            .ok_or("комната не создана на этом устройстве")?;
        Ok(group
            .mls
            .members()
            .map(|m| String::from_utf8_lossy(m.credential.serialized_content()).to_string())
            .collect())
    }

    /// Applies only server MLS membership Commits. No room events or application
    /// ciphertext are fetched, so this remains safe during a pending organization purge.
    fn sync_room_membership_only(&mut self, room_id: &str) -> Result<(), String> {
        let mut ignored = Vec::new();
        self.sync_room(room_id, &mut ignored, false)
    }

    /// Removes every local device leaf for this account from one room through a
    /// durable OpenMLS Commit. The server-side purge barrier authorizes this exact
    /// self-removal only for room IDs captured by the active operation.
    pub fn leave_room(&mut self, room_id: &str) -> Result<(), String> {
        self.ensure_writable()?;
        if room_id.trim().is_empty() || room_id.len() > 255 {
            return Err("invalid room ID".to_string());
        }
        if let Some(reason) = self.desync_reason(room_id)? {
            return Err(format!(
                "RecoveryRequired: room requires recovery: {reason}"
            ));
        }

        // Do not read room history after the server has started revoking access.
        // Only membership Commits are fetched and applied to bring the local epoch
        // current before staging the account-wide self-removal Commit.
        self.flush_pending_membership_commits()?;
        for attempt in 0..3 {
            self.sync_room_membership_only(room_id)?;
            let server_epoch = self.server_epoch(room_id)?;
            let local_epoch = self
                .local_epoch(room_id)
                .ok_or("room is not loaded on this device")?;
            if local_epoch != server_epoch {
                if attempt == 2 {
                    return Err(
                        "epoch_outdated: unable to reconcile membership Commits before leaving"
                            .to_string(),
                    );
                }
                continue;
            }

            let own_prefix = format!("{}/", self.user_id);
            let operation_id = hex_encode(&self.provider.rand().random_vec(16).map_err(text)?);
            let tx = self.meta.unchecked_transaction().map_err(text)?;
            let staged = (|| -> Result<(), String> {
                let group = self.groups.get_mut(room_id).ok_or("room is not loaded")?;
                let leaves: Vec<LeafNodeIndex> = group
                    .mls
                    .members()
                    .filter(|member| {
                        std::str::from_utf8(member.credential.serialized_content())
                            .is_ok_and(|identity| identity.starts_with(&own_prefix))
                    })
                    .map(|member| member.index)
                    .collect();
                if leaves.is_empty() {
                    // A previously accepted room Commit may already have removed this
                    // account while this device was offline. The server-side proof
                    // endpoint remains authoritative and will reject missing evidence.
                    return Ok(());
                }

                let (commit, _, _) = group
                    .mls
                    .remove_members(&self.provider, &self.signer, &leaves)
                    .map_err(text)?;
                let commit_bytes = commit.tls_serialize_detached().map_err(text)?;
                let changes = json!({
                    "adds": [],
                    "removes": [self.user_id],
                    "removeDevices": [],
                });
                let payload = json!({
                    "epoch": local_epoch,
                    "commit": B64.encode(&commit_bytes),
                    "changes": changes,
                    "welcomes": [],
                    "clientOperationId": operation_id,
                });
                let metadata = json!({
                    "changes": changes,
                    "welcomeRecipients": [],
                });
                let pending = group
                    .mls
                    .pending_commit()
                    .ok_or("OpenMLS did not retain staged self-removal Commit")?;
                verify_staged_membership_metadata(&group.mls, pending, &metadata)?;
                let fingerprint = membership_commit_fingerprint(
                    &self.provider,
                    room_id,
                    &operation_id,
                    local_epoch,
                    &payload,
                    pending,
                )?;
                let payload_json = serde_json::to_string(&payload).map_err(text)?;
                let created_at = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_millis() as i64;
                tx.execute(
                    "INSERT INTO client_membership_commits
                     (operation_id, room_id, base_epoch, fingerprint, payload, claim_ids, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, '[]', ?6)",
                    rusqlite::params![operation_id, room_id, local_epoch as i64, fingerprint, payload_json, created_at],
                ).map_err(text)?;
                Ok(())
            })();

            if let Err(error) = staged {
                let _ = tx.rollback();
                self.reload_group(room_id)?;
                return Err(error);
            }
            if let Err(error) = tx.commit() {
                self.reload_group(room_id)?;
                return Err(format!(
                    "failed to persist self-removal journal: {}",
                    text(error)
                ));
            }

            // flush_pending_membership_commits replays the exact durable payload on
            // retry, verifies the accepted epoch, merges locally and settles journal.
            // Do not call sync() here: this device is no longer authorized for room data.
            self.flush_pending_membership_commits()?;
            return Ok(());
        }
        Err("epoch_outdated: self-removal exhausted safe reconciliation attempts".to_string())
    }

    /// Removes every MLS leaf belonging to one account through a durable membership Commit.
    /// The server remains the authority for owner/admin capability checks; this preflight avoids
    /// staging a Commit for an operation the current actor is already known not to be allowed to do.
    pub fn remove_member(&mut self, room_id: &str, target_user_id: &str) -> Result<(), String> {
        self.ensure_writable()?;
        if target_user_id.trim().is_empty() || target_user_id.len() > 255 {
            return Err("invalid target user ID".to_string());
        }
        if target_user_id == self.user_id {
            return self.leave_room(room_id);
        }
        if let Some(reason) = self.desync_reason(room_id)? {
            return Err(format!(
                "RecoveryRequired: room requires recovery: {reason}"
            ));
        }

        // Resolve any earlier durable operation and reconcile before taking a membership snapshot.
        self.flush_pending_membership_commits()?;
        self.sync()?;

        for attempt in 0..3 {
            let snapshot = self.call(
                "GET",
                &format!("/rooms/{}/members", urlencoding::encode(room_id)),
                None,
            )?;
            let server_members: BTreeSet<String> = snapshot["members"]
                .as_array()
                .ok_or("room member response has no members array")?
                .iter()
                .map(|value| {
                    value
                        .as_str()
                        .map(str::to_string)
                        .ok_or("room member ID is not a string")
                })
                .collect::<Result<_, _>>()?;
            let mls_members = self.mls_users(room_id)?;
            if server_members != mls_members {
                self.check_consistency(room_id)?;
                return Err(
                    "RecoveryRequired: server and MLS membership differ before removal".to_string(),
                );
            }
            if !server_members.contains(target_user_id) {
                return Ok(());
            }

            let owner = snapshot["owner"]
                .as_str()
                .ok_or("room member response has no owner")?;
            if owner == target_user_id {
                return Err("the room owner cannot be removed".to_string());
            }
            let admins: BTreeSet<String> = snapshot["admins"]
                .as_array()
                .ok_or("room member response has no admins array")?
                .iter()
                .map(|value| {
                    value
                        .as_str()
                        .map(str::to_string)
                        .ok_or("room admin ID is not a string")
                })
                .collect::<Result<_, _>>()?;
            let capabilities = snapshot["capabilities"][self.user_id.as_str()]
                .as_array()
                .ok_or("current user capabilities are missing from room snapshot")?;
            let can_remove = capabilities
                .iter()
                .any(|value| value.as_str() == Some("remove_members"));
            if self.user_id != owner && (!can_remove || admins.contains(target_user_id)) {
                return Err(
                    "server policy does not allow this account to remove the selected member"
                        .to_string(),
                );
            }

            let server_epoch = self.server_epoch(room_id)?;
            let local_epoch = self
                .local_epoch(room_id)
                .ok_or("room is not loaded on this device")?;
            if local_epoch != server_epoch {
                self.sync()?;
                if attempt == 2 {
                    return Err(
                        "epoch_outdated: unable to reconcile room before member removal"
                            .to_string(),
                    );
                }
                continue;
            }

            let target_prefix = format!("{target_user_id}/");
            let operation_id = hex_encode(&self.provider.rand().random_vec(16).map_err(text)?);
            let tx = self.meta.unchecked_transaction().map_err(text)?;
            let staged = (|| -> Result<(), String> {
                let group = self.groups.get_mut(room_id).ok_or("room is not loaded")?;
                let leaves: Vec<LeafNodeIndex> = group
                    .mls
                    .members()
                    .filter(|member| {
                        std::str::from_utf8(member.credential.serialized_content())
                            .is_ok_and(|identity| identity.starts_with(&target_prefix))
                    })
                    .map(|member| member.index)
                    .collect();
                if leaves.is_empty() {
                    return Err(format!(
                        "MLS membership has no device leaves for target account {target_user_id}"
                    ));
                }

                let (commit, _, _) = group
                    .mls
                    .remove_members(&self.provider, &self.signer, &leaves)
                    .map_err(text)?;
                let commit_bytes = commit.tls_serialize_detached().map_err(text)?;
                let changes = json!({
                    "adds": [],
                    "removes": [target_user_id],
                    "removeDevices": [],
                });
                let payload = json!({
                    "epoch": local_epoch,
                    "commit": B64.encode(&commit_bytes),
                    "changes": changes,
                    "welcomes": [],
                    "clientOperationId": operation_id,
                });
                let metadata = json!({
                    "changes": changes,
                    "welcomeRecipients": [],
                });
                let pending = group
                    .mls
                    .pending_commit()
                    .ok_or("OpenMLS did not retain staged account-removal commit")?;
                verify_staged_membership_metadata(&group.mls, pending, &metadata)?;
                let fingerprint = membership_commit_fingerprint(
                    &self.provider,
                    room_id,
                    &operation_id,
                    local_epoch,
                    &payload,
                    pending,
                )?;
                let payload_json = serde_json::to_string(&payload).map_err(text)?;
                let created_at = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap_or_default()
                    .as_millis() as i64;
                tx.execute(
                    "INSERT INTO client_membership_commits
                     (operation_id, room_id, base_epoch, fingerprint, payload, claim_ids, created_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, '[]', ?6)",
                    rusqlite::params![operation_id, room_id, local_epoch as i64, fingerprint, payload_json, created_at],
                ).map_err(text)?;
                Ok(())
            })();

            if let Err(error) = staged {
                let _ = tx.rollback();
                self.reload_group(room_id)?;
                return Err(error);
            }
            if let Err(error) = tx.commit() {
                self.reload_group(room_id)?;
                return Err(format!(
                    "failed to persist account-removal journal: {}",
                    text(error)
                ));
            }

            // A network error leaves the exact staged Commit in SQLCipher for safe retry.
            let stale_cleared = self.flush_pending_membership_commits()?;
            self.sync()?;
            if !self.server_users(room_id)?.contains(target_user_id)
                && !self.mls_users(room_id)?.contains(target_user_id)
            {
                return Ok(());
            }
            if stale_cleared > 0 && attempt < 2 {
                continue;
            }
            return Err(
                "membership Commit was not acknowledged as a completed account removal".to_string(),
            );
        }
        Err("epoch_outdated: account removal exhausted safe rebase attempts".to_string())
    }

    /// Отзывает устройство аккаунта на сервере: его сессии перестают работать.
    /// Permanently removes one room's OpenMLS group state and all room-scoped
    /// client content. The caller must persist a durable purge tombstone before
    /// invoking this method and must not ACK until every room has been purged.
    pub fn purge_room(&mut self, room_id: &str) -> Result<Vec<String>, String> {
        self.ensure_writable()?;
        if room_id.trim().is_empty() || room_id.len() > 255 {
            return Err("invalid room ID".to_string());
        }

        let group_id = GroupId::from_slice(room_id.as_bytes());
        if let Some(mut group) = MlsGroup::load(self.provider.storage(), &group_id).map_err(text)? {
            group.delete(self.provider.storage()).map_err(text)?;
        }

        let file_ids = {
            let mut statement = self
                .meta
                .prepare(
                    "SELECT file_id FROM client_attachments WHERE room_id = ?1
                 UNION
                 SELECT file_id FROM client_attachment_outbox WHERE room_id = ?1",
                )
                .map_err(text)?;
            let rows = statement
                .query_map([room_id], |row| row.get::<_, String>(0))
                .map_err(text)?;
            rows.collect::<Result<Vec<_>, _>>().map_err(text)?
        };

        let transaction = self.meta.unchecked_transaction().map_err(text)?;
        let event_ids = {
            let mut statement = transaction
                .prepare(
                    "SELECT event_id FROM client_inbox WHERE room_id = ?1
                 UNION
                 SELECT event_id FROM client_undecryptable WHERE room_id = ?1",
                )
                .map_err(text)?;
            let rows = statement
                .query_map([room_id], |row| row.get::<_, String>(0))
                .map_err(text)?;
            rows.collect::<Result<Vec<_>, _>>().map_err(text)?
        };
        for event_id in &event_ids {
            transaction
                .execute(
                    "DELETE FROM client_processed WHERE event_id = ?1",
                    [event_id],
                )
                .map_err(text)?;
            self.processed.remove(event_id);
        }

        for table in [
            "client_inbox",
            "client_undecryptable",
            "client_desync",
            "client_waiting_for_commit",
            "client_commit_quarantine",
            "client_welcome_receipts",
            "client_outbox",
            "client_attachments",
            "client_attachment_outbox",
            "client_membership_commits",
            "client_invite_intents",
            "client_key_package_claims",
            "client_rooms",
        ] {
            let sql = format!("DELETE FROM {table} WHERE room_id = ?1");
            transaction.execute(&sql, [room_id]).map_err(text)?;
        }
        transaction.commit().map_err(text)?;

        self.groups.remove(room_id);
        self.inbox.retain(|message| match message {
            Incoming::Text {
                room_id: stored, ..
            }
            | Incoming::Attachment {
                room_id: stored, ..
            }
            | Incoming::Unreadable {
                room_id: stored, ..
            } => stored != room_id,
        });
        Ok(file_ids)
    }

    /// Returns every organization room currently visible to this authenticated account.
    /// The existing server room directory applies membership, organization and purge gates.
    pub fn organization_room_inventory_json(&self) -> Result<String, String> {
        let response = self.call("GET", "/rooms/mine", None)?;
        let rooms = response
            .get("rooms")
            .and_then(Value::as_array)
            .ok_or_else(|| {
                "authenticated room directory response has no rooms array".to_string()
            })?;
        if rooms.len() > 10_000 {
            return Err(
                "authenticated room directory exceeds the organization inventory limit".to_string(),
            );
        }
        let mut inventory = Vec::new();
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
                    "authenticated room directory contains an invalid room ID".to_string()
                })?;
            match room.get("orgId") {
                None | Some(Value::Null) => continue,
                Some(Value::String(org_id)) if org_id == "org-default" => continue,
                Some(Value::String(org_id))
                    if !org_id.trim().is_empty()
                        && org_id.len() <= 256
                        && !org_id.chars().any(char::is_control) =>
                {
                    if !seen.insert(room_id.to_string()) {
                        return Err(
                            "authenticated room directory contains duplicate room IDs".to_string()
                        );
                    }
                    inventory.push(json!({ "roomId": room_id, "orgId": org_id }));
                }
                _ => {
                    return Err(
                        "authenticated room directory contains an invalid organization ID"
                            .to_string(),
                    )
                }
            }
        }
        serde_json::to_string(&inventory).map_err(text)
    }

    /// Resolves the room's storage partition from the authenticated server record.
    /// Caller-supplied organization IDs are never accepted as routing authority.
    pub fn room_storage_scope(&self, room_id: &str) -> Result<RoomStorageScope, String> {
        if room_id.trim().is_empty() || room_id.len() > 255 || room_id.chars().any(char::is_control)
        {
            return Err("invalid room ID for storage-scope resolution".to_string());
        }
        let path = format!("/mls/groups/{}/storage-scope", urlencoding::encode(room_id));
        let response = self.call("GET", &path, None)?;
        parse_room_storage_scope(room_id, &response)
    }

    /// Creates an unforgeable organization storage grant from the authenticated server scope.
    pub fn organization_storage_grant(
        &self,
        room_id: &str,
    ) -> Result<OrganizationStorageGrant, String> {
        match self.room_storage_scope(room_id)? {
            RoomStorageScope::Organization { org_id } => Ok(OrganizationStorageGrant { org_id }),
            RoomStorageScope::Personal => {
                Err("personal rooms cannot open an organization database".to_string())
            }
        }
    }

    /// Fetches device-bound organization purge work from the authenticated server.
    pub fn pending_organization_purges_json(&self) -> Result<String, String> {
        let response = self.call("GET", "/org-purges/pending", None)?;
        serde_json::to_string(&response).map_err(text)
    }

    /// ACKs only after the caller has completed local room erasure.
    pub fn acknowledge_organization_purge(&self, operation_id: &str) -> Result<(), String> {
        if operation_id.len() < 16
            || operation_id.len() > 128
            || !operation_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("invalid organization purge operation ID".to_string());
        }
        let path = format!("/org-purges/{operation_id}/ack");
        self.call("POST", &path, None)?;
        Ok(())
    }

    /// Requests a short-lived proof-of-possession challenge for the revoked-device
    /// cleanup channel. This deliberately sends no bearer token.
    pub fn cleanup_organization_purge_challenge(
        &self,
        key_id: &str,
        purpose: &str,
        operation_id: Option<&str>,
    ) -> Result<Value, String> {
        if key_id.len() < 32
            || key_id.len() > 128
            || !key_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
            || !matches!(purpose, "list" | "fetch" | "ack")
        {
            return Err("invalid cleanup challenge parameters".to_string());
        }
        let operation_id = operation_id.unwrap_or("");
        if (purpose == "list" && !operation_id.is_empty())
            || (purpose != "list"
                && (operation_id.len() < 8
                    || operation_id.len() > 128
                    || !operation_id
                        .bytes()
                        .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')))
        {
            return Err("invalid cleanup challenge operation ID".to_string());
        }
        let mut body = json!({ "keyId": key_id, "purpose": purpose });
        if purpose != "list" {
            body["operationId"] = json!(operation_id);
        }
        request(
            &self.agent,
            &self.base,
            "",
            "POST",
            "/org-purges/cleanup/challenge",
            Some(body),
        )
    }

    fn cleanup_organization_purge_proof(
        &self,
        path: &str,
        challenge_id: &str,
        signature: &str,
    ) -> Result<Value, String> {
        if challenge_id.len() < 40
            || challenge_id.len() > 64
            || !challenge_id
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
            || signature.is_empty()
            || signature.len() > 256
            || !signature
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_' || byte == b'-')
        {
            return Err("invalid cleanup challenge proof".to_string());
        }
        request(
            &self.agent,
            &self.base,
            "",
            "POST",
            path,
            Some(json!({ "challengeId": challenge_id, "signature": signature })),
        )
    }

    /// Discovers only assignments bound to this revoked device; no bearer token is sent.
    pub fn cleanup_organization_purge_list(
        &self,
        challenge_id: &str,
        signature: &str,
    ) -> Result<Value, String> {
        self.cleanup_organization_purge_proof("/org-purges/cleanup/list", challenge_id, signature)
    }

    /// Fetches one immutable assignment after its fresh signed fetch challenge.
    pub fn cleanup_organization_purge_fetch(
        &self,
        challenge_id: &str,
        signature: &str,
    ) -> Result<Value, String> {
        self.cleanup_organization_purge_proof("/org-purges/cleanup/fetch", challenge_id, signature)
    }

    /// Sends the signed ACK only after the native executor verifies local erasure.
    pub fn cleanup_organization_purge_ack(
        &self,
        challenge_id: &str,
        signature: &str,
    ) -> Result<Value, String> {
        self.cleanup_organization_purge_proof("/org-purges/cleanup/ack", challenge_id, signature)
    }

    pub fn revoke_device(&self, device_id: &str) -> Result<(), String> {
        self.call(
            "DELETE",
            &format!("/devices/{}", urlencoding::encode(device_id)),
            None,
        )?;
        Ok(())
    }

    /// Сколько отозванных устройств ещё стоят в группах и ждут удаления.
    pub fn pending_removals(&self) -> Result<usize, String> {
        let r = self.call("GET", "/mls/removals", None)?;
        Ok(r["removals"].as_array().map(|a| a.len()).unwrap_or(0))
    }

    /// Удаляет из групп отозванные устройства: коммит удаляет их листья и объявляет удаление на сервере.
    pub fn remove_revoked_devices(&mut self) -> Result<usize, String> {
        self.ensure_writable()?;
        if self.flush_pending_membership_commits()? > 0 {
            self.sync()?;
        }
        let mut removed_total = 0usize;
        for attempt in 0..3 {
            let removals = self.call("GET", "/mls/removals", None)?;
            let mut by_room: HashMap<String, Vec<String>> = HashMap::new();
            for row in removals["removals"].as_array().cloned().unwrap_or_default() {
                let room = row["roomId"].as_str().ok_or("нет roomId")?.to_string();
                let device = row["deviceId"].as_str().ok_or("нет deviceId")?.to_string();
                by_room.entry(room).or_default().push(device);
            }
            let mut must_rebase = false;
            for (room_id, mut devices) in by_room {
                if !self.groups.contains_key(&room_id) {
                    continue;
                }
                devices.sort();
                devices.dedup();
                let server = self.server_epoch(&room_id)?;
                let local = self
                    .groups
                    .get(&room_id)
                    .map(|g| g.mls.epoch().as_u64())
                    .ok_or("комната не найдена")?;
                if local != server {
                    must_rebase = true;
                    break;
                }
                let identities: Vec<Vec<u8>> = devices
                    .iter()
                    .map(|device| format!("{}/{}", self.user_id, device).into_bytes())
                    .collect();
                let operation_id = hex_encode(&self.provider.rand().random_vec(16).map_err(text)?);
                let tx = self.meta.unchecked_transaction().map_err(text)?;
                let staged = (|| -> Result<(), String> {
                    let group = self.groups.get_mut(&room_id).ok_or("комната не найдена")?;
                    let leaves: Vec<LeafNodeIndex> = group
                        .mls
                        .members()
                        .filter(|member| {
                            identities
                                .iter()
                                .any(|id| member.credential.serialized_content() == id.as_slice())
                        })
                        .map(|member| member.index)
                        .collect();
                    if leaves.is_empty() {
                        return Err(format!("P0.2: нет MLS leaf для отзываемых устройств в комнате {room_id}; commit не отправлен"));
                    }
                    let (commit, _, _) = group
                        .mls
                        .remove_members(&self.provider, &self.signer, &leaves)
                        .map_err(text)?;
                    let commit_bytes = commit.tls_serialize_detached().map_err(text)?;
                    let changes = json!({ "adds": [], "removes": [], "removeDevices": devices });
                    let payload = json!({
                        "epoch": local, "commit": B64.encode(&commit_bytes), "changes": changes,
                        "welcomes": [], "clientOperationId": operation_id,
                    });
                    let metadata = json!({ "changes": changes, "welcomeRecipients": [] });
                    let pending = group
                        .mls
                        .pending_commit()
                        .ok_or("OpenMLS did not retain staged device-removal commit")?;
                    verify_staged_membership_metadata(&group.mls, pending, &metadata)?;
                    let fingerprint = membership_commit_fingerprint(
                        &self.provider,
                        &room_id,
                        &operation_id,
                        local,
                        &payload,
                        pending,
                    )?;
                    let payload_json = serde_json::to_string(&payload).map_err(text)?;
                    let created_at = std::time::SystemTime::now()
                        .duration_since(std::time::UNIX_EPOCH)
                        .unwrap_or_default()
                        .as_millis() as i64;
                    tx.execute(
                        "INSERT INTO client_membership_commits (operation_id, room_id, base_epoch, fingerprint, payload, claim_ids, created_at)
                         VALUES (?1, ?2, ?3, ?4, ?5, '[]', ?6)",
                        rusqlite::params![operation_id, room_id, local as i64, fingerprint, payload_json, created_at],
                    ).map_err(text)?;
                    Ok(())
                })();
                if let Err(error) = staged {
                    let _ = tx.rollback();
                    self.reload_group(&room_id)?;
                    return Err(error);
                }
                if let Err(error) = tx.commit() {
                    self.reload_group(&room_id)?;
                    return Err(format!(
                        "не удалось зафиксировать device-removal journal: {}",
                        text(error)
                    ));
                }
                if self.flush_pending_membership_commits()? > 0 {
                    must_rebase = true;
                    break;
                }
                removed_total += devices.len();
            }
            if !must_rebase {
                return Ok(removed_total);
            }
            self.sync()?;
            if attempt == 2 {
                return Err(
                    "epoch_outdated: исчерпаны попытки безопасного rebasing device removal"
                        .to_string(),
                );
            }
        }
        Err("device removal не удалось применить после rebasing".to_string())
    }
}

#[cfg(test)]
mod room_storage_scope_tests {
    use super::{parse_room_storage_scope, RoomStorageScope};
    use serde_json::json;

    #[test]
    fn accepts_only_server_bound_personal_and_organization_scopes() {
        assert_eq!(
            parse_room_storage_scope(
                "!personal:inone.test",
                &json!({
                    "roomId": "!personal:inone.test",
                    "scope": { "type": "personal" }
                })
            )
            .unwrap(),
            RoomStorageScope::Personal
        );
        assert_eq!(
            parse_room_storage_scope(
                "!org:inone.test",
                &json!({
                    "roomId": "!org:inone.test",
                    "scope": { "type": "organization", "orgId": "org-opaque-1" }
                })
            )
            .unwrap(),
            RoomStorageScope::Organization {
                org_id: "org-opaque-1".to_string()
            }
        );
    }

    #[test]
    fn stale_and_revoked_server_scopes_never_create_an_organization_grant() {
        assert!(
            parse_room_storage_scope(
                "!room:inone.test",
                &json!({
                    "roomId": "!previous-room:inone.test",
                    "scope": { "type": "organization", "orgId": "org-1" }
                })
            )
            .is_err(),
            "a stale response for another room must be rejected"
        );
        assert!(
            parse_room_storage_scope(
                "!room:inone.test",
                &json!({
                    "roomId": "!room:inone.test",
                    "scope": { "type": "revoked", "orgId": "org-1" }
                })
            )
            .is_err(),
            "a revoked scope is not an organization grant"
        );
    }

    #[test]
    fn rejects_mismatched_room_untrusted_org_default_and_malformed_scope() {
        assert!(parse_room_storage_scope(
            "!expected:inone.test",
            &json!({
                "roomId": "!attacker:inone.test",
                "scope": { "type": "organization", "orgId": "org-1" }
            })
        )
        .is_err());
        assert!(parse_room_storage_scope(
            "!room:inone.test",
            &json!({
                "roomId": "!room:inone.test",
                "scope": { "type": "organization", "orgId": "org-default" }
            })
        )
        .is_err());
        assert!(parse_room_storage_scope(
            "!room:inone.test",
            &json!({
                "roomId": "!room:inone.test",
                "scope": { "type": "organization", "orgId": " " }
            })
        )
        .is_err());
        assert!(parse_room_storage_scope(
            "!room:inone.test",
            &json!({
                "roomId": "!room:inone.test",
                "scope": { "type": "unknown" }
            })
        )
        .is_err());
    }
}

#[cfg(test)]
mod organization_key_store_tests {
    use super::{KeyStore, MemoryKeyStore};

    #[test]
    fn organization_keys_are_independent_and_never_regenerated_for_existing_files() {
        let keys = MemoryKeyStore::default();
        let first = "a".repeat(64);
        let second = "b".repeat(64);
        let first_key = keys.organization_database_key(&first, false).unwrap();
        let second_key = keys.organization_database_key(&second, false).unwrap();
        assert_ne!(first_key, second_key);
        assert_eq!(
            keys.organization_database_key(&first, true).unwrap(),
            first_key
        );
        assert!(keys
            .organization_database_key(&"c".repeat(64), true)
            .is_err());
        assert!(keys.organization_database_key("org-raw-id", false).is_err());
    }

    struct FailingOrganizationKeyStore;

    impl KeyStore for FailingOrganizationKeyStore {
        fn has_database_key(&self, _: &str) -> Result<bool, String> {
            Err("injected protected key-store read failure".to_string())
        }

        fn existing_database_key(&self, _: &str) -> Result<Option<[u8; 32]>, String> {
            Err("injected protected key-store read failure".to_string())
        }

        fn database_key(&self, _: &str) -> Result<[u8; 32], String> {
            Err("injected protected key-store write failure".to_string())
        }

        fn delete_database_key(&self, _: &str) -> Result<(), String> {
            Err("injected protected key-store delete failure".to_string())
        }
    }

    #[test]
    fn organization_open_fails_closed_when_protected_key_store_fails() {
        use super::{open_organization_client, OrganizationStorageGrant};
        use std::sync::Arc;

        let storage_id = format!(
            "{:064x}",
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("system clock")
                .as_nanos()
        );
        let grant = OrganizationStorageGrant {
            org_id: "org-key-store-failure".to_string(),
        }
        .bind_catalog_storage_id(&storage_id)
        .expect("bind test organization storage identity");
        let root = std::env::temp_dir().join(format!(
            "org-key-store-failure-{}-{}.sqlcipher",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .expect("system clock")
                .as_nanos()
        ));
        let path = root.with_file_name(format!("org-{storage_id}.sqlcipher"));
        std::fs::write(&path, b"existing encrypted organization database")
            .expect("create existing destination database marker");
        let before = std::fs::read(&path).expect("read destination marker");

        let error = match open_organization_client(
            "http://127.0.0.1:1",
            "@key-store-failure:inone.test",
            "KEY_STORE_FAILURE_DEVICE",
            grant,
            path.to_str().expect("absolute destination path"),
            Arc::new(FailingOrganizationKeyStore),
        ) {
            Ok(_) => {
                panic!("organization open must fail when protected key storage is unavailable")
            }
            Err(error) => error,
        };
        assert!(error.contains("injected protected key-store read failure"));
        assert_eq!(
            std::fs::read(&path).expect("destination marker remains intact"),
            before,
            "key-store failure must not overwrite or delete the destination database"
        );
        std::fs::remove_file(&path).expect("remove destination marker");
    }

    #[test]
    fn organization_key_deletion_waits_for_database_and_sidecars() {
        let keys = MemoryKeyStore::default();
        let storage_id = "d".repeat(64);
        let key = keys.organization_database_key(&storage_id, false).unwrap();
        let root = std::env::temp_dir().join(format!(
            "inone-org-key-delete-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::write(&root, b"encrypted-db-placeholder").unwrap();
        assert!(keys
            .delete_organization_database_key(&storage_id, root.to_str().unwrap())
            .is_err());
        std::fs::remove_file(&root).unwrap();
        keys.delete_organization_database_key(&storage_id, root.to_str().unwrap())
            .unwrap();
        assert!(keys.organization_database_key(&storage_id, true).is_err());
        let _ = key;
    }
}

#[cfg(test)]
mod retry_tests {
    use super::*;

    #[test]
    fn network_and_server_errors_are_retried_client_errors_are_not() {
        assert!(is_retryable("сеть: connection refused"));
        assert!(is_retryable("GET /x -> 503 unavailable"));
        assert!(is_retryable("POST /y -> 429 slow down"));
        assert!(!is_retryable("GET /x -> 401 unauthorized"));
        assert!(!is_retryable("POST /z -> 409 conflict"));
        assert!(!is_retryable("неизвестная ошибка"));
    }

    #[test]
    fn api_failures_are_typed_by_status_and_server_error_code() {
        let auth = classify_api_failure(r#"GET /rooms/x/events -> 401 {"error":"device_revoked"}"#);
        assert_eq!(auth.kind, ApiFailureKind::AuthSession);
        assert_eq!(auth.status, Some(401));
        assert_eq!(auth.code.as_deref(), Some("device_revoked"));

        let denied =
            classify_api_failure(r#"GET /rooms/x/events -> 403 {"code":"permission_denied"}"#);
        assert_eq!(denied.kind, ApiFailureKind::AccessDenied);
        assert_eq!(denied.code.as_deref(), Some("permission_denied"));

        let deleted =
            classify_api_failure(r#"GET /rooms/x/events -> 404 {"error":"room_deleted"}"#);
        assert_eq!(deleted.kind, ApiFailureKind::ResourceDeleted);
        assert_eq!(deleted.status, Some(404));

        let refresh =
            classify_api_failure(r#"POST /token/refresh -> 401 {"error":"refresh_revoked"}"#);
        assert_eq!(refresh.kind, ApiFailureKind::AuthSession);
        assert!(!is_retryable(
            r#"POST /token/refresh -> 401 {"error":"refresh_revoked"}"#
        ));
        assert!(is_retryable(
            r#"GET /rooms/x/events -> 503 {"error":"unavailable"}"#
        ));
        assert!(is_retryable("сеть: connection reset"));
    }

    #[test]
    fn retry_stops_on_success_and_on_fatal_errors() {
        let mut calls = 0;
        let ok: Result<u32, String> = with_retry(5, Duration::ZERO, || {
            calls += 1;
            if calls < 3 {
                Err("сеть: нет связи".to_string())
            } else {
                Ok(calls)
            }
        });
        assert_eq!(ok, Ok(3));
        let mut calls = 0;
        let fatal: Result<(), String> = with_retry(5, Duration::ZERO, || {
            calls += 1;
            Err("GET /x -> 401 нет доступа".to_string())
        });
        assert!(fatal.is_err());
        assert_eq!(calls, 1, "ошибка доступа не повторяется");
        let mut calls = 0;
        let gave_up: Result<(), String> = with_retry(3, Duration::ZERO, || {
            calls += 1;
            Err("сеть: нет связи".to_string())
        });
        assert!(gave_up.is_err());
        assert_eq!(calls, 3, "не больше заданного числа попыток");
    }
}

#[cfg(test)]
mod classify_tests {
    use super::{classify_process_error, Failure};
    use openmls::prelude::ProcessMessageError as E;

    #[test]
    fn постоянные_ошибки_не_повторяются() {
        assert_eq!(
            classify_process_error(&E::<()>::IncompatibleWireFormat),
            Failure::Permanent("несовместимый формат сообщения")
        );
        assert_eq!(
            classify_process_error(&E::<String>::StorageError("диск недоступен".to_string())),
            Failure::Transient
        );
        assert_eq!(
            classify_process_error(&E::<()>::UnauthorizedExternalApplicationMessage),
            Failure::Permanent("отправитель вне группы")
        );
        assert_eq!(
            classify_process_error(&E::<()>::UnauthorizedExternalCommitMessage),
            Failure::Permanent("отправитель вне группы")
        );
    }
}

#[cfg(test)]
mod session_persistence_tests {
    use super::*;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::thread;

    static NEXT_DB: AtomicU64 = AtomicU64::new(0);

    fn temp_db(label: &str) -> String {
        let path = std::env::temp_dir().join(format!(
            "inone-engine-b-session-{}-{}-{label}.db",
            std::process::id(),
            NEXT_DB.fetch_add(1, Ordering::Relaxed)
        ));
        remove_db(&path.to_string_lossy());
        path.to_string_lossy().into_owned()
    }

    fn remove_db(path: &str) {
        for suffix in ["", "-wal", "-shm", "-journal"] {
            let _ = std::fs::remove_file(format!("{path}{suffix}"));
        }
    }

    #[test]
    fn legacy_signer_is_adopted_into_shared_store_without_public_key_rotation() {
        let database = temp_db("shared-identity-adoption");
        let identity = "user-shared-identity/device-shared-identity";
        let keys = MemoryKeyStore::default();
        let db_key = keys.database_key(identity).unwrap();
        let agent = ureq::AgentBuilder::new().redirects(0).build();

        let first = build_client(
            agent.clone(),
            "https://identity.example.invalid",
            SessionTokens("access".to_string(), "refresh".to_string()),
            "user-shared-identity",
            "device-shared-identity",
            &database,
            &db_key,
            &keys,
            true,
            true,
        )
        .expect("create initial device identity");
        let original_public = first.signer.to_public_vec();
        drop(first);

        // Simulate an installation that still has the legacy SQLCipher signer
        // but has not yet completed protected-store adoption.
        if let Some(mut old) = keys.device_identities.lock().unwrap().remove(identity) {
            old.zeroize();
        }

        let resumed = build_client(
            agent,
            "https://identity.example.invalid",
            SessionTokens("access-2".to_string(), "refresh-2".to_string()),
            "user-shared-identity",
            "device-shared-identity",
            &database,
            &db_key,
            &keys,
            false,
            true,
        )
        .expect("adopt exact legacy signer");
        assert_eq!(resumed.signer.public(), original_public.as_slice());
        assert!(keys
            .load_device_signing_identity(identity)
            .unwrap()
            .is_some());
        drop(resumed);
        remove_db(&database);
    }

    #[test]
    fn adopted_session_resumes_and_refresh_rotation_is_durable_and_encrypted() {
        let database = temp_db("rotation");
        let keys = MemoryKeyStore::default();
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind refresh test server");
        let address = listener.local_addr().expect("refresh test server address");
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().expect("accept refresh request");
            stream
                .set_read_timeout(Some(std::time::Duration::from_secs(5)))
                .unwrap();
            // A single TCP read is not an HTTP message boundary: headers and
            // the JSON body may arrive in separate segments. Consume the complete
            // Content-Length framed request before replying, otherwise closing a
            // socket with unread request bytes can reset the response connection.
            let mut request = Vec::new();
            let expected_request_len = loop {
                let mut chunk = [0u8; 1024];
                let read = stream.read(&mut chunk).expect("read refresh request");
                assert_ne!(
                    read, 0,
                    "refresh client closed before sending a full request"
                );
                request.extend_from_slice(&chunk[..read]);

                if let Some(header_end) = request.windows(4).position(|w| w == b"\r\n\r\n") {
                    let headers = std::str::from_utf8(&request[..header_end])
                        .expect("refresh request headers are UTF-8");
                    let content_length = headers
                        .lines()
                        .filter_map(|line| line.split_once(':'))
                        .find(|(name, _)| name.eq_ignore_ascii_case("content-length"))
                        .map(|(_, value)| {
                            value.trim().parse::<usize>().expect("valid Content-Length")
                        })
                        .expect("refresh request has Content-Length");
                    let total = header_end + 4 + content_length;
                    if request.len() >= total {
                        break total;
                    }
                }
            };
            let header_end = request
                .windows(4)
                .position(|w| w == b"\r\n\r\n")
                .expect("complete refresh request headers");
            let headers = std::str::from_utf8(&request[..header_end])
                .expect("refresh request headers are UTF-8");
            assert_eq!(headers.lines().next(), Some("POST /token/refresh HTTP/1.1"));
            assert!(
                headers
                    .lines()
                    .any(|line| line.eq_ignore_ascii_case("content-type: application/json")),
                "refresh request must use JSON"
            );
            let has_authorization = headers
                .lines()
                .any(|line| line.to_ascii_lowercase().starts_with("authorization:"));
            assert!(
                !has_authorization,
                "refresh token must not be sent as an access-token bearer header"
            );
            let request_body = &request[header_end + 4..expected_request_len];
            let payload: Value = serde_json::from_slice(request_body).expect("refresh JSON body");
            assert_eq!(payload["refreshToken"], "initial-refresh-token");
            let body = r#"{"token":"rotated-access-token","refreshToken":"rotated-refresh-token"}"#;
            write!(
                stream,
                "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            )
            .expect("write refresh response");
        });
        let base = format!("http://{address}");
        let client = connect_with_session(
            &base,
            "user-session",
            "device-session",
            "initial-access-token",
            "initial-refresh-token",
            &database,
            &keys,
        )
        .expect("adopt authenticated session");
        assert_eq!(
            client.access_token_snapshot().unwrap(),
            "initial-access-token"
        );
        let refresh_result = client.refresh_session();
        server.join().expect("refresh server thread");
        assert_eq!(refresh_result.unwrap(), "rotated-access-token");

        drop(client);
        let resumed =
            resume_with_session(&base, "user-session", "device-session", &database, &keys)
                .expect("resume persisted SQLCipher session");
        assert_eq!(
            resumed.access_token_snapshot().unwrap(),
            "rotated-access-token"
        );

        let key = keys
            .existing_database_key("user-session/device-session")
            .unwrap()
            .expect("persisted database key");
        let connection = open_db(&database, &key).expect("open encrypted database");
        let tokens = load_session_tokens(&connection).expect("read rotated token pair");
        assert_eq!(tokens.0, "rotated-access-token");
        assert_eq!(tokens.1, "rotated-refresh-token");
        drop(tokens);
        drop(connection);
        drop(resumed);

        let ciphertext = std::fs::read(&database).expect("read encrypted database file");
        for secret in ["rotated-access-token", "rotated-refresh-token"] {
            assert!(
                !ciphertext
                    .windows(secret.len())
                    .any(|window| window == secret.as_bytes()),
                "session credentials must not be visible in the SQLCipher file"
            );
        }
        remove_db(&database);
    }

    #[test]
    fn memory_key_store_distinguishes_read_create_and_idempotent_delete() {
        let keys = MemoryKeyStore::default();
        let scope = "user-key/device-key";
        assert!(!keys.has_database_key(scope).unwrap());
        assert_eq!(keys.existing_database_key(scope).unwrap(), None);

        let first = keys.database_key(scope).unwrap();
        assert!(keys.has_database_key(scope).unwrap());
        assert_eq!(keys.existing_database_key(scope).unwrap(), Some(first));

        keys.delete_database_key(scope).unwrap();
        keys.delete_database_key(scope).unwrap();
        assert!(!keys.has_database_key(scope).unwrap());
        assert_eq!(keys.existing_database_key(scope).unwrap(), None);
        let second = keys.database_key(scope).unwrap();
        assert_ne!(first, second, "deleted key material must not be reused");
    }

    #[test]
    fn resume_never_creates_a_missing_platform_database_key() {
        let database = temp_db("missing-key");
        std::fs::write(&database, b"existing encrypted database placeholder").unwrap();
        let keys = MemoryKeyStore::default();

        let error = resume_with_session(
            "https://api.example.invalid",
            "user-missing-key",
            "device-missing-key",
            &database,
            &keys,
        )
        .err()
        .expect("resume must fail closed without the original SQLCipher key");

        assert!(error.contains("ключ SQLCipher"));
        assert!(!keys
            .has_database_key("user-missing-key/device-missing-key")
            .unwrap());
        remove_db(&database);
    }

    #[test]
    fn adopting_session_refuses_to_replace_a_missing_key_for_existing_database() {
        let database = temp_db("existing-db-no-key");
        std::fs::write(&database, b"existing encrypted database placeholder").unwrap();
        let keys = MemoryKeyStore::default();

        let error = connect_with_session(
            "https://api.example.invalid",
            "user-existing-db",
            "device-existing-db",
            "access",
            "refresh",
            &database,
            &keys,
        )
        .err()
        .expect("an existing database without its platform key must not be re-keyed");

        assert!(error.contains("защищённый ключ отсутствует"));
        assert!(!keys
            .has_database_key("user-existing-db/device-existing-db")
            .unwrap());
        remove_db(&database);
    }

    #[test]
    fn room_history_retains_acknowledged_events_without_replaying_pending_inbox() {
        let database = temp_db("history");
        let keys = MemoryKeyStore::default();
        let mut client = connect_with_session(
            "https://api.example.invalid",
            "user-history",
            "device-history",
            "history-access",
            "history-refresh",
            &database,
            &keys,
        )
        .expect("adopt session for history test");

        let event = Incoming::Text {
            room_id: "!history:inone.test".to_string(),
            event_id: "$history-1".to_string(),
            text: "persisted message".to_string(),
            mine: false,
        };
        let other_room_event = Incoming::Text {
            room_id: "!other:inone.test".to_string(),
            event_id: "$history-2".to_string(),
            text: "another room".to_string(),
            mine: false,
        };
        insert_incoming_record(&client.meta, &event).unwrap();
        insert_incoming_record(&client.meta, &other_room_event).unwrap();

        client
            .acknowledge_incoming(&["$history-1".to_string(), "$history-2".to_string()])
            .unwrap();
        assert!(client.pending_incoming().unwrap().is_empty());
        assert_eq!(
            client.messages_for_room("!history:inone.test").unwrap(),
            vec![event],
            "ACK must not delete durable history"
        );
        drop(client);
        remove_db(&database);
    }

    #[test]
    fn logout_clears_persisted_and_in_memory_tokens_when_server_is_unavailable() {
        let database = temp_db("logout");
        let keys = MemoryKeyStore::default();
        let client = connect_with_session(
            "http://127.0.0.1:1",
            "user-logout",
            "device-logout",
            "logout-access",
            "logout-refresh",
            &database,
            &keys,
        )
        .expect("adopt session for logout test");

        let error = client
            .logout()
            .expect_err("unavailable server must be reported");
        assert!(error.contains("локальные токены очищены"));
        assert!(client.access_token_snapshot().is_err());

        let key = keys
            .existing_database_key("user-logout/device-logout")
            .unwrap()
            .expect("database key remains until FFI cleanup");
        let connection = open_db(&database, &key).expect("open database after logout");
        let count: i64 = connection
            .query_row(
                "SELECT COUNT(*) FROM client_meta WHERE key = 'session_tokens'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        assert_eq!(count, 0, "logout must delete the persisted refresh token");
        drop(connection);
        drop(client);
        remove_db(&database);
    }
}

#[cfg(test)]
mod security_policy_tests {
    use super::*;

    #[test]
    fn signed_object_url_rejects_nested_blob_scheme_before_origin() {
        let nested_blob = format!(
            "{}https://api.example.invalid/objects/file",
            "blob:".repeat(10_000)
        );
        let error = parse_signed_object_url("https://api.example.invalid", &nested_blob)
            .expect_err("nested blob URL must be rejected before origin evaluation");
        assert!(error.contains("HTTP or HTTPS"));
    }

    #[test]
    fn signed_object_url_accepts_same_origin_https_objects() {
        let parsed = parse_signed_object_url(
            "https://api.example.invalid",
            "https://api.example.invalid/objects/file",
        )
        .unwrap();
        assert_eq!(parsed.path(), "/objects/file");
    }

    #[test]
    fn welcome_policy_rejects_p256_ciphersuite() {
        assert!(ensure_supported_welcome_ciphersuite(CIPHERSUITE).is_ok());
        assert!(ensure_supported_welcome_ciphersuite(
            Ciphersuite::MLS_128_DHKEMP256_AES128GCM_SHA256_P256
        )
        .is_err());
    }
}

#[cfg(test)]
mod account_session_coordinator_tests {
    use super::{
        deserialize_session_tokens, serialize_session_tokens, shared_account_session_tokens,
        KeyStore, MemoryKeyStore, SessionTokens,
    };
    use std::sync::Arc;
    use zeroize::Zeroizing;

    #[test]
    fn organization_clients_share_one_rotated_account_device_token_pair() {
        let identity = "coordinator-regression-account/device";
        let store: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let first = shared_account_session_tokens(
            identity,
            SessionTokens("access-initial".to_string(), "refresh-initial".to_string()),
            store.as_ref(),
        )
        .expect("create account session coordinator");

        let rotated = SessionTokens("access-rotated".to_string(), "refresh-rotated".to_string());
        let serialized = serialize_session_tokens(&rotated).expect("serialize rotated tokens");
        store
            .save_account_session_tokens(identity, serialized.as_slice())
            .expect("persist rotated account session");
        *first.lock().expect("lock shared session") = rotated;

        let second = shared_account_session_tokens(
            identity,
            SessionTokens("stale-access".to_string(), "stale-refresh".to_string()),
            store.as_ref(),
        )
        .expect("reuse account session coordinator");
        assert!(Arc::ptr_eq(&first, &second));
        {
            let tokens = second.lock().expect("lock reused session");
            assert_eq!(tokens.0, "access-rotated");
            assert_eq!(tokens.1, "refresh-rotated");
        }

        let persisted = Zeroizing::new(
            store
                .load_account_session_tokens(identity)
                .expect("read protected account session")
                .expect("protected session exists"),
        );
        let restored = deserialize_session_tokens(persisted.as_slice())
            .expect("deserialize protected account session");
        assert_eq!(restored.0, "access-rotated");
        assert_eq!(restored.1, "refresh-rotated");
    }
}

#[cfg(test)]
mod organization_client_isolation_tests {
    use super::*;
    use std::sync::Arc;

    fn unique_path(label: &str) -> String {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        std::env::temp_dir()
            .join(format!(
                "inone-org-isolation-{}-{nonce}-{label}",
                std::process::id()
            ))
            .to_string_lossy()
            .into_owned()
    }

    fn remove_database_artifacts(path: &str) {
        for suffix in ["", "-wal", "-shm", "-journal"] {
            let _ = std::fs::remove_file(format!("{path}{suffix}"));
        }
    }

    #[test]
    #[rustfmt::skip]
    fn organization_clients_use_independent_sqlcipher_stores_and_shared_device_authority() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-isolation-account-{}", std::process::id());
        let device = "org-isolation-device";
        let personal_path = unique_path("personal.sqlcipher");
        let storage_a = format!("{:064x}", 0xa1u64);
        let storage_b = format!("{:064x}", 0xb2u64);
        let path_a = std::env::temp_dir()
            .join(format!("org-{storage_a}.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        let path_b = std::env::temp_dir()
            .join(format!("org-{storage_b}.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        for path in [&personal_path, &path_a, &path_b] {
            remove_database_artifacts(path);
        }

        let personal = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            device,
            "initial-access",
            "initial-refresh",
            &personal_path,
            Arc::clone(&keys),
        )
        .expect("create account-level session and protected device identity");

        let grant_a = OrganizationStorageGrant {
            org_id: "organization-a".to_string(),
        }
        .bind_catalog_storage_id(&storage_a)
        .expect("bind organization A to opaque catalog ID");
        let grant_b = OrganizationStorageGrant {
            org_id: "organization-b".to_string(),
        }
        .bind_catalog_storage_id(&storage_b)
        .expect("bind organization B to opaque catalog ID");

        let mut organization_a = open_organization_client(
            "https://identity.example.invalid",
            &identity,
            device,
            grant_a,
            &path_a,
            Arc::clone(&keys),
        )
        .expect("open organization A SQLCipher client");
        let mut organization_b = open_organization_client(
            "https://identity.example.invalid",
            &identity,
            device,
            grant_b,
            &path_b,
            Arc::clone(&keys),
        )
        .expect("open organization B SQLCipher client");

        assert_eq!(
            personal.signer.to_public_vec(),
            organization_a.signer.to_public_vec(),
            "organization A must reuse the account/device MLS signing identity"
        );
        assert_eq!(
            organization_a.signer.to_public_vec(),
            organization_b.signer.to_public_vec(),
            "organization clients must not create divergent device identities"
        );
        assert!(
            Arc::ptr_eq(&organization_a.tokens, &organization_b.tokens),
            "organization clients must share one serialized account/device token coordinator"
        );

        let key_a = keys
            .organization_database_key(&storage_a, true)
            .expect("read organization A key");
        let key_b = keys
            .organization_database_key(&storage_b, true)
            .expect("read organization B key");
        assert_ne!(
            key_a, key_b,
            "organization SQLCipher keys must be independent"
        );
        assert!(
            open_db(&path_a, &key_b).is_err(),
            "organization B key must not open organization A database"
        );
        assert!(
            open_db(&path_b, &key_a).is_err(),
            "organization A key must not open organization B database"
        );

        // Exercise the room-scoped application-data migration independently
        // of OpenMLS provider migration. Replaying the same transfer must be safe.
        let migration_room = "!migration-room:inone.test";
        personal.meta.execute(
            "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 7)",
            [migration_room],
        ).expect("seed personal room metadata");
        personal.meta.execute(
            "INSERT INTO client_inbox (event_id, room_id, kind, body, payload, acknowledged, created_at, direction) VALUES (?1, ?2, 'text', 'preserved', NULL, 1, 10, 'incoming')",
            ["$migration-event", migration_room],
        ).expect("seed personal room inbox");
        personal.meta.execute(
            "INSERT INTO client_processed (event_id) VALUES (?1)",
            ["$migration-event"],
        ).expect("seed processed room event");
        personal.meta.execute(
            "INSERT INTO client_undecryptable (event_id, room_id, reason) VALUES (?1, ?2, ?3)",
            ["$migration-unreadable", migration_room, "legacy decode failure"],
        ).expect("seed unreadable event");
        personal.meta.execute(
            "INSERT INTO client_desync (room_id, reason) VALUES (?1, ?2)",
            [migration_room, "waiting for recovery"],
        ).expect("seed room recovery state");
        personal.meta.execute(
            "INSERT INTO client_waiting_for_commit (room_id, expected_epoch, event_ids, updated_at) VALUES (?1, 8, '[\"$migration-welcome\"]', 11)",
            [migration_room],
        ).expect("seed waiting-for-commit state");
        personal.meta.execute(
            "INSERT INTO client_commit_quarantine (room_id, epoch, commit_hash, reason, created_at) VALUES (?1, 7, 'migration-hash', 'conflicting commit', 12)",
            [migration_room],
        ).expect("seed quarantined commit");
        personal.meta.execute(
            "INSERT INTO client_welcome_receipts (welcome_id, room_id, welcome, outcome, reason, created_at, acked_at) VALUES (71, ?1, X'010203', 'quarantined', 'test receipt', 13, NULL)",
            [migration_room],
        ).expect("seed Welcome receipt");
        personal.meta.execute(
            "INSERT INTO client_outbox (local_id, room_id, body, payload, seq, mls_message, mls_epoch) VALUES ('migration-outbox', ?1, 'queued body', X'0405', 1, X'0607', 7)",
            [migration_room],
        ).expect("seed pending text outbox");
        personal.meta.execute(
            "INSERT INTO client_attachments (file_id, room_id, event_id, manifest, direction, client_message_id, created_at) VALUES ('migration-file', ?1, '$migration-attachment-event', X'0809', 'outgoing', 'migration-message', 14)",
            [migration_room],
        ).expect("seed attachment manifest");
        personal.meta.execute(
            "INSERT INTO client_attachment_outbox (client_message_id, room_id, file_id, manifest, ciphertext_sha256, ciphertext_size, ciphertext, created_at, uploaded, mls_message, mls_epoch) VALUES ('migration-message', ?1, 'migration-file', X'0809', 'sha256-test', 2, X'0A0B', 15, 0, X'0C0D', 7)",
            [migration_room],
        ).expect("seed attachment outbox");
        personal.meta.execute(
            "INSERT INTO client_key_package_claims (room_id, user_id, claim_id) VALUES (?1, '@bob:inone.test', 'migration-claim')",
            [migration_room],
        ).expect("seed key package claim");
        personal.meta.execute(
            "INSERT INTO client_membership_commits (operation_id, room_id, base_epoch, fingerprint, payload, claim_ids, created_at) VALUES ('migration-membership', ?1, 7, 'fingerprint', 'payload', '[]', 16)",
            [migration_room],
        ).expect("seed membership commit");
        personal.meta.execute(
            "INSERT INTO client_invite_intents (operation_id, room_id, target_user_id, state, created_at, is_join_request) VALUES ('migration-invite', ?1, '@carol:inone.test', 'claim_pending', 17, 0)",
            [migration_room],
        ).expect("seed invite intent");

        personal.migrate_room_client_state_to(&organization_a, migration_room)
            .expect("copy room-owned client data to organization database");
        personal.migrate_room_client_state_to(&organization_a, migration_room)
            .expect("replay room-owned client data migration idempotently");

        let migrated_body: String = organization_a.meta.query_row(
            "SELECT body FROM client_inbox WHERE event_id = ?1",
            ["$migration-event"], |row| row.get(0),
        ).expect("read migrated room inbox");
        assert_eq!(migrated_body, "preserved");
        let migrated_processed: bool = organization_a.meta.query_row(
            "SELECT EXISTS(SELECT 1 FROM client_processed WHERE event_id = ?1)",
            ["$migration-event"], |row| row.get(0),
        ).expect("verify migrated processed event");
        assert!(migrated_processed);

        // Verify every room-owned durable queue, recovery marker, attachment
        // record and membership operation is copied before source cleanup.
        for table in [
            "client_undecryptable",
            "client_desync",
            "client_waiting_for_commit",
            "client_commit_quarantine",
            "client_welcome_receipts",
            "client_outbox",
            "client_attachments",
            "client_attachment_outbox",
            "client_key_package_claims",
            "client_membership_commits",
            "client_invite_intents",
        ] {
            let destination_count: i64 = organization_a.meta.query_row(
                &format!("SELECT COUNT(*) FROM {table} WHERE room_id = ?1"),
                [migration_room],
                |row| row.get(0),
            ).expect("verify migrated room-owned table");
            assert_eq!(destination_count, 1, "destination must contain {table}");

            let source_count: i64 = personal.meta.query_row(
                &format!("SELECT COUNT(*) FROM {table} WHERE room_id = ?1"),
                [migration_room],
                |row| row.get(0),
            ).expect("verify source retained room-owned table");
            assert_eq!(source_count, 1, "source must retain {table} until cutover");
        }

        let attachment_manifest: Vec<u8> = organization_a.meta.query_row(
            "SELECT manifest FROM client_attachments WHERE file_id = 'migration-file'",
            [],
            |row| row.get(0),
        ).expect("read migrated attachment manifest");
        assert_eq!(attachment_manifest, vec![8, 9]);
        let attachment_ciphertext: Vec<u8> = organization_a.meta.query_row(
            "SELECT ciphertext FROM client_attachment_outbox WHERE client_message_id = 'migration-message'",
            [],
            |row| row.get(0),
        ).expect("read migrated attachment ciphertext");
        assert_eq!(attachment_ciphertext, vec![10, 11]);
        let outbox_body: String = organization_a.meta.query_row(
            "SELECT body FROM client_outbox WHERE local_id = 'migration-outbox'",
            [],
            |row| row.get(0),
        ).expect("read migrated pending outbox");
        assert_eq!(outbox_body, "queued body");

        let personal_room_count: i64 = personal.meta.query_row(
            "SELECT COUNT(*) FROM client_rooms WHERE room_id = ?1",
            [migration_room], |row| row.get(0),
        ).expect("verify source room remains intact");
        assert_eq!(personal_room_count, 1);

        organization_a
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 0)",
                ["!room-a:inone.test"],
            )
            .expect("write organization A room metadata");
        organization_b
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 0)",
                ["!room-b:inone.test"],
            )
            .expect("write organization B room metadata");

        let count_room = |client: &Client, room_id: &str| -> i64 {
            client
                .meta
                .query_row(
                    "SELECT COUNT(*) FROM client_rooms WHERE room_id = ?1",
                    [room_id],
                    |row| row.get(0),
                )
                .expect("query organization room metadata")
        };
        assert_eq!(count_room(&organization_a, "!room-a:inone.test"), 1);
        assert_eq!(count_room(&organization_a, "!room-b:inone.test"), 0);
        assert_eq!(count_room(&organization_b, "!room-a:inone.test"), 0);
        assert_eq!(count_room(&organization_b, "!room-b:inone.test"), 1);

        drop(organization_a);
        drop(organization_b);
        drop(personal);
        for path in [&personal_path, &path_a, &path_b] {
            remove_database_artifacts(path);
        }
    }

    #[test]
    #[rustfmt::skip]
    fn conflicting_room_row_rolls_back_the_entire_application_state_migration() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-migration-conflict-account-{}", std::process::id());
        let device = "org-migration-conflict-device";
        let personal_path = unique_path("migration-conflict-personal.sqlcipher");
        let storage_id = format!("{:064x}", 0xc3u64);
        let organization_path = std::env::temp_dir()
            .join(format!("org-{storage_id}.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        remove_database_artifacts(&personal_path);
        remove_database_artifacts(&organization_path);

        let personal = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            device,
            "initial-access",
            "initial-refresh",
            &personal_path,
            Arc::clone(&keys),
        )
        .expect("open source personal database");
        let grant = OrganizationStorageGrant {
            org_id: "organization-migration-conflict".to_string(),
        }
        .bind_catalog_storage_id(&storage_id)
        .expect("bind destination storage ID");
        let organization = open_organization_client(
            "https://identity.example.invalid",
            &identity,
            device,
            grant,
            &organization_path,
            Arc::clone(&keys),
        )
        .expect("open destination organization database");

        let room_id = "!migration-conflict:inone.test";
        personal.meta.execute(
            "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, ?2)",
            rusqlite::params![room_id, 7_i64],
        ).expect("seed source room metadata");
        personal.meta.execute(
            "INSERT INTO client_inbox (event_id, room_id, kind, body, payload, acknowledged, created_at, direction)
             VALUES (?1, ?2, 'text', 'source-body', NULL, 1, 10, 'incoming')",
            rusqlite::params!["$migration-conflict-event", room_id],
        ).expect("seed source room inbox");
        organization.meta.execute(
            "INSERT INTO client_inbox (event_id, room_id, kind, body, payload, acknowledged, created_at, direction)
             VALUES (?1, ?2, 'text', 'preexisting-conflicting-body', NULL, 1, 11, 'incoming')",
            rusqlite::params!["$migration-conflict-event", room_id],
        ).expect("seed conflicting destination inbox row");

        let error = personal
            .migrate_room_client_state_to(&organization, room_id)
            .expect_err("conflicting destination data must block migration");
        assert!(error.contains("room migration verification failed for client_inbox"));

        let destination_room_count: i64 = organization.meta.query_row(
            "SELECT COUNT(*) FROM client_rooms WHERE room_id = ?1",
            [room_id],
            |row| row.get(0),
        ).expect("inspect destination room metadata");
        assert_eq!(
            destination_room_count,
            0,
            "the earlier client_rooms insert must roll back with the failed inbox verification"
        );
        let destination_body: String = organization.meta.query_row(
            "SELECT body FROM client_inbox WHERE event_id = ?1",
            ["$migration-conflict-event"],
            |row| row.get(0),
        ).expect("read pre-existing destination inbox row");
        assert_eq!(destination_body, "preexisting-conflicting-body");

        let source_room_count: i64 = personal.meta.query_row(
            "SELECT COUNT(*) FROM client_rooms WHERE room_id = ?1",
            [room_id],
            |row| row.get(0),
        ).expect("verify source room remains intact");
        assert_eq!(source_room_count, 1);

        drop(organization);
        drop(personal);
        remove_database_artifacts(&personal_path);
        remove_database_artifacts(&organization_path);
    }

    #[test]
    #[rustfmt::skip]
    fn purge_fails_closed_when_processed_event_ownership_is_unresolved() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-purge-orphan-event-account-{}", std::process::id());
        let database_path = unique_path("orphan-processed-event.sqlcipher");
        remove_database_artifacts(&database_path);
        let mut client = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            "orphan-event-device",
            "initial-access",
            "initial-refresh",
            &database_path,
            Arc::clone(&keys),
        )
        .expect("open account/device SQLCipher database");
        let room_id = "!orphan-processed-event:inone.test";
        client.meta.execute(
            "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 0)",
            [room_id],
        ).expect("seed room state");
        client.meta.execute(
            "INSERT INTO client_processed (event_id) VALUES (?1)",
            ["$orphan-event-with-unknown-room"],
        ).expect("seed event marker with no ownership record");

        let error = client
            .purge_room_state(room_id)
            .expect_err("unknown processed-event ownership must block destructive purge");
        assert!(error.contains("unassigned processed-event markers"));
        assert!(client.has_local_room_state(room_id).unwrap());
        let marker_exists: bool = client.meta.query_row(
            "SELECT EXISTS(
               SELECT 1 FROM client_processed WHERE event_id = ?1
             )",
            ["$orphan-event-with-unknown-room"],
            |row| row.get(0),
        ).expect("verify unresolved event marker remains intact");
        assert!(marker_exists);

        drop(client);
        remove_database_artifacts(&database_path);
    }
}

#[cfg(test)]
mod welcome_storage_scope_tests {
    use super::{
        welcome_scope_matches, welcome_scope_payload, welcome_scope_query, RoomStorageScope,
    };

    #[test]
    fn personal_and_organization_welcome_scopes_are_disjoint() {
        let personal = RoomStorageScope::Personal;
        let organization_a = RoomStorageScope::Organization {
            org_id: "organization-a".to_string(),
        };
        let organization_b = RoomStorageScope::Organization {
            org_id: "organization-b".to_string(),
        };

        assert!(welcome_scope_matches(
            &personal,
            &RoomStorageScope::Personal
        ));
        assert!(!welcome_scope_matches(&personal, &organization_a));
        assert!(!welcome_scope_matches(&organization_a, &personal));
        assert!(welcome_scope_matches(&organization_a, &organization_a));
        assert!(!welcome_scope_matches(&organization_a, &organization_b));
    }

    #[test]
    fn welcome_scope_transport_is_explicit_and_organization_id_is_encoded() {
        let personal = RoomStorageScope::Personal;
        let organization = RoomStorageScope::Organization {
            org_id: "org/a".to_string(),
        };

        assert_eq!(welcome_scope_query(&personal), "scope=personal");
        assert_eq!(
            welcome_scope_query(&organization),
            "scope=organization&orgId=org%2Fa"
        );
        assert_eq!(
            welcome_scope_payload(&personal),
            serde_json::json!({ "type": "personal" })
        );
        assert_eq!(
            welcome_scope_payload(&organization),
            serde_json::json!({ "type": "organization", "orgId": "org/a" })
        );
    }
}

#[cfg(test)]
mod source_key_ownership_tests {
    use super::*;

    #[test]
    fn partial_source_key_manifest_schema_blocks_ownership_inventory() {
        let source = Connection::open_in_memory().expect("open partial manifest test database");
        source
            .execute_batch(
                "CREATE TABLE openmls_encryption_keys (
                    provider_version INTEGER NOT NULL,
                    public_key BLOB PRIMARY KEY NOT NULL,
                    key_pair BLOB NOT NULL
                 );
                 CREATE TABLE inone_legacy_source_key_manifests (
                    migration_id TEXT NOT NULL,
                    destination_storage_id TEXT NOT NULL,
                    group_id BLOB NOT NULL,
                    source_bundle_sha256 TEXT NOT NULL,
                    imported_key_count INTEGER NOT NULL,
                    PRIMARY KEY (migration_id, destination_storage_id, group_id)
                 );",
            )
            .expect("create only one half of the source ownership schema");
        let transaction = source
            .unchecked_transaction()
            .expect("begin partial manifest inventory");
        let mut ownership = Vec::new();
        let error = append_source_encryption_key_ownership_inventory(
            &transaction,
            &HashSet::new(),
            &mut ownership,
        )
        .expect_err("partial ownership schema must not be treated as legacy unassigned state");
        assert!(error.contains("schema is incomplete"));
        transaction
            .rollback()
            .expect("rollback partial manifest inventory");
    }

    #[test]
    fn null_encryption_key_owner_is_rejected_under_openmls_schema() {
        let source = Connection::open_in_memory().expect("open NULL key ownership test database");
        source
            .execute_batch(
                "CREATE TABLE openmls_encryption_keys (
                    provider_version INTEGER NOT NULL,
                    public_key BLOB PRIMARY KEY,
                    key_pair BLOB NOT NULL
                 );
                 INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair)
                 VALUES (1, NULL, X'0102');",
            )
            .expect("seed exact OpenMLS schema with malformed NULL key");
        let transaction = source
            .unchecked_transaction()
            .expect("begin NULL key inventory");
        let error = validate_source_encryption_key_schema(&transaction)
            .expect_err("NULL provider key cannot establish ownership");
        assert!(error.contains("NULL ownership key"));
        transaction.rollback().expect("rollback NULL key inventory");
    }

    #[test]
    fn source_key_manifest_proves_only_unique_imported_keys_and_blocks_unowned_rows() {
        let source = Connection::open_in_memory().expect("open source ownership test database");
        source
            .execute_batch(
                "CREATE TABLE openmls_encryption_keys (
                    provider_version INTEGER NOT NULL,
                    public_key BLOB PRIMARY KEY NOT NULL,
                    key_pair BLOB NOT NULL
                 );
                 CREATE TABLE client_rooms (room_id TEXT PRIMARY KEY NOT NULL);",
            )
            .expect("create source provider and client tables");
        let room_id = "!source-key-room:inone.test";
        let public_key = vec![0x11, 0x22, 0x33];
        source
            .execute(
                "INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair)
                 VALUES (1, ?1, X'010203')",
                [&public_key],
            )
            .expect("seed imported source encryption key");
        source
            .execute("INSERT INTO client_rooms (room_id) VALUES (?1)", [room_id])
            .expect("seed known room");

        let receipt = legacy_migration::GroupMigrationReceipt {
            group_id: room_id.as_bytes().to_vec(),
            epoch: 4,
            member_signature_keys: vec![vec![0x44]],
            source_bundle_sha256: "a".repeat(64),
            encryption_key_public_keys: vec![public_key.clone()],
        };
        let migration_id = "a".repeat(32);
        let destination_storage_id = "b".repeat(64);
        record_legacy_source_key_ownership(
            &source,
            &migration_id,
            &destination_storage_id,
            &receipt,
        )
        .expect("persist source-side key ownership manifest");
        record_legacy_source_key_ownership(
            &source,
            &migration_id,
            &destination_storage_id,
            &receipt,
        )
        .expect("source key ownership manifest is idempotent");

        let rooms = HashSet::from([room_id.to_string()]);
        let transaction = source
            .unchecked_transaction()
            .expect("begin ownership inventory");
        let mut ownership = Vec::new();
        append_source_encryption_key_ownership_inventory(&transaction, &rooms, &mut ownership)
            .expect("inventory migration-bound source keys");
        assert_eq!(ownership.len(), 1);
        assert_eq!(ownership[0]["scope"], "room");
        assert_eq!(ownership[0]["roomId"], room_id);
        assert_eq!(ownership[0]["ownershipProven"], true);
        transaction.commit().expect("finish ownership inventory");

        let unowned_key = vec![0x55, 0x66, 0x77];
        source
            .execute(
                "INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair)
             VALUES (1, ?1, X'040506')",
                [&unowned_key],
            )
            .expect("seed unowned source encryption key");
        let transaction = source
            .unchecked_transaction()
            .expect("begin unowned key inventory");
        let mut ownership = Vec::new();
        append_source_encryption_key_ownership_inventory(&transaction, &rooms, &mut ownership)
            .expect("inventory owned and unowned source keys");
        assert!(
            ownership.iter().any(|entry| {
                entry["table"] == "openmls_encryption_keys"
                    && entry["scope"] == "unassigned_key_material"
                    && entry["ownershipProven"] == false
            }),
            "one unowned key must keep source partitioning blocked"
        );
        transaction.commit().expect("finish unowned key inventory");

        source
            .execute(
                "UPDATE inone_legacy_source_key_manifests
             SET imported_key_count = 2
             WHERE migration_id = ?1 AND destination_storage_id = ?2 AND group_id = ?3",
                rusqlite::params![migration_id, destination_storage_id, room_id.as_bytes()],
            )
            .expect("corrupt source manifest count");
        let transaction = source
            .unchecked_transaction()
            .expect("begin corrupted manifest inventory");
        let mut ownership = Vec::new();
        append_source_encryption_key_ownership_inventory(&transaction, &rooms, &mut ownership)
            .expect("inventory corrupted source manifest");
        assert!(
            ownership.iter().any(|entry| {
                entry["table"] == "inone_legacy_source_key_manifests"
                    && entry["ownershipProven"] == false
            }),
            "corrupted key count must fail closed"
        );
        transaction
            .commit()
            .expect("finish corrupted manifest inventory");
    }

    #[test]
    fn empty_provider_key_table_does_not_hide_invalid_zero_key_manifests() {
        let source = Connection::open_in_memory().expect("open manifest-only database");
        source
            .execute_batch(
                "CREATE TABLE client_rooms (room_id TEXT PRIMARY KEY NOT NULL);
             CREATE TABLE inone_legacy_source_key_manifests (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                source_bundle_sha256 TEXT NOT NULL,
                imported_key_count INTEGER NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id)
             );
             CREATE TABLE inone_legacy_source_key_ownership (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                public_key BLOB NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id, public_key)
             );",
            )
            .expect("create migration metadata without provider key table");
        let room_id = "!manifest-only:inone.test";
        source
            .execute("INSERT INTO client_rooms (room_id) VALUES (?1)", [room_id])
            .expect("seed known room");
        source.execute(
            "INSERT INTO inone_legacy_source_key_manifests
                (migration_id, destination_storage_id, group_id, source_bundle_sha256, imported_key_count)
             VALUES (?1, ?2, ?3, ?4, 0)",
            rusqlite::params![
                "a".repeat(32),
                "b".repeat(64),
                b"unknown-group".as_slice(),
                "c".repeat(64)
            ],
        ).expect("seed orphaned zero-key manifest");
        validate_source_key_manifest_schema(&source).expect("metadata schema itself is valid");
        assert_eq!(
            count_invalid_source_key_manifests(&source, &HashSet::from([room_id.to_string()]))
                .expect("validate manifest-only metadata"),
            1,
            "an unknown GroupId must remain invalid even when no provider key rows exist"
        );
    }

    #[test]
    fn zero_key_manifest_still_requires_valid_room_identity_and_source_digest() {
        let source = Connection::open_in_memory().expect("open zero-key manifest test database");
        source
            .execute_batch(
                "CREATE TABLE openmls_encryption_keys (
                provider_version INTEGER NOT NULL,
                public_key BLOB PRIMARY KEY NOT NULL,
                key_pair BLOB NOT NULL
             );
             CREATE TABLE client_rooms (room_id TEXT PRIMARY KEY NOT NULL);
             CREATE TABLE inone_legacy_source_key_manifests (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                source_bundle_sha256 TEXT NOT NULL,
                imported_key_count INTEGER NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id)
             );
             CREATE TABLE inone_legacy_source_key_ownership (
                migration_id TEXT NOT NULL,
                destination_storage_id TEXT NOT NULL,
                group_id BLOB NOT NULL,
                public_key BLOB NOT NULL,
                PRIMARY KEY (migration_id, destination_storage_id, group_id, public_key)
             );",
            )
            .expect("create source manifest schema");

        let room_id = "!zero-key-manifest:inone.test";
        source
            .execute("INSERT INTO client_rooms (room_id) VALUES (?1)", [room_id])
            .expect("seed known room");
        source.execute(
            "INSERT INTO inone_legacy_source_key_manifests
                (migration_id, destination_storage_id, group_id, source_bundle_sha256, imported_key_count)
             VALUES (?1, ?2, ?3, ?4, 0)",
            rusqlite::params!["a".repeat(32), "b".repeat(64), b"unknown-group".as_slice(), "not-a-digest"],
        ).expect("seed malformed empty manifest");

        let rooms = HashSet::from([room_id.to_string()]);
        let transaction = source
            .unchecked_transaction()
            .expect("begin malformed manifest inventory");
        let mut ownership = Vec::new();
        append_source_encryption_key_ownership_inventory(&transaction, &rooms, &mut ownership)
            .expect("inventory malformed zero-key manifest without panicking");
        assert!(
            ownership.iter().any(|entry| {
                entry["table"] == "inone_legacy_source_key_manifests"
                    && entry["ownershipProven"] == false
            }),
            "zero-key manifest with unknown GroupId and invalid digest must fail closed"
        );
        transaction
            .rollback()
            .expect("rollback malformed manifest inventory");

        source
            .execute("DELETE FROM inone_legacy_source_key_manifests", [])
            .expect("remove malformed manifest");
        source.execute(
            "INSERT INTO inone_legacy_source_key_manifests
                (migration_id, destination_storage_id, group_id, source_bundle_sha256, imported_key_count)
             VALUES (?1, ?2, ?3, ?4, 0)",
            rusqlite::params![
                "c".repeat(32),
                "d".repeat(64),
                room_id.as_bytes(),
                "e".repeat(64)
            ],
        ).expect("seed valid empty manifest");

        let transaction = source
            .unchecked_transaction()
            .expect("begin valid empty manifest inventory");
        let mut ownership = Vec::new();
        append_source_encryption_key_ownership_inventory(&transaction, &rooms, &mut ownership)
            .expect("inventory valid zero-key manifest");
        assert!(
            !ownership.iter().any(|entry| {
                entry["table"] == "inone_legacy_source_key_manifests"
                    && entry["ownershipProven"] == false
            }),
            "a complete empty manifest for a known room remains valid"
        );
        transaction
            .rollback()
            .expect("rollback valid manifest inventory");
    }

    #[test]
    fn complete_inventory_classifies_source_key_manifests_as_verified_metadata() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("source-key-inventory-{}", std::process::id());
        let database_path = std::env::temp_dir()
            .join(format!("{identity}.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        for suffix in ["", "-wal", "-shm", "-journal"] {
            let _ = std::fs::remove_file(format!("{database_path}{suffix}"));
        }

        let client = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            "source-key-inventory-device",
            "initial-access",
            "initial-refresh",
            &database_path,
            keys,
        )
        .expect("open source inventory SQLCipher database");
        let room_id = "!source-key-inventory:inone.test";
        client
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 0)",
                [room_id],
            )
            .expect("seed source room");
        let public_key = vec![0x31, 0x32, 0x33];
        client
            .meta
            .execute_batch(
                "CREATE TABLE IF NOT EXISTS openmls_encryption_keys (
                    provider_version INTEGER NOT NULL,
                    public_key BLOB PRIMARY KEY NOT NULL,
                    key_pair BLOB NOT NULL
                )",
            )
            .expect("create exact OpenMLS source key schema");
        client
            .meta
            .execute(
                "INSERT INTO openmls_encryption_keys (provider_version, public_key, key_pair)
                 VALUES (1, ?1, X'010203')",
                [&public_key],
            )
            .expect("seed source encryption key");
        let receipt = legacy_migration::GroupMigrationReceipt {
            group_id: room_id.as_bytes().to_vec(),
            epoch: 0,
            member_signature_keys: Vec::new(),
            source_bundle_sha256: "a".repeat(64),
            encryption_key_public_keys: vec![public_key],
        };
        record_legacy_source_key_ownership(
            &client.meta,
            &"b".repeat(32),
            &"c".repeat(64),
            &receipt,
        )
        .expect("record empty but complete source key manifest");

        let inventory: Value = serde_json::from_str(
            &client
                .migration_ownership_inventory_json()
                .expect("build complete source ownership inventory"),
        )
        .expect("decode source ownership inventory");
        for table in [
            "inone_legacy_source_key_manifests",
            "inone_legacy_source_key_ownership",
        ] {
            let entry = inventory["ownership"]
                .as_array()
                .expect("ownership entries")
                .iter()
                .find(|entry| entry["table"] == table)
                .expect("source key metadata ownership entry");
            assert_eq!(entry["scope"], "migration_metadata");
            assert_eq!(entry["ownershipProven"], true);
        }

        drop(client);
        for suffix in ["", "-wal", "-shm", "-journal"] {
            let _ = std::fs::remove_file(format!("{database_path}{suffix}"));
        }
    }
}

#[cfg(test)]
mod migration_ownership_schema_tests {
    use super::{
        ensure_no_unassigned_openmls_key_material, ensure_no_unowned_virtual_client_state,
        legacy_migration_account_global_table, legacy_migration_schema_supported,
        legacy_migration_schema_types_supported, legacy_migration_source_key_metadata_table,
        legacy_migration_unassigned_key_table, Connection, Transaction,
    };
    use std::collections::HashSet;

    fn columns(names: &[&str]) -> HashSet<String> {
        names.iter().map(|name| (*name).to_string()).collect()
    }

    #[test]
    fn migration_schema_allowlist_requires_an_exact_known_column_set() {
        assert!(legacy_migration_schema_supported(
            "client_meta",
            &columns(&["key", "value"])
        ));
        for (table, names) in [
            (
                "registered_vc_emulation_epochs",
                &["provider_version", "group_id", "registration"][..],
            ),
            (
                "vc_emulation_bindings",
                &["provider_version", "group_id", "bindings"][..],
            ),
            (
                "vc_emulation_group_secrets",
                &["provider_version", "epoch_id", "secret_type", "vc_secret"][..],
            ),
            (
                "vc_operation_trees",
                &["provider_version", "epoch_id", "operation_tree"][..],
            ),
            (
                "vc_retained_key_package_material",
                &["provider_version", "key_package_ref", "epoch_id", "record"][..],
            ),
        ] {
            assert!(
                legacy_migration_schema_supported(table, &columns(names)),
                "{table} must match its reviewed OpenMLS migration schema"
            );
        }
        assert!(legacy_migration_schema_supported(
            "inone_legacy_migration_receipts",
            &columns(&["group_id", "receipt_version", "source_bundle_sha256"])
        ));
        assert!(legacy_migration_schema_supported(
            "inone_legacy_migration_receipts",
            &columns(&[
                "group_id",
                "receipt_version",
                "source_bundle_sha256",
                "destination_fingerprint_version",
                "destination_state_sha256",
                "migration_id",
                "destination_storage_id",
            ])
        ));
        assert!(legacy_migration_schema_supported(
            "inone_legacy_migration_key_ownership",
            &columns(&[
                "migration_id",
                "destination_storage_id",
                "group_id",
                "public_key",
            ])
        ));
        assert!(legacy_migration_schema_supported(
            "inone_legacy_source_key_manifests",
            &columns(&[
                "migration_id",
                "destination_storage_id",
                "group_id",
                "source_bundle_sha256",
                "imported_key_count",
            ])
        ));
        assert!(legacy_migration_schema_supported(
            "inone_legacy_source_key_ownership",
            &columns(&[
                "migration_id",
                "destination_storage_id",
                "group_id",
                "public_key",
            ])
        ));
        assert!(!legacy_migration_schema_supported(
            "inone_legacy_migration_receipts",
            &columns(&[
                "group_id",
                "receipt_version",
                "source_bundle_sha256",
                "unexpected"
            ])
        ));
        assert!(!legacy_migration_schema_supported(
            "client_meta",
            &columns(&["key", "value", "unexpected_secret"])
        ));
        assert!(!legacy_migration_schema_supported(
            "unknown_client_table",
            &columns(&["room_id"])
        ));
    }

    #[test]
    fn migration_inventory_requires_exact_declared_column_types() {
        let valid = vec![
            ("room_id".to_string(), "TEXT".to_string()),
            ("join_epoch".to_string(), "INTEGER".to_string()),
        ];
        assert!(legacy_migration_schema_types_supported(
            "client_rooms",
            &valid
        ));
        let registered_vc_epoch = vec![
            ("provider_version".to_string(), "INTEGER".to_string()),
            ("group_id".to_string(), "BLOB".to_string()),
            ("registration".to_string(), "BLOB".to_string()),
        ];
        assert!(legacy_migration_schema_types_supported(
            "registered_vc_emulation_epochs",
            &registered_vc_epoch
        ));
        let invalid_registered_vc_epoch = vec![
            ("provider_version".to_string(), "INTEGER".to_string()),
            ("group_id".to_string(), "TEXT".to_string()),
            ("registration".to_string(), "BLOB".to_string()),
        ];
        assert!(!legacy_migration_schema_types_supported(
            "registered_vc_emulation_epochs",
            &invalid_registered_vc_epoch
        ));
        let wrong_owner_type = vec![
            ("room_id".to_string(), "BLOB".to_string()),
            ("join_epoch".to_string(), "INTEGER".to_string()),
        ];
        assert!(!legacy_migration_schema_types_supported(
            "client_rooms",
            &wrong_owner_type
        ));

        let refinery = vec![
            ("version".to_string(), "INT4".to_string()),
            ("name".to_string(), "VARCHAR(255)".to_string()),
            ("applied_on".to_string(), "VARCHAR(255)".to_string()),
            ("checksum".to_string(), "VARCHAR(255)".to_string()),
        ];
        assert!(legacy_migration_schema_types_supported(
            "openmls_sqlite_storage_migrations",
            &refinery
        ));
    }

    #[test]
    fn source_key_manifest_tables_are_only_internal_migration_metadata() {
        assert!(legacy_migration_source_key_metadata_table(
            "inone_legacy_source_key_manifests"
        ));
        assert!(legacy_migration_source_key_metadata_table(
            "inone_legacy_source_key_ownership"
        ));
        assert!(!legacy_migration_source_key_metadata_table("openmls_psks"));
        assert!(!legacy_migration_source_key_metadata_table(
            "openmls_key_packages"
        ));
    }

    #[test]
    fn every_nonempty_virtual_client_table_blocks_source_room_purge() {
        const TABLES: [&str; 5] = [
            "vc_emulation_group_secrets",
            "vc_emulation_bindings",
            "vc_operation_trees",
            "vc_retained_key_package_material",
            "registered_vc_emulation_epochs",
        ];

        for table in TABLES {
            let source =
                Connection::open_in_memory().expect("open virtual-client ownership test database");
            source
                .execute_batch(&format!(
                    "CREATE TABLE \"{table}\" (payload BLOB NOT NULL);
                 INSERT INTO \"{table}\" (payload) VALUES (X'01');"
                ))
                .expect("seed unresolved virtual-client provider state");
            let transaction = source
                .unchecked_transaction()
                .expect("begin virtual-client ownership preflight");
            let names = vec![table.to_string()];
            let error = ensure_no_unowned_virtual_client_state(&transaction, &names)
                .expect_err("unresolved virtual-client state must block purge");
            assert!(
                error.contains("virtual-client provider state"),
                "{table}: {error}"
            );
            transaction
                .rollback()
                .expect("rollback virtual-client preflight");
        }
    }

    #[test]
    fn empty_virtual_client_tables_do_not_block_source_room_purge() {
        let source = Connection::open_in_memory()
            .expect("open empty virtual-client ownership test database");
        source
            .execute_batch(
                "CREATE TABLE vc_emulation_group_secrets (payload BLOB NOT NULL);
             CREATE TABLE vc_emulation_bindings (payload BLOB NOT NULL);
             CREATE TABLE vc_operation_trees (payload BLOB NOT NULL);
             CREATE TABLE vc_retained_key_package_material (payload BLOB NOT NULL);
             CREATE TABLE registered_vc_emulation_epochs (payload BLOB NOT NULL);",
            )
            .expect("create empty virtual-client provider tables");
        let transaction = source
            .unchecked_transaction()
            .expect("begin empty virtual-client ownership preflight");
        let names = vec![
            "vc_emulation_group_secrets".to_string(),
            "vc_emulation_bindings".to_string(),
            "vc_operation_trees".to_string(),
            "vc_retained_key_package_material".to_string(),
            "registered_vc_emulation_epochs".to_string(),
        ];
        ensure_no_unowned_virtual_client_state(&transaction, &names)
            .expect("empty virtual-client tables have no state to lose");
        transaction
            .rollback()
            .expect("rollback empty virtual-client preflight");
    }

    #[test]
    fn populated_psk_table_blocks_real_sql_purge_preflight() {
        let source = Connection::open_in_memory().expect("open provider key preflight database");
        source
            .execute_batch(
                "CREATE TABLE openmls_psks (
                    provider_version INTEGER NOT NULL,
                    psk_id BLOB NOT NULL,
                    psk_bundle BLOB NOT NULL
                 );
                 INSERT INTO openmls_psks VALUES (1, X'01', X'02');",
            )
            .expect("seed application-managed PSK material");
        let transaction = source
            .unchecked_transaction()
            .expect("begin provider key purge preflight");
        let error =
            ensure_no_unassigned_openmls_key_material(&transaction, &["openmls_psks".to_string()])
                .expect_err("unassigned PSK material must block purge");
        assert!(error.contains("unassigned OpenMLS key material"));
        transaction
            .rollback()
            .expect("rollback provider key preflight");
    }

    #[test]
    fn empty_psk_and_key_package_tables_allow_sql_purge_preflight() {
        let source = Connection::open_in_memory().expect("open empty provider key database");
        source
            .execute_batch(
                "CREATE TABLE openmls_psks (provider_version INTEGER, psk_id BLOB, psk_bundle BLOB);
                 CREATE TABLE openmls_key_packages (provider_version INTEGER, key_package_ref BLOB, key_package BLOB);",
            )
            .expect("create empty provider key tables");
        let transaction = source
            .unchecked_transaction()
            .expect("begin empty provider key preflight");
        ensure_no_unassigned_openmls_key_material(
            &transaction,
            &[
                "openmls_psks".to_string(),
                "openmls_key_packages".to_string(),
            ],
        )
        .expect("empty provider key tables contain no unassigned material");
        transaction
            .rollback()
            .expect("rollback empty provider key preflight");
    }

    #[test]
    fn migration_ownership_separates_device_global_identity_from_unassigned_keys() {
        assert!(legacy_migration_account_global_table(
            "openmls_signature_keys"
        ));
        assert!(legacy_migration_account_global_table("client_meta"));
        assert!(legacy_migration_account_global_table(
            "openmls_key_packages"
        ));

        assert!(!legacy_migration_unassigned_key_table(
            "openmls_key_packages"
        ));
        assert!(legacy_migration_unassigned_key_table("openmls_psks"));
        assert!(legacy_migration_unassigned_key_table(
            "openmls_encryption_keys"
        ));
        assert!(!legacy_migration_unassigned_key_table(
            "openmls_signature_keys"
        ));
    }
}

#[cfg(test)]
mod migration_disk_full_tests {
    use openmls::prelude::GroupId;
    use super::{
        connect_with_session_coordinated, open_organization_client, KeyStore, MemoryKeyStore,
        OrganizationStorageGrant,
    };
    use std::sync::Arc;

    fn remove_artifacts(path: &str) {
        for suffix in ["", "-wal", "-shm", "-journal"] {
            let _ = std::fs::remove_file(format!("{path}{suffix}"));
        }
    }

    #[test]
    fn destination_sqlcipher_full_rolls_back_migration_and_preserves_source() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-migration-disk-full-{}", std::process::id());
        let device = "org-migration-disk-full-device";
        let personal_path = std::env::temp_dir()
            .join(format!("{}-personal.sqlcipher", identity))
            .to_string_lossy()
            .into_owned();
        let storage_id = format!("{:064x}", 0xd15cu64);
        let organization_path = std::env::temp_dir()
            .join(format!("org-{storage_id}.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        remove_artifacts(&personal_path);
        remove_artifacts(&organization_path);

        let personal = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            device,
            "initial-access",
            "initial-refresh",
            &personal_path,
            Arc::clone(&keys),
        )
        .expect("open source personal SQLCipher database");
        let grant = OrganizationStorageGrant {
            org_id: "organization-migration-disk-full".to_string(),
        }
        .bind_catalog_storage_id(&storage_id)
        .expect("bind destination storage ID");
        let organization = open_organization_client(
            "https://identity.example.invalid",
            &identity,
            device,
            grant,
            &organization_path,
            Arc::clone(&keys),
        )
        .expect("open destination organization SQLCipher database");

        let room_id = "!migration-disk-full:inone.test";
        personal
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 7)",
                [room_id],
            )
            .expect("seed source room");
        let large_body = "x".repeat(2 * 1024 * 1024);
        personal
            .meta
            .execute(
                "INSERT INTO client_inbox (event_id, room_id, kind, body, acknowledged, created_at, direction)
                 VALUES (?1, ?2, 'text', ?3, 1, 10, 'incoming')",
                rusqlite::params!["$migration-disk-full-event", room_id, large_body],
            )
            .expect("seed source inbox payload");

        organization
            .meta
            .execute_batch("CREATE TABLE disk_capacity_fixture (payload BLOB NOT NULL)")
            .expect("create destination capacity fixture");
        organization
            .meta
            .execute(
                "INSERT INTO disk_capacity_fixture (payload) VALUES (?1)",
                [vec![0x5a; 2 * 1024 * 1024]],
            )
            .expect("fill destination database");
        organization
            .meta
            .execute_batch("VACUUM")
            .expect("compact destination database");
        let page_count: i64 = organization
            .meta
            .query_row("PRAGMA page_count", [], |row| row.get(0))
            .expect("read destination page count");
        organization
            .meta
            .pragma_update(None, "max_page_count", page_count)
            .expect("cap destination at its current physical page count");

        let error = personal
            .migrate_room_client_state_to(&organization, room_id)
            .err()
            .expect("destination capacity exhaustion must abort migration");
        let normalized = error.to_ascii_lowercase();
        assert!(
            normalized.contains("full") || normalized.contains("i/o"),
            "expected a SQLite disk-capacity/I/O error, got: {error}"
        );

        assert!(
            personal
                .has_local_room_state(room_id)
                .expect("inspect source room"),
            "source room must remain authoritative after destination write failure"
        );
        let destination_room_count: i64 = organization
            .meta
            .query_row(
                "SELECT COUNT(*) FROM client_rooms WHERE room_id = ?1",
                [room_id],
                |row| row.get(0),
            )
            .expect("inspect rolled-back destination room");
        assert_eq!(
            destination_room_count, 0,
            "the destination transaction must roll back all earlier copied room rows"
        );
        let source_event_count: i64 = personal
            .meta
            .query_row(
                "SELECT COUNT(*) FROM client_inbox WHERE event_id = ?1",
                ["$migration-disk-full-event"],
                |row| row.get(0),
            )
            .expect("verify source inbox row");
        assert_eq!(source_event_count, 1);

        drop(organization);
        drop(personal);
        remove_artifacts(&personal_path);
        remove_artifacts(&organization_path);
    }

    #[test]
    fn room_purge_detects_and_deletes_json_encoded_openmls_group_ids() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-migration-json-group-id-purge-{}", std::process::id());
        let database_path = std::env::temp_dir()
            .join(format!("{identity}-personal.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        remove_artifacts(&database_path);

        let mut client = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            "org-migration-json-group-id-purge-device",
            "initial-access",
            "initial-refresh",
            &database_path,
            keys,
        )
        .expect("open source SQLCipher client");
        let room_id = "!json-group-id-purge:inone.test";
        client
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 1)",
                [room_id],
            )
            .expect("seed room ownership");
        let provider_group_id = serde_json::to_vec(&GroupId::from_slice(room_id.as_bytes()))
            .expect("encode JsonCodec GroupId");
        client
            .meta
            .execute(
                "INSERT INTO openmls_epoch_keys_pairs
                    (provider_version, group_id, epoch_id, leaf_index, key_pairs)
                 VALUES (1, ?1, X'01', 0, X'02')",
                [provider_group_id.as_slice()],
            )
            .expect("seed JsonCodec group-owned epoch key pair");

        assert!(
            client
                .has_local_room_state(room_id)
                .expect("detect JsonCodec group state"),
            "JSON-encoded OpenMLS GroupId must count as local room state"
        );
        let deleted_rows = client
            .purge_room_state(room_id)
            .expect("purge JSON-encoded OpenMLS group state");
        assert!(deleted_rows > 0);
        let remaining: i64 = client
            .meta
            .query_row(
                "SELECT COUNT(*) FROM openmls_epoch_keys_pairs WHERE group_id = ?1",
                [provider_group_id.as_slice()],
                |row| row.get(0),
            )
            .expect("inspect remaining JsonCodec epoch key pairs");
        assert_eq!(remaining, 0, "provider-encoded group rows must be removed");
        assert!(
            !client
                .has_local_room_state(room_id)
                .expect("verify complete room purge"),
            "no JsonCodec group rows may remain after purge"
        );

        drop(client);
        remove_artifacts(&database_path);
    }

    #[test]
    fn room_purge_preserves_device_global_signature_keys() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-migration-signature-retention-{}", std::process::id());
        let device = "org-migration-signature-retention-device";
        let database_path = std::env::temp_dir()
            .join(format!("{}-personal.sqlcipher", identity))
            .to_string_lossy()
            .into_owned();
        remove_artifacts(&database_path);

        let mut client = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            device,
            "initial-access",
            "initial-refresh",
            &database_path,
            Arc::clone(&keys),
        )
        .expect("open source SQLCipher client");
        let room_id = "!signature-retention:inone.test";
        client
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 7)",
                [room_id],
            )
            .expect("seed room-owned state");
        let signature_public_key = [0x51, 0x52, 0x53, 0x54];
        let signature_key_pair = [0x61, 0x62, 0x63, 0x64];
        client
            .meta
            .execute(
                "INSERT INTO openmls_signature_keys (provider_version, public_key, signature_key)
                 VALUES (1, ?1, ?2)",
                rusqlite::params![
                    signature_public_key.as_slice(),
                    signature_key_pair.as_slice()
                ],
            )
            .expect("seed device-global signature key");

        assert!(client
            .has_local_room_state(room_id)
            .expect("inspect seeded room"));
        let deleted_rows = client
            .purge_room_state(room_id)
            .expect("purge room-owned state without deleting device identity");
        assert!(deleted_rows > 0);
        assert!(!client
            .has_local_room_state(room_id)
            .expect("verify room purge"));

        let retained: (Vec<u8>, Vec<u8>) = client
            .meta
            .query_row(
                "SELECT public_key, signature_key FROM openmls_signature_keys WHERE public_key = ?1",
                [signature_public_key.as_slice()],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .expect("device-global signature key must survive full room purge");
        assert_eq!(retained.0, signature_public_key);
        assert_eq!(retained.1, signature_key_pair);

        drop(client);
        remove_artifacts(&database_path);
    }

    #[test]
    fn room_purge_preserves_device_global_key_package_inventory() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-migration-key-package-retention-{}", std::process::id());
        let database_path = std::env::temp_dir()
            .join(format!("{identity}-personal.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        remove_artifacts(&database_path);
        let mut client = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            "org-migration-key-package-retention-device",
            "initial-access",
            "initial-refresh",
            &database_path,
            keys,
        )
        .expect("open source SQLCipher client");
        let room_id = "!key-package-retention:inone.test";
        client
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 3)",
                [room_id],
            )
            .expect("seed room-owned state");
        let key_package_ref = [0x73, 0x74];
        let key_package_bundle = [0x75, 0x76, 0x77];
        client
            .meta
            .execute(
                "INSERT INTO openmls_key_packages (provider_version, key_package_ref, key_package)
                 VALUES (1, ?1, ?2)",
                rusqlite::params![key_package_ref.as_slice(), key_package_bundle.as_slice()],
            )
            .expect("seed device-global KeyPackageBundle");

        let deleted_rows = client
            .purge_room_state(room_id)
            .expect("room purge must preserve device-global KeyPackage inventory");
        assert!(deleted_rows > 0);
        assert!(!client
            .has_local_room_state(room_id)
            .expect("verify room-owned state was purged"));
        let retained: Vec<u8> = client
            .meta
            .query_row(
                "SELECT key_package FROM openmls_key_packages WHERE key_package_ref = ?1",
                [key_package_ref.as_slice()],
                |row| row.get(0),
            )
            .expect("device-global KeyPackageBundle must survive room purge");
        assert_eq!(retained, key_package_bundle);

        drop(client);
        remove_artifacts(&database_path);
    }

    #[test]
    fn real_room_purge_rejects_populated_psk_table() {
        let keys: Arc<dyn KeyStore> = Arc::new(MemoryKeyStore::default());
        let identity = format!("org-migration-unassigned-psk-{}", std::process::id());
        let database_path = std::env::temp_dir()
            .join(format!("{identity}-personal.sqlcipher"))
            .to_string_lossy()
            .into_owned();
        remove_artifacts(&database_path);
        let mut client = connect_with_session_coordinated(
            "https://identity.example.invalid",
            &identity,
            "org-migration-unassigned-device",
            "initial-access",
            "initial-refresh",
            &database_path,
            keys,
        )
        .expect("open source SQLCipher client");
        let room_id = "!unassigned-psk:inone.test";
        client
            .meta
            .execute(
                "INSERT INTO client_rooms (room_id, join_epoch) VALUES (?1, 3)",
                [room_id],
            )
            .expect("seed room-owned state");
        client
            .meta
            .execute(
                "INSERT INTO openmls_psks (provider_version, psk_id, psk_bundle)
                 VALUES (1, X'71', X'72')",
                [],
            )
            .expect("seed unassigned PSK material");

        let error = client
            .purge_room_state(room_id)
            .expect_err("unassigned PSK material must block actual room purge");
        assert!(error.contains("unassigned OpenMLS key material"));
        assert!(client
            .has_local_room_state(room_id)
            .expect("inspect source room"));
        let retained_rows: i64 = client
            .meta
            .query_row("SELECT COUNT(*) FROM openmls_psks", [], |row| row.get(0))
            .expect("verify unassigned PSK remains present");
        assert_eq!(retained_rows, 1);

        drop(client);
        remove_artifacts(&database_path);
    }
}

#[cfg(test)]
mod cleanup_channel_transport_tests {
    use super::request;
    use serde_json::json;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread;

    #[test]
    fn unauthenticated_cleanup_request_never_emits_bearer_header() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind cleanup test server");
        let address = listener.local_addr().expect("cleanup server address");
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().expect("accept cleanup request");
            stream
                .set_read_timeout(Some(std::time::Duration::from_secs(5)))
                .expect("set cleanup request timeout");
            let mut request_bytes = Vec::new();
            let expected_len = loop {
                let mut chunk = [0u8; 1024];
                let read = stream.read(&mut chunk).expect("read cleanup request");
                assert_ne!(read, 0, "client closed before sending the complete request");
                request_bytes.extend_from_slice(&chunk[..read]);
                if let Some(header_end) = request_bytes
                    .windows(4)
                    .position(|window| window == b"\r\n\r\n")
                {
                    let headers = std::str::from_utf8(&request_bytes[..header_end])
                        .expect("cleanup request headers are UTF-8");
                    let body_len = headers
                        .lines()
                        .filter_map(|line| line.split_once(':'))
                        .find(|(name, _)| name.eq_ignore_ascii_case("content-length"))
                        .map(|(_, value)| {
                            value.trim().parse::<usize>().expect("valid content length")
                        })
                        .unwrap_or(0);
                    let total = header_end + 4 + body_len;
                    if request_bytes.len() >= total {
                        break total;
                    }
                }
            };
            let captured = String::from_utf8(request_bytes[..expected_len].to_vec())
                .expect("cleanup request is UTF-8");
            assert!(
                !captured
                    .lines()
                    .any(|line| line.to_ascii_lowercase().starts_with("authorization:")),
                "cleanup-only request must not contain an Authorization header"
            );
            let body = r#"{"challengeId":"challenge","purpose":"list"}"#;
            write!(
                stream,
                "HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{}",
                body.len(),
                body
            )
            .expect("write cleanup response");
            captured
        });

        let agent = ureq::AgentBuilder::new().redirects(0).build();
        let response = request(
            &agent,
            &format!("http://{address}"),
            "",
            "POST",
            "/org-purges/cleanup/list",
            Some(json!({ "challengeId": "challenge", "signature": "signature" })),
        )
        .expect("unauthenticated cleanup request succeeds");
        assert_eq!(response["purpose"], "list");
        let captured = server.join().expect("cleanup test server");
        assert!(captured.starts_with("POST /org-purges/cleanup/list HTTP/1.1"));
    }
}

#[cfg(test)]
mod removed_member_ciphertext_tests {
    use super::{connect, Incoming, MemoryKeyStore, B64};
    use base64::Engine as _;
    use serde_json::Value;
    use std::io::{BufRead, BufReader, Write};
    use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

    struct TestEngine {
        child: Child,
        stdin: Option<ChildStdin>,
        stdout: BufReader<ChildStdout>,
        base: String,
    }

    impl TestEngine {
        fn start() -> Self {
            let mut child = Command::new("node")
                .arg("tests/engine/start-engine.mjs")
                .current_dir(env!("CARGO_MANIFEST_DIR"))
                .stdin(Stdio::piped())
                .stdout(Stdio::piped())
                .stderr(Stdio::inherit())
                .spawn()
                .expect("start real Engine B test server");
            let stdin = child.stdin.take();
            let mut stdout = BufReader::new(child.stdout.take().expect("Engine B stdout"));
            let mut line = String::new();
            stdout.read_line(&mut line).expect("read Engine B URL");
            let base = line
                .trim()
                .strip_prefix("URL=")
                .expect("Engine B announces its URL")
                .to_string();
            Self {
                child,
                stdin,
                stdout,
                base,
            }
        }

        fn command(&mut self, command: &str) -> String {
            let stdin = self.stdin.as_mut().expect("Engine B stdin");
            writeln!(stdin, "{command}").expect("write Engine B test command");
            stdin.flush().expect("flush Engine B test command");
            let mut response = String::new();
            self.stdout
                .read_line(&mut response)
                .expect("read Engine B test response");
            response.trim().to_string()
        }
    }

    impl Drop for TestEngine {
        fn drop(&mut self) {
            drop(self.stdin.take());
            let _ = self.child.wait();
        }
    }

    fn test_database(name: &str) -> String {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        std::env::temp_dir()
            .join(format!("inone-removed-member-{nonce}-{name}.db"))
            .to_string_lossy()
            .into_owned()
    }

    #[test]
    fn removed_member_cannot_decrypt_out_of_band_post_removal_ciphertext() {
        let mut engine = TestEngine::start();
        let keys = MemoryKeyStore::default();
        let mut alice = connect(
            &engine.base,
            "@alice-crypto-remove:inone.test",
            "пароль-проверки-1",
            "A_CRYPTO_REMOVE",
            &test_database("alice"),
            &keys,
        )
        .expect("Alice logs in");
        let mut bob = connect(
            &engine.base,
            "@bob-crypto-remove:inone.test",
            "пароль-проверки-1",
            "B_CRYPTO_REMOVE",
            &test_database("bob"),
            &keys,
        )
        .expect("Bob logs in");
        let mut carol = connect(
            &engine.base,
            "@carol-crypto-remove:inone.test",
            "пароль-проверки-1",
            "C_CRYPTO_REMOVE",
            &test_database("carol"),
            &keys,
        )
        .expect("Carol logs in");

        bob.upload_key_packages(3)
            .expect("Bob uploads key packages");
        carol
            .upload_key_packages(3)
            .expect("Carol uploads key packages");
        let room = "!room-crypto-remove:inone.test";
        alice.create_room(room).expect("Alice creates MLS room");
        alice
            .invite(room, "@bob-crypto-remove:inone.test")
            .expect("Alice invites Bob");
        alice
            .invite(room, "@carol-crypto-remove:inone.test")
            .expect("Alice invites Carol");
        bob.sync().expect("Bob applies the real MLS Welcome");
        carol.sync().expect("Carol applies the real MLS Welcome");
        assert_eq!(bob.local_epoch(room), Some(2));
        assert_eq!(carol.local_epoch(room), Some(2));

        alice
            .remove_member(room, "@bob-crypto-remove:inone.test")
            .expect("Alice removes Bob through a real MLS Remove Commit");
        assert_eq!(alice.local_epoch(room), Some(3));
        assert_eq!(bob.local_epoch(room), Some(2));

        let plaintext = "only remaining MLS members may decrypt this";
        alice
            .send_text(room, plaintext)
            .expect("Alice sends epoch-3 message");
        let raw = engine.command(&format!("ROOM_EVENTS {room}"));
        let events: Value = serde_json::from_str(&raw).expect("read persisted ciphertext");
        let event = events
            .as_array()
            .and_then(|items| items.last())
            .expect("post-removal ciphertext exists");
        let event_id = event["event_id"]
            .as_str()
            .expect("ciphertext event has an ID");
        let ciphertext = B64
            .decode(event["ciphertext"].as_str().expect("ciphertext is base64"))
            .expect("decode persisted MLS ciphertext");

        // Deliberately bypass Engine B's membership filter and deliver the exact
        // persisted epoch-3 ciphertext to Bob. Only OpenMLS can now reject it.
        let mut bob_result = Vec::new();
        bob.process_event(room, event_id, &ciphertext, None, &mut bob_result)
            .expect("permanent MLS decryption rejection is quarantined");
        assert!(
            bob_result.iter().any(|item| matches!(
                item,
                Incoming::Unreadable { event_id: received_id, .. } if received_id == event_id
            )),
            "removed Bob must quarantine the out-of-band ciphertext as unreadable"
        );
        assert!(
            bob_result.iter().all(|item| !matches!(
                item,
                Incoming::Text { text, .. } if text == plaintext
            )),
            "removed Bob must never recover the post-removal plaintext"
        );
        assert_eq!(
            bob.local_epoch(room),
            Some(2),
            "out-of-band ciphertext must not advance the removed member's MLS epoch"
        );

        let carol_messages = carol
            .sync()
            .expect("remaining Carol applies the epoch-3 message");
        assert!(
            carol_messages.iter().any(|item| matches!(
                item,
                Incoming::Text { text, .. } if text == plaintext
            )),
            "remaining Carol must decrypt the same ciphertext successfully"
        );
        assert_eq!(carol.local_epoch(room), Some(3));
    }
}
