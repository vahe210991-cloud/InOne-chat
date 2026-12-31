mod common;

use mls_client::{Client, KeyStore, MemoryKeyStore};
use serde_json::Value;

use common::{db, login, start_engine};

const ROOM: &str = "!organization-purge:inone.test";

fn open_encrypted_db(path: &str, key: &[u8; 32]) -> rusqlite::Connection {
    let connection = rusqlite::Connection::open(path).expect("open SQLCipher database");
    let key_hex = key
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect::<String>();
    connection
        .pragma_update(None, "key", format!("x'{key_hex}'"))
        .expect("unlock SQLCipher database");
    connection
        .query_row("SELECT count(*) FROM sqlite_master", [], |row| {
            row.get::<_, i64>(0)
        })
        .expect("verify SQLCipher key");
    connection
}

fn pending_outbox_len(client: &Client, room_id: &str) -> usize {
    let pending: Value =
        serde_json::from_str(&client.pending_outbox_for_room_json(room_id).unwrap()).unwrap();
    pending
        .as_array()
        .expect("pending outbox response is an array")
        .len()
}

#[test]
fn purge_room_removes_openmls_group_and_room_scoped_content_across_restart() {
    let engine = start_engine();
    let keys = MemoryKeyStore::default();
    let db_path = db("organization-purge");
    let mut alice = login(
        &engine,
        &keys,
        "@alice:inone.test",
        "A_PHONE",
        &db("purge-alice"),
    );
    let mut bob: Client = login(&engine, &keys, "@bob:inone.test", "B_PHONE", &db_path);
    // Invitations consume a recipient KeyPackage. Publish one before Alice invites Bob.
    bob.ensure_key_packages(1).unwrap();

    alice.create_room(ROOM).unwrap();
    alice.invite(ROOM, "@bob:inone.test").unwrap();
    assert!(bob.sync().unwrap().is_empty());
    assert!(alice.sync().unwrap().is_empty());

    alice.send_text(ROOM, "organization-only secret").unwrap();
    let received = bob.sync().unwrap();
    assert!(received.iter().any(|item| matches!(
        item,
        mls_client::Incoming::Text { text, .. } if text == "organization-only secret"
    )));
    assert_eq!(bob.local_room_ids(), vec![ROOM.to_string()]);

    bob.enqueue_text(ROOM, "pending organization-only secret")
        .unwrap();
    assert_eq!(pending_outbox_len(&bob, ROOM), 1);

    let removed_files = bob.purge_room(ROOM).unwrap();
    assert!(removed_files.is_empty());
    assert!(bob.local_room_ids().is_empty());
    assert!(bob.pending_incoming().unwrap().is_empty());
    assert_eq!(pending_outbox_len(&bob, ROOM), 0);
    assert!(bob.messages_for_room(ROOM).unwrap().is_empty());
    assert!(bob.members_of(ROOM).is_err());

    drop(bob);
    let reopened = login(&engine, &keys, "@bob:inone.test", "B_PHONE", &db_path);
    assert!(
        reopened.local_room_ids().is_empty(),
        "a purged room must not be reloaded from the SQLCipher database after restart"
    );
    assert!(reopened.pending_incoming().unwrap().is_empty());
    assert_eq!(pending_outbox_len(&reopened, ROOM), 0);
}

#[test]
fn legacy_room_purge_removes_only_room_owned_rows_and_survives_restart() {
    let engine = start_engine();
    let keys = MemoryKeyStore::default();
    let db_path = db("legacy-room-purge");
    let mut client = login(
        &engine,
        &keys,
        "@legacy:inone.test",
        "LEGACY_PHONE",
        &db_path,
    );

    client.create_room(ROOM).unwrap();
    client
        .enqueue_text(ROOM, "legacy organization outbox secret")
        .unwrap();
    assert!(client.has_local_room_state(ROOM).unwrap());

    let deleted_rows = client.purge_room_state(ROOM).unwrap();

    assert!(deleted_rows > 0);
    assert!(!client.has_local_room_state(ROOM).unwrap());
    assert!(client.local_room_ids().is_empty());
    assert!(client.messages_for_room(ROOM).unwrap().is_empty());
    assert_eq!(pending_outbox_len(&client, ROOM), 0);

    drop(client);
    let reopened = login(
        &engine,
        &keys,
        "@legacy:inone.test",
        "LEGACY_PHONE",
        &db_path,
    );
    assert!(reopened.local_room_ids().is_empty());
    assert!(!reopened.has_local_room_state(ROOM).unwrap());
}

