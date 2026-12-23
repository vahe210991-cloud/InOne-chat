import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:integration_test/integration_test.dart';
import 'package:inone_mobile/core/calls/dtls_fingerprint.dart';

Future<T> _probeStep<T>(
  String label,
  Future<T> Function() operation,
) async {
  // Keep each native bridge call bounded so CI reports the exact operation
  // that stalls instead of spending the entire job timeout in flutter drive.
  // ignore: avoid_print
  print('IOS_WEBRTC_PROBE_START: $label');
  try {
    final result = await operation().timeout(const Duration(seconds: 60));
    // ignore: avoid_print
    print('IOS_WEBRTC_PROBE_OK: $label');
    return result;
  } catch (error, stackTrace) {
    // ignore: avoid_print
    print('IOS_WEBRTC_PROBE_FAILED: $label: $error\n$stackTrace');
    rethrow;
  }
}

Future<void> _cleanupStep(
  String label,
  Future<void> Function() operation,
) async {
  try {
    await operation().timeout(const Duration(seconds: 10));
    // ignore: avoid_print
    print('IOS_WEBRTC_PROBE_CLEANUP_OK: $label');
  } catch (error) {
    // ignore: avoid_print
    print('IOS_WEBRTC_PROBE_CLEANUP_FAILED: $label: $error');
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'native WebRTC exposes the peer-connection SDP fingerprint on Android and iOS',
    (_) async {
      RTCPeerConnection? offerer;
      RTCPeerConnection? verifier;
      RTCDataChannel? channel;

      try {
        offerer = await _probeStep(
          'create offerer peer connection',
          () => createPeerConnection({
            'iceServers': <Map<String, dynamic>>[],
            'sdpSemantics': 'unified-plan',
          }),
        );
        verifier = await _probeStep(
          'create verifier peer connection',
          () => createPeerConnection({
            'iceServers': <Map<String, dynamic>>[],
            'sdpSemantics': 'unified-plan',
          }),
        );
        channel = await _probeStep(
          'create data channel',
          () => offerer!.createDataChannel(
            'inone-dtls-fingerprint-probe',
            RTCDataChannelInit(),
          ),
        );

        final offer = await _probeStep(
          'create offer',
          () => offerer!.createOffer(),
        );
        await _probeStep(
          'apply local description',
          () => offerer!.setLocalDescription(offer),
        );

        // Read the description back from the native peer connection, not
        // from the pre-application createOffer() object.
        final appliedLocal = await _probeStep(
          'read applied local description',
          () => offerer!.getLocalDescription(),
        );
        expect(appliedLocal, isNotNull);
        expect(appliedLocal!.sdp, isNotNull);
        final localFingerprint = DtlsFingerprint.parse(appliedLocal.sdp!);

        await _probeStep(
          'apply remote description',
          () => verifier!.setRemoteDescription(appliedLocal),
        );
        final appliedRemote = await _probeStep(
          'read applied remote description',
          () => verifier!.getRemoteDescription(),
        );
        expect(appliedRemote, isNotNull);
        expect(appliedRemote!.sdp, isNotNull);

        expect(
          DtlsFingerprint.requireMatch(
            sdp: appliedRemote.sdp!,
            expected: localFingerprint,
          ),
          localFingerprint,
        );
        // ignore: avoid_print
        print('IOS_WEBRTC_PROBE_OK: fingerprint parity assertion');
      } finally {
        if (channel != null) {
          await _cleanupStep('close data channel', channel!.close);
        }
        if (offerer != null) {
          await _cleanupStep('close offerer', offerer!.close);
          await _cleanupStep('dispose offerer', offerer!.dispose);
        }
        if (verifier != null) {
          await _cleanupStep('close verifier', verifier!.close);
          await _cleanupStep('dispose verifier', verifier!.dispose);
        }
      }
    },
  );
}
