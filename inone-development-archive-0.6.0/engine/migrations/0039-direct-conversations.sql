-- DirectConversation V2 aggregate foundation.
-- Backing rooms are private, non-organization group rows and remain opaque to public APIs.
CREATE TABLE direct_conversations (
  conversation_id TEXT PRIMARY KEY
    CHECK (conversation_id ~ '^dc_[A-Za-z0-9_-]{16,128}$'),
  state TEXT NOT NULL DEFAULT 'creating'
    CHECK (state IN ('creating', 'active', 'closing', 'closed')),
  binding_generation BIGINT NOT NULL DEFAULT 1 CHECK (binding_generation > 0),
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  closed_at BIGINT,
  CHECK ((state = 'closed') = (closed_at IS NOT NULL))
);

CREATE TABLE direct_conversation_members (
  conversation_id TEXT NOT NULL
    REFERENCES direct_conversations (conversation_id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES accounts (user_id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'active'
    CHECK (state IN ('active', 'removed', 'blocked')),
  joined_at BIGINT NOT NULL,
  removed_at BIGINT,
  PRIMARY KEY (conversation_id, user_id),
  CHECK ((state = 'active') = (removed_at IS NULL))
);
CREATE INDEX direct_conversation_members_by_user
  ON direct_conversation_members (user_id, conversation_id)
  WHERE state = 'active';

CREATE TABLE direct_conversation_backings (
  conversation_id TEXT PRIMARY KEY
    REFERENCES direct_conversations (conversation_id) ON DELETE CASCADE,
  room_id TEXT NOT NULL UNIQUE
    REFERENCES rooms (room_id) ON DELETE RESTRICT,
  binding_generation BIGINT NOT NULL CHECK (binding_generation > 0),
  created_at BIGINT NOT NULL
);

-- A backing room cannot be an organization room, channel, or public room.
-- The direct membership table remains the authoritative authorization source.
CREATE FUNCTION enforce_direct_conversation_backing_room()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  backing RECORD;
BEGIN
  SELECT kind, visibility, org_id, owner
    INTO backing
    FROM rooms
   WHERE room_id = NEW.room_id
   FOR SHARE;
  IF NOT FOUND
     OR backing.kind <> 'group'
     OR backing.visibility <> 'private'
     OR backing.org_id <> 'org-default' THEN
    RAISE EXCEPTION 'invalid direct conversation backing'
      USING ERRCODE = '23514';
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM direct_conversation_members member
     WHERE member.conversation_id = NEW.conversation_id
       AND member.user_id = backing.owner
       AND member.state = 'active'
     FOR UPDATE
  ) THEN
    RAISE EXCEPTION 'direct conversation owner must be an active member'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER direct_conversation_backing_room_guard
BEFORE INSERT OR UPDATE OF conversation_id, room_id, binding_generation
ON direct_conversation_backings
FOR EACH ROW
EXECUTE FUNCTION enforce_direct_conversation_backing_room();

-- Once a room is a direct backing, its generic room classification cannot be widened.
CREATE FUNCTION protect_direct_conversation_backing_room()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM direct_conversation_backings backing
     WHERE backing.room_id = OLD.room_id
  ) AND (
    NEW.room_id <> OLD.room_id
    OR NEW.kind <> 'group'
    OR NEW.visibility <> 'private'
    OR NEW.org_id <> 'org-default'
    OR NEW.owner <> OLD.owner
  ) THEN
    RAISE EXCEPTION 'direct conversation backing is immutable'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER direct_conversation_room_immutable_guard
BEFORE UPDATE OF room_id, kind, visibility, org_id, owner
ON rooms
FOR EACH ROW
EXECUTE FUNCTION protect_direct_conversation_backing_room();


-- The room owner must remain an active direct member for the lifetime of the backing.
CREATE FUNCTION protect_direct_conversation_backing_owner_membership()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1
        FROM direct_conversation_backings backing
        JOIN rooms ON rooms.room_id = backing.room_id
       WHERE backing.conversation_id = OLD.conversation_id
         AND rooms.owner = OLD.user_id
    ) THEN
      RAISE EXCEPTION 'cannot remove direct conversation backing owner'
        USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;

  IF (NEW.conversation_id <> OLD.conversation_id OR NEW.user_id <> OLD.user_id OR NEW.state <> 'active') AND EXISTS (
    SELECT 1
      FROM direct_conversation_backings backing
      JOIN rooms ON rooms.room_id = backing.room_id
     WHERE backing.conversation_id = OLD.conversation_id
       AND rooms.owner = OLD.user_id
  ) THEN
    RAISE EXCEPTION 'cannot deactivate direct conversation backing owner'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER direct_conversation_owner_membership_guard
BEFORE UPDATE OF conversation_id, user_id, state OR DELETE
ON direct_conversation_members
FOR EACH ROW
EXECUTE FUNCTION protect_direct_conversation_backing_owner_membership();
