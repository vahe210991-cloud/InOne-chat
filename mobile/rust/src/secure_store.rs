use sha2::{Digest, Sha256};
use std::sync::{Mutex, OnceLock};

use zeroize::Zeroize;

use keyring_core::{Entry, Error as KeyringError};
use mls_client::KeyStore;

/// Returns a stable, non-identifying key namespace for one
/// (account, device, organization) SQLCipher database.
pub fn organization_database_scope(
    user_id: &str,
    device_id: &str,
    org_id: &str,
) -> Result<String, String> {
    for (label, value) in [
        ("user", user_id),
        ("device", device_id),
        ("organization", org_id),
    ] {
        if value.is_empty() || value.len() > 255 || value.chars().any(char::is_control) {
            return Err(format!("invalid {label} storage scope component"));
        }
    }
    let mut digest = Sha256::new();
    digest.update(b"InOne.organization-sqlcipher-key.v1\0");
    for value in [user_id, device_id, org_id] {
        digest.update((value.len() as u64).to_be_bytes());
        digest.update(value.as_bytes());
    }
    let encoded = digest
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<Vec<_>>()
        .join("");
    Ok(format!("org-v1-{encoded}"))
}

/// Opaque key alias for a random organization storage ID from the encrypted control catalog.
/// Raw account, device and organization identifiers must never be used as key aliases.
pub fn organization_storage_key_scope(storage_id: &str) -> Result<String, String> {
    if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("invalid opaque organization storage ID".to_string());
    }
    Ok(format!("org-db-v1-{storage_id}"))
}

fn decode_control_storage_id(secret: &mut Vec<u8>) -> Result<String, String> {
    let decoded = std::str::from_utf8(secret).ok().map(str::to_string);
    secret.zeroize();
    let value = decoded.ok_or_else(|| "control storage identity is not valid UTF-8".to_string())?;
    if value.len() != 64 || !value.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err("control storage identity has an invalid format".to_string());
    }
    Ok(value)
}

/// Stable opaque Keychain/Keystore namespace for one account/device MLS signing identity.
fn device_signing_identity_scope(identity: &str) -> Result<String, String> {
    if identity.is_empty() || identity.len() > 512 || identity.chars().any(char::is_control) {
        return Err("invalid account/device identity scope".to_string());
    }
    let mut digest = Sha256::new();
    digest.update(b"InOne.mls-device-signing-identity.v1\0");
    digest.update((identity.len() as u64).to_be_bytes());
    digest.update(identity.as_bytes());
    let encoded = digest
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    Ok(format!("mls-device-identity-v1-{encoded}"))
}

/// Separate opaque namespace for the revoked-device cleanup signing identity.
#[rustfmt::skip]
fn cleanup_signing_identity_scope(identity: &str) -> Result<String, String> {
    if identity.is_empty() || identity.len() > 512 || identity.chars().any(char::is_control) {
        return Err("invalid account/device cleanup identity scope".to_string());
    }
    let mut digest = Sha256::new();
    digest.update(b"InOne.org-purge-cleanup-signing-identity.v1\\0");
    digest.update((identity.len() as u64).to_be_bytes());
    digest.update(identity.as_bytes());
    let encoded = digest.finalize().iter().map(|byte| format!("{byte:02x}")).collect::<String>();
    Ok(format!("org-purge-cleanup-identity-v1-{encoded}"))
}

/// Opaque, stable Keychain/Keystore namespace for account/device session tokens.
fn account_session_scope(identity: &str) -> Result<String, String> {
    if identity.is_empty() || identity.len() > 512 || identity.chars().any(char::is_control) {
        return Err("invalid account/device session scope".to_string());
    }
    let mut digest = Sha256::new();
    digest.update(b"InOne.account-device-session.v1\0");
    digest.update((identity.len() as u64).to_be_bytes());
    digest.update(identity.as_bytes());
    let encoded = digest
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    Ok(format!("mls-account-session-v1-{encoded}"))
}

