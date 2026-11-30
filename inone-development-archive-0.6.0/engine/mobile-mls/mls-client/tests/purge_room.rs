mod common;

use mls_client::{Client, MemoryKeyStore};

use common::{db, login, start_engine};

const ROOM: &str = "!organization-purge:inone.test";

#[test]
fn purge_room_removes_openmls_group_and_room_scoped_content_across_restart() {
    let engine = start_engine();
    let keys = MemoryKeyStore::default();
    let db_path = db("organization-purge");
    let mut alice = login(&engine, &keys, "@alice:inone.test", "A_PHONE", &db("purge-alice"));
    let mut bob: Client = login(&engine, &keys, "@bob:inone.test", "B_PHONE", &db_path);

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
    assert_eq!(bob.local_room_ids().unwrap(), vec![ROOM.to_string()]);

    bob.enqueue_text(ROOM, "pending organization-only secret").unwrap();
    assert_eq!(bob.pending_outbox(ROOM).unwrap().len(), 1);

    let removed_files = bob.purge_room(ROOM).unwrap();
    assert!(removed_files.is_empty());
    assert!(bob.local_room_ids().unwrap().is_empty());
    assert!(bob.pending_incoming().unwrap().is_empty());
    assert!(bob.pending_outbox(ROOM).unwrap().is_empty());
    assert!(bob.messages_for_room(ROOM).unwrap().is_empty());
    assert!(bob.members_of(ROOM).is_err());

    drop(bob);
    let reopened = login(&engine, &keys, "@bob:inone.test", "B_PHONE", &db_path);
    assert!(
        reopened.local_room_ids().unwrap().is_empty(),
        "a purged room must not be reloaded from the SQLCipher database after restart"
    );
    assert!(reopened.pending_incoming().unwrap().is_empty());
    assert!(reopened.pending_outbox(ROOM).unwrap().is_empty());
}
