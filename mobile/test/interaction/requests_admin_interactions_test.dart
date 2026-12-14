import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/ui_dart_source/models/inone_models.dart';
import 'package:inone_mobile/ui_dart_source/screens/admin/ps01_requests_admin_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/admin/ps02_request_admin_details_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/admin/ps03_request_decision_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/organizations/rq01_new_request_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/organizations/rq02_request_documents_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/organizations/rq03_my_requests_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/organizations/rq04_request_details_screen.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_request_widgets.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

Widget _host(Widget child) => MaterialApp(theme: InOneTheme.light(), home: child);

const _pending = InOneOrgRequest(
  id: 'request-1',
  name: 'Acme Organization',
  date: '2026-12-13',
  status: InOneRequestStatus.pending,
);
const _approved = InOneOrgRequest(
  id: 'request-2',
  name: 'Beta Organization',
  date: '2026-12-12',
  status: InOneRequestStatus.approved,
);
const _document = InOneDocument(
  id: 'document-1',
  name: 'registration.pdf',
  typeLabel: 'Գրանցում',
  mimeType: 'application/pdf',
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('RQ-01 rejects a one-character name and submits a normalized request', (tester) async {
    String? submitted;
    var done = 0;
    await tester.pumpWidget(_host(InOneNewRequestScreen(
      onSubmit: (name) async { submitted = name; return null; },
      onBack: () {}, onMenu: () {}, onDone: () => done++,
    )));
    await tester.enterText(find.byType(TextField), 'A');
    await tester.tap(find.text('Ներկայացնել հայտ'));
    await tester.pumpAndSettle();
    expect(submitted, isNull);
    await tester.enterText(find.byType(TextField), '  Acme Organization  ');
    await tester.tap(find.text('Ներկայացնել հայտ'));
    await tester.pumpAndSettle();
    expect(submitted, 'Acme Organization');
    expect(done, 1);
  });

  testWidgets('RQ-01 back and menu invoke host navigation', (tester) async {
    var back = 0, menu = 0;
    await tester.pumpWidget(_host(InOneNewRequestScreen(
      onSubmit: (_) async => null,
      onBack: () => back++, onMenu: () => menu++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(back, 1);
    expect(menu, 1);
  });

  testWidgets('RQ-02 picker, document type and upload dispatch selected type', (tester) async {
    var picks = 0, uploads = 0;
    InOneDocType? selectedType;
    await tester.pumpWidget(_host(InOneRequestDocumentsScreen(
      documents: const [],
      onDownload: (_) async => null,
      onPickFile: () async { picks++; return 'charter.pdf'; },
      onUpload: (type) async { uploads++; selectedType = type; return null; },
      onBack: () {}, onMenu: () {},
    )));
    await tester.tap(find.text('Ընտրել ֆայլ'));
    await tester.pumpAndSettle();
    expect(picks, 1);
    expect(find.text('charter.pdf'), findsOneWidget);
    await tester.tap(find.text('Լիազորություններ'));
    await tester.tap(find.text('Վերբեռնել'));
    await tester.pumpAndSettle();
    expect(uploads, 1);
    expect(selectedType, InOneDocType.authority);
    expect(find.text('Ֆայլն ընտրված չէ'), findsOneWidget);
  });

  testWidgets('RQ-02 download action passes the selected document', (tester) async {
    InOneDocument? downloaded;
    await tester.pumpWidget(_host(InOneRequestDocumentsScreen(
      documents: const [_document],
      onDownload: (document) async { downloaded = document; return null; },
      onPickFile: () async => null,
      onUpload: (_) async => null,
      onBack: () {}, onMenu: () {},
    )));
    await tester.tap(find.text('Ներբեռնել'));
    await tester.pumpAndSettle();
    expect(downloaded, _document);
  });

  testWidgets('RQ-02 back and menu invoke host navigation', (tester) async {
    var back = 0, menu = 0;
    await tester.pumpWidget(_host(InOneRequestDocumentsScreen(
      documents: const [],
      onDownload: (_) async => null,
      onPickFile: () async => null,
      onUpload: (_) async => null,
      onBack: () => back++, onMenu: () => menu++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(back, 1);
    expect(menu, 1);
  });

  testWidgets('RQ-03 opens the selected request and starts a new request', (tester) async {
    InOneOrgRequest? opened;
    var created = 0, menu = 0;
    await tester.pumpWidget(_host(InOneMyRequestsScreen(
      requests: const [_pending],
      onOpen: (request) => opened = request,
      onNew: () => created++,
      onMenu: () => menu++,
    )));
    await tester.tap(find.text('Acme Organization').last);
    await tester.tap(find.text('Նոր հայտ'));
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(opened, _pending);
    expect(created, 1);
    expect(menu, 1);
  });

  testWidgets('RQ-04 downloads the chosen request document', (tester) async {
    InOneDocument? downloaded;
    await tester.pumpWidget(_host(InOneRequestDetailsScreen(
      request: _pending,
      documents: const [_document],
      onDownload: (document) async { downloaded = document; return null; },
      onBack: () {}, onMenu: () {},
    )));
    await tester.tap(find.text('Ներբեռնել'));
    await tester.pumpAndSettle();
    expect(downloaded, _document);
  });

  testWidgets('RQ-04 back and menu invoke host navigation', (tester) async {
    var back = 0, menu = 0;
    await tester.pumpWidget(_host(InOneRequestDetailsScreen(
      request: _pending, documents: const [],
      onDownload: (_) async => null,
      onBack: () => back++, onMenu: () => menu++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(back, 1);
    expect(menu, 1);
  });

  testWidgets('PS-01 status filter changes the visible request set', (tester) async {
    var opened = 0;
    await tester.pumpWidget(_host(InOneRequestsAdminScreen(
      requests: const [_pending, _approved],
      onOpen: (_) => opened++,
      onMenu: () {},
    )));
    expect(find.text('Acme Organization'), findsOneWidget);
    expect(find.text('Beta Organization'), findsOneWidget);
    expect(find.text(InOneRequestLabels.pending), findsNWidgets(2));
    await tester.tap(find.text(InOneRequestLabels.pending).last);
    await tester.pumpAndSettle();
    expect(find.text('Acme Organization'), findsOneWidget);
    expect(find.text('Beta Organization'), findsNothing);
    await tester.tap(find.text('Acme Organization'));
    expect(opened, 1);
  });

  testWidgets('PS-01 menu invokes host navigation', (tester) async {
    var menu = 0;
    await tester.pumpWidget(_host(InOneRequestsAdminScreen(
      requests: const [], onOpen: (_) {}, onMenu: () => menu++,
    )));
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(menu, 1);
  });

  testWidgets('PS-02 owner can open documents and navigate to decision', (tester) async {
    InOneDocument? opened;
    var decide = 0;
    await tester.pumpWidget(_host(InOneRequestAdminDetailsScreen(
      request: _pending, documents: const [_document], isOwner: true,
      onOpen: (document) async { opened = document; return null; },
      onDecide: () => decide++, onBack: () {}, onMenu: () {},
    )));
    await tester.tap(find.text('Բացել'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Անցնել որոշմանը'));
    expect(opened, _document);
    expect(decide, 1);
  });

  testWidgets('PS-02 non-owner cannot see or invoke decision navigation', (tester) async {
    var decide = 0;
    await tester.pumpWidget(_host(InOneRequestAdminDetailsScreen(
      request: _pending, documents: const [], isOwner: false,
      onOpen: (_) async => null,
      onDecide: () => decide++, onBack: () {}, onMenu: () {},
    )));
    expect(find.text('Անցնել որոշմանը'), findsNothing);
    expect(decide, 0);
  });

  testWidgets('PS-03 approval requires confirmation and dispatches approve', (tester) async {
    InOneDecision? decision;
    var done = 0;
    await tester.pumpWidget(_host(InOneRequestDecisionScreen(
      request: _pending,
      onDecision: (value) async { decision = value; return null; },
      onBack: () {}, onMenu: () {}, onDone: () => done++,
    )));
    await tester.tap(find.text('Հաստատել'));
    await tester.pumpAndSettle();
    expect(find.text('Հաստատե՞լ հայտը'), findsOneWidget);
    expect(decision, isNull);
    await tester.tap(find.text('Հաստատել').last);
    await tester.pumpAndSettle();
    expect(decision, InOneDecision.approve);
    expect(done, 1);
  });

  testWidgets('PS-03 rejection can be cancelled without sending a decision', (tester) async {
    InOneDecision? decision;
    await tester.pumpWidget(_host(InOneRequestDecisionScreen(
      request: _pending,
      onDecision: (value) async { decision = value; return null; },
      onBack: () {}, onMenu: () {},
    )));
    await tester.tap(find.text('Մերժել'));
    await tester.pumpAndSettle();
    expect(find.text('Մերժե՞լ հայտը'), findsOneWidget);
    await tester.tap(find.text('Չեղարկել'));
    await tester.pumpAndSettle();
    expect(decision, isNull);
  });

  testWidgets('PS-03 confirmed rejection dispatches reject', (tester) async {
    InOneDecision? decision;
    await tester.pumpWidget(_host(InOneRequestDecisionScreen(
      request: _pending,
      onDecision: (value) async { decision = value; return null; },
      onBack: () {}, onMenu: () {},
    )));
    await tester.tap(find.text('Մերժել'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Մերժել').last);
    await tester.pumpAndSettle();
    expect(decision, InOneDecision.reject);
  });

  testWidgets('RQ-01 name keyboard action submits the request', (tester) async {
    String? name;
    await tester.pumpWidget(_host(InOneNewRequestScreen(
      onSubmit: (value) async { name = value; return null; },
      onBack: () {}, onMenu: () {},
    )));
    await tester.enterText(find.byType(TextField), 'Keyboard Organization');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    await tester.pumpAndSettle();
    expect(name, 'Keyboard Organization');
  });

  testWidgets('PS-03 back and menu invoke host navigation', (tester) async {
    var back = 0, menu = 0;
    await tester.pumpWidget(_host(InOneRequestDecisionScreen(
      request: _pending,
      onDecision: (_) async => null,
      onBack: () => back++, onMenu: () => menu++,
    )));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(back, 1);
    expect(menu, 1);
  });
}
