function requiredStoreFunction(store, name) {
  if (typeof store?.[name] !== 'function') {
    throw new TypeError(`canonical store.${name} must be a function`);
  }
}

function validId(value) {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 128 &&
    !/[\u0000-\u001f\u007f]/.test(value);
}

/**
 * Adapts the canonical InOne store's account and organization membership
 * queries to the Contact Card profile service's manager authorization seam.
 *
 * It deliberately returns the actual canonical organization status so the
 * profile service can allow private edits while refusing publication until
 * the organization is approved. Caller-supplied role/status claims are ignored.
 */
export function createCanonicalOrganizationManagerAuthorizer({ store }) {
  for (const name of ['hasAccount', 'orgRoleOf', 'orgStatus']) {
    requiredStoreFunction(store, name);
  }

  return async function authorizeOrganizationManager({ actorUserId, organizationId }) {
    if (!validId(actorUserId) || !validId(organizationId)) return null;

    const [accountExists, role, status] = await Promise.all([
      store.hasAccount(actorUserId),
      store.orgRoleOf(organizationId, actorUserId),
      store.orgStatus(organizationId),
    ]);

    if (accountExists !== true || !['owner', 'admin'].includes(role) ||
        typeof status !== 'string' || status.length === 0) {
      return null;
    }

    return Object.freeze({
      orgId: organizationId,
      role,
      status,
    });
  };
}
