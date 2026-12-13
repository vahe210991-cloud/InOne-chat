// Presentation logic with no Flutter dependency.
import '../domain/contact_card.dart';
import '../domain/contact_card_failure.dart';

enum InOneContactCardMode { interactive, preview, exchange }
enum CardActionKind { addToContacts, openProfile, openWebsite, saveToDeviceContacts }

List<CardActionKind> resolveCardActions(ContactCard card, {required InOneContactCardMode mode}) {
  if (mode != InOneContactCardMode.interactive) return const [];
  final v = card.viewer;
  if (v.isOwner) return const [];
  if (card.subject == null) {
    return v.canSaveToDeviceContacts ? const [CardActionKind.saveToDeviceContacts] : const [];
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

String initialsOf(String displayName) {
  final letters = displayName.trim().split(RegExp(r'\s+')).map(_firstLetter).where((l) => l.isNotEmpty).toList();
  if (letters.isEmpty) return '?';
  if (letters.length == 1) return letters.first;
  return letters.first + letters.last;
}

String displayValueOf(ContactMethod m) {
  if (m.type != ContactMethodType.website) return m.value;
  var v = m.value.trim().replaceFirst(RegExp(r'^https?://', caseSensitive: false), '');
  if (v.endsWith('/')) v = v.substring(0, v.length - 1);
  return v.isEmpty ? m.value : v;
}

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
  const ContactCardViewModel(this.card, {this.expanded = false, this.maxVisibleContacts = 4});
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
  bool get showsIdentifiers => card.kind == ContactCardKind.personal && (card.inoneId != null || card.username != null);
  String? get caption => card.kind == ContactCardKind.business ? card.headline : null;
  String? get meta => card.kind == ContactCardKind.business ? card.organizationName : null;
}

enum ContactCardScreenState { loading, content, empty, unavailable, offline, featureDisabled, rateLimited, unauthorized, notConfigured, error }

ContactCardScreenState screenStateForFailure(Object failure) => switch (failure) {
  ContactCardUnavailable() => ContactCardScreenState.unavailable,
  ContactCardNetworkFailure() => ContactCardScreenState.offline,
  ContactCardFeatureDisabled() => ContactCardScreenState.featureDisabled,
  ContactCardRateLimited() => ContactCardScreenState.rateLimited,
  ContactCardUnauthorized() => ContactCardScreenState.unauthorized,
  ContactCardNotConfigured() => ContactCardScreenState.notConfigured,
  _ => ContactCardScreenState.error,
};
