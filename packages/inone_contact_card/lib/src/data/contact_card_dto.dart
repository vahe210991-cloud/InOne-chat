// JSON -> domain. Pure Dart. Strict and defensive: the data comes from other people.
//
//  * required fields of the OpenAPI contract are required here (viewer, updatedAt, contacts, ...);
//  * unknown contact types are skipped, not fatal;
//  * IDs are opaque strings in the project's native format; they are never parsed or converted;
//  * every text is sanitized and length-limited; only https avatar URLs are kept;
//  * a share link must be on the canonical host and match its token.

import '../domain/contact_card.dart';
import '../domain/contact_card_failure.dart';
import '../domain/contact_card_share.dart';
import '../domain/text_sanitizer.dart';
import 'share_link_parser.dart';

const int _maxIdLength = 128;

Map<String, Object?> _asMap(Object? v, String what) {
  if (v is Map && v.keys.every((k) => k is String)) {
    return <String, Object?>{for (final e in v.entries) e.key as String: e.value};
  }
  throw ContactCardMalformedResponse('$what: object expected');
}

String? _optText(Map<String, Object?> m, String key, {required int max}) {
  final v = m[key];
  if (v is! String) return null;
  final s = sanitizeCardText(v, maxLength: max);
  return s.isEmpty ? null : s;
}

T? _enumOrNull<T extends Enum>(List<T> values, Object? raw) {
  if (raw is String) {
    for (final v in values) {
      if (v.name == raw) return v;
    }
  }
  return null;
}

T _enum<T extends Enum>(List<T> values, Object? raw, String what) {
  final v = _enumOrNull(values, raw);
  if (v == null) throw ContactCardMalformedResponse('$what: unknown value');
  return v;
}

bool _strictBool(Map<String, Object?> m, String key, String what) {
  final v = m[key];
  if (v is bool) return v;
  throw ContactCardMalformedResponse('$what.$key: boolean expected');
}

DateTime _requiredDate(Object? v, String what) {
  final d = v is String ? DateTime.tryParse(v) : null;
  if (d == null) throw ContactCardMalformedResponse('$what: date-time expected');
  return d;
}

bool _isSafeId(String v) =>
    v.isNotEmpty &&
    v.length <= _maxIdLength &&
    !v.runes.any((r) => r < 0x21 || (r >= 0x7F && r <= 0x9F));

String _requiredId(Object? v, String what) {
  if (v is String && _isSafeId(v)) return v;
  throw ContactCardMalformedResponse('$what: id expected');
}

String? _optId(Object? v) => v is String && _isSafeId(v) ? v : null;

SubjectRef _subject(Object? json) {
  final m = _asMap(json, 'subject');
  return SubjectRef(
    type: _enum(ContactSubjectType.values, m['type'], 'subject.type'),
    id: _requiredId(m['id'], 'subject.id'),
  );
}

CardViewerState _viewer(Object? json) {
  final m = _asMap(json, 'viewer');
  return CardViewerState(
    isOwner: _strictBool(m, 'isOwner', 'viewer'),
    inContacts: _strictBool(m, 'inContacts', 'viewer'),
    canAddToContacts: _strictBool(m, 'canAddToContacts', 'viewer'),
    canOpenProfile: _strictBool(m, 'canOpenProfile', 'viewer'),
    contactId: _optId(m['contactId']),
  );
}

ContactCard contactCardFromJson(Object? json) {
  final m = _asMap(json, 'card');
  final kind = _enum(ContactCardKind.values, m['kind'], 'kind');
  final subject = _subject(m['subject']);
  final expectedType = kind == ContactCardKind.organization
      ? ContactSubjectType.organization
      : ContactSubjectType.user;
  if (subject.type != expectedType) {
    throw const ContactCardMalformedResponse('subject does not match kind');
  }
  final name = _optText(m, 'displayName', max: 120);
  if (name == null) throw const ContactCardMalformedResponse('displayName missing');

  final rawContacts = m['contacts'];
  if (rawContacts is! List) throw const ContactCardMalformedResponse('contacts: array expected');
  final contacts = <ContactMethod>[];
  for (final item in rawContacts) {
    if (contacts.length >= 12) break;
    if (item is! Map || !item.keys.every((k) => k is String)) continue;
    final type = _enumOrNull(ContactMethodType.values, item['type']);
    final value = item['value'];
    if (type == null || value is! String) continue;
    final v = sanitizeCardText(value, maxLength: 200);
    if (v.isEmpty) continue;
    contacts.add(ContactMethod(
      type: type,
      value: v,
      label: _enumOrNull(ContactMethodLabel.values, item['label']),
    ));
  }

  final avatar = m['avatarUrl'];
  return ContactCard(
    kind: kind,
    subject: subject,
    displayName: name,
    avatarUrl: avatar is String ? safeHttpsUri(avatar)?.toString() : null,
    username: _optText(m, 'username', max: 64),
    inoneId: _optText(m, 'inoneId', max: 64),
    headline: _optText(m, 'headline', max: 120),
    organizationName: _optText(m, 'organizationName', max: 120),
    description: _optText(m, 'description', max: 280),
    contacts: List<ContactMethod>.unmodifiable(contacts),
    viewer: _viewer(m['viewer']),
    updatedAt: _requiredDate(m['updatedAt'], 'updatedAt'),
  );
}