/// Opaque, stable keyring account for the control-store mapping.
/// Raw account and device identifiers must never appear in platform key aliases.
fn control_storage_id_scope(identity: &str) -> String {
    let mut digest = Sha256::new();
    digest.update(b"InOne.control-storage-id-alias.v1\0");
    digest.update((identity.len() as u64).to_be_bytes());
    digest.update(identity.as_bytes());
    let encoded = digest
        .finalize()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    format!("control-v1-{encoded}")
}

/// Key creation is allowed only for a database that does not yet exist.
fn organization_key_creation_allowed(database_exists: bool) -> bool {
    !database_exists
}

/// A protected key may be deleted only after the database and SQLite sidecars
/// have all been physically removed.
fn organization_database_artifacts_exist(path: &std::path::Path) -> bool {
    let base = path.to_string_lossy();
    [
        base.to_string(),
        format!("{base}-wal"),
        format!("{base}-shm"),
        format!("{base}-journal"),
    ]
    .iter()
    .any(|candidate| std::path::Path::new(candidate).exists())
}

/// Serialize reads, creation and deletion so a concurrent logout cannot race
/// a session open and replace the SQLCipher key underneath an existing DB.
static KEY_STORE_LOCK: Mutex<()> = Mutex::new(());

pub struct PlatformKeyStore {
    _private: (),
}

impl PlatformKeyStore {
    pub fn new() -> Result<Self, String> {
        crate::ensure_android_context_initialized()?;
        initialize_native_store()?;
        Ok(Self { _private: () })
    }

    fn entry(scope: &str) -> Result<Entry, String> {
        Entry::new("com.inone.mls.sqlcipher-key", scope)
            .map_err(|error| format!("создание записи защищённого хранилища: {error}"))
    }

    fn has_database_key_unlocked(&self, scope: &str) -> Result<bool, String> {
        let entry = Self::entry(scope)?;
        match entry.get_secret() {
            Ok(mut secret) => {
                secret.zeroize();
                Ok(true)
            }
            Err(KeyringError::NoEntry) => Ok(false),
            Err(error) => Err(format!("чтение ключа SQLCipher: {error}")),
        }
    }

    fn existing_database_key_unlocked(&self, scope: &str) -> Result<Option<[u8; 32]>, String> {
        let entry = Self::entry(scope)?;
        match entry.get_secret() {
            Ok(mut secret) => {
                let key = secret.as_slice().try_into().map(Some).map_err(|_| {
                    "ключ SQLCipher в системном хранилище имеет неверную длину".to_string()
                });
                secret.zeroize();
                key
            }
            Err(KeyringError::NoEntry) => Ok(None),
            Err(error) => Err(format!("чтение ключа SQLCipher: {error}")),
        }
    }

    fn control_storage_id_entry(identity: &str) -> Result<Entry, String> {
        let scope = control_storage_id_scope(identity);
        Entry::new("com.inone.control.storage-id.v1", &scope)
            .map_err(|error| format!("create control storage identity entry: {error}"))
    }

    /// Legacy v1 entries used the raw account/device identity as the Keychain
    /// account. Read them only for one-time migration to the opaque alias.
    fn legacy_control_storage_id_entry(identity: &str) -> Result<Entry, String> {
        Entry::new("com.inone.control.storage-id.v1", identity)
            .map_err(|error| format!("create legacy control storage identity entry: {error}"))
    }

    fn control_database_key_entry(storage_id: &str) -> Result<Entry, String> {
        Entry::new("com.inone.control.sqlcipher-key.v1", storage_id)
            .map_err(|error| format!("create control database key entry: {error}"))
    }

    #[rustfmt::skip]
    fn cleanup_signing_identity_entry(identity: &str) -> Result<Entry, String> {
        let scope = cleanup_signing_identity_scope(identity)?;
        Entry::new("com.inone.org-purge.cleanup-signing-identity.v1", &scope)
            .map_err(|error| format!("create protected cleanup signing identity entry: {error}"))
    }

