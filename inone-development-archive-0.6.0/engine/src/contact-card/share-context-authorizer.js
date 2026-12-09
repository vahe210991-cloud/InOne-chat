function requiredStoreFunction(store, name) {
  if (typeof store?.[name] !== 'function') {
    throw new TypeError(`canonical store.${name} must be a function`);
  }
}

function validId(value) {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 128 &&
    !/[\\u0000-\\u001f\\u007f]/.test(value);
}

/**
 * Resolves share subjects from canonical account and organization state.
 * The organization ID is only a selector; role, membership, approval and
 * publication are always read from trusted stores.
 */
export function createCanonicalShareContextAuthorizer({
  store,
  getPublicOrganizationProfile,
}) {
  for (const name of ['hasAccount', 'orgRoleOf', 'orgStatus']) {
    requiredStoreFunction(store, name);
  }
  if (typeof getPublicOrganizationProfile !== 'function') {
    throw new TypeError('getPublicOrganizationProfile must be a function');
  }

  return async function authorizeShareContext({
    actorUserId,
    context,
    organizationId = null,
  }) {
    if (!validId(actorUserId)) return null;
    if (await store.hasAccount(actorUserId) !== true) return null;

    if (context === 'personal') {
      if (organizationId != null) return null;
      return Object.freeze({
        subjectType: 'user',
        subjectId: actorUserId,
        organizationId: null,
      });
    }

    if (!['business', 'organization'].includes(context) ||
        !validId(organizationId)) return null;

    const [role, status] = await Promise.all([
      store.orgRoleOf(organizationId, actorUserId),
      store.orgStatus(organizationId),
    ]);
    if (typeof role !== 'string' || role.length === 0 || status !== 'approved') {
      return null;
    }

    if (context === 'business') {
      return Object.freeze({
        subjectType: 'user',
        subjectId: actorUserId,
        organizationId,
      });
    }

    if (!['owner', 'admin'].includes(role)) return null;
    const publicProfile = await getPublicOrganizationProfile({ organizationId });
    if (!publicProfile || typeof publicProfile.subjectRef !== 'string' ||
        publicProfile.subjectRef.length === 0) return null;

    return Object.freeze({
      subjectType: 'organization',
      subjectId: organizationId,
      organizationId,
    });
  };
}
