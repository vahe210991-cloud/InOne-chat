import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_organization.dart';
import 'package:inone_mobile/ui_dart_source/models/inone_models.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_chat_thread_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_leave_organization_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_my_organizations_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_org_profile_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_profile_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_workspace_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/settings/st01_notifications_settings_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/settings/st02_system_status_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/settings/st03_banners_states_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_bottom_nav.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_ds_widgets.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_widgets.dart';

Widget _host(Widget child) => MaterialApp(theme: InOneTheme.light(), home: child);

const _threadHeader = InOneThreadHeader(
  name: 'Alex',
  statusLabel: 'Offline',
  online: false,
  projectTitle: 'Project Atlas',
  projectSubtitle: 'Shared workspace',
);
const _threadItems = [
  InOneThreadItem(kind: InOneThreadItemKind.text, text: 'Existing message'),
  InOneThreadItem(
    kind: InOneThreadItemKind.file,
    fileLabel: 'contract.pdf',
    fileId: 'file-42',
  ),
];

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('CH-02 back, room details and attachment controls invoke host actions',
      (tester) async {
    var back = 0, more = 0, attach = 0;
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader,
      items: _threadItems,
      onSend: (_) async => true,
      onBack: () => back++,
      onMore: () => more++,
      onAttach: () => attach++,
    )));

    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.bySemanticsLabel('More'));
    await tester.tap(find.bySemanticsLabel('Attach'));
    expect(back, 1);
    expect(more, 1);
    expect(attach, 1);
  });

  testWidgets('CH-02 send action trims text and clears the composer only on acceptance',
      (tester) async {
    final sent = <String>[];
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader,
      items: _threadItems,
      onSend: (value) async {
        sent.add(value);
        return true;
      },
      onBack: () {},
    )));

    await tester.enterText(find.byType(TextField), '  Hello from the thread  ');
    await tester.tap(find.bySemanticsLabel('Send'));
    await tester.pumpAndSettle();

    expect(sent, ['Hello from the thread']);
    expect(tester.widget<TextField>(find.byType(TextField)).controller!.text, isEmpty);
  });

  testWidgets('CH-02 keyboard send action submits the current message',
      (tester) async {
    String? sent;
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader,
      items: _threadItems,
      onSend: (value) async {
        sent = value;
        return true;
      },
      onBack: () {},
    )));

    await tester.enterText(find.byType(TextField), 'Keyboard message');
    tester.testTextInput.receiveAction(TextInputAction.send);
    await tester.pumpAndSettle();

    expect(sent, 'Keyboard message');
  });

  testWidgets('CH-02 file attachment tap forwards the exact file identifier',
      (tester) async {
    String? downloaded;
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader,
      items: _threadItems,
      onSend: (_) async => true,
      onBack: () {},
      onDownloadAttachment: (fileId) => downloaded = fileId,
    )));

    await tester.tap(find.text('contract.pdf'));
    expect(downloaded, 'file-42');
  });

  testWidgets('OR-01 organization picker selects the exact organization',
      (tester) async {
    const organization = InOneOrganization(
      orgId: 'org-42',
      name: 'Acme',
      status: 'approved',
      role: 'owner',
    );
    InOneOrganization? selected;
    await tester.pumpWidget(_host(InOneMyOrganizationsScreen(
      organizations: const [organization],
      selectedOrganizationId: null,
      locale: 'hy',
      onSelect: (value) => selected = value,
      onBack: () {},
      onTab: (_) {},
    )));

    await tester.tap(find.text('Acme'));
    expect(selected?.orgId, 'org-42');
  });

  testWidgets('OR-01 organization picker back and profile navigation reach the host',
      (tester) async {
    var back = 0;
    InOneTab? selected;
    await tester.pumpWidget(_host(InOneMyOrganizationsScreen(
      organizations: const [],
      selectedOrganizationId: null,
      locale: 'hy',
      onSelect: (_) {},
      onBack: () => back++,
      onTab: (tab) => selected = tab,
    )));

    await tester.tap(find.bySemanticsLabel('Հետ'));
    await tester.tap(find.bySemanticsLabel(InOneBottomNav.profileLabel));
    expect(back, 1);
    expect(selected, InOneTab.profile);
  });

  testWidgets('OR-01 leave screen back and profile navigation invoke host callbacks',
      (tester) async {
    var back = 0;
    InOneTab? selected;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme',
      locale: 'hy',
      onBack: () => back++,
      onTab: (tab) => selected = tab,
      onLeave: () async {},
      purgeReady: false,
    )));

    await tester.tap(find.bySemanticsLabel('Հետ'));
    await tester.tap(find.bySemanticsLabel(InOneBottomNav.profileLabel));
    expect(back, 1);
    expect(selected, InOneTab.profile);
  });


  testWidgets('OR-01 leave confirmation cancellation preserves membership',
      (tester) async {
    var leaveCalls = 0;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme',
      locale: 'hy',
      onBack: () {},
      onTab: (_) {},
      onLeave: () async { leaveCalls++; },
      purgeReady: true,
    )));

    await tester.tap(find.text('Դուրս գալ կազմակերպությունից'));
    await tester.pumpAndSettle();
    expect(find.byType(AlertDialog), findsOneWidget);
    await tester.tap(find.descendant(
      of: find.byType(AlertDialog),
      matching: find.text('Չեղարկել'),
    ));
    await tester.pumpAndSettle();

    expect(leaveCalls, 0);
    expect(find.byType(AlertDialog), findsNothing);
  });

  testWidgets('OR-01 leave confirmation executes the leave operation only after consent',
      (tester) async {
    var leaveCalls = 0;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme',
      locale: 'hy',
      onBack: () {},
      onTab: (_) {},
      onLeave: () async { leaveCalls++; },
      purgeReady: true,
    )));

    await tester.tap(find.text('Դուրս գալ կազմակերպությունից'));
    await tester.pumpAndSettle();
    await tester.tap(find.descendant(
      of: find.byType(AlertDialog),
      matching: find.text('Դուրս գալ'),
    ));
    await tester.pumpAndSettle();

    expect(leaveCalls, 1);
  });

  testWidgets('OR-01 leave operation stays blocked while device purge is not ready',
      (tester) async {
    var leaveCalls = 0;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme',
      locale: 'hy',
      onBack: () {},
      onTab: (_) {},
      onLeave: () async { leaveCalls++; },
      purgeReady: false,
    )));

    await tester.tap(find.text('Դուրս գալ կազմակերպությունից'));
    await tester.pumpAndSettle();

    expect(find.byType(AlertDialog), findsNothing);
    expect(leaveCalls, 0);
    expect(find.textContaining('Անվտանգ մաքրումը դեռ միացված չէ'), findsOneWidget);
  });

  const orgProfile = InOneOrgProfile(
    name: 'Acme',
    subtitle: 'Armenian workspace',
    members: 2,
    projects: 3,
    teams: 1,
    about: 'Shared work',
    organizationMembers: [(userId: 'member-7', role: 'member')],
    currentUserId: 'owner-1',
    canAddMembers: true,
    canChangeMemberRoles: true,
    removableMemberIds: {'member-7'},
  );

  testWidgets('OR-01 organization header and contact-card actions invoke host callbacks',
      (tester) async {
    var back = 0, more = 0, contact = 0;
    await tester.pumpWidget(_host(InOneOrgProfileScreen(
      profile: orgProfile,
      onBack: () => back++,
      onMore: () => more++,
      onEditCover: null,
      onTab: (_) {},
      onOpenOrganizationContactCard: () => contact++,
    )));

    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.bySemanticsLabel('More'));
    await tester.tap(find.byTooltip('Organization Contact Card'));
    expect(back, 1);
    expect(more, 1);
    expect(contact, 1);
  });

  testWidgets('OR-01 owner can add a member and change an existing member role',
      (tester) async {
    var addCalls = 0;
    String? changedUser;
    String? changedRole;
    await tester.pumpWidget(_host(InOneOrgProfileScreen(
      profile: orgProfile,
      onBack: () {},
      onMore: () {},
      onEditCover: null,
      onTab: (_) {},
      onAddMember: () => addCalls++,
      onChangeMemberRole: (userId, role) {
        changedUser = userId;
        changedRole = role;
      },
    )));

    await tester.ensureVisible(find.text('Add member'));
    await tester.tap(find.text('Add member'));
    await tester.pump();
    final dropdown = find.byType(DropdownButton<String>);
    await tester.ensureVisible(dropdown);
    await tester.tap(dropdown);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Admin').last);
    await tester.pumpAndSettle();

    expect(addCalls, 1);
    expect(changedUser, 'member-7');
    expect(changedRole, 'admin');
  });

  testWidgets('OR-01 organization profile navigation selects the requested tab',
      (tester) async {
    InOneTab? selected;
    await tester.pumpWidget(_host(InOneOrgProfileScreen(
      profile: orgProfile,
      onBack: () {},
      onMore: () {},
      onEditCover: null,
      onTab: (tab) => selected = tab,
    )));

    await tester.tap(find.bySemanticsLabel(InOneBottomNav.profileLabel));
    expect(selected, InOneTab.profile);
  });

  testWidgets('PR-01 theme toggle and active profile menu dispatch their actions',
      (tester) async {
    var themes = 0, workspace = 0;
    await tester.pumpWidget(_host(InOneProfileScreen(
      profile: const InOneUserProfile(
        name: 'Vahe',
        handle: '@vahe',
        myTasks: '2',
        activity: '8',
        projects: '3',
      ),
      menu: [
        InOneProfileMenuItem(
          label: 'Workspace',
          icon: Icons.workspaces_outlined,
          onTap: () => workspace++,
        ),
      ],
      onToggleTheme: () => themes++,
      onEditAvatar: null,
      onTab: (_) {},
    )));

    await tester.tap(find.bySemanticsLabel('Toggle theme'));
    await tester.tap(find.text('Workspace'));
    expect(themes, 1);
    expect(workspace, 1);
  });

  testWidgets('PR-01 bottom navigation selects Messages',
      (tester) async {
    InOneTab? selected;
    await tester.pumpWidget(_host(InOneProfileScreen(
      profile: const InOneUserProfile(
        name: 'Vahe',
        handle: '@vahe',
        myTasks: '2',
        activity: '8',
        projects: '3',
      ),
      menu: const [],
      onToggleTheme: () {},
      onEditAvatar: null,
      onTab: (tab) => selected = tab,
    )));

    await tester.tap(find.bySemanticsLabel(InOneBottomNav.messagesLabel));
    expect(selected, InOneTab.messages);
  });

  testWidgets('SC-00 workspace switch and module tile invoke their host callbacks',
      (tester) async {
    var switches = 0, modules = 0;
    await tester.pumpWidget(_host(InOneWorkspaceScreen(
      summary: const InOneWorkspaceSummary(
        name: 'Acme workspace',
        activeProjects: 2,
        tasksDue: 1,
        teamMembers: 4,
        activeGroups: 3,
      ),
      modules: [
        InOneModuleTile(label: 'Messages', icon: Icons.forum_outlined, onTap: () => modules++),
      ],
      activity: const [],
      onSwitchWorkspace: () => switches++,
      onTab: (_) {},
    )));

    await tester.tap(find.text('Acme workspace'));
    await tester.tap(find.bySemanticsLabel('Messages'));
    expect(switches, 1);
    expect(modules, 1);
  });

  testWidgets('SC-00 workspace navigation selects the profile tab',
      (tester) async {
    InOneTab? selected;
    await tester.pumpWidget(_host(InOneWorkspaceScreen(
      summary: const InOneWorkspaceSummary(
        name: 'Acme workspace',
        activeProjects: 2,
        tasksDue: 1,
        teamMembers: 4,
        activeGroups: 3,
      ),
      modules: const [],
      activity: const [],
      onSwitchWorkspace: () {},
      onTab: (tab) => selected = tab,
    )));

    await tester.tap(find.bySemanticsLabel(InOneBottomNav.profileLabel));
    expect(selected, InOneTab.profile);
  });

  testWidgets('ST-01 push setting enables and disables the current device registration',
      (tester) async {
    final providers = <InOnePushProvider>[];
    var disables = 0;
    await tester.pumpWidget(_host(InOneNotificationsSettingsScreen(
      initiallyEnabled: false,
      onEnable: (provider) async {
        providers.add(provider);
        return null;
      },
      onDisable: () async {
        disables++;
        return null;
      },
      onMenu: () {},
    )));

    await tester.tap(find.bySemanticsLabel('Ծանուցումներ'));
    await tester.pumpAndSettle();
    expect(providers, [InOnePushProvider.fcm]);

    await tester.tap(find.bySemanticsLabel('Ծանուցումներ'));
    await tester.pumpAndSettle();
    expect(disables, 1);
  });

  testWidgets('ST-01 test environment keeps push registration disabled',
      (tester) async {
    var enables = 0;
    await tester.pumpWidget(_host(InOneNotificationsSettingsScreen(
      initiallyEnabled: false,
      onEnable: (_) async {
        enables++;
        return null;
      },
      onDisable: () async => null,
      onMenu: () {},
      isTestEnvironment: true,
    )));

    await tester.tap(find.bySemanticsLabel('Ծանուցումներ'));
    await tester.pumpAndSettle();
    expect(enables, 0);
  });

  testWidgets('ST-01 menu action invokes host navigation', (tester) async {
    var menus = 0;
    await tester.pumpWidget(_host(InOneNotificationsSettingsScreen(
      initiallyEnabled: false,
      onEnable: (_) async => null,
      onDisable: () async => null,
      onMenu: () => menus++,
    )));

    await tester.tap(find.bySemanticsLabel(InOneStrings.menu));
    expect(menus, 1);
  });

  testWidgets('ST-02 menu action returns to the host navigation destination',
      (tester) async {
    var menus = 0;
    await tester.pumpWidget(_host(InOneSystemStatusScreen(
      status: const InOneSystemStatus(
        version: '1.0.0',
        maintenance: false,
        flags: {'feed': true, 'calls': false},
      ),
      onMenu: () => menus++,
    )));

    await tester.tap(find.bySemanticsLabel(InOneStrings.menu));
    expect(menus, 1);
  });

  testWidgets('ST-03 reference banner catalog exposes its menu callback',
      (tester) async {
    var menus = 0;
    await tester.pumpWidget(_host(InOneBannersStatesScreen(onMenu: () => menus++)));

    await tester.tap(find.bySemanticsLabel(InOneStrings.menu));
    expect(menus, 1);
  });
}
