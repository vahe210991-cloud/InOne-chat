import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_contact_card/inone_contact_card.dart';
import 'package:inone_mobile/core/contact_card/inone_my_contact_card_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

const cardStrings = InOneContactCardStrings(
  addToContacts: 'Add to contacts',
  openProfile: 'Open profile',
  openWebsite: 'Website',
  saveToDeviceContacts: 'Save to phone',
  organization: 'Organization',
  phone: 'Phone',
  workPhone: 'Work phone',
  email: 'Email',
  workEmail: 'Work email',
  website: 'Website',
  address: 'Address',
  telegram: 'Telegram',
  moreTemplate: '{n} more',
  noContactData: 'No contact details',
  modeView: 'View',
  modeExchange: 'Exchange',
  receivedTemplate: 'Received · {channel}',
  channelQr: 'QR',
  channelNfc: 'NFC',
  channelLink: 'Link',
  channelBluetooth: 'Bluetooth',
  showQr: 'Show QR',
);

const screenStrings = ContactCardScreenStrings(
  title: 'My contact card',
  retry: 'Retry',
  unavailable: 'Card unavailable',
  offline: 'Offline',
  featureDisabled: 'Feature disabled',
  rateLimited: 'Try later',
  unauthorized: 'Sign in again',
  notConfigured: 'Complete your profile',
  error: 'Something went wrong',
);

class _Repository implements ContactCardRepository {
  _Repository(this.result);
  final Object result;

  @override
  Future<ContactCard> getMyCard({ContactCardContext context = ContactCardContext.personal, String? organizationId}) async {
    if (result is ContactCardFailure) throw result;
    return result as ContactCard;
  }

  @override
  Future<ContactCard> getSubjectCard({required SubjectRef subject, ContactCardContext context = ContactCardContext.personal, String? organizationId}) => throw UnimplementedError();
  @override
  Future<CreatedShare> createShare({required ContactCardContext context, required ContactCardChannel channel, String? organizationId, Duration? ttl, String? idempotencyKey}) => throw UnimplementedError();
  @override
  Future<SharesPage> listShares({ContactCardContext? context, String? organizationId, int limit = 20, String? cursor}) => throw UnimplementedError();
  @override
  Future<void> revokeShare(String shareId) => throw UnimplementedError();
  @override
  Future<ResolvedCard> resolveShare(String token) => throw UnimplementedError();
  @override
  Future<AddToContactsResult> addToContacts({required SubjectRef subject, required ContactAddSource source, String? idempotencyKey}) => throw UnimplementedError();
}

Widget _screen(Object result) => MaterialApp(
  theme: InOneTheme.light(),
  home: InOneMyContactCardScreen(
    repository: _Repository(result),
    cardStrings: cardStrings,
    screenStrings: screenStrings,
    iconBuilder: (_, __, size, color) => Icon(Icons.circle, size: size, color: color),
    avatarBuilder: (_, spec) => spec.fallback,
  ),
);

void main() {
  testWidgets('loads and renders the owner card in preview mode', (tester) async {
    const card = ContactCard(
      kind: ContactCardKind.personal,
      displayName: 'Արամ Սարգսյան',
      subject: SubjectRef(type: ContactSubjectType.user, id: 'opaque-user'),
      viewer: CardViewerState(isOwner: true),
      contacts: [ContactMethod(type: ContactMethodType.email, value: 'aram@example.test')],
    );
    await tester.pumpWidget(_screen(card));
    await tester.pumpAndSettle();
    expect(find.text('Արամ Սարգսյան'), findsOneWidget);
    expect(find.text('View'), findsOneWidget);
    expect(find.text('Add to contacts'), findsNothing);
  });

  testWidgets('maps disabled feature state to localized retry screen', (tester) async {
    await tester.pumpWidget(_screen(const ContactCardFeatureDisabled()));
    await tester.pumpAndSettle();
    expect(find.text('Feature disabled'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);
  });
}
