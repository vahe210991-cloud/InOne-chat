const USER_FIELDS = new Set([
  'shareDisplayName', 'shareInoneId', 'headline', 'shareHeadline',
  'organizationName', 'shareOrganizationName', 'description', 'shareDescription',
]);
const ORG_FIELDS = new Set(['headline', 'description']);

function id(value, name) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128 ||
      /[\u0000-\u001f\u007f]/.test(value)) throw new TypeError(`Invalid Contact Card ${name}`);
  return value;
}
function time(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError('Invalid Contact Card timestamp');
}
function patchEntries(patch, allowed, allowEmpty = false) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError('Invalid profile patch');
  const entries = Object.entries(patch);
  if ((!entries.length && !allowEmpty) || entries.some(([key]) => !allowed.has(key))) throw new TypeError('Unknown Contact Card profile field');
  for (const [key, value] of entries) {
    if (key.startsWith('share') && typeof value !== 'boolean') throw new TypeError('Publication flags must be boolean');
    if (['headline', 'organizationName', 'description'].includes(key) &&
        value !== null && (typeof value !== 'string' || value.length > (key === 'description' ? 280 : 120))) {
      throw new TypeError('Contact Card profile text is invalid');
    }
  }
  return entries;
}
function mapProfile(r) {
  return r ? {
    userId: r.user_id, publicId: r.public_id, subjectRef: r.subject_ref,
    shareDisplayName: r.share_display_name, shareInoneId: r.share_inone_id,
    headline: r.headline, shareHeadline: r.share_headline,
    organizationName: r.organization_name, shareOrganizationName: r.share_organization_name,
    description: r.description, shareDescription: r.share_description, updatedAt: Number(r.updated_at),
  } : null;
}
function mapMethod(r) {
  return {
    methodId: r.method_id, type: r.method_type, label: r.label, value: r.value,
    isPublished: r.is_published, sortOrder: r.sort_order,
    createdAt: Number(r.created_at), updatedAt: Number(r.updated_at),
  };
}

