// Share tokens and related result types. Pure Dart.
import 'contact_card.dart';

enum ContactAddSource { qr, nfc, link, bluetooth, search }

class ContactCardShare {
  const ContactCardShare({required this.id, required this.context, required this.channel, required this.createdAt, required this.expiresAt, this.organizationId});
  final String id;
  final ContactCardContext context;
  final ContactCardChannel channel;
  final DateTime createdAt;
  final DateTime expiresAt;
  final String? organizationId;
  bool isExpiredAt(DateTime now) => !expiresAt.isAfter(now);
  @override
  String toString() => 'ContactCardShare(${channel.name}, ${context.name})';
}

class CreatedShare {
  const CreatedShare({required this.share, required this.token, required this.url});
  final ContactCardShare share;
  final String token;
  final String url;
  @override
  String toString() => 'CreatedShare($share, token: <redacted>)';
}

class SharesPage {
  const SharesPage({required this.items, required this.hasMore, this.nextCursor});
  final List<ContactCardShare> items;
  final bool hasMore;
  final String? nextCursor;
}

class ResolvedCard {
  const ResolvedCard({required this.card, required this.channel, required this.context, required this.expiresAt});
  final ContactCard card;
  final ContactCardChannel channel;
  final ContactCardContext context;
  final DateTime expiresAt;
}

class AddToContactsResult {
  const AddToContactsResult({required this.contactId, required this.alreadyExisted});
  final String contactId;
  final bool alreadyExisted;
}
