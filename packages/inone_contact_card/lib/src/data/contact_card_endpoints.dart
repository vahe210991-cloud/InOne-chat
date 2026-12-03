// Paths of the contact-card API. Pure Dart.
//
// If the backend mounts the routes under another path (or the contacts route
// already exists elsewhere), change it here: nothing else needs to change.

import '../domain/contact_card.dart';

class ContactCardEndpoints {
  const ContactCardEndpoints({
    this.base = '/contact-cards',
    this.contacts = '/contacts',
  });

  final String base;
  final String contacts;

  String get me => '$base/me';
  String get shares => '$base/shares';
  String share(String shareId) => '$base/shares/${Uri.encodeComponent(shareId)}';
  String get resolve => '$base/resolve';
  String subject(SubjectRef s) =>
      '$base/subjects/${s.type.name}/${Uri.encodeComponent(s.id)}';
  String contact(SubjectRef s) =>
      '$contacts/${s.type.name}/${Uri.encodeComponent(s.id)}';
}