export function createContactCardProfileStore({ pool }) {
  if (!pool || typeof pool.query !== 'function') throw new TypeError('PostgreSQL pool is required');
  return Object.freeze({
    async ensureUserProfile({ userId, publicId, now }) {
      id(userId, 'user id'); time(now);
      if (typeof publicId !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(publicId)) throw new TypeError('Invalid opaque public ID');
      const { rows } = await pool.query(
        `INSERT INTO contact_card_user_profiles (user_id, public_id, updated_at)
         VALUES ($1,$2,$3) ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
         RETURNING user_id, public_id, subject_ref, share_display_name, share_inone_id, headline, share_headline,
                   organization_name, share_organization_name, description, share_description, updated_at`,
        [userId, publicId, now],
      );
      return mapProfile(rows[0]);
    },
    async getUserProfile({ userId }) {
      id(userId, 'user id');
      const { rows } = await pool.query(
        `SELECT user_id, public_id, subject_ref, share_display_name, share_inone_id, headline, share_headline,
                organization_name, share_organization_name, description, share_description, updated_at
           FROM contact_card_user_profiles WHERE user_id = $1`, [userId],
      );
      return mapProfile(rows[0]);
    },
    async updateUserProfile({ userId, patch, now }) {
      id(userId, 'user id'); time(now);
      const entries = patchEntries(patch, USER_FIELDS);
      const columns = {
        shareDisplayName: 'share_display_name', shareInoneId: 'share_inone_id',
        headline: 'headline', shareHeadline: 'share_headline',
        organizationName: 'organization_name', shareOrganizationName: 'share_organization_name',
        description: 'description', shareDescription: 'share_description',
      };
      const values = [userId];
      const sets = entries.map(([key, value]) => {
        values.push(value);
        return `${columns[key]} = $${values.length}`;
      });
      values.push(now); sets.push(`updated_at = $${values.length}`);
      const { rows } = await pool.query(
        `UPDATE contact_card_user_profiles SET ${sets.join(', ')} WHERE user_id = $1
         RETURNING user_id, public_id, subject_ref, share_display_name, share_inone_id, headline, share_headline,
                   organization_name, share_organization_name, description, share_description, updated_at`,
        values,
      );
      return mapProfile(rows[0]);
    },
    async upsertUserMethod({ methodId, userId, type, label = null, value, isPublished = false, sortOrder = 0, now }) {
      id(methodId, 'method id'); id(userId, 'user id'); time(now);
      if (!['phone','email','website','telegram','address'].includes(type) ||
          (label !== null && !['work','general','personal'].includes(label)) ||
          typeof value !== 'string' || !value.trim() || value.length > 200 ||
          typeof isPublished !== 'boolean' || !Number.isSafeInteger(sortOrder) || sortOrder < 0 || sortOrder > 1000) {
        throw new TypeError('Invalid Contact Card method');
      }
      const { rows } = await pool.query(
        `INSERT INTO contact_card_user_methods
          (method_id,user_id,method_type,label,value,is_published,sort_order,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)
         ON CONFLICT (method_id) DO UPDATE SET method_type=EXCLUDED.method_type, label=EXCLUDED.label,
           value=EXCLUDED.value, is_published=EXCLUDED.is_published, sort_order=EXCLUDED.sort_order,
           updated_at=EXCLUDED.updated_at
         WHERE contact_card_user_methods.user_id=EXCLUDED.user_id
         RETURNING method_id,method_type,label,value,is_published,sort_order,created_at,updated_at`,
        [methodId,userId,type,label,value.trim(),isPublished,sortOrder,now],
      );
      if (!rows[0]) throw new Error('Contact Card method does not belong to this owner');
      return mapMethod(rows[0]);
    },
    async listUserMethods({ userId }) {
      id(userId, 'user id');
      const { rows } = await pool.query(
        `SELECT method_id,method_type,label,value,is_published,sort_order,created_at,updated_at
           FROM contact_card_user_methods WHERE user_id=$1
          ORDER BY sort_order,method_id LIMIT 12`, [userId],
      );
      return rows.map(mapMethod);
    },
    async listPublishedUserMethods({ userId }) {
      id(userId, 'user id');
      const { rows } = await pool.query(
        `SELECT method_id,method_type,label,value,is_published,sort_order,created_at,updated_at
           FROM contact_card_user_methods WHERE user_id=$1 AND is_published=TRUE
          ORDER BY sort_order,method_id LIMIT 12`, [userId],
      );
      return rows.map(mapMethod);
    },
    async deleteUserMethod({ userId, methodId }) {
      id(userId, 'user id'); id(methodId, 'method id');
      const { rowCount } = await pool.query(
        'DELETE FROM contact_card_user_methods WHERE user_id=$1 AND method_id=$2', [userId,methodId],
      );
      return rowCount === 1;
    },
    async getPublicUserProfile({ userId }) {
      id(userId, 'user id');
      const { rows } = await pool.query(
        `SELECT cp.public_id, cp.subject_ref, cp.share_inone_id,
                CASE WHEN cp.share_display_name THEN p.nickname ELSE 'InOne' END AS display_name,
                CASE WHEN cp.share_headline THEN cp.headline ELSE NULL END AS headline,
                CASE WHEN cp.share_organization_name THEN cp.organization_name ELSE NULL END AS organization_name,
                CASE WHEN cp.share_description THEN cp.description ELSE NULL END AS description,
                cp.updated_at
           FROM contact_card_user_profiles cp JOIN profiles p ON p.user_id=cp.user_id
          WHERE cp.user_id=$1 AND (cp.share_display_name=TRUE OR cp.share_inone_id=TRUE OR
            cp.share_headline=TRUE OR cp.share_organization_name=TRUE OR cp.share_description=TRUE OR
            EXISTS (SELECT 1 FROM contact_card_user_methods m WHERE m.user_id=cp.user_id AND m.is_published=TRUE))`, [userId],
      );
      if (!rows[0]) return null;
      const r = rows[0];
      return {
        subjectRef: r.subject_ref, displayName: r.display_name, inoneId: r.share_inone_id ? r.public_id : null,
        headline: r.headline, organizationName: r.organization_name,
        description: r.description, updatedAt: Number(r.updated_at),
      };
    },
    async ensureOrganizationProfile({ organizationId, publicId, now }) {
      id(organizationId, 'organization id'); time(now);
      if (typeof publicId !== 'string' || !/^[A-Za-z0-9_-]{22}$/.test(publicId)) throw new TypeError('Invalid opaque public organization ID');
      const { rows } = await pool.query(
        `INSERT INTO contact_card_organization_profiles (org_id,public_id,updated_at)
         VALUES ($1,$2,$3) ON CONFLICT (org_id) DO UPDATE SET org_id=EXCLUDED.org_id
         RETURNING org_id,public_id,subject_ref,headline,description,is_published,published_by_user_id,published_at,updated_at`,
        [organizationId,publicId,now],
      );
      return rows[0] ?? null;
    },
    async updateOrganizationProfile({ organizationId, patch, actorUserId, publish, now }) {
      id(organizationId, 'organization id'); id(actorUserId, 'actor user id'); time(now);
      const entries = patchEntries(patch ?? {}, ORG_FIELDS, true);
      if (typeof publish !== 'boolean') throw new TypeError('Organization publication state must be explicit');
      const values = [organizationId];
      const sets = entries.map(([key,value]) => { values.push(value); return `${key}=$${values.length}`; });
      values.push(publish, publish ? actorUserId : null, publish ? now : null, now);
      sets.push(`is_published=$${values.length-3}`, `published_by_user_id=$${values.length-2}`,
        `published_at=$${values.length-1}`, `updated_at=$${values.length}`);
      const { rows } = await pool.query(
        `UPDATE contact_card_organization_profiles SET ${sets.join(', ')} WHERE org_id=$1
         RETURNING org_id,public_id,subject_ref,headline,description,is_published,published_by_user_id,published_at,updated_at`,
        values,
      );
      return rows[0] ?? null;
    },

    async upsertOrganizationMethod({ methodId, organizationId, type, label = null, value, isPublished = false, sortOrder = 0, now }) {
      id(methodId, 'method id'); id(organizationId, 'organization id'); time(now);
      if (!['phone','email','website','telegram','address'].includes(type) ||
          (label !== null && !['work','general','personal'].includes(label)) ||
          typeof value !== 'string' || !value.trim() || value.length > 200 ||
          typeof isPublished !== 'boolean' || !Number.isSafeInteger(sortOrder) || sortOrder < 0 || sortOrder > 1000) {
        throw new TypeError('Invalid Contact Card organization method');
      }
      const { rows } = await pool.query(
        `INSERT INTO contact_card_organization_methods
          (method_id,org_id,method_type,label,value,is_published,sort_order,created_at,updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)
         ON CONFLICT (method_id) DO UPDATE SET method_type=EXCLUDED.method_type, label=EXCLUDED.label,
           value=EXCLUDED.value, is_published=EXCLUDED.is_published, sort_order=EXCLUDED.sort_order,
           updated_at=EXCLUDED.updated_at
         WHERE contact_card_organization_methods.org_id=EXCLUDED.org_id
         RETURNING method_id,method_type,label,value,is_published,sort_order,created_at,updated_at`,
        [methodId,organizationId,type,label,value.trim(),isPublished,sortOrder,now],
      );
      if (!rows[0]) throw new Error('Contact Card organization method does not belong to this organization');
      return mapMethod(rows[0]);
    },
    async listOrganizationMethods({ organizationId }) {
      id(organizationId, 'organization id');
      const { rows } = await pool.query(
        `SELECT method_id,method_type,label,value,is_published,sort_order,created_at,updated_at
           FROM contact_card_organization_methods WHERE org_id=$1
          ORDER BY sort_order,method_id LIMIT 12`, [organizationId],
      );
      return rows.map(mapMethod);
    },
    async listPublishedOrganizationMethods({ organizationId }) {
      id(organizationId, 'organization id');
      const { rows } = await pool.query(
        `SELECT m.method_id,m.method_type,m.label,m.value,m.is_published,m.sort_order,m.created_at,m.updated_at
           FROM contact_card_organization_methods m
           JOIN contact_card_organization_profiles p ON p.org_id=m.org_id
           JOIN organizations o ON o.org_id=m.org_id
          WHERE m.org_id=$1 AND m.is_published=TRUE AND p.is_published=TRUE AND o.status='approved'
          ORDER BY m.sort_order,m.method_id LIMIT 12`, [organizationId],
      );
      return rows.map(mapMethod);
    },
    async deleteOrganizationMethod({ organizationId, methodId }) {
      id(organizationId, 'organization id'); id(methodId, 'method id');
      const { rowCount } = await pool.query(
        'DELETE FROM contact_card_organization_methods WHERE org_id=$1 AND method_id=$2',
        [organizationId,methodId],
      );
      return rowCount === 1;
    },

    async findUserIdBySubjectRef({ subjectRef }) {
      id(subjectRef, 'subject reference');
      const { rows } = await pool.query(
        'SELECT user_id FROM contact_card_user_profiles WHERE subject_ref=$1',
        [subjectRef],
      );
      return rows[0]?.user_id ?? null;
    },
    async findOrganizationIdBySubjectRef({ subjectRef }) {
      id(subjectRef, 'subject reference');
      const { rows } = await pool.query(
        'SELECT org_id FROM contact_card_organization_profiles WHERE subject_ref=$1',
        [subjectRef],
      );
      return rows[0]?.org_id ?? null;
    },
    async getPublicOrganizationProfile({ organizationId }) {
      id(organizationId, 'organization id');
      const { rows } = await pool.query(
        `SELECT cp.public_id,cp.subject_ref,o.name AS display_name,cp.headline,cp.description,cp.updated_at
           FROM contact_card_organization_profiles cp JOIN organizations o ON o.org_id=cp.org_id
          WHERE cp.org_id=$1 AND cp.is_published=TRUE AND o.status='approved'`, [organizationId],
      );
      if (!rows[0]) return null;
      return { subjectRef: rows[0].subject_ref, displayName: rows[0].display_name, inoneId: rows[0].public_id,
        headline: rows[0].headline, description: rows[0].description, updatedAt: Number(rows[0].updated_at) };
    },
  });
}
