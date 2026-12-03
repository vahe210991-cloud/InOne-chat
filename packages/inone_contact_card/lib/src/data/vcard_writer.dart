// Writes only visible card fields to a vCard 3.0 export. No internal IDs or share tokens.
import 'dart:convert';
import '../domain/contact_card.dart';
import '../domain/text_sanitizer.dart';

class VCardWriter {
  const VCardWriter();
  String write(ContactCard card) {
    final lines = <String>['BEGIN:VCARD', 'VERSION:3.0'];
    final name = sanitizeCardText(card.displayName, maxLength: 120);
    if (card.kind == ContactCardKind.organization) {
      lines.addAll(['N:;;;;', 'FN:${_esc(name)}', 'ORG:${_esc(name)}', 'X-ABShowAs:COMPANY']);
    } else {
      final cut = name.lastIndexOf(' ');
      final family = cut < 0 ? name : name.substring(cut + 1);
      final given = cut < 0 ? '' : name.substring(0, cut);
      lines.add('N:${_esc(family)};${_esc(given)};;;');
      lines.add('FN:${_esc(name)}');
      final org = card.organizationName;
      if (org != null && org.isNotEmpty) lines.add('ORG:${_esc(sanitizeCardText(org, maxLength: 120))}');
      final title = card.headline;
      if (title != null && title.isNotEmpty) lines.add('TITLE:${_esc(sanitizeCardText(title, maxLength: 120))}');
    }
    final note = card.description;
    if (note != null && note.isNotEmpty) lines.add('NOTE:${_esc(sanitizeCardText(note, maxLength: 280))}');
    for (final c in card.orderedContacts) {
      final work = c.label == ContactMethodLabel.work;
      final value = sanitizeCardText(c.value, maxLength: 200);
      if (value.isEmpty) continue;
      switch (c.type) {
        case ContactMethodType.phone: lines.add('TEL;TYPE=${work ? 'WORK,VOICE' : 'VOICE'}:${_esc(value)}');
        case ContactMethodType.email: lines.add('EMAIL;TYPE=INTERNET${work ? ',WORK' : ''}:${_esc(value)}');
        case ContactMethodType.website:
          final u = c.launchUri; if (u != null) lines.add('URL:${_esc(u.toString())}');
        case ContactMethodType.telegram:
          final u = c.launchUri; if (u != null) lines.add('X-SOCIALPROFILE;TYPE=telegram:${_esc(u.toString())}');
        case ContactMethodType.address: lines.add('ADR;TYPE=WORK:;;${_esc(value)};;;;');
      }
    }
    lines.add('END:VCARD');
    return '${lines.map(_fold).join('\r\n')}\r\n';
  }
  String _esc(String s) => s.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replaceAll(RegExp(r'\r\n|\r|\n'), '\\n');
  String _fold(String line) {
    if (utf8.encode(line).length <= 75) return line;
    final out = StringBuffer();
    var count = 0;
    for (final rune in line.runes) {
      final ch = String.fromCharCode(rune);
      final n = utf8.encode(ch).length;
      if (count + n > 75) { out.write('\r\n '); count = 1; }
      out.write(ch); count += n;
    }
    return out.toString();
  }
}