    fn device_signing_identity_entry(identity: &str) -> Result<Entry, String> {
        let scope = device_signing_identity_scope(identity)?;
        Entry::new("com.inone.mls.device-signing-identity.v1", &scope)
            .map_err(|error| format!("create protected MLS device identity entry: {error}"))
    }

    /// Loads the serialized OpenMLS SignatureKeyPair from protected platform storage.
    /// The caller must deserialize it and verify both public key and signature scheme.
    pub fn load_device_signing_identity(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("device identity key store lock: {error}"))?;
        let entry = Self::device_signing_identity_entry(identity)?;
        match entry.get_secret() {
            Ok(mut secret) => {
                if secret.is_empty() || secret.len() > 4096 {
                    secret.zeroize();
                    return Err("protected MLS device identity has an invalid size".to_string());
                }
                Ok(Some(std::mem::take(&mut secret)))
            }
            Err(KeyringError::NoEntry) => Ok(None),
            Err(error) => Err(format!("read protected MLS device identity: {error}")),
        }
    }

    /// Persists an adopted or newly provisioned serialized key pair exactly once.
    /// A different existing value is a hard conflict; identity material is never overwritten.
    pub fn save_device_signing_identity(
        &self,
        identity: &str,
        serialized_key_pair: &[u8],
    ) -> Result<(), String> {
        if serialized_key_pair.is_empty() || serialized_key_pair.len() > 4096 {
            return Err("serialized MLS device identity has an invalid size".to_string());
        }
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("device identity key store lock: {error}"))?;
        let entry = Self::device_signing_identity_entry(identity)?;
        match entry.get_secret() {
            Ok(mut existing) => {
                let matches = existing.as_slice() == serialized_key_pair;
                existing.zeroize();
                if matches {
                    Ok(())
                } else {
                    Err(
                        "protected MLS device identity already exists with different key material"
                            .to_string(),
                    )
                }
            }
            Err(KeyringError::NoEntry) => entry
                .set_secret(serialized_key_pair)
                .map_err(|error| format!("persist protected MLS device identity: {error}")),
            Err(error) => Err(format!(
                "read protected MLS device identity before save: {error}"
            )),
        }
    }

    /// Loads the dedicated P-256 private scalar from protected platform storage.
    #[rustfmt::skip]
    fn load_cleanup_signing_identity(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("cleanup identity key store lock: {error}"))?;
        let entry = Self::cleanup_signing_identity_entry(identity)?;
        match entry.get_secret() {
            Ok(mut secret) => {
                if secret.len() != 32 {
                    secret.zeroize();
                    return Err("protected cleanup signing identity has an invalid size".to_string());
                }
                Ok(Some(std::mem::take(&mut secret)))
            }
            Err(KeyringError::NoEntry) => Ok(None),
            Err(error) => Err(format!("read protected cleanup signing identity: {error}")),
        }
    }

    /// Stores a cleanup private scalar once. Existing identity material is immutable.
    #[rustfmt::skip]
    fn save_cleanup_signing_identity(&self, identity: &str, private_key: &[u8]) -> Result<(), String> {
        if private_key.len() != 32 {
            return Err("cleanup signing private key must be exactly 32 bytes".to_string());
        }
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("cleanup identity key store lock: {error}"))?;
        let entry = Self::cleanup_signing_identity_entry(identity)?;
        match entry.get_secret() {
            Ok(mut existing) => {
                let matches = existing.as_slice() == private_key;
                existing.zeroize();
                if matches {
                    Ok(())
                } else {
                    Err("protected cleanup signing identity already exists with different key material".to_string())
                }
            }
            Err(KeyringError::NoEntry) => entry
                .set_secret(private_key)
                .map_err(|error| format!("persist protected cleanup signing identity: {error}")),
            Err(error) => Err(format!("read protected cleanup signing identity before save: {error}")),
        }
    }

    /// Deletes only the dedicated cleanup signing identity for this account/device.
    #[rustfmt::skip]
    fn delete_cleanup_signing_identity(&self, identity: &str) -> Result<(), String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("cleanup identity key store lock: {error}"))?;
        let entry = Self::cleanup_signing_identity_entry(identity)?;
        match entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
            Err(error) => Err(format!("delete protected cleanup signing identity: {error}")),
        }
    }

    /// Loads the opaque account/device token pair from Keychain/Keystore.
    pub fn load_account_session_tokens(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        let scope = account_session_scope(identity)?;
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("account session key store lock: {error}"))?;
        let entry = Entry::new("com.inone.mls.account-session.v1", &scope)
            .map_err(|error| format!("create account session entry: {error}"))?;
        match entry.get_secret() {
            Ok(mut secret) => {
                if secret.is_empty() || secret.len() > 16 * 1024 {
                    secret.zeroize();
                    return Err("protected account session has an invalid size".to_string());
                }
                Ok(Some(std::mem::take(&mut secret)))
            }
            Err(KeyringError::NoEntry) => Ok(None),
            Err(error) => Err(format!("read protected account session: {error}")),
        }
    }

    /// Replaces the token pair atomically in protected platform storage.
    pub fn save_account_session_tokens(
        &self,
        identity: &str,
        serialized_tokens: &[u8],
    ) -> Result<(), String> {
        if serialized_tokens.is_empty() || serialized_tokens.len() > 16 * 1024 {
            return Err("serialized account session has an invalid size".to_string());
        }
        let scope = account_session_scope(identity)?;
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("account session key store lock: {error}"))?;
        let entry = Entry::new("com.inone.mls.account-session.v1", &scope)
            .map_err(|error| format!("create account session entry: {error}"))?;
        entry
            .set_secret(serialized_tokens)
            .map_err(|error| format!("persist protected account session: {error}"))
    }

    /// Removes only the account/device token pair, never the shared MLS signing identity.
    pub fn delete_account_session_tokens(&self, identity: &str) -> Result<(), String> {
        let scope = account_session_scope(identity)?;
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("account session key store lock: {error}"))?;
        let entry = Entry::new("com.inone.mls.account-session.v1", &scope)
            .map_err(|error| format!("create account session entry: {error}"))?;
        match entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
            Err(error) => Err(format!("delete protected account session: {error}")),
        }
    }

    pub fn load_control_storage_id(&self, identity: &str) -> Result<Option<String>, String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("control key store lock: {error}"))?;
        let entry = Self::control_storage_id_entry(identity)?;
        let legacy = Self::legacy_control_storage_id_entry(identity)?;

        let mut secret = match entry.get_secret() {
            Ok(secret) => secret,
            Err(KeyringError::NoEntry) => match legacy.get_secret() {
                Ok(mut legacy_secret) => {
                    let value = decode_control_storage_id(&mut legacy_secret)?;
                    entry.set_secret(value.as_bytes()).map_err(|error| {
                        format!("migrate opaque control storage identity: {error}")
                    })?;
                    legacy
                        .delete_credential()
                        .map_err(|error| format!("remove legacy raw control key alias: {error}"))?;
                    return Ok(Some(value));
                }
                Err(KeyringError::NoEntry) => return Ok(None),
                Err(error) => return Err(format!("read legacy control storage identity: {error}")),
            },
            Err(error) => return Err(format!("read control storage identity: {error}")),
        };

        let value = decode_control_storage_id(&mut secret)?;
        match legacy.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => {}
            Err(error) => return Err(format!("remove legacy raw control key alias: {error}")),
        }
        Ok(Some(value))
    }

    /// The mapping is persisted only after the encrypted database schema exists.
    /// Existing mappings are immutable and cannot be silently replaced.
    pub fn save_control_storage_id(&self, identity: &str, storage_id: &str) -> Result<(), String> {
        if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("invalid opaque control storage identity".to_string());
        }
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("control key store lock: {error}"))?;
        let entry = Self::control_storage_id_entry(identity)?;
        match entry.get_secret() {
            Ok(mut existing) => {
                let matches = existing.as_slice() == storage_id.as_bytes();
                existing.zeroize();
                if matches {
                    Ok(())
                } else {
                    Err(
                        "control storage identity is already bound and cannot be replaced"
                            .to_string(),
                    )
                }
            }
            Err(KeyringError::NoEntry) => entry
                .set_secret(storage_id.as_bytes())
                .map_err(|error| format!("persist control storage identity: {error}")),
            Err(error) => Err(format!(
                "read control storage identity before binding: {error}"
            )),
        }
    }

    pub fn control_database_key(&self, storage_id: &str, create: bool) -> Result<[u8; 32], String> {
        if storage_id.len() != 64 || !storage_id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err("invalid opaque control storage identity".to_string());
        }
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("control key store lock: {error}"))?;
        let entry = Self::control_database_key_entry(storage_id)?;
        match entry.get_secret() {
            Ok(mut secret) => {
                let key = secret
                    .as_slice()
                    .try_into()
                    .map_err(|_| "control SQLCipher key has an invalid length".to_string());
                secret.zeroize();
                key
            }
            Err(KeyringError::NoEntry) if create => {
                let mut key = [0u8; 32];
                if let Err(error) = getrandom::fill(&mut key) {
                    key.zeroize();
                    return Err(format!("generate control SQLCipher key: {error}"));
                }
                if let Err(error) = entry.set_secret(&key) {
                    key.zeroize();
                    return Err(format!("persist control SQLCipher key: {error}"));
                }
                Ok(key)
            }
            Err(KeyringError::NoEntry) => {
                Err("control SQLCipher key is missing; refusing to replace it".to_string())
            }
            Err(error) => Err(format!("read control SQLCipher key: {error}")),
        }
    }

    /// Creates or loads an independent SQLCipher key for one opaque organization
    /// storage ID. The alias is never derived from account, device or org IDs.
    pub fn organization_database_key(
        &self,
        storage_id: &str,
        database_exists: bool,
    ) -> Result<[u8; 32], String> {
        let alias = organization_storage_key_scope(storage_id)?;
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("organization key store lock: {error}"))?;
        if let Some(key) = self.existing_database_key_unlocked(&alias)? {
            return Ok(key);
        }
        if !organization_key_creation_allowed(database_exists) {
            return Err(
                "organization SQLCipher database exists but its protected key is missing; refusing to regenerate it"
                    .to_string(),
            );
        }
        let entry = Self::entry(&alias)?;
        let mut key = [0u8; 32];
        if let Err(error) = getrandom::fill(&mut key) {
            key.zeroize();
            return Err(format!("generate organization SQLCipher key: {error}"));
        }
        if let Err(error) = entry.set_secret(&key) {
            key.zeroize();
            return Err(format!("persist organization SQLCipher key: {error}"));
        }
        Ok(key)
    }

    /// Deletes only the key bound to the supplied opaque organization storage ID.
    /// The database and every SQLite sidecar must already be absent.
    pub fn delete_organization_database_key(
        &self,
        storage_id: &str,
        database_path: &str,
    ) -> Result<(), String> {
        let path = std::path::Path::new(database_path);
        if organization_database_artifacts_exist(path) {
            return Err(
                "organization SQLCipher database or sidecars still exist; refusing to delete its protected key"
                    .to_string(),
            );
        }
        let alias = organization_storage_key_scope(storage_id)?;
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("organization key store lock: {error}"))?;
        let entry = Self::entry(&alias)?;
        match entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
            Err(error) => Err(format!("delete organization SQLCipher key: {error}")),
        }
    }
}

