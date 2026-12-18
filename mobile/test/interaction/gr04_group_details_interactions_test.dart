import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_room.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_group_details_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

Widget _host(Widget child) => MaterialApp(theme: InOneTheme.light(), home: child);

InOneRoomDetails _details() => const InOneRoomDetails(
      owner: 'owner',
      admins: ['admin'],
      members: ['owner', 'admin', 'member'],
      capabilities: {
        'owner': ['edit_group_name', 'edit_group_settings', 'invite_members', 'remove_members'],
        'admin': ['remove_members'],
        'member': [],
      },
      name: 'Team',
      visibility: 'public',
      joinPolicy: 'open',
      readUpTo: {'owner': null, 'admin': null, 'member': r'$7'},
    );

InOneGroupDetailsScreen _screen({
  required VoidCallback onBack,
  Future<void> Function(String? name, String? visibility, String? joinPolicy)? onSave,
  Future<void> Function(String memberId, String role)? onRole,
  Future<void> Function(String memberId, List<String> capabilities)? onCapabilities,
  Future<void> Function(String memberId)? onRemove,
  Future<void> Function()? onInvite,
  Future<void> Function()? onRequests,
}) => InOneGroupDetailsScreen(
      details: _details(),
      currentUserId: 'owner',
      nativeMlsAvailable: true,
      onBack: onBack,
      onReload: () async => _details(),
      onSaveSettings: onSave ?? (_, __, ___) async {},
      onChangeRole: onRole ?? (_, __) async {},
      onEditCapabilities: onCapabilities ?? (_, __) async {},
      onRemoveMember: onRemove ?? (_) async {},
      onInviteMember: onInvite ?? () async {},
      onJoinRequests: onRequests ?? () async {},
    );

void main() {
  testWidgets('GR-04 screen back callback is available', (tester) async {
    var back = 0;
    await tester.pumpWidget(_host(_screen(onBack: () => back++)));
    await tester.tap(find.bySemanticsLabel('Հետ'));
    expect(back, 1);
  });

  testWidgets('GR-04 owner saves the permitted group name', (tester) async {
    String? savedName;
    await tester.pumpWidget(_host(_screen(
      onBack: () {},
      onSave: (name, visibility, joinPolicy) async { savedName = name; },
    )));

    await tester.enterText(find.byKey(const ValueKey('group-name')), 'Renamed team');
    await tester.tap(find.text('Сохранить изменения'));
    await tester.pumpAndSettle();

    expect(savedName, 'Renamed team');
  });

  testWidgets('GR-04 owner updates visibility and join policy settings', (tester) async {
    String? visibility;
    String? joinPolicy;
    await tester.pumpWidget(_host(_screen(
      onBack: () {},
      onSave: (name, nextVisibility, nextJoinPolicy) async {
        visibility = nextVisibility;
        joinPolicy = nextJoinPolicy;
      },
    )));

    await tester.tap(find.byKey(const ValueKey('group-visibility')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Приватная').last);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('group-join-policy')),
      160,
      scrollable: find.descendant(
        of: find.byType(ListView),
        matching: find.byType(Scrollable),
      ).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('group-join-policy')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('По заявке').last);
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Сохранить изменения'),
      160,
      scrollable: find.descendant(
        of: find.byType(ListView),
        matching: find.byType(Scrollable),
      ).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Сохранить изменения'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Продолжить'));
    await tester.pumpAndSettle();

    expect(visibility, 'private');
    expect(joinPolicy, 'approval');
  });

  testWidgets('GR-04 owner can cancel a visibility change', (tester) async {
    var saves = 0;
    await tester.pumpWidget(_host(_screen(
      onBack: () {},
      onSave: (name, visibility, joinPolicy) async { saves++; },
    )));

    await tester.tap(find.byKey(const ValueKey('group-visibility')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Приватная').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Сохранить изменения'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Отмена'));
    await tester.pumpAndSettle();

    expect(saves, 0);
  });

  testWidgets('GR-04 owner changes a member role through the host callback', (tester) async {
    String? memberId;
    String? role;
    await tester.pumpWidget(_host(_screen(
      onBack: () {},
      onRole: (id, value) async {
        memberId = id;
        role = value;
      },
    )));

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('group-member-admin')),
      240,
      scrollable: find.descendant(
        of: find.byType(ListView),
        matching: find.byType(Scrollable),
      ).first,
    );
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(
      of: find.byKey(const ValueKey('group-member-admin')),
      matching: find.byTooltip('Изменить роль'),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Участник').last);
    await tester.pumpAndSettle();

    expect(memberId, 'admin');
    expect(role, 'member');
  });

  testWidgets('GR-04 owner opens member capability editing', (tester) async {
    String? memberId;
    List<String>? capabilities;
    await tester.pumpWidget(_host(_screen(
      onBack: () {},
      onCapabilities: (id, values) async {
        memberId = id;
        capabilities = values;
      },
    )));

    await tester.drag(find.byType(ListView), const Offset(0, -360));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Изменить права участника').first);
    await tester.pumpAndSettle();

    expect(memberId, 'admin');
    expect(capabilities, ['remove_members']);
  });

  testWidgets('GR-04 owner invokes MLS member removal callback', (tester) async {
    String? removed;
    await tester.pumpWidget(_host(_screen(
      onBack: () {},
      onRemove: (id) async { removed = id; },
    )));

    await tester.drag(find.byType(ListView), const Offset(0, -360));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Удалить участника из MLS-группы').first);
    await tester.pumpAndSettle();

    expect(removed, 'admin');
  });

  testWidgets('GR-04 invite and join-request actions are shown to authorized members', (tester) async {
    var invited = 0;
    var requests = 0;
    await tester.pumpWidget(_host(_screen(
      onBack: () {},
      onInvite: () async { invited++; },
      onRequests: () async { requests++; },
    )));

    await tester.tap(find.text('Пригласить участника'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Заявки на вступление'));
    await tester.pumpAndSettle();

    expect(invited, 1);
    expect(requests, 1);
  });
}
