import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:inone_mobile/core/calls/dtls_fingerprint.dart';

Future<T> _step<T>(String label, Future<T> Function() operation) async {
  debugPrint('INONE_IOS_WEBRTC_START: $label');
  final value = await operation().timeout(const Duration(seconds: 60));
  debugPrint('INONE_IOS_WEBRTC_OK: $label');
  return value;
}

Future<void> _cleanup(String label, Future<void> Function() operation) async {
  try {
    await operation().timeout(const Duration(seconds: 10));
    debugPrint('INONE_IOS_WEBRTC_CLEANUP_OK: $label');
  } catch (error) {
    debugPrint('INONE_IOS_WEBRTC_CLEANUP_FAILED: $label: $error');
  }
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final resultFile = File(
    '${Directory.systemTemp.path}/inone-ios-webrtc-runtime-smoke.json',
  );
  RTCPeerConnection? offerer;
  RTCPeerConnection? verifier;
  RTCDataChannel? channel;
  var status = 'failed';
  String? fingerprint;
  String? failure;
  String? stack;

  try {
    runApp(const SizedBox.shrink());
    offerer = await _step(
      'create offerer peer connection',
      () => createPeerConnection({
        'iceServers': <Map<String, dynamic>>[],
        'sdpSemantics': 'unified-plan',
      }),
    );
    verifier = await _step(
      'create verifier peer connection',
      () => createPeerConnection({
        'iceServers': <Map<String, dynamic>>[],
        'sdpSemantics': 'unified-plan',
      }),
    );
    channel = await _step(
      'create data channel',
      () => offerer!.createDataChannel(
        'inone-dtls-fingerprint-probe',
        RTCDataChannelInit(),
      ),
    );
    final offer = await _step('create offer', () => offerer!.createOffer());
    await _step(
      'apply local description',
      () => offerer!.setLocalDescription(offer),
    );
    final local = await _step(
      'read applied local description',
      () => offerer!.getLocalDescription(),
    );
    final localDescription = local;
    if (localDescription == null || localDescription.sdp == null) {
      throw StateError('Native peer connection returned no local SDP');
    }
    final expected = DtlsFingerprint.parse(localDescription.sdp!);
    await _step(
      'apply remote description',
      () => verifier!.setRemoteDescription(localDescription),
    );
    final remote = await _step(
      'read applied remote description',
      () => verifier!.getRemoteDescription(),
    );
    final remoteDescription = remote;
    if (remoteDescription == null || remoteDescription.sdp == null) {
      throw StateError('Native peer connection returned no remote SDP');
    }
    final actual = DtlsFingerprint.requireMatch(
      sdp: remoteDescription.sdp!,
      expected: expected,
    );
    fingerprint = actual.toString();
    status = 'passed';
    debugPrint('INONE_IOS_WEBRTC_OK: fingerprint parity assertion');
  } catch (error, trace) {
    failure = error.toString();
    stack = trace.toString();
    debugPrint('INONE_IOS_WEBRTC_FAILED: $failure\n$stack');
  } finally {
    if (channel != null) await _cleanup('close data channel', channel.close);
    if (offerer != null) {
      await _cleanup('close offerer', offerer.close);
      await _cleanup('dispose offerer', offerer.dispose);
    }
    if (verifier != null) {
      await _cleanup('close verifier', verifier.close);
      await _cleanup('dispose verifier', verifier.dispose);
    }
  }

  await resultFile.writeAsString(jsonEncode({
    'status': status,
    'fingerprint': fingerprint,
    'failure': failure,
    'stack': stack,
  }));
  debugPrint('INONE_IOS_WEBRTC_RESULT: $status');
  exit(status == 'passed' ? 0 : 1);
}
