import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { createContactCardHttpApi } from './http-api.js';
import { createCanonicalOrganizationManagerAuthorizer } from './organization-authorizer.js';
import { createCanonicalShareContextAuthorizer } from './share-context-authorizer.js';
import { createContactCardProfileService } from './profile-service.js';
import { createContactCardProfileStore } from './profile-store.js';
import { ContactCardServiceError, createContactCardShareService } from './share-service.js';
import { createContactCardShareStore } from './share-store.js';

function publicMethods(methods) {
  return methods
    .filter((method) => method.isPublished === true)
    .map(({ type, value, label }) => ({ type, value, ...(label ? { label } : {}) }));
}

/**
 * Production Contact Card composition. The canonical HTTP server must inject
 * the returned handler after its maintenance/recovery gates and before normal
 * bearer-only route dispatch. Public resolve receives a socket/proxy-normalized
 * client IP, never a caller-supplied forwarding header.
 *
 * Contacts persistence is intentionally not fabricated here: add-to-contacts
 * remains unavailable until it can use the canonical contacts service.
 */
export function createContactCardRuntime({ enabled = false, pool, storage, publicUrl, pinPepper, now = () => Date.now() }) {
  if (!pool || !storage || typeof storage.rateHit !== 'function') {
    throw new TypeError('Contact Card runtime requires the canonical PostgreSQL pool and store');
  }
  if (enabled !== true) throw new TypeError('Contact Card runtime must be explicitly enabled');
  if (typeof pinPepper !== 'string' || pinPepper.length < 32) {
    throw new TypeError('Contact Card runtime requires the server secret for IP pseudonymization');
  }

  const profileStore = createContactCardProfileStore({ pool });
  const shareStore = createContactCardShareStore({ pool });
  const authorizeOrganizationManager = createCanonicalOrganizationManagerAuthorizer({ store: storage });
  const authorizeShareContext = createCanonicalShareContextAuthorizer({
    store: storage,
    getPublicOrganizationProfile: profileStore.getPublicOrganizationProfile,
  });
  const profileService = createContactCardProfileService({
    store: profileStore,
    authorizeOrganizationManager,
    now,
  });

  const shareService = createContactCardShareService({
    store: shareStore,
    authorizeContext: authorizeShareContext,
    buildResolvedCard: async ({ subjectType, subjectId, context, organizationId }) => {
      if (subjectType === 'user' && context === 'personal') {
        if (await storage.hasAccount(subjectId) !== true) return null;
        return profileService.getPublicUserCard({ userId: subjectId, context });
      }
      if (subjectType === 'user' && context === 'business' && organizationId) {
        const authorized = await authorizeShareContext({
          actorUserId: subjectId,
          context: 'business',
          organizationId,
        });
        return authorized
          ? profileService.getPublicUserCard({ userId: subjectId, context })
          : null;
      }
      if (subjectType === 'organization' && context === 'organization' &&
          organizationId === subjectId && await storage.orgStatus(subjectId) === 'approved') {
        return profileService.getPublicOrganizationCard({ organizationId: subjectId });
      }
      return null;
    },
    consumeResolveRateLimit: async ({ trustedClientKey }) => {
      const timestamp = now();
      const hit = await storage.rateHit('contact-card-resolve|' + trustedClientKey, timestamp, 60_000, 30);
      return {
        allowed: hit.allowed === true,
        retryAfterSeconds: hit.allowed === true
          ? 0
          : Math.max(1, Math.min(3600, Math.ceil(((hit.retryAt ?? timestamp + 60_000) - timestamp) / 1000))),
      };
    },
    clampTtlSeconds: async ({ context, requestedTtlSeconds }) => {
      const maximum = context === 'personal' ? 30 * 24 * 60 * 60 : 7 * 24 * 60 * 60;
      const requested = Number.isSafeInteger(requestedTtlSeconds) ? requestedTtlSeconds : 24 * 60 * 60;
      return Math.min(maximum, Math.max(60, requested));
    },
    linkBaseUrl: publicUrl,
    now,
  });

  const buildMyCard = async ({ actorUserId, context, organizationId }) => {
    if (context === 'personal' || context === 'business') {
      if (context === 'business') {
        const authorized = await authorizeShareContext({ actorUserId, context, organizationId });
        if (!authorized) return null;
      }
      const [profile, methods, account] = await Promise.all([
        profileService.getMyProfile({ actorUserId }),
        profileService.listMyMethods({ actorUserId }),
        storage.profileGet(actorUserId),
      ]);
      return {
        kind: context,
        subject: { type: 'user', id: profile.subjectRef },
        displayName: profile.shareDisplayName ? (account?.nickname ?? null) : null,
        inoneId: profile.shareInoneId ? profile.publicId : null,
        headline: profile.shareHeadline ? profile.headline : null,
        organizationName: profile.shareOrganizationName ? profile.organizationName : null,
        description: profile.shareDescription ? profile.description : null,
        contacts: publicMethods(methods),
        viewer: { isOwner: true, inContacts: false, canAddToContacts: false, canOpenProfile: true },
        updatedAt: new Date(profile.updatedAt).toISOString(),
      };
    }
    if (context === 'organization' && organizationId) {
      const [profile, methods, memberships] = await Promise.all([
        profileService.getMyOrganizationProfile({ actorUserId, organizationId }),
        profileService.listMyOrganizationMethods({ actorUserId, organizationId }),
        storage.listUserOrgs(actorUserId),
      ]);
      const organization = memberships.find((item) => item.orgId === organizationId &&
        ['owner', 'admin'].includes(item.role));
      if (!organization) return null;
      return {
        kind: 'organization',
        subject: { type: 'organization', id: profile.subject_ref },
        displayName: organization.name,
        inoneId: profile.public_id,
        headline: profile.headline,
        description: profile.description,
        contacts: publicMethods(methods),
        viewer: { isOwner: true, inContacts: false, canAddToContacts: false, canOpenProfile: true },
        updatedAt: new Date(Number(profile.updated_at)).toISOString(),
      };
    }
    return null;
  };

  const handler = createContactCardHttpApi({
    shareService,
    profileService,
    buildMyCard,
    buildSubjectCard: async ({ actorUserId, subjectType, subjectId, context }) => {
      if (subjectType === 'user' && subjectId === actorUserId && context === 'personal') {
        return buildMyCard({ actorUserId, context: 'personal', organizationId: null });
      }
      // A canonical contacts/visibility service is not yet available. Fail closed.
      return null;
    },
    addToContacts: async () => {
      throw new ContactCardServiceError(503, 'CONTACTS_UNAVAILABLE');
    },
    getTrustedClientKey: async ({ clientIp }) => {
      if (typeof clientIp !== 'string' || isIP(clientIp) === 0) {
        throw new Error('trusted client IP is unavailable');
      }
      return createHmac('sha256', pinPepper)
        .update('contact-card-resolve|' + clientIp)
        .digest('hex');
    },
    isFeatureEnabled: async () => enabled === true,
  });

  return Object.freeze({ handler });
}
