// Reads what a QR code, an NFC tag, a link or a Bluetooth payload contains.
// Pure Dart.

final RegExp _tokenPattern = RegExp(r'^[A-Za-z0-9_-]{22,256}$');
final RegExp _issuedTokenPattern = RegExp(r'^[A-Za-z0-9_-]{22,128}$');

/// True when [s] has the shape of a share token (base64url, 22-256 chars).
bool isPlausibleShareToken(String s) => _tokenPattern.hasMatch(s);

/// The shape of a token the backend issues (base64url, 22-128 chars).
bool isPlausibleIssuedToken(String s) => _issuedTokenPattern.hasMatch(s);

class ContactCardLinkParser {
  /// [allowedHosts]: the canonical host(s) of the app's contact-card links.
  /// A link on any other host is never accepted (no arbitrary host, no redirect).
  ContactCardLinkParser({required Set<String> allowedHosts})
      : allowedHosts = {for (final h in allowedHosts) h.toLowerCase()};

  final Set<String> allowedHosts;

  /// The token from `https://<allowed host>/c/<token>`; null for anything else.
  /// With [allowQueryAndFragment] false a link that carries a query or a
  /// fragment is rejected (use that for links the server issues).
  String? tokenFromLink(String link, {bool allowQueryAndFragment = true}) {
    final p = link.trim();
    if (p.isEmpty || p.length > 2048) return null;
    final uri = Uri.tryParse(p);
    if (uri == null || uri.scheme != 'https' || uri.userInfo.isNotEmpty) return null;
    if (uri.hasPort && uri.port != 443) return null;
    if (!allowedHosts.contains(uri.host.toLowerCase())) return null;
    if (!allowQueryAndFragment && (uri.hasQuery || uri.hasFragment)) return null;
    final segments = [...uri.pathSegments];
    if (segments.isNotEmpty && segments.last.isEmpty) segments.removeLast();
    if (segments.length != 2 || segments[0] != 'c') return null;
    return isPlausibleShareToken(segments[1]) ? segments[1] : null;
  }

  /// Returns the share token from a scanned/received payload: a canonical link
  /// or a bare token. Null for anything else. Never throws.
  String? extractToken(String payload) {
    final p = payload.trim();
    if (p.isEmpty || p.length > 2048) return null;
    if (!p.contains('://')) return isPlausibleShareToken(p) ? p : null;
    return tokenFromLink(p);
  }
}
