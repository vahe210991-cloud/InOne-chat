mod common;
use common::{db, login, start_engine, texts};
use mls_client::MemoryKeyStore;

#[test]
fn account_removal_emits_real_mls_remove_commit_and_filters_removed_member_events() {
    let mut engine = start_engine();
    let keys = MemoryKeyStore::default();
    let (alice_db, bob_db, carol_db) = (
        db("alice-remove-member"),
        db("bob-remove-member"),
        db("carol-remove-member"),
    );
    let mut alice = login(
        &engine,
        &keys,
        "@alice-remove:inone.test",
        "A_REMOVE",
        &alice_db,
    );
    let mut bob = login(
        &engine,
        &keys,
        "@bob-remove:inone.test",
        "B_REMOVE",
        &bob_db,
    );
    let mut carol = login(
        &engine,
        &keys,
        "@carol-remove:inone.test",
        "C_REMOVE",
        &carol_db,
    );
    bob.upload_key_packages(3).unwrap();
    carol.upload_key_packages(3).unwrap();

    let room = "!room-remove-member:inone.test";
    alice.create_room(room).unwrap();
    alice.invite(room, "@bob-remove:inone.test").unwrap();
    alice.invite(room, "@carol-remove:inone.test").unwrap();
    assert!(bob.sync().unwrap().is_empty());
    assert!(carol.sync().unwrap().is_empty());
    assert_eq!(alice.local_epoch(room), Some(2));
    assert_eq!(bob.local_epoch(room), Some(2));
    assert_eq!(carol.local_epoch(room), Some(2));

    alice
        .remove_member(room, "@bob-remove:inone.test")
        .expect("durable MLS account removal succeeds");
    assert_eq!(alice.local_epoch(room), Some(3));
    assert_eq!(engine.command(&format!("COMMIT_COUNT {room}")), "3");

    alice.send_text(room, "new-epoch-after-removal").unwrap();
    let carol_messages = carol
        .sync()
        .expect("remaining member applies Remove Commit");
    assert_eq!(texts(&carol_messages), vec!["new-epoch-after-removal"]);
    assert_eq!(carol.local_epoch(room), Some(3));

    // The Engine's room-event sync contract represents an inaccessible/empty
    // event feed as an empty collection, not necessarily as an HTTP error.
    // This verifies server-side event filtering only. It does not independently
    // prove that Bob cannot decrypt a ciphertext if one is obtained out of band.
    let stored_events: serde_json::Value =
        serde_json::from_str(&engine.command(&format!("ROOM_EVENTS {room}")))
            .expect("server exposes the persisted MLS ciphertext to the test harness");
    assert_eq!(
        stored_events.as_array().map(Vec::len),
        Some(1),
        "the post-removal MLS application ciphertext must be persisted"
    );
    let removed_messages = bob
        .sync()
        .expect("removed member sync returns the filtered event feed");
    assert!(
        removed_messages.is_empty(),
        "removed member must not receive post-removal application messages"
    );
    assert_eq!(
        bob.local_epoch(room),
        Some(2),
        "removed member must not advance into the post-removal MLS epoch"
    );
}
