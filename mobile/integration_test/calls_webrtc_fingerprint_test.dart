import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:integration_test/integration_test.dart';
import 'package:inone_mobile/core/calls/dtls_fingerprint.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'native WebRTC exposes the peer-connection SDP fingerprint on Android and iOS',
    (_) async {
      RTCPeerConnection? offerer;
      RTCPeerConnection? verifier;
      RTCDataChannel? channel;

      try {
        offerer = await createPeerConnection({
          'iceServers': <Map<String, dynamic>>[],
          'sdpSemantics': 'unified-plan',
        });
        verifier = await createPeerConnection({
          'iceServers': <Map<String, dynamic>>[],
          'sdpSemantics': 'unified-plan',
        });
        channel = await offerer.createDataChannel(
          'inone-dtls-fingerprint-probe',
          RTCDataChannelInit(),
        );

        final offer = await offerer.createOffer();
        await offerer.setLocalDescription(offer);

        // Read the description back from the native peer connection, not
        // from the pre-application createOffer() object.
        final appliedLocal = await offerer.getLocalDescription();
        expect(appliedLocal, isNotNull);
        expect(appliedLocal!.sdp, isNotNull);
        final localFingerprint = DtlsFingerprint.parse(appliedLocal.sdp!);

        await verifier.setRemoteDescription(appliedLocal);
        final appliedRemote = await verifier.getRemoteDescription();
        expect(appliedRemote, isNotNull);
        expect(appliedRemote!.sdp, isNotNull);

        expect(
          DtlsFingerprint.requireMatch(
            sdp: appliedRemote.sdp!,
            expected: localFingerprint,
          ),
          localFingerprint,
        );
      } finally {
        try {
          await channel?.close();
        } catch (_) {
          // Continue releasing the peer connections.
        }
        try {
          await offerer?.close();
        } catch (_) {
          // Continue releasing the peer connections.
        }
        try {
          await verifier?.close();
        } catch (_) {
          // Continue releasing the peer connections.
        }
        try {
          await offerer?.dispose();
        } catch (_) {
          // The native peer connection may already be disposed.
        }
        try {
          await verifier?.dispose();
        } catch (_) {
          // The native peer connection may already be disposed.
        }
      }
    },
  );
}
