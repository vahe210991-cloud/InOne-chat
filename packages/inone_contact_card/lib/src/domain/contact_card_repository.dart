// What the UI and the application layer may ask for. No HTTP here.
// Every method throws a ContactCardFailure subtype on failure.

import 'contact_card.dart';
import 'contact_card_share.dart';

abstract interface class ContactCardRepository {
  /// The caller's own card as others will see it. [organizationId] is required
  /// for business and organization contexts.
  Future<ContactCard> getMyCard({
    ContactCardContext context = ContactCardContext.personal,
    String? organizationId,
  });

  /// Open a card from the contact list or from search.
  Future<ContactCard> getSubjectCard({
    required SubjectRef subject,
    ContactCardContext context = ContactCardContext.personal,
    String? organizationId,
  });

  /// Issue a share token. Retrying with the same [idempotencyKey] returns the
  /// same share and token.
  Future<CreatedShare> createShare({
    required ContactCardContext context,
    required ContactCardChannel channel,
    String? organizationId,
    Duration? ttl,
    String? idempotencyKey,
  });

  Future<SharesPage> listShares({
    ContactCardContext? context,
    String? organizationId,
    int limit = 20,
    String? cursor,
  });

  /// Revoke a share. Safe to repeat.
  Future<void> revokeShare(String shareId);

  /// Turn a scanned or received token into a card.
  Future<ResolvedCard> resolveShare(String token);

  /// Idempotently add a subject to the caller's contacts.
  Future<AddToContactsResult> addToContacts({
    required SubjectRef subject,
    required ContactAddSource source,
    String? idempotencyKey,
  });
}
