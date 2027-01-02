
#[cfg(test)]
mod migration_disk_full_tests {
    use super::{
        connect_with_session_coordinated, open_organization_client, KeyStore, MemoryKeyStore,
        OrganizationStorageGrant,
    };
    use openmls::prelude::GroupId;
    use std::sync::Arc;

    fn remove_artifacts(path: &str) {
        for suffix in ["", "-wal", "-shm", "-journal"] {
            let _ = std::fs::remove_file(format!("{path}{suffix}"));
        }