import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createFeedPostStore } from '../src/feed-post-store.js';
import { createStore } from '../src/store.js';
import { storeForTest } from './helpers.js';

const PEPPER = randomBytes(32).toString('hex');
const id = () => randomBytes(16).toString('hex');

test('Feed comments inherit live post audience, support idempotency, pagination, owner-only edits and notifications', {
  skip: !process.env.DATABASE_URL,
}, async () => {
  const db = await storeForTest(PEPPER);
  const ownerId = '@feed-comments-owner:example.test';
  const commenterId = '@feed-comments-author:example.test';
  const outsiderId = '@feed-comments-outsider:example.test';
  const store = createFeedPostStore({ pool: db.pool, cursorSecret: PEPPER });
  const allPostId = id();
  const privatePostId = id();

  try {
    for (const userId of [ownerId, commenterId, outsiderId]) {
      await db.store.addAccount(userId, 'test-password-hash');
      await db.store.setNicknameForTests(userId, 'Commenter ' + userId.split('-').at(-1));
    }
    for (const [postId, audience] of [[allPostId, 'ALL'], [privatePostId, 'ONLY_ME']]) {
      await db.pool.query(
        "INSERT INTO feed_posts(post_id, owner_id, caption, audience, status, revision, idempotency_key_hash, request_fingerprint) "
        + "VALUES($1, $2, 'Post', $3, 'published', 1, $4, $5)",
        [postId, ownerId, audience, randomBytes(32).toString('hex'), randomBytes(32).toString('hex')],
      );
    }

    await assert.rejects(
      store.createComment({
        postId: allPostId, authorId: commenterId, body: 'bad\\u0000text',
        idempotencyKey: 'feed-comment-null-byte-key-01',
      }),
      (error) => error?.code === 'FEED_COMMENT_INVALID',
    );

    const first = await store.createComment({
      postId: allPostId, authorId: commenterId, body: ' First comment ',
      idempotencyKey: 'feed-comment-create-key-0001',
    });
    assert.equal(first.replayed, false);
    assert.equal(first.comment.body, 'First comment');
    assert.equal(first.comment.isMine, true);

    const replay = await store.createComment({
      postId: allPostId, authorId: commenterId, body: 'First comment',
      idempotencyKey: 'feed-comment-create-key-0001',
    });
    assert.equal(replay.replayed, true);
    assert.equal(replay.comment.commentId, first.comment.commentId);
    await assert.rejects(
      store.createComment({
        postId: allPostId, authorId: commenterId, body: 'Different content',
        idempotencyKey: 'feed-comment-create-key-0001',
      }),
      (error) => error?.code === 'FEED_COMMENT_IDEMPOTENCY_CONFLICT',
    );

    for (let index = 0; index < 20; index += 1) {
      await store.createComment({
        postId: allPostId, authorId: ownerId, body: 'Owner comment ' + index,
        idempotencyKey: 'feed-comment-pagination-key-' + String(index).padStart(2, '0'),
      });
    }
    assert.equal((await store.get(allPostId, ownerId)).commentsCount, 21);
    assert.equal((await store.get(allPostId, outsiderId)).commentsCount, 21);
    const visible = await store.listComments({ postId: allPostId, viewerId: ownerId });
    assert.equal(visible.items.length, 20);
    assert.ok(visible.nextCursor);
    assert.equal(typeof visible.items[0].author.nickname, 'string');
    const secondPage = await store.listComments({ postId: allPostId, viewerId: ownerId, cursor: visible.nextCursor });
    assert.equal(secondPage.items.length, 1);
    assert.equal(secondPage.nextCursor, null);

    await assert.rejects(
      store.listComments({ postId: privatePostId, viewerId: outsiderId }),
      (error) => error?.code === 'FEED_POST_NOT_FOUND',
    );
    await assert.rejects(
      store.createComment({
        postId: privatePostId, authorId: outsiderId, body: 'No access',
        idempotencyKey: 'feed-comment-private-key-0001',
      }),
      (error) => error?.code === 'FEED_POST_NOT_FOUND',
    );

    const edited = await store.updateComment({
      commentId: first.comment.commentId, authorId: commenterId, body: 'Edited comment', expectedRevision: 1,
    });
    assert.equal(edited.body, 'Edited comment');
    assert.equal(edited.revision, 2);
    await assert.rejects(
      store.updateComment({
        commentId: first.comment.commentId, authorId: commenterId, body: 'Stale', expectedRevision: 1,
      }),
      (error) => error?.code === 'FEED_COMMENT_REVISION_CONFLICT',
    );
    await assert.rejects(
      store.updateComment({
        commentId: first.comment.commentId, authorId: outsiderId, body: 'Hijack', expectedRevision: 2,
      }),
      (error) => error?.code === 'FEED_COMMENT_NOT_FOUND',
    );

    const notificationStore = createStore({ pool: db.pool, pinPepper: PEPPER });
    const inbox = await notificationStore.notificationList(ownerId);
    assert.equal(inbox.items.length, 1);
    assert.equal(inbox.items[0].type, 'feed_comment');
    assert.equal(inbox.items[0].target.type, 'feed_post');
    assert.equal(inbox.items[0].body, 'Someone commented on your post');
    assert.equal(await notificationStore.notificationUnreadCount(ownerId), 1);
    assert.ok(await notificationStore.notificationMarkRead(ownerId, inbox.items[0].id, Date.now()));

    const deleted = await store.deleteComment({
      commentId: first.comment.commentId, authorId: commenterId,
    });
    assert.equal(deleted.state, 'deleted');
    assert.equal((await store.get(allPostId, ownerId)).commentsCount, 20);
    assert.equal((await notificationStore.notificationList(ownerId)).items.length, 0);
    await store.delete({ postId: allPostId, ownerId });
    assert.equal(await store.get(allPostId, ownerId), null);
    await assert.rejects(
      store.listComments({ postId: allPostId, viewerId: ownerId }),
      (error) => error?.code === 'FEED_POST_NOT_FOUND',
    );
    assert.equal((await notificationStore.notificationList(ownerId)).items.length, 0);
  } finally {
    await db.close();
  }
});
