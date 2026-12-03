// Presentation logic with no Flutter dependency, so it can be tested and reused.

import '../domain/contact_card.dart';
import '../domain/contact_card_failure.dart';

/// How the card is used on the current screen.
///  * interactive: a received or opened card, with action buttons;
///  * preview: "how others see me", no buttons;
///  * exchange: my card while handing it over, no buttons (the exchange panel is outside the card).
enum InOneContactCardMode { interactive, preview, exchange }

enum CardActionKind { addToContacts, openProfile, openWebsite, saveToDeviceContacts }

/// The buttons a card shows, chosen only from card.viewer. At most two; the
/// first is the primary one.
List<CardActionKind> resolveCardActions(
  ContactCard card, {
  required InOneContactCardMode mode,
}) {
  if (mode != InOneContactCardMode.interactive) return const <CardActionKind>[];
  final v = card.viewer;
  if (v.isOwner) return const <CardActionKind>[];

  // A card without a subject came from a vCard file. It is not an InOne subject:
  // it can never be added to InOne contacts, opened as a profile, or sent to the
  // backend. The only action is saving it to the phone's address book.
  if (card.subject == null) {
    return v.canSaveToDeviceContacts
        ? const <CardActionKind>[CardActionKind.saveToDeviceContacts]
        : const <CardActionKind>[];
  }

  final isOrg = card.kind == ContactCardKind.organization;
  final CardActionKind? secondary = isOrg
      ? (card.hasWebsite ? CardActionKind.openWebsite : null)
      : (v.canOpenProfile ? CardActionKind.openProfile : null);

  final actions = <CardActionKind>[];
  if (!v.inContacts) {
    if (v.canAddToContacts) actions.add(CardActionKind.addToContacts);
    if (secondary != null) actions.add(secondary);
  } else if (secondary != null) {
    actions.add(secondary);
  }
  return actions.take(2).toList(growable: false);
}

final RegExp _letter = RegExp(r'\p{L}', unicode: true);

String _firstLetter(String word) {
  for (final r in word.runes) {
    final c = String.fromCharCode(r);
    if (_letter.hasMatch(c)) return c.toUpperCase();
  }
  return '';
}

/// "Արամ Սարգսյան" -> "ԱՍ", "Ararat Group" -> "AG", one word -> one letter.
String initialsOf(String displayName) {
  final letters = displayName
      .trim()
      .split(RegExp(r'\s+'))
      .map(_firstLetter)
      .where((l) => l.isNotEmpty)
      .toList();
  if (letters.isEmpty) return '?';
  if (letters.length == 1) return letters.first;
  return letters.first + letters.last;
}

/// The value as shown on the card: no scheme and no trailing slash for websites.
String displayValueOf(ContactMethod m) {
  if (m.type != ContactMethodType.website) return m.value;
  var v = m.value.trim();
  v = v.replaceFirst(RegExp(r'^https?://', caseSensitive: false), '');
  if (v.endsWith('/')) v = v.substring(0, v.length - 1);
  return v.isEmpty ? m.value : v;
}

/// Splits a value so that, when it does not fit, the START is cut with an
/// ellipsis and the END (the domain) always stays visible.
({String head, String tail}) splitForMiddleEllipsis(ContactMethod m) {
  final v = displayValueOf(m);
  switch (m.type) {
    case ContactMethodType.email:
      final at = v.lastIndexOf('@');
      if (at > 0) return (head: v.substring(0, at), tail: v.substring(at));
      return (head: v, tail: '');
    case ContactMethodType.website:
      if (v.length > 12) return (head: v.substring(0, v.length - 6), tail: v.substring(v.length - 6));
      return (head: v, tail: '');
    case ContactMethodType.phone:
    case ContactMethodType.telegram:
    case ContactMethodType.address:
      return (head: v, tail: '');
  }
}

class ContactCardViewModel {
  const ContactCardViewModel(
    this.card, {
    this.expanded = false,
    this.maxVisibleContacts = 4,
  });

  final ContactCard card;
  final bool expanded;
  final int maxVisibleContacts;

  String get initials => initialsOf(card.displayName);

  List<ContactMethod> get allContacts => card.orderedContacts;

  List<ContactMethod> get visibleContacts {
    final all = allContacts;
    if (expanded || all.length <= maxVisibleContacts) return all;
    return all.sublist(0, maxVisibleContacts);
  }

  int get hiddenContactsCount => allContacts.length - visibleContacts.length;

  /// InOne ID and @username pills: personal cards only.
  bool get showsIdentifiers =>
      card.kind == ContactCardKind.personal && (card.inoneId != null || card.username != null);

  /// Business: the position. (An organization card shows a fixed type label instead.)
  String? get caption => card.kind == ContactCardKind.business ? card.headline : null;

  /// Business: the employer.
  String? get meta => card.kind == ContactCardKind.business ? card.organizationName : null;
}

/// What a screen shows around the card.
enum ContactCardScreenState {
  loading,
  content,
  empty,
  unavailable,
  offline,
  featureDisabled,
  rateLimited,
  unauthorized,
  notConfigured,
  error,
}

/// Maps a failure thrown by the repository to the state a screen should show.
/// Authentication, authorization, rate limiting and network failure stay distinct.
ContactCardScreenState screenStateForFailure(Object failure) {
  return switch (failure) {
    ContactCardUnavailable() => ContactCardScreenState.unavailable,
    ContactCardNetworkFailure() => ContactCardScreenState.offline,
    ContactCardFeatureDisabled() => ContactCardScreenState.featureDisabled,
    ContactCardRateLimited() => ContactCardScreenState.rateLimited,
    ContactCardUnauthorized() => ContactCardScreenState.unauthorized,
    ContactCardNotConfigured() => ContactCardScreenState.notConfigured,
    _ => ContactCardScreenState.error,
  };
}