impl KeyStore for PlatformKeyStore {
    fn has_database_key(&self, scope: &str) -> Result<bool, String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("блокировка ключа SQLCipher: {error}"))?;
        self.has_database_key_unlocked(scope)
    }

    fn existing_database_key(&self, scope: &str) -> Result<Option<[u8; 32]>, String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("блокировка ключа SQLCipher: {error}"))?;
        self.existing_database_key_unlocked(scope)
    }

    fn database_key(&self, scope: &str) -> Result<[u8; 32], String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("блокировка ключа SQLCipher: {error}"))?;
        if let Some(key) = self.existing_database_key_unlocked(scope)? {
            return Ok(key);
        }

        let entry = Self::entry(scope)?;
        let mut key = [0u8; 32];
        if let Err(error) = getrandom::fill(&mut key) {
            key.zeroize();
            return Err(format!("генерация ключа SQLCipher: {error}"));
        }
        if let Err(error) = entry.set_secret(&key) {
            key.zeroize();
            return Err(format!("сохранение ключа SQLCipher: {error}"));
        }
        Ok(key)
    }

    fn delete_database_key(&self, scope: &str) -> Result<(), String> {
        let _guard = KEY_STORE_LOCK
            .lock()
            .map_err(|error| format!("блокировка ключа SQLCipher: {error}"))?;
        let entry = Self::entry(scope)?;
        match entry.delete_credential() {
            Ok(()) | Err(KeyringError::NoEntry) => Ok(()),
            Err(error) => Err(format!(
                "удаление ключа SQLCipher из системного хранилища: {error}"
            )),
        }
    }

    fn organization_database_key(
        &self,
        storage_id: &str,
        database_exists: bool,
    ) -> Result<[u8; 32], String> {
        PlatformKeyStore::organization_database_key(self, storage_id, database_exists)
    }

    fn delete_organization_database_key(
        &self,
        storage_id: &str,
        database_path: &str,
    ) -> Result<(), String> {
        PlatformKeyStore::delete_organization_database_key(self, storage_id, database_path)
    }

    fn load_device_signing_identity(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        PlatformKeyStore::load_device_signing_identity(self, identity)
    }

    fn save_device_signing_identity(
        &self,
        identity: &str,
        serialized: &[u8],
    ) -> Result<(), String> {
        PlatformKeyStore::save_device_signing_identity(self, identity, serialized)
    }

    fn load_account_session_tokens(&self, identity: &str) -> Result<Option<Vec<u8>>, String> {
        PlatformKeyStore::load_account_session_tokens(self, identity)
    }

    fn save_account_session_tokens(&self, identity: &str, serialized: &[u8]) -> Result<(), String> {
        PlatformKeyStore::save_account_session_tokens(self, identity, serialized)
    }

    fn delete_account_session_tokens(&self, identity: &str) -> Result<(), String> {
        PlatformKeyStore::delete_account_session_tokens(self, identity)
    }
}

