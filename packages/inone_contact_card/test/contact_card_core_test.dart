import 'dart:convert';\n\nimport 'package:flutter_test/flutter_test.dart';
import 'package:inone_contact_card/inone_contact_card.dart';

void main() {
  test('vCard import is not an InOne subject and exposes only device-save action', () {
    final card = const VCardParser().parse('''
BEGIN:VCARD
VERSION:3.0
FN:Imported Person
TEL;TYPE=WORK:+374 91 123456
EMAIL:person@example.test
END:VCARD
''');
    expect(card, isNotNull);
    expect(card!.subject, isNull);
    expect(
      resolveCardActions(card, mode: InOneContactCardMode.interactive),
      [CardActionKind.saveToDeviceContacts],
    );
    expect(card.viewer.canAddToContacts, isFalse);
  });

  test('vCard parser bounds input and rejects incomplete records', () {
    const parser = VCardParser();
    expect(parser.parse('BEGIN:VCARD\nFN:No end'), isNull);
    expect(parser.parse(List<String>.filled(65537, 'x').join()), isNull);
    expect(parser.parse('BEGIN:VCARD\nEND:VCARD'), isNull);
  });

  test('vCard export excludes internal identifiers and folds long UTF-8 lines', () {
    const card = ContactCard(
      kind: ContactCardKind.personal,
      subject: SubjectRef(type: ContactSubjectType.user, id: 'internal-user-id'),
      displayName: 'Արամ Սարգսյան',
      inoneId: 'private-inone-id',
      username: 'private-handle',
      description: 'A long public description',
      contacts: [ContactMethod(type: ContactMethodType.email, value: 'aram@example.test')],
    );
    final vcard = const VCardWriter().write(card);
    expect(vcard, contains('FN:Արամ Սարգսյան'));
    expect(vcard, contains('EMAIL;TYPE=INTERNET:aram@example.test'));
    expect(vcard, isNot(contains('internal-user-id')));
    expect(vcard, isNot(contains('private-inone-id')));
    expect(vcard, isNot(contains('private-handle')));
    for (final line in vcard.split('\r\n')) {
      if (line.isNotEmpty) expect(utf8.encode(line).length, lessThanOrEqualTo(75));
    }
  });

  test('share links accept only HTTPS canonical host and exact /c/token route', () {
    final token = List<String>.filled(43, 'A').join();
    final parser = ContactCardLinkParser(allowedHosts: {'links.inone.test'});
    expect(parser.extractToken(token), token);
    expect(parser.tokenFromLink('https://links.inone.test/c/$token'), token);
    expect(parser.tokenFromLink('https://links.inone.test/c/$token?x=1', allowQueryAndFragment: false), isNull);
    expect(parser.extractToken('http://links.inone.test/c/$token'), isNull);
    expect(parser.extractToken('https://evil.test/c/$token'), isNull);
    expect(parser.extractToken('https://links.inone.test/profile/$token'), isNull);
  });

  test('unknown sender can be added to contacts without granting message permission', () {
    const card = ContactCard(
      kind: ContactCardKind.personal,
      displayName: 'Unknown Sender',
      subject: SubjectRef(type: ContactSubjectType.user, id: 'opaque-user-id'),
      viewer: CardViewerState(canAddToContacts: true, canOpenProfile: true),
    );
    expect(
      resolveCardActions(card, mode: InOneContactCardMode.interactive),
      [CardActionKind.addToContacts, CardActionKind.openProfile],
    );
  });

  test('text sanitizer removes bidi controls and normalizes whitespace', () {
    expect(sanitizeCardText('Name\u202E\n  Value'), 'Name Value');
    expect(sanitizeCardText('  x  ', maxLength: 1), 'x');
  });

  test('unsafe website schemes and credential URLs are not launchable', () {
    expect(httpUriFromWebsite('javascript:alert(1)'), isNull);
    expect(httpUriFromWebsite('https://user:pass@example.test'), isNull);
    expect(httpUriFromWebsite('example.test')?.scheme, 'https');
  });
}