ContactCardShare shareFromJson(Object? json) {
  final m = _asMap(json, 'share');
  return ContactCardShare(
    id: _requiredId(m['id'], 'share.id'),
    context: _enum(ContactCardContext.values, m['context'], 'share.context'),
    channel: _enum(ContactCardChannel.values, m['channel'], 'share.channel'),
    createdAt: _requiredDate(m['createdAt'], 'share.createdAt'),
    expiresAt: _requiredDate(m['expiresAt'], 'share.expiresAt'),
    organizationId: _optId(m['organizationId']),
  );
}

/// The token must have the issued shape, the link must be on the canonical host,
/// be exactly /c/{token} without query or fragment, and carry the SAME token.
CreatedShare createdShareFromJson(Object? json, {required ContactCardLinkParser linkParser}) {
  final m = _asMap(json, 'createdShare');
  final token = m['token'];
  final url = m['url'];
  if (token is! String || !isPlausibleIssuedToken(token)) {
    throw const ContactCardMalformedResponse('createdShare: token has the wrong shape');
  }
  if (url is! String) throw const ContactCardMalformedResponse('createdShare: url expected');
  final fromLink = linkParser.tokenFromLink(url, allowQueryAndFragment: false);
  if (fromLink == null || fromLink != token) {
    throw const ContactCardMalformedResponse('createdShare: url is not the canonical link of the token');
  }
  return CreatedShare(share: shareFromJson(m['share']), token: token, url: url.trim());
}

SharesPage sharesPageFromJson(Object? json) {
  final m = _asMap(json, 'sharesPage');
  final data = m['data'];
  if (data is! List) throw const ContactCardMalformedResponse('sharesPage: data expected');
  final pagination = _asMap(m['pagination'], 'pagination');
  final cursor = pagination['nextCursor'];
  return SharesPage(
    items: List<ContactCardShare>.unmodifiable(data.map(shareFromJson)),
    hasMore: _strictBool(pagination, 'hasMore', 'pagination'),
    nextCursor: cursor is String && cursor.isNotEmpty && cursor.length <= 512 ? cursor : null,
  );
}

ResolvedCard resolvedCardFromJson(Object? json) {
  final m = _asMap(json, 'resolved');
  final share = _asMap(m['share'], 'resolved.share');
  return ResolvedCard(
    card: contactCardFromJson(m['card']),
    channel: _enum(ContactCardChannel.values, share['channel'], 'share.channel'),
    context: _enum(ContactCardContext.values, share['context'], 'share.context'),
    expiresAt: _requiredDate(share['expiresAt'], 'share.expiresAt'),
  );
}

AddToContactsResult addToContactsResultFromJson(Object? json) {
  final m = _asMap(json, 'addToContacts');
  if (m['inContacts'] != true) {
    throw const ContactCardMalformedResponse('addToContacts: inContacts must be true');
  }
  return AddToContactsResult(
    contactId: _requiredId(m['contactId'], 'contactId'),
    alreadyExisted: _strictBool(m, 'alreadyExisted', 'addToContacts'),
  );
}

/// The shareId carried by a SHARE_TOKEN_ALREADY_ISSUED error (details.shareId), if any.
String? shareIdFromErrorDetails(Object? json) {
  if (json is Map) {
    final details = json['details'];
    if (details is Map) return _optId(details['shareId']);
  }
  return null;
}