fn initialize_native_store() -> Result<(), String> {
    // Do not cache initialization errors: a transient platform-store failure
    // must not permanently poison every later MLS open/resume attempt.
    static INITIALIZED: OnceLock<Mutex<bool>> = OnceLock::new();
    let initialized = INITIALIZED
        .get_or_init(|| Mutex::new(false))
        .lock()
        .map_err(|error| format!("блокировка инициализации защищённого хранилища: {error}"))?;
    if *initialized {
        return Ok(());
    }

    #[cfg(target_os = "android")]
    {
        let store = android_native_keyring_store::by_store::Store::new()
            .map_err(|error| format!("Android Keystore недоступен: {error}"))?;
        keyring_core::set_default_store(store);
    }

    #[cfg(target_os = "ios")]
    {
        let store = apple_native_keyring_store::protected::Store::new()
            .map_err(|error| format!("iOS Keychain недоступен: {error}"))?;
        keyring_core::set_default_store(store);
    }

    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let mut initialized = initialized;
        *initialized = true;
        Ok(())
    }

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        drop(initialized);
        Err("защищённое хранилище MLS доступно только на Android и iOS".to_string())
    }
}

#[cfg(test)]
mod organization_scope_tests {
    use super::organization_database_scope;

    #[test]
    fn organization_key_alias_requires_random_opaque_storage_id() {
        assert_eq!(
            super::organization_storage_key_scope(&"a".repeat(64)).unwrap(),
            format!("org-db-v1-{}", "a".repeat(64))
        );
        assert!(super::organization_storage_key_scope("@alice:inone.test").is_err());
        assert!(super::organization_storage_key_scope(&"g".repeat(64)).is_err());
    }

