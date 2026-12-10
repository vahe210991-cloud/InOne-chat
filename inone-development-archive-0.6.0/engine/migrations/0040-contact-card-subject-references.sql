-- Separate opaque routing references from the optional, user-visible InOne ID.
-- Public subject references never contain or encode internal account/organization IDs.
ALTER TABLE contact_card_user_profiles
  ADD COLUMN subject_ref TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT
    CHECK (subject_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
CREATE UNIQUE INDEX contact_card_user_profiles_subject_ref
  ON contact_card_user_profiles (subject_ref);

ALTER TABLE contact_card_organization_profiles
  ADD COLUMN subject_ref TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT
    CHECK (subject_ref ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
CREATE UNIQUE INDEX contact_card_organization_profiles_subject_ref
  ON contact_card_organization_profiles (subject_ref);
