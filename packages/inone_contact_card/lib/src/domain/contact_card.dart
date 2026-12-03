// Domain model of the InOne digital contact card. Pure Dart: no Flutter imports.

import 'text_sanitizer.dart';

/// One geometry, three contents.
enum ContactCardKind { personal, business, organization }

/// Who the card describes.
enum ContactSubjectType { user, organization }

/// Contact method kinds. The enum order IS the display order on a card.
enum ContactMethodType { phone, email, website, telegram, address }

/// Qualifier that switches the visible label ("Work phone", "General email").
enum ContactMethodLabel { work, general, personal }

/// How a card is handed over.
enum ContactCardChannel { qr, nfc, link, bluetooth }

/// Which of the caller's own cards is meant.
enum ContactCardContext { personal, business, organization }

class SubjectRef {
  const SubjectRef({required this.type, required this.id});

  final ContactSubjectType type;
  final String id;

  @override
  bool operator ==(Object other) =>
      other is SubjectRef && other.type == type && other.id == id;

  @override
  int get hashCode => Object.hash(type, id);

  // Ids are not printed: they must not reach logs.
  @override
  String toString() => 'SubjectRef(${type.name})';
}

class ContactMethod {
  const ContactMethod({required this.type, required this.value, this.label});

  final ContactMethodType type;
  final String value;
  final ContactMethodLabel? label;

  /// A Uri that is safe to hand to a launcher, or null. Only tel:, mailto: and
  /// http(s): are ever produced; addresses are not launchable here.
  Uri? get launchUri {
    switch (type) {
      case ContactMethodType.phone:
        final hasPlus = value.trimLeft().startsWith('+');
        final digits = value.replaceAll(RegExp(r'[^0-9]'), '');
        if (digits.length < 5 || digits.length > 15) return null;
        return Uri(scheme: 'tel', path: hasPlus ? '+$digits' : digits);
      case ContactMethodType.email:
        final v = value.trim();
        if (!looksLikeEmail(v)) return null;
        return Uri(scheme: 'mailto', path: v);
      case ContactMethodType.website:
        return httpUriFromWebsite(value);
      case ContactMethodType.telegram:
        final v = value.trim();
        final handle = v.startsWith('@') ? v.substring(1) : v;
        if (RegExp(r'^[A-Za-z0-9_]{3,64}$').hasMatch(handle)) {
          return Uri.https('t.me', '/$handle');
        }
        final u = safeHttpsUri(v);
        if (u != null && (u.host == 't.me' || u.host == 'telegram.me')) return u;
        return null;
      case ContactMethodType.address:
        return null;
    }
  }

  @override
  bool operator ==(Object other) =>
      other is ContactMethod &&
      other.type == type &&
      other.value == value &&
      other.label == label;

  @override
  int get hashCode => Object.hash(type, value, label);

  // The value is personal data: it is not printed.
  @override
  String toString() => 'ContactMethod(${type.name})';
}

/// What the viewer may do with a card. The UI picks buttons only from this.
class CardViewerState {
  const CardViewerState({
    this.isOwner = false,
    this.inContacts = false,
    this.contactId,
    this.canAddToContacts = false,
    this.canOpenProfile = false,
    this.canSaveToDeviceContacts = false,
  });

  /// A card that came from a vCard file. It is not an InOne subject: it can be
  /// saved to the phone's address book, but never "added to InOne contacts" and
  /// never sent to the backend.
  static const CardViewerState imported = CardViewerState(canSaveToDeviceContacts: true);

  final bool isOwner;
  final bool inContacts;
  final String? contactId;
  final bool canAddToContacts;
  final bool canOpenProfile;

  /// Only meaningful for cards without a [ContactCard.subject] (imported ones).
  final bool canSaveToDeviceContacts;
}

class ContactCard {
  const ContactCard({
    required this.kind,
    required this.displayName,
    this.subject,
    this.avatarUrl,
    this.username,
    this.inoneId,
    this.headline,
    this.organizationName,
    this.description,
    this.contacts = const <ContactMethod>[],
    this.viewer = const CardViewerState(),
    this.updatedAt,
  });

  final ContactCardKind kind;

  /// Null for cards built from a vCard file.
  final SubjectRef? subject;
  final String displayName;
  final String? avatarUrl;
  final String? username;
  final String? inoneId;

  /// Business cards: the position.
  final String? headline;

  /// Business cards: the employer.
  final String? organizationName;
  final String? description;
  final List<ContactMethod> contacts;
  final CardViewerState viewer;
  final DateTime? updatedAt;

  /// Contacts in the fixed display order (phone, email, website, telegram,
  /// address). Equal types keep the order the server gave.
  List<ContactMethod> get orderedContacts {
    final indexed = <(int, ContactMethod)>[
      for (var i = 0; i < contacts.length; i++) (i, contacts[i]),
    ];
    indexed.sort((a, b) {
      final byType = a.$2.type.index.compareTo(b.$2.type.index);
      return byType != 0 ? byType : a.$1.compareTo(b.$1);
    });
    return <ContactMethod>[for (final e in indexed) e.$2];
  }

  bool get hasWebsite => contacts.any(
        (c) => c.type == ContactMethodType.website && c.launchUri != null,
      );

  /// First launchable website, if any.
  Uri? get websiteUri {
    for (final c in orderedContacts) {
      if (c.type == ContactMethodType.website) {
        final u = c.launchUri;
        if (u != null) return u;
      }
    }
    return null;
  }

  // Name and contact values are personal data: only the kind is printed.
  @override
  String toString() => 'ContactCard(${kind.name})';
}
