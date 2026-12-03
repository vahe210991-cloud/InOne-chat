// Text hygiene for data that comes from other people (cards, vCards).
// Pure Dart: no Flutter imports.

bool _isSpaceLike(int r) =>
    r == 0x20 ||
    (r >= 0x09 && r <= 0x0D) ||
    r == 0xA0 ||
    r == 0x1680 ||
    (r >= 0x2000 && r <= 0x200A) ||
    r == 0x2028 ||
    r == 0x2029 ||
    r == 0x202F ||
    r == 0x205F ||
    r == 0x3000;

bool _isInvisibleOrControl(int r) =>
    r < 0x20 ||
    (r >= 0x7F && r <= 0x9F) ||
    (r >= 0xD800 && r <= 0xDFFF) ||
    r == 0x061C ||
    r == 0x180E ||
    (r >= 0x200B && r <= 0x200F) ||
    (r >= 0x202A && r <= 0x202E) ||
    (r >= 0x2060 && r <= 0x206F) ||
    r == 0xFEFF ||
    (r >= 0xFFF9 && r <= 0xFFFB);

/// Cleans a string that came from another user.
///
/// Removes control characters, bidi override/isolate characters (U+202A-202E,
/// U+2066-2069) and zero-width characters, turns any run of whitespace
/// (including newlines) into one space, trims, and cuts to [maxLength] code points.
String sanitizeCardText(String input, {int maxLength = 200}) {
  final out = <int>[];
  var pendingSpace = false;
  for (final r in input.runes) {
    if (_isSpaceLike(r)) {
      pendingSpace = out.isNotEmpty;
      continue;
    }
    if (_isInvisibleOrControl(r)) continue;
    if (pendingSpace) {
      if (out.length >= maxLength) break;
      out.add(0x20);
      pendingSpace = false;
    }
    if (out.length >= maxLength) break;
    out.add(r);
  }
  while (out.isNotEmpty && out.last == 0x20) {
    out.removeLast();
  }
  return String.fromCharCodes(out);
}

final RegExp _whitespace = RegExp(r'\s');
final RegExp _emailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');
final RegExp _hasScheme = RegExp(r'^[A-Za-z][A-Za-z0-9+.-]*:');

/// Returns the Uri only for a plain https URL with a host and no credentials.
Uri? safeHttpsUri(String? raw) {
  if (raw == null) return null;
  final v = raw.trim();
  if (v.isEmpty || v.length > 2048 || _whitespace.hasMatch(v)) return null;
  final u = Uri.tryParse(v);
  if (u == null || u.scheme != 'https' || u.host.isEmpty || u.userInfo.isNotEmpty) {
    return null;
  }
  return u;
}

bool looksLikeEmail(String s) => s.length <= 254 && _emailPattern.hasMatch(s);

/// "araratgroup.am" or "https://araratgroup.am/x" become a launchable http(s) Uri.
/// Anything with another scheme (javascript:, file:, ...) or credentials is rejected.
Uri? httpUriFromWebsite(String raw) {
  final v = raw.trim();
  if (v.isEmpty || v.length > 2048 || _whitespace.hasMatch(v)) return null;
  final candidate = _hasScheme.hasMatch(v) ? v : 'https://$v';
  final u = Uri.tryParse(candidate);
  if (u == null ||
      (u.scheme != 'https' && u.scheme != 'http') ||
      u.host.isEmpty ||
      u.userInfo.isNotEmpty) {
    return null;
  }
  return u;
}
