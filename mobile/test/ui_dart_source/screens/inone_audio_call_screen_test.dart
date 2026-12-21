import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_beta1_flows.dart';
import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/network/api_exception.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_audio_call_screen.dart';

class _CallSecurityNotReadyRepositories extends InOneRepositories {
  _CallSecurityNotReadyRepositories(super.session);

  int transitionCalls = 0;

  @override
  Future<InOneAudioCall> startAudioCall(String roomId, String clientCallId) {
    return Future<InOneAudioCall>.error(const ApiException(
      code: 'call_security_not_ready',
      statusCode: 503,
      retryable: false,
    ));
  }

  @override
  Future<InOneAudioCall> transitionAudioCall(String callId, String action) {
    transitionCalls++;
    return Future<InOneAudioCall>.error(const ApiException(
      code: 'call_security_not_ready',
      statusCode: 503,
      retryable: false,
    ));
  }
}

void main() {
  testWidgets('outgoing call surface reports the security gate without hiding the screen', (tester) async {
    final repositories = _CallSecurityNotReadyRepositories(
      InOneSession(baseUrl: 'https://api.inone.invalid'),
    );

    await tester.pumpWidget(MaterialApp(
      home: InOneAudioCallScreen(
        repositories: repositories,
        roomId: 'room_1',
        outgoing: true,
        onBack: () {},
      ),
    ));

    expect(InOneAudioCallScreen.identityBindingVerified, isFalse);
    await tester.pumpAndSettle();
    expect(find.textContaining('Call identity verification is not ready'), findsOneWidget);
    expect(find.text('Close'), findsOneWidget);
    expect(find.text('Answer'), findsNothing);
  });

  testWidgets('incoming Answer stays visible and reports the security gate without ending the ringing call', (tester) async {
    final repositories = _CallSecurityNotReadyRepositories(
      InOneSession(baseUrl: 'https://api.inone.invalid'),
    );
    const incoming = InOneAudioCall(
      callId: 'call_123',
      roomId: 'room_1',
      callerId: 'user_a',
      calleeId: 'user_b',
      media: 'audio',
      state: 'ringing',
      createdAt: 123,
      expiresAt: 456,
    );

    await tester.pumpWidget(MaterialApp(
      home: InOneAudioCallScreen(
        repositories: repositories,
        roomId: 'room_1',
        outgoing: false,
        initialCall: incoming,
        onBack: () {},
      ),
    ));

    expect(find.textContaining('DTLS fingerprint'), findsOneWidget);
    expect(find.text('Answer'), findsOneWidget);
    expect(find.text('Decline'), findsOneWidget);

    await tester.tap(find.text('Answer'));
    await tester.pumpAndSettle();

    expect(find.text('Answer'), findsOneWidget);
    expect(find.text('Decline'), findsOneWidget);
    expect(find.textContaining('Call identity verification is not ready'), findsOneWidget);
    expect(find.text('Answer unavailable'), findsOneWidget);
    expect(repositories.transitionCalls, 0, reason: 'Answer must not change server state before device identity verification');
  });
}