#[test]
fn legacy_room_purge_preserves_device_global_key_packages() {
    let engine = start_engine();
    let keys = MemoryKeyStore::default();
    let database = db("legacy-room-purge-global-keys");
    let user = "@legacy-keys:inone.test";
    let device = "LEGACY_KEYS_PHONE";
    let mut client = login(&engine, &keys, user, device, &database);

    client.create_room(ROOM).unwrap();
    client.ensure_key_packages(1).unwrap();

    let deleted_rows = client
        .purge_room_state(ROOM)
        .expect("room purge preserves device-global KeyPackage inventory");
    assert!(deleted_rows > 0);
    assert!(!client.has_local_room_state(ROOM).unwrap());
    assert!(client.local_room_ids().is_empty());

    drop(client);
    let database_key = keys
        .existing_database_key(&format!("{user}/{device}"))
        .unwrap()
        .expect("device SQLCipher key");
    let connection = open_encrypted_db(&database, &database_key);
    let key_package_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM openmls_key_packages", [], |row| {
            row.get(0)
        })
        .expect("read retained device-global KeyPackage inventory");
    assert!(
        key_package_count > 0,
        "room purge must not delete unused device-global KeyPackageBundles"
    );

    let reopened = login(&engine, &keys, user, device, &database);
    assert!(reopened.local_room_ids().is_empty());
}

#[test]
fn purging_one_legacy_room_preserves_another_room_across_restart() {
    const ROOM_A: &str = "!organization-purge-a:inone.test";
    const ROOM_B: &str = "!organization-purge-b:inone.test";
    let engine = start_engine();
    let keys = MemoryKeyStore::default();
    let database = db("legacy-room-purge-isolation");
    let mut client = login(
        &engine,
        &keys,
        "@purge-isolation:inone.test",
        "PURGE_ISOLATION_PHONE",
        &database,
    );

    client.create_room(ROOM_A).unwrap();
    client.create_room(ROOM_B).unwrap();
    client
        .enqueue_text(ROOM_A, "room A must be erased")
        .unwrap();
    client.enqueue_text(ROOM_B, "room B must survive").unwrap();
    assert!(client.has_local_room_state(ROOM_A).unwrap());
    assert!(client.has_local_room_state(ROOM_B).unwrap());
    assert_eq!(pending_outbox_len(&client, ROOM_A), 1);
    assert_eq!(pending_outbox_len(&client, ROOM_B), 1);

    let deleted_rows = client.purge_room_state(ROOM_A).unwrap();

    assert!(deleted_rows > 0);
    assert!(!client.has_local_room_state(ROOM_A).unwrap());
    assert!(client.has_local_room_state(ROOM_B).unwrap());
    assert_eq!(pending_outbox_len(&client, ROOM_A), 0);
    assert_eq!(pending_outbox_len(&client, ROOM_B), 1);
    assert_eq!(
        client.local_room_ids(),
        vec![ROOM_B.to_string()],
        "purging A must not remove B from the same encrypted database"
    );

    drop(client);
    let reopened = login(
        &engine,
        &keys,
        "@purge-isolation:inone.test",
        "PURGE_ISOLATION_PHONE",
        &database,
    );
    assert!(!reopened.has_local_room_state(ROOM_A).unwrap());
    assert!(reopened.has_local_room_state(ROOM_B).unwrap());
    assert_eq!(pending_outbox_len(&reopened, ROOM_B), 1);
    assert_eq!(reopened.local_room_ids(), vec![ROOM_B.to_string()]);
}

