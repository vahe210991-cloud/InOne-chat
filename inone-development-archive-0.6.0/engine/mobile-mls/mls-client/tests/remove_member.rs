mod common;
use common::{db, login, start_engine, texts};
use mls_client::MemoryKeyStore;

#[test]
fn account_removal_uses_real_mls_remove_commit_and_blocks_removed_member() {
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

    let removed_sync = bob
        .sync()
        .expect_err("removed member must lose room access");
    assert!(
        removed_sync.contains("-> 403") || removed_sync.contains("not_a_member"),
        "removed member must be rejected by the server: {removed_sync}"
    );
}
