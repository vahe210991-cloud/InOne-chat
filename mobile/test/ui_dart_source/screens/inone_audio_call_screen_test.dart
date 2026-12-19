import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_beta1_flows.dart';
import 'package:inone_mobile/core/data/inone_repositories.dart';
import 'package:inone_mobile/core/session/inone_session.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_audio_call_screen.dart';

void main() {
  testWidgets('outgoing audio call remains visible but fail-closed without device binding', (tester) async {
    final repositories = InOneRepositories(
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
    expect(find.textContaining('DTLS fingerprint'), findsOneWidget);
    expect(find.text('Answer'), findsNothing);
    expect(find.text('Close'), findsOneWidget);
  });

  testWidgets('incoming audio call can be declined but never answered before device binding', (tester) async {
    final repositories = InOneRepositories(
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
    expect(find.text('Answer'), findsNothing);
    expect(find.text('Decline'), findsOneWidget);
  });
}
