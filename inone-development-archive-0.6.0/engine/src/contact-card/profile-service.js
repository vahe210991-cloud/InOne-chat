import { createPublicInOneId } from './public-id.js';

export class ContactCardProfileServiceError extends Error {
  constructor(status, code) {
    super(code);
    this.name = 'ContactCardProfileServiceError';
    this.status = status;
    this.code = code;
  }
}

function actorId(value) {
  if (typeof value !== 'string' || !value || value.length > 128) {
    throw new ContactCardProfileServiceError(401, 'UNAUTHORIZED');
  }
  return value;
}

function requiredFunction(value, name) {
  if (typeof value !== 'function') throw new TypeError(`${name} must be a function`);
}

export function createContactCardProfileService({
  store,
  authorizeOrganizationManager,
  now = () => Date.now(),
  publicIdFactory = createPublicInOneId,
  methodIdFactory = createPublicInOneId,
}) {
  if (!store) throw new TypeError('Contact Card profile store is required');
  for (const name of [
    'ensureUserProfile', 'getUserProfile', 'updateUserProfile', 'upsertUserMethod',
    'listUserMethods', 'listPublishedUserMethods', 'deleteUserMethod', 'getPublicUserProfile', 'findUserIdBySubjectRef',
    'ensureOrganizationProfile', 'updateOrganizationProfile', 'upsertOrganizationMethod',
    'listOrganizationMethods', 'listPublishedOrganizationMethods', 'deleteOrganizationMethod', 'findOrganizationIdBySubjectRef',
    'getPublicOrganizationProfile',
  ]) requiredFunction(store[name], `store.${name}`);
  requiredFunction(authorizeOrganizationManager, 'authorizeOrganizationManager');
  requiredFunction(now, 'now');
  requiredFunction(publicIdFactory, 'publicIdFactory');
  requiredFunction(methodIdFactory, 'methodIdFactory');

  function timestamp() {
    const value = now();
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('Contact Card service clock is invalid');
    return value;
  }

  async function organizationManager(actorUserId, organizationId) {
    actorId(actorUserId);
    if (typeof organizationId !== 'string' || !organizationId || organizationId.length > 128) {
      throw new ContactCardProfileServiceError(404, 'ORGANIZATION_UNAVAILABLE');
    }
    const organization = await authorizeOrganizationManager({
      actorUserId, organizationId, requireApproved: false,
    });
    if (!organization || organization.orgId !== organizationId ||
        !['owner', 'admin'].includes(organization.role)) {
      throw new ContactCardProfileServiceError(404, 'ORGANIZATION_UNAVAILABLE');
    }
    return organization;
  }

  async function ensureUser(actorUserId) {
    const userId = actorId(actorUserId);
    const existing = await store.getUserProfile({ userId });
    return existing ?? store.ensureUserProfile({
      userId, publicId: publicIdFactory(), now: timestamp(),
    });
  }

  async function ensureOrganization(actorUserId, organizationId) {
    const organization = await organizationManager(actorUserId, organizationId);
    const existing = await store.ensureOrganizationProfile({
      organizationId, publicId: publicIdFactory(), now: timestamp(),
    });
    return { organization, profile: existing };
  }

  return Object.freeze({
    async getMyProfile({ actorUserId }) {
      return ensureUser(actorUserId);
    },

    async updateMyProfile({ actorUserId, patch }) {
      const profile = await ensureUser(actorUserId);
      return store.updateUserProfile({
        userId: profile.userId, patch, now: timestamp(),
      });
    },

    async listMyMethods({ actorUserId }) {
      const profile = await ensureUser(actorUserId);
      return store.listUserMethods({ userId: profile.userId });
    },

    async upsertMyMethod({ actorUserId, method = {} }) {
      const profile = await ensureUser(actorUserId);
      return store.upsertUserMethod({
        ...method,
        methodId: method.methodId ?? methodIdFactory(),
        userId: profile.userId,
        isPublished: method.isPublished === true,
        now: timestamp(),
      });
    },

    async deleteMyMethod({ actorUserId, methodId }) {
      const profile = await ensureUser(actorUserId);
      return store.deleteUserMethod({ userId: profile.userId, methodId });
    },

    async getPublicUserCard({ userId, context = 'personal' }) {
      const profile = await store.getPublicUserProfile({ userId });
      if (!profile) return null;
      const contacts = await store.listPublishedUserMethods({ userId });
      if (!['personal', 'business'].includes(context)) throw new ContactCardProfileServiceError(400, 'INVALID_CARD_CONTEXT');
      return {
        kind: context,
        subject: { type: 'user', id: profile.subjectRef },
        displayName: profile.displayName,
        inoneId: profile.inoneId,
        headline: profile.headline,
        organizationName: profile.organizationName,
        description: profile.description,
        contacts: contacts.map(({ type, value, label }) => ({ type, value, ...(label ? { label } : {}) })),
        viewer: { isOwner: false, inContacts: false, canAddToContacts: false, canOpenProfile: false },
        updatedAt: new Date(profile.updatedAt).toISOString(),
      };
    },

    async getPublicUserCardBySubjectRef({ subjectRef, context = 'personal' }) {
      const userId = await store.findUserIdBySubjectRef({ subjectRef });
      return userId ? this.getPublicUserCard({ userId, context }) : null;
    },

    async getMyOrganizationProfile({ actorUserId, organizationId }) {
      return (await ensureOrganization(actorUserId, organizationId)).profile;
    },

    async updateMyOrganizationProfile({ actorUserId, organizationId, patch = {}, publish }) {
      const { organization, profile } = await ensureOrganization(actorUserId, organizationId);
      if (publish === true && organization.status !== 'approved') {
        throw new ContactCardProfileServiceError(409, 'ORGANIZATION_NOT_APPROVED');
      }
      return store.updateOrganizationProfile({
        organizationId, patch, actorUserId, publish, now: timestamp(),
      });
    },

    async listMyOrganizationMethods({ actorUserId, organizationId }) {
      await ensureOrganization(actorUserId, organizationId);
      return store.listOrganizationMethods({ organizationId });
    },

    async upsertMyOrganizationMethod({ actorUserId, organizationId, method = {} }) {
      await ensureOrganization(actorUserId, organizationId);
      return store.upsertOrganizationMethod({
        ...method,
        methodId: method.methodId ?? methodIdFactory(),
        organizationId,
        isPublished: method.isPublished === true,
        now: timestamp(),
      });
    },

    async deleteMyOrganizationMethod({ actorUserId, organizationId, methodId }) {
      await ensureOrganization(actorUserId, organizationId);
      return store.deleteOrganizationMethod({ organizationId, methodId });
    },

    async getPublicOrganizationCardBySubjectRef({ subjectRef }) {
      const organizationId = await store.findOrganizationIdBySubjectRef({ subjectRef });
      return organizationId ? this.getPublicOrganizationCard({ organizationId }) : null;
    },

    async getPublicOrganizationCard({ organizationId }) {
      const profile = await store.getPublicOrganizationProfile({ organizationId });
      if (!profile) return null;
      const contacts = await store.listPublishedOrganizationMethods({ organizationId });
      return {
        kind: 'organization',
        subject: { type: 'organization', id: profile.subjectRef },
        displayName: profile.displayName,
        inoneId: profile.inoneId,
        headline: profile.headline,
        description: profile.description,
        contacts: contacts.map(({ type, value, label }) => ({ type, value, ...(label ? { label } : {}) })),
        viewer: { isOwner: false, inContacts: false, canAddToContacts: false, canOpenProfile: false },
        updatedAt: new Date(profile.updatedAt).toISOString(),
      };
    },
  });
}