    #[test]
    fn device_signing_identity_alias_is_opaque_and_account_device_scoped() {
        let identity = "@alice:inone.test/device-secret-123";
        let alias = super::device_signing_identity_scope(identity).unwrap();
        assert!(alias.starts_with("mls-device-identity-v1-"));
        assert!(!alias.contains("alice"));
        assert!(!alias.contains("device-secret-123"));
        assert_eq!(
            alias,
            super::device_signing_identity_scope(identity).unwrap()
        );
        assert_ne!(
            alias,
            super::device_signing_identity_scope("@alice:inone.test/device-secret-124").unwrap()
        );
        assert!(super::device_signing_identity_scope("").is_err());
        assert!(super::device_signing_identity_scope("bad\nidentity").is_err());
    }

    #[test]
    #[rustfmt::skip]
    fn cleanup_signing_identity_uses_a_distinct_opaque_account_device_alias() {
        let identity = "@alice:inone.test/device-secret-123";
        let alias = super::cleanup_signing_identity_scope(identity).unwrap();
        assert!(alias.starts_with("org-purge-cleanup-identity-v1-"));
        assert!(!alias.contains("alice"));
        assert!(!alias.contains("device-secret-123"));
        assert_eq!(alias, super::cleanup_signing_identity_scope(identity).unwrap());
        assert_ne!(alias, super::device_signing_identity_scope(identity).unwrap());
        assert_ne!(
            alias,
            super::cleanup_signing_identity_scope("@alice:inone.test/device-secret-124").unwrap()
        );
        assert!(super::cleanup_signing_identity_scope("").is_err());
        assert!(super::cleanup_signing_identity_scope("bad\nidentity").is_err());
    }

