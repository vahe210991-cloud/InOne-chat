/// Strict extraction of the DTLS certificate fingerprint advertised by an SDP
/// description. This helper does not authenticate the SDP or the peer statement.
///
/// The caller must verify the signed endpoint statement first, compare its
/// fingerprint with [parse], and only then pass the SDP to setRemoteDescription.
final class DtlsFingerprint {
  const DtlsFingerprint({
    required this.algorithm,
    required this.value,
  });

  final String algorithm;
  final String value;

  static const int _maxSdpLength = 64 * 1024;
  static const String _fingerprintPrefix = 'a=fingerprint:';

  /// Extracts the single fingerprint shared by all active DTLS media sections.
  ///
  /// Media-level fingerprints override the session-level fingerprint as
  /// specified by SDP. Calls currently bind one DTLS identity; descriptions
  /// that negotiate different fingerprints for different transports fail
  /// closed and require a future multi-transport transcript contract.
  static DtlsFingerprint parse(String sdp) {
    if (sdp.isEmpty || sdp.length > _maxSdpLength) {
      throw const DtlsFingerprintException('invalid_sdp_size');
    }
    if (RegExp(r'[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]').hasMatch(sdp)) {
      throw const DtlsFingerprintException('invalid_sdp_control_character');
    }

    final normalized = sdp.replaceAll('\r\n', '\n');
    if (normalized.contains('\r')) {
      throw const DtlsFingerprintException('invalid_sdp_line_ending');
    }

    final sessionFingerprints = <DtlsFingerprint>[];
    final mediaSections = <_MediaSection>[];
    _MediaSection? current;

    for (final rawLine in normalized.split('\n')) {
      if (rawLine.isEmpty) continue;

      if (rawLine.startsWith('m=')) {
        current = _parseMediaSection(rawLine);
        mediaSections.add(current);
        continue;
      }

      if (rawLine.toLowerCase().startsWith('a=fingerprint')) {
        if (!rawLine.startsWith(_fingerprintPrefix)) {
          throw const DtlsFingerprintException('malformed_fingerprint_attribute');
        }
        final fingerprint = _parseFingerprint(rawLine.substring(_fingerprintPrefix.length));
        final target = current?.fingerprints ?? sessionFingerprints;
        if (target.contains(fingerprint)) {
          throw const DtlsFingerprintException('duplicate_fingerprint_attribute');
        }
        target.add(fingerprint);
      }
    }

    if (mediaSections.isEmpty) {
      throw const DtlsFingerprintException('missing_media_sections');
    }

    final effective = <DtlsFingerprint>{};
    var activeDtlsSections = 0;

    for (final section in mediaSections) {
      if (section.port == 0) continue;

      if (!section.isDtls) {
        if (section.media == 'audio' || section.media == 'video') {
          throw const DtlsFingerprintException('non_dtls_media_transport');
        }
        continue;
      }

      activeDtlsSections += 1;
      final fingerprints = section.fingerprints.isNotEmpty
          ? section.fingerprints
          : sessionFingerprints;

      if (fingerprints.isEmpty) {
        throw const DtlsFingerprintException('missing_fingerprint');
      }
      if (fingerprints.length != 1) {
        throw const DtlsFingerprintException('multiple_fingerprints_in_transport');
      }
      effective.add(fingerprints.single);
    }

    if (activeDtlsSections == 0) {
      throw const DtlsFingerprintException('missing_active_dtls_transport');
    }
    if (effective.length != 1) {
      throw const DtlsFingerprintException('multiple_dtls_transport_fingerprints');
    }

    return effective.single;
  }

  /// Parses SDP and fails if it does not match the already-authenticated value.
  static DtlsFingerprint requireMatch({
    required String sdp,
    required DtlsFingerprint expected,
  }) {
    final actual = parse(sdp);
    if (actual != expected) {
      throw const DtlsFingerprintException('fingerprint_mismatch');
    }
    return actual;
  }

  static _MediaSection _parseMediaSection(String line) {
    final fields = line.substring(2).trim().split(RegExp(r'\s+'));
    if (fields.length < 4 || fields[0].isEmpty) {
      throw const DtlsFingerprintException('malformed_media_section');
    }

    final portText = fields[1].split('/').first;
    final port = int.tryParse(portText);
    if (port == null || port < 0 || port > 65535) {
      throw const DtlsFingerprintException('invalid_media_port');
    }

    final protocol = fields[2].toLowerCase();
    final isDtls = protocol.contains('/tls/') ||
        protocol.contains('/dtls/') ||
        protocol == 'udp/tls' ||
        protocol == 'tcp/tls';

    return _MediaSection(
      media: fields[0].toLowerCase(),
      port: port,
      isDtls: isDtls,
    );
  }

  static DtlsFingerprint _parseFingerprint(String rawValue) {
    final fields = rawValue.trim().split(RegExp(r'\s+'));
    if (fields.length != 2) {
      throw const DtlsFingerprintException('malformed_fingerprint_attribute');
    }

    final algorithm = fields[0].toLowerCase();
    if (!RegExp(r'^[a-z0-9-]{1,32}$').hasMatch(algorithm)) {
      throw const DtlsFingerprintException('invalid_fingerprint_algorithm');
    }

    final octets = fields[1].split(':');
    if (octets.isEmpty ||
        octets.length > 128 ||
        octets.any((octet) => !RegExp(r'^[0-9a-fA-F]{2}$').hasMatch(octet))) {
      throw const DtlsFingerprintException('invalid_fingerprint_value');
    }

    return DtlsFingerprint(
      algorithm: algorithm,
      value: octets.map((octet) => octet.toUpperCase()).join(':'),
    );
  }

  @override
  bool operator ==(Object other) =>
      other is DtlsFingerprint &&
      other.algorithm == algorithm &&
      other.value == value;

  @override
  int get hashCode => Object.hash(algorithm, value);

  @override
  String toString() => '$algorithm $value';
}

final class DtlsFingerprintException implements Exception {
  const DtlsFingerprintException(this.code);

  final String code;

  @override
  String toString() => 'DtlsFingerprintException($code)';
}

final class _MediaSection {
  _MediaSection({
    required this.media,
    required this.port,
    required this.isDtls,
  });

  final String media;
  final int port;
  final bool isDtls;
  final List<DtlsFingerprint> fingerprints = [];
}
