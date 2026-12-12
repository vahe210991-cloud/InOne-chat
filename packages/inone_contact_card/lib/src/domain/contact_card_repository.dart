// What the UI and the application layer may ask for. No HTTP here.
// Every method throws a ContactCardFailure subtype on failure.
import 'contact_card.dart';
import 'contact_card_share.dart';

abstract interface class ContactCardRepository {
  Future<ContactCard> getMyCard({ContactCardContext context = ContactCardContext.personal, String? organizationId});
  Future<ContactCard> getSubjectCard({required SubjectRef subject, ContactCardContext context = ContactCardContext.personal, String? organizationId});
  Future<CreatedShare> createShare({required ContactCardContext context, required ContactCardChannel channel, String? organizationId, Duration? ttl, String? idempotencyKey});
  Future<SharesPage> listShares({ContactCardContext? context, String? organizationId, int limit = 20, String? cursor});
  Future<void> revokeShare(String shareId);
  Future<ResolvedCard> resolveShare(String token);
  Future<AddToContactsResult> addToContacts({required SubjectRef subject, required ContactAddSource source, String? idempotencyKey});
}
