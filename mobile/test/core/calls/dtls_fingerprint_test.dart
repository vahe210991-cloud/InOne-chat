import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/calls/dtls_fingerprint.dart';

const fingerprint = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:'
    'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';

String sdp({
  String sessionAttributes = '',
  String audioAttributes = '',
  String videoAttributes = '',
  String audioPort = '9',
  String videoPort = '9',
  String audioProtocol = 'UDP/TLS/RTP/SAVPF',
}) => '''
v=0
o=- 1 1 IN IP4 127.0.0.1
s=-
t=0 0
$sessionAttributes
m=audio $audioPort $audioProtocol 111
$audioAttributes
m=video $videoPort UDP/TLS/RTP/SAVPF 96
$videoAttributes
'''.replaceAll('\n', '\r\n');

void main() {
  group('DtlsFingerprint.parse', () {
    test('inherits a session-level fingerprint for all active media sections', () {
      final parsed = DtlsFingerprint.parse(
        sdp(sessionAttributes: 'a=fingerprint:sha-256 $fingerprint'),
      );

      expect(parsed.algorithm, 'sha-256');
      expect(parsed.value, fingerprint);
    });

    test('accepts the same media-level fingerprint on audio and video', () {
      final parsed = DtlsFingerprint.parse(sdp(
        audioAttributes: 'a=fingerprint:sha-256 $fingerprint',
        videoAttributes: 'a=fingerprint:sha-256 $fingerprint',
      ));

      expect(parsed, const DtlsFingerprint(
        algorithm: 'sha-256',
        value: fingerprint,
      ));
    });

    test('media-level fingerprint overrides the session-level value', () {
      const other = '11:22:33:44:55:66:77:88';
      final parsed = DtlsFingerprint.parse(sdp(
        sessionAttributes: 'a=fingerprint:sha-256 $fingerprint',
        audioAttributes: 'a=fingerprint:sha-256 $other',
        videoAttributes: 'a=fingerprint:sha-256 $other',
      ));

      expect(parsed.value, other);
    });

    test('normalizes algorithm and hexadecimal casing', () {
      final parsed = DtlsFingerprint.parse(sdp(
        sessionAttributes: 'a=fingerprint:SHA-256 ${fingerprint.toLowerCase()}',
      ));

      expect(parsed.algorithm, 'sha-256');
      expect(parsed.value, fingerprint);
    });

    test('ignores an inactive media section without a fingerprint', () {
      final parsed = DtlsFingerprint.parse(sdp(
        sessionAttributes: 'a=fingerprint:sha-256 $fingerprint',
        videoPort: '0',
      ));

      expect(parsed.value, fingerprint);
    });

    test('accepts LF line endings as well as CRLF', () {
      final value = sdp(
        sessionAttributes: 'a=fingerprint:sha-256 $fingerprint',
      ).replaceAll('\r\n', '\n');

      expect(DtlsFingerprint.parse(value).value, fingerprint);
    });

    test('requires the expected signed fingerprint to match exactly', () {
      final expected = const DtlsFingerprint(
        algorithm: 'sha-256',
        value: fingerprint,
      );

      expect(
        DtlsFingerprint.requireMatch(
          sdp: sdp(sessionAttributes: 'a=fingerprint:sha-256 $fingerprint'),
          expected: expected,
        ),
        expected,
      );

      expect(
        () => DtlsFingerprint.requireMatch(
          sdp: sdp(sessionAttributes: 'a=fingerprint:sha-256 11:22:33:44'),
          expected: expected,
        ),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });
  });

  group('DtlsFingerprint.parse rejects ambiguous or malformed SDP', () {
    test('rejects missing fingerprint', () {
      expect(
        () => DtlsFingerprint.parse(sdp()),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects malformed fingerprint hex', () {
      expect(
        () => DtlsFingerprint.parse(
          sdp(sessionAttributes: 'a=fingerprint:sha-256 AA:BB:GGG'),
        ),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects multiple fingerprints for one transport', () {
      expect(
        () => DtlsFingerprint.parse(sdp(
          sessionAttributes: 'a=fingerprint:sha-256 $fingerprint\n'
              'a=fingerprint:sha-384 11:22:33:44',
        )),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects different fingerprints across active transports', () {
      expect(
        () => DtlsFingerprint.parse(sdp(
          audioAttributes: 'a=fingerprint:sha-256 $fingerprint',
          videoAttributes: 'a=fingerprint:sha-256 11:22:33:44',
        )),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects duplicate fingerprint attributes', () {
      expect(
        () => DtlsFingerprint.parse(sdp(
          sessionAttributes: 'a=fingerprint:sha-256 $fingerprint\n'
              'a=fingerprint:sha-256 $fingerprint',
        )),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects malformed fingerprint attribute syntax', () {
      expect(
        () => DtlsFingerprint.parse(
          sdp(sessionAttributes: 'a=fingerprint sha-256 $fingerprint'),
        ),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects active audio without DTLS', () {
      expect(
        () => DtlsFingerprint.parse(sdp(audioProtocol: 'RTP/AVP')),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects CR-only line endings', () {
      expect(
        () => DtlsFingerprint.parse(
          sdp(sessionAttributes: 'a=fingerprint:sha-256 $fingerprint')
              .replaceAll('\\r\\n', '\\r'),
        ),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects control characters in SDP', () {
      expect(
        () => DtlsFingerprint.parse(
          sdp(sessionAttributes: 'a=fingerprint:sha-256 $fingerprint\\u0000'),
        ),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects SDP above the parser size limit', () {
      expect(
        () => DtlsFingerprint.parse(List<String>.filled(64 * 1024 + 1, 'x').join()),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects malformed media sections', () {
      expect(
        () => DtlsFingerprint.parse('v=0\\r\\nm=audio 9 UDP/TLS/RTP/SAVPF\\r\\n'),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });

    test('rejects SDP with no media sections', () {
      expect(
        () => DtlsFingerprint.parse('v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\n'),
        throwsA(isA<DtlsFingerprintException>()),
      );
    });
  });
}