    #[test]
    fn control_storage_keyring_alias_does_not_expose_account_or_device_ids() {
        let identity = "@alice:inone.test/device-secret-123";
        let alias = super::control_storage_id_scope(identity);
        assert!(alias.starts_with("control-v1-"));
        assert!(!alias.contains("alice"));
        assert!(!alias.contains("device-secret-123"));
        assert_eq!(alias, super::control_storage_id_scope(identity));
        assert_ne!(
            alias,
            super::control_storage_id_scope("@alice:inone.test/device-secret-124")
        );
    }

    #[test]
    fn missing_organization_key_is_never_regenerated_for_an_existing_database() {
        assert!(super::organization_key_creation_allowed(false));
        assert!(!super::organization_key_creation_allowed(true));
    }

    #[test]
    fn organization_key_deletion_requires_all_database_artifacts_to_be_absent() {
        let root = std::env::temp_dir().join(format!(
            "inone-org-key-delete-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        ));
        std::fs::create_dir_all(&root).unwrap();
        let database = root.join("opaque.sqlcipher");
        assert!(!super::organization_database_artifacts_exist(&database));
        for suffix in ["", "-wal", "-shm", "-journal"] {
            let path = format!("{}{suffix}", database.display());
            std::fs::write(&path, b"artifact").unwrap();
            assert!(super::organization_database_artifacts_exist(&database));
            std::fs::remove_file(path).unwrap();
        }
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn organization_scope_is_stable_private_and_separates_tuple_components() {
        let base = organization_database_scope("@alice:inone.test", "device-1", "org-a").unwrap();
        assert_eq!(
            base,
            organization_database_scope("@alice:inone.test", "device-1", "org-a").unwrap()
        );
        assert_ne!(
            base,
            organization_database_scope("@alice:inone.test", "device-1", "org-b").unwrap()
        );
        assert_ne!(
            base,
            organization_database_scope("@alice:inone.test", "device-2", "org-a").unwrap()
        );
        assert_ne!(
            base,
            organization_database_scope("@bob:inone.test", "device-1", "org-a").unwrap()
        );
        assert!(!base.contains("alice"));
        assert!(!base.contains("device-1"));
        assert!(!base.contains("org-a"));
    }
}
