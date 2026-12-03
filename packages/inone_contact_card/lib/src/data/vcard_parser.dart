// Reads a vCard (.vcf, versions 3.0 and 4.0, basic 2.1) into a ContactCard.
// Pure Dart. The input is untrusted, bounded, sanitized, and never sent to the backend.
import '../domain/contact_card.dart';
import '../domain/text_sanitizer.dart';

class _Prop {
  _Prop(this.name, this.params, this.value);
  final String name;
  final Map<String, List<String>> params;
  final String value;
  bool hasType(String t) => (params['TYPE'] ?? const <String>[]).contains(t);
}

class VCardParser {
  const VCardParser();
  static const int maxInputLength = 64 * 1024;
  static const int maxContacts = 12;

  ContactCard? parse(String input) {
    if (input.isEmpty || input.length > maxInputLength) return null;
    final text = input.replaceAll('\r\n', '\n').replaceAll('\r', '\n').replaceAll(RegExp(r'\n[ \t]'), '');
    var inside = false;
    var done = false;
    final props = <_Prop>[];
    for (final raw in text.split('\n')) {
      final line = raw.trimRight();
      if (line.isEmpty) continue;
      final upper = line.toUpperCase();
      if (!inside) { if (upper == 'BEGIN:VCARD') inside = true; continue; }
      if (upper == 'END:VCARD') { done = true; break; }
      final p = _parseLine(line);
      if (p != null) props.add(p);
    }
    if (!done) return null;
    return _build(props);
  }

  _Prop? _parseLine(String line) {
    final colon = line.indexOf(':');
    if (colon <= 0) return null;
    final parts = line.substring(0, colon).split(';');
    var name = parts.first.toUpperCase();
    final dot = name.lastIndexOf('.');
    if (dot >= 0) name = name.substring(dot + 1);
    final params = <String, List<String>>{};
    for (final seg in parts.skip(1)) {
      final eq = seg.indexOf('=');
      if (eq < 0) {
        (params['TYPE'] ??= <String>[]).add(seg.toUpperCase());
      } else {
        final key = seg.substring(0, eq).toUpperCase();
        final values = seg.substring(eq + 1).split(',').map((e) => e.replaceAll('"', '').toUpperCase());
        (params[key] ??= <String>[]).addAll(values);
      }
    }
    return _Prop(name, params, line.substring(colon + 1));
  }

  String _unescape(String s) => s.replaceAllMapped(RegExp(r'\\([nN,;\\])'), (m) {
    final c = m[1]!;
    return (c == 'n' || c == 'N') ? ' ' : c;
  });

  List<String> _structured(String v) => v.split(RegExp(r'(?<!\\);')).map(_unescape).toList();

  ContactCard? _build(List<_Prop> props) {
    String? fn, org, title, note, address;
    List<String>? n;
    final contacts = <ContactMethod>[];
    for (final p in props) {
      switch (p.name) {
        case 'FN': fn ??= _unescape(p.value);
        case 'N': n ??= _structured(p.value);
        case 'ORG': org ??= _structured(p.value).first;
        case 'TITLE': title ??= _unescape(p.value);
        case 'NOTE': note ??= _unescape(p.value);
        case 'TEL':
          final c = _phone(p); if (c != null) contacts.add(c);
        case 'EMAIL':
          final c = _email(p); if (c != null) contacts.add(c);
        case 'URL':
          final c = _website(p); if (c != null) contacts.add(c);
        case 'ADR': address ??= _address(p);
        case 'X-SOCIALPROFILE':
          final c = _telegram(p); if (c != null) contacts.add(c);
      }
    }
    if (address != null) contacts.add(ContactMethod(type: ContactMethodType.address, value: address));
    var name = fn == null ? '' : sanitizeCardText(fn, maxLength: 120);
    if (name.isEmpty && n != null) {
      final parts = <String>[if (n.length > 1) n[1], if (n.length > 2) n[2], n[0]]
          .map((e) => sanitizeCardText(e, maxLength: 60)).where((e) => e.isNotEmpty);
      name = parts.join(' ');
    }
    if (name.isEmpty) return null;
    final orgClean = org == null ? '' : sanitizeCardText(org, maxLength: 120);
    final titleClean = title == null ? '' : sanitizeCardText(title, maxLength: 120);
    final business = orgClean.isNotEmpty || titleClean.isNotEmpty;
    final noteClean = note == null ? '' : sanitizeCardText(note, maxLength: 280);
    return ContactCard(
      kind: business ? ContactCardKind.business : ContactCardKind.personal,
      displayName: name,
      headline: titleClean.isEmpty ? null : titleClean,
      organizationName: orgClean.isEmpty ? null : orgClean,
      description: !business && noteClean.isNotEmpty ? noteClean : null,
      contacts: contacts.take(maxContacts).toList(growable: false),
      viewer: CardViewerState.imported,
    );
  }

  ContactMethod? _phone(_Prop p) {
    var v = sanitizeCardText(_unescape(p.value), maxLength: 40).replaceFirst(RegExp(r'^tel:', caseSensitive: false), '');
    v = v.replaceAll(RegExp(r'[^0-9+()\- .]'), '').trim();
    final digits = v.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length < 5 || digits.length > 15) return null;
    return ContactMethod(type: ContactMethodType.phone, value: v, label: p.hasType('WORK') ? ContactMethodLabel.work : null);
  }
  ContactMethod? _email(_Prop p) {
    var v = sanitizeCardText(_unescape(p.value), maxLength: 200).replaceFirst(RegExp(r'^mailto:', caseSensitive: false), '');
    if (!looksLikeEmail(v)) return null;
    return ContactMethod(type: ContactMethodType.email, value: v, label: p.hasType('WORK') ? ContactMethodLabel.work : null);
  }
  ContactMethod? _telegram(_Prop p) {
    if (!p.hasType('TELEGRAM')) return null;
    var v = sanitizeCardText(_unescape(p.value), maxLength: 200);
    final u = safeHttpsUri(v);
    if (u != null && (u.host == 't.me' || u.host == 'telegram.me') && u.pathSegments.length == 1) v = '@${u.pathSegments.first}';
    final m = ContactMethod(type: ContactMethodType.telegram, value: v);
    return m.launchUri == null ? null : m;
  }
  ContactMethod? _website(_Prop p) {
    final v = sanitizeCardText(_unescape(p.value), maxLength: 200);
    if (httpUriFromWebsite(v) == null) return null;
    return ContactMethod(type: ContactMethodType.website, value: v, label: p.hasType('WORK') ? ContactMethodLabel.work : null);
  }
  String? _address(_Prop p) {
    final parts = _structured(p.value);
    final joined = parts.skip(2).map((e) => sanitizeCardText(e, maxLength: 80)).where((e) => e.isNotEmpty).join(', ');
    return joined.isEmpty ? null : sanitizeCardText(joined, maxLength: 200);
  }
}
