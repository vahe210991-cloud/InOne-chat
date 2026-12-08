mod common;

use mls_client::{Client, MemoryKeyStore};
use serde_json::Value;

use common::{db, login, start_engine};

const ROOM: &str = "!organization-purge:inone.test";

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
fn legacy_room_purge_fails_closed_when_global_key_package_ownership_is_ambiguous() {
    let engine = start_engine();
    let keys = MemoryKeyStore::default();
    let mut client = login(
        &engine,
        &keys,
        "@legacy-keys:inone.test",
        "LEGACY_KEYS_PHONE",
        &db("legacy-room-purge-global-keys"),
    );

    client.create_room(ROOM).unwrap();
    client.ensure_key_packages(1).unwrap();

    let error = client
        .purge_room_state(ROOM)
        .expect_err("unassigned OpenMLS key material must block room purge");
    assert!(error.contains("unassigned OpenMLS key material"));
    assert!(client.has_local_room_state(ROOM).unwrap());
    assert_eq!(client.local_room_ids(), vec![ROOM.to_string()]);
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