#[test]
fn room_purge_removes_attachment_manifests_and_pending_ciphertext_but_preserves_other_room() {
    const USER: &str = "@attachment-purge:inone.test";
    const DEVICE: &str = "ATTACHMENT_PURGE_PHONE";
    const ROOM_A: &str = "!attachment-purge-a:inone.test";
    const ROOM_B: &str = "!attachment-purge-b:inone.test";

    let engine = start_engine();
    let keys = MemoryKeyStore::default();
    let database = db("room-attachment-purge");
    let mut client = login(&engine, &keys, USER, DEVICE, &database);
    client.create_room(ROOM_A).unwrap();
    client.create_room(ROOM_B).unwrap();

    let database_key = keys
        .existing_database_key(&format!("{USER}/{DEVICE}"))
        .unwrap()
        .expect("device SQLCipher key");
    let connection = open_encrypted_db(&database, &database_key);

    // The same file ID can be represented by the durable manifest and the
    // retry outbox. A separate not-yet-uploaded row models interrupted staging.
    connection
        .execute(
            "INSERT INTO client_attachments
             (file_id, room_id, event_id, manifest, direction, client_message_id, created_at)
             VALUES (?1, ?2, ?3, ?4, 'incoming', NULL, 1)",
            rusqlite::params!["file-shared-a", ROOM_A, "event-a", vec![1u8, 2, 3, 4]],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO client_attachment_outbox
             (client_message_id, room_id, file_id, manifest, ciphertext_sha256,
              ciphertext_size, ciphertext, created_at, uploaded, mls_message, mls_epoch)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, 1, NULL, NULL)",
            rusqlite::params![
                "pending-upload-a",
                ROOM_A,
                "file-shared-a",
                vec![5u8, 6, 7],
                "a".repeat(64),
                3i64,
                vec![8u8, 9, 10]
            ],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO client_attachment_outbox
             (client_message_id, room_id, file_id, manifest, ciphertext_sha256,
              ciphertext_size, ciphertext, created_at, uploaded, mls_message, mls_epoch)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 2, 0, NULL, NULL)",
            rusqlite::params![
                "interrupted-write-a",
                ROOM_A,
                "file-interrupted-a",
                vec![11u8, 12],
                "b".repeat(64),
                2i64,
                vec![13u8, 14]
            ],
        )
        .unwrap();
    connection
        .execute(
            "INSERT INTO client_attachments
             (file_id, room_id, event_id, manifest, direction, client_message_id, created_at)
             VALUES (?1, ?2, ?3, ?4, 'incoming', NULL, 3)",
            rusqlite::params!["file-room-b", ROOM_B, "event-b", vec![21u8, 22, 23]],
        )
        .unwrap();
    drop(connection);

    client.purge_room_state(ROOM_A).unwrap();
    assert!(!client.has_local_room_state(ROOM_A).unwrap());
    assert!(client.has_local_room_state(ROOM_B).unwrap());

    drop(client);
    let reopened = login(&engine, &keys, USER, DEVICE, &database);
    assert!(!reopened.has_local_room_state(ROOM_A).unwrap());
    assert!(reopened.has_local_room_state(ROOM_B).unwrap());

    let verification = open_encrypted_db(&database, &database_key);
    let target_manifests: i64 = verification
        .query_row(
            "SELECT COUNT(*) FROM client_attachments WHERE room_id = ?1",
            [ROOM_A],
            |row| row.get(0),
        )
        .unwrap();
    let target_outbox: i64 = verification
        .query_row(
            "SELECT COUNT(*) FROM client_attachment_outbox WHERE room_id = ?1",
            [ROOM_A],
            |row| row.get(0),
        )
        .unwrap();
    let unrelated_manifests: i64 = verification
        .query_row(
            "SELECT COUNT(*) FROM client_attachments WHERE room_id = ?1",
            [ROOM_B],
            |row| row.get(0),
        )
        .unwrap();
    assert_eq!(
        target_manifests, 0,
        "target attachment manifests must be erased"
    );
    assert_eq!(
        target_outbox, 0,
        "target encrypted retry/staging bytes must be erased"
    );
    assert_eq!(
        unrelated_manifests, 1,
        "unrelated room attachment must survive"
    );
}
