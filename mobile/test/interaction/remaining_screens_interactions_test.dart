import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_organization.dart';
import 'package:inone_mobile/ui_dart_source/models/inone_models.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_chat_thread_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_deal_detail_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_deals_board_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_empty_states_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_leads_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_loading_error_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_leave_organization_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_my_organizations_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_notifications_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_org_profile_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_profile_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/main/inone_workspace_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/settings/st01_notifications_settings_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/settings/st02_system_status_screen.dart';
import 'package:inone_mobile/ui_dart_source/screens/settings/st03_banners_states_screen.dart';
import 'package:inone_mobile/ui_dart_source/state/inone_state.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_bottom_nav.dart';
import 'package:inone_mobile/ui_dart_source/widgets/inone_widgets.dart';

Widget _host(Widget child) => MaterialApp(theme: InOneTheme.light(), home: child);

const _threadHeader = InOneThreadHeader(
  name: 'Mariam',
  statusLabel: 'Online',
  online: true,
  projectTitle: 'Project Aurora',
  projectSubtitle: 'Launch plan',
);

const _threadItems = [
  InOneThreadItem(kind: InOneThreadItemKind.text, text: 'Hello there'),
  InOneThreadItem(
    kind: InOneThreadItemKind.file,
    fileLabel: 'brief.pdf',
    fileId: 'file-77',
  ),
];

const _org = InOneOrganization(
  orgId: 'org-1', name: 'Acme Org', status: 'approved', role: 'owner',
);

const _noticeUnread = InOneNotificationItem(
  id: 'n-1', title: 'Task due', body: 'Review the proposal',
  timeAgo: '2m', kind: InOneNotificationKind.task, unread: true,
);
const _noticeMention = InOneNotificationItem(
  id: 'n-2', title: 'CRM mention', body: 'You were mentioned',
  timeAgo: '5m', kind: InOneNotificationKind.crm, unread: false, mention: true,
);
const _noticeCrmWithoutMention = InOneNotificationItem(
  id: 'n-3', title: 'CRM update', body: 'A record changed',
  timeAgo: '8m', kind: InOneNotificationKind.crm, unread: false,
);

const _userProfile = InOneUserProfile(
  name: 'Vahe', handle: '@vahe', myTasks: '4', activity: '12', projects: '3',
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('CH-02 sends trimmed text, clears only after accepted send', (tester) async {
    final sent = <String>[];
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader, items: const [],
      onSend: (text) async { sent.add(text); return true; },
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), '  Hello from widget test  ');
    await tester.tap(find.bySemanticsLabel('Send'));
    await tester.pumpAndSettle();
    expect(sent, ['Hello from widget test']);
    expect(tester.widget<TextField>(find.byType(TextField)).controller!.text, isEmpty);
  });

  testWidgets('CH-02 ignores blank sends and retains text when host rejects', (tester) async {
    final sent = <String>[];
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader, items: const [],
      onSend: (text) async { sent.add(text); return false; },
      onBack: () {},
    )));
    await tester.tap(find.bySemanticsLabel('Send'));
    await tester.pumpAndSettle();
    expect(sent, isEmpty);
    await tester.enterText(find.byType(TextField), 'retry me');
    await tester.tap(find.bySemanticsLabel('Send'));
    await tester.pumpAndSettle();
    expect(sent, ['retry me']);
    expect(tester.widget<TextField>(find.byType(TextField)).controller!.text, 'retry me');
  });

  testWidgets('CH-02 header, attachment, project and file actions dispatch callbacks', (tester) async {
    var back = 0, calls = 0, more = 0, attach = 0, project = 0;
    String? downloaded;
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader, items: _threadItems,
      onSend: (_) async => true,
      onBack: () => back++, onCall: () => calls++, onMore: () => more++,
      onAttach: () => attach++, onViewProject: () => project++,
      onDownloadAttachment: (id) => downloaded = id,
    )));
    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.bySemanticsLabel('Call'));
    await tester.tap(find.bySemanticsLabel('More'));
    await tester.tap(find.bySemanticsLabel('Attach'));
    await tester.tap(find.text('View'));
    await tester.tap(find.text('brief.pdf'));
    expect(back, 1);
    expect(calls, 1);
    expect(more, 1);
    expect(attach, 1);
    expect(project, 1);
    expect(downloaded, 'file-77');
  });


  testWidgets('CH-02 keyboard send action dispatches the trimmed message', (tester) async {
    String? sent;
    await tester.pumpWidget(_host(InOneChatThreadScreen(
      header: _threadHeader, items: const [],
      onSend: (text) async { sent = text; return true; },
      onBack: () {},
    )));
    await tester.enterText(find.byType(TextField), ' keyboard message ');
    await tester.testTextInput.receiveAction(TextInputAction.send);
    await tester.pumpAndSettle();
    expect(sent, 'keyboard message');
  });

  testWidgets('OR-01 leave action remains disabled until purge is ready', (tester) async {
    var leaves = 0;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme Org', locale: 'en', purgeReady: false,
      onBack: () {}, onTab: (_) {}, onLeave: () async { leaves++; },
    )));
    final button = tester.widget<FilledButton>(find.byType(FilledButton));
    expect(button.onPressed, isNull);
    expect(find.text('Complete data erasure across all devices is not connected yet. Leaving is temporarily unavailable.'), findsOneWidget);
    expect(leaves, 0);
  });

  testWidgets('OR-01 leave requires confirmation before invoking purge', (tester) async {
    var leaves = 0;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme Org', locale: 'en', purgeReady: true,
      onBack: () {}, onTab: (_) {}, onLeave: () async { leaves++; },
    )));
    await tester.tap(find.text('Leave organization').last);
    await tester.pumpAndSettle();
    expect(find.text('Leaving will erase all local data belonging to this organization from the account’s devices. Personal data and other organizations remain untouched.'), findsOneWidget);
    expect(leaves, 0);
    await tester.tap(find.text('Leave').last);
    await tester.pumpAndSettle();
    expect(leaves, 1);
  });

  testWidgets('OR-01 cancelling leave confirmation does not invoke purge', (tester) async {
    var leaves = 0;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme Org', locale: 'en', purgeReady: true,
      onBack: () {}, onTab: (_) {}, onLeave: () async { leaves++; },
    )));
    await tester.tap(find.text('Leave organization').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(leaves, 0);
  });

  testWidgets('OR-01 back and bottom navigation dispatch selected tab', (tester) async {
    var back = 0;
    InOneTab? tab;
    await tester.pumpWidget(_host(InOneLeaveOrganizationScreen(
      organizationName: 'Acme Org', locale: 'en', purgeReady: false,
      onBack: () => back++, onTab: (value) => tab = value, onLeave: () async {},
    )));
    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.text(InOneBottomNav.messagesLabel));
    expect(back, 1);
    expect(tab, InOneTab.messages);
  });

  testWidgets('OR-01 organization picker selects the chosen organization', (tester) async {
    InOneOrganization? selected;
    var back = 0;
    InOneTab? tab;
    await tester.pumpWidget(_host(InOneMyOrganizationsScreen(
      organizations: const [_org], selectedOrganizationId: null, locale: 'en',
      onSelect: (value) => selected = value,
      onBack: () => back++, onTab: (value) => tab = value,
    )));
    await tester.tap(find.text('Acme Org'));
    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.text(InOneBottomNav.messagesLabel));
    expect(selected, _org);
    expect(back, 1);
    expect(tab, InOneTab.messages);
  });

  testWidgets('D06 notification feed filters unread and opens selected item', (tester) async {
    InOneNotificationItem? opened;
    var settings = 0;
    final selectedFilters = <int>[];
    await tester.pumpWidget(_host(InOneNotificationsScreen(
      items: const [_noticeUnread, _noticeMention, _noticeCrmWithoutMention],
      onOpen: (item) => opened = item,
      onSettings: () => settings++,
      onTab: (_) {}, onAdd: () {},
      onFilterChanged: selectedFilters.add,
    )));
    expect(find.text('Task due'), findsOneWidget);
    expect(find.text('CRM mention'), findsOneWidget);
    await tester.tap(find.text('Unread'));
    await tester.pumpAndSettle();
    expect(find.text('Task due'), findsOneWidget);
    expect(find.text('CRM mention'), findsNothing);
    await tester.tap(find.text('Mentions'));
    await tester.pumpAndSettle();
    expect(find.text('CRM mention'), findsOneWidget);
    expect(find.text('CRM update'), findsNothing);
    expect(find.text('Task due'), findsNothing);
    await tester.tap(find.text('All'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Task due'));
    await tester.tap(find.bySemanticsLabel('Notification settings'));
    expect(opened, _noticeUnread);
    expect(settings, 1);
    expect(selectedFilters, [1, 2, 0]);
  });

  testWidgets('D06 shows a loading state while the host applies a server filter', (tester) async {
    await tester.pumpWidget(_host(InOneNotificationsScreen(
      items: const [_noticeUnread],
      onOpen: (_) {},
      onSettings: () {},
      onTab: (_) {},
      onAdd: () {},
      filterLoading: true,
    )));
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(find.text('Task due'), findsNothing);
  });

  testWidgets('D06 notification navigation and add action dispatch callbacks', (tester) async {
    InOneTab? tab;
    var add = 0;
    await tester.pumpWidget(_host(InOneNotificationsScreen(
      items: const [], onOpen: (_) {}, onSettings: () {},
      onTab: (value) => tab = value, onAdd: () => add++,
    )));
    await tester.tap(find.text(InOneBottomNav.messagesLabel));
    await tester.tap(find.bySemanticsLabel(InOneBottomNav.addLabel));
    expect(tab, InOneTab.messages);
    expect(add, 1);
  });



  testWidgets('D06 cursor pagination dispatches load-more and disables while loading', (tester) async {
    var loads = 0;
    await tester.pumpWidget(_host(InOneNotificationsScreen(
      items: const [_noticeUnread],
      onOpen: (_) {},
      onSettings: () {},
      onTab: (_) {},
      onAdd: () {},
      onLoadMore: () => loads++,
      hasMore: true,
    )));
    await tester.tap(find.text('Load more'));
    expect(loads, 1);
    await tester.pumpWidget(_host(InOneNotificationsScreen(
      items: const [_noticeUnread],
      onOpen: (_) {},
      onSettings: () {},
      onTab: (_) {},
      onAdd: () {},
      onLoadMore: () => loads++,
      hasMore: true,
      loadingMore: true,
    )));
    expect(tester.widget<TextButton>(find.byType(TextButton)).onPressed, isNull);
    expect(find.text('Loading…'), findsOneWidget);
    expect(loads, 1);
  });

  testWidgets('OR-01 organization profile dispatches header and member actions', (tester) async {
    var back = 0, more = 0, cover = 0, contact = 0, addMember = 0, add = 0;
    String? removedUser;
    String? changedUser, changedRole;
    InOneTab? tab;
    final profile = InOneOrgProfile(
      name: 'Acme', subtitle: 'Verified organization', members: 1,
      projects: 2, teams: 3, about: 'About Acme',
      canAddMembers: true, canChangeMemberRoles: true,
      organizationMembers: const [(userId: 'user-2', role: 'member')],
      removableMemberIds: const {'user-2'},
    );
    await tester.pumpWidget(_host(InOneOrgProfileScreen(
      profile: profile,
      onBack: () => back++, onMore: () => more++, onEditCover: () => cover++,
      onTab: (value) => tab = value, onAdd: () => add++,
      onAddMember: () => addMember++,
      onChangeMemberRole: (userId, role) { changedUser = userId; changedRole = role; },
      onRemoveMember: (userId) => removedUser = userId,
      onOpenOrganizationContactCard: () => contact++,
    )));
    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.bySemanticsLabel('More'));
    await tester.tap(find.text('Edit cover'));
    await tester.tap(find.byTooltip('Organization Contact Card'));
    final addMemberButton = find.text('Add member');
    await tester.ensureVisible(addMemberButton);
    await tester.tap(addMemberButton);
    final removeMemberButton = find.byTooltip('Remove member');
    await tester.ensureVisible(removeMemberButton);
    await tester.tap(removeMemberButton);
    await tester.pumpAndSettle();
    final roleDropdown = find.byType(DropdownButton<String>);
    await tester.ensureVisible(roleDropdown);
    await tester.tap(roleDropdown);
    await tester.pumpAndSettle();
    final adminOption = find.text('Admin').last;
    await tester.ensureVisible(adminOption);
    await tester.tap(adminOption);
    await tester.pumpAndSettle();
    final messagesTab = find.text(InOneBottomNav.messagesLabel);
    await tester.tap(messagesTab);
    final addButton = find.bySemanticsLabel(InOneBottomNav.addLabel);
    await tester.ensureVisible(addButton);
    await tester.tap(addButton);
    expect(back, 1);
    expect(more, 1);
    expect(cover, 1);
    expect(contact, 1);
    expect(addMember, 1);
    expect(changedUser, 'user-2');
    expect(changedRole, 'admin');
    expect(removedUser, 'user-2');
    expect(add, 1);
    expect(tab, InOneTab.messages);
  });

  testWidgets('PR-01 profile dispatches theme, avatar, contact card and menu actions', (tester) async {
    var theme = 0, avatar = 0, contact = 0, contactSettings = 0, menuAction = 0, add = 0;
    InOneTab? tab;
    await tester.pumpWidget(_host(InOneProfileScreen(
      profile: _userProfile,
      menu: [InOneProfileMenuItem(label: 'Organization settings', icon: Icons.settings, onTap: () => menuAction++)],
      onToggleTheme: () => theme++, onEditAvatar: () => avatar++,
      onTab: (value) => tab = value, onAdd: () => add++,
      onOpenMyContactCard: () => contact++,
      onOpenContactCardSettings: () => contactSettings++,
    )));
    await tester.tap(find.bySemanticsLabel('Toggle theme'));
    await tester.tap(find.descendant(of: find.byType(InOneProfileScreen), matching: find.byWidgetPredicate((widget) => widget is SizedBox && widget.width == 64 && widget.height == 64)));
    await tester.tap(find.text('My Contact Card'));
    await tester.tap(find.text('My Contact Card settings'));
    await tester.tap(find.text('Organization settings'));
    await tester.tap(find.text(InOneBottomNav.messagesLabel));
    await tester.tap(find.bySemanticsLabel(InOneBottomNav.addLabel));
    expect(theme, 1);
    expect(avatar, 1);
    expect(contact, 1);
    expect(contactSettings, 1);
    expect(menuAction, 1);
    expect(add, 1);
    expect(tab, InOneTab.messages);
  });

  testWidgets('SC-00 workspace dispatches switch, notifications, module and section actions', (tester) async {
    var switchWorkspace = 0, notifications = 0, customize = 0, seeAll = 0, module = 0, peopleSearch = 0, add = 0;
    InOneTab? tab;
    await tester.pumpWidget(_host(InOneWorkspaceScreen(
      summary: const InOneWorkspaceSummary(
        name: 'Acme Workspace', activeProjects: 2, tasksDue: 3,
        teamMembers: 4, activeGroups: 1, hasUnread: true,
      ),
      modules: [
        InOneModuleTile(label: 'Tasks', icon: Icons.check_box, onTap: () => module++),
        InOneModuleTile(label: 'People search', icon: Icons.person_search_outlined, onTap: () => peopleSearch++),
      ],
      activity: const [InOneActivityItem(title: 'Recent', subtitle: 'Updated', time: 'now', icon: Icons.update)],
      onSwitchWorkspace: () => switchWorkspace++,
      onNotifications: () => notifications++,
      onCustomize: () => customize++,
      onSeeAll: () => seeAll++,
      onTab: (value) => tab = value,
      onAdd: () => add++,
    )));
    await tester.tap(find.text('Acme Workspace'));
    await tester.tap(find.bySemanticsLabel('Notifications'));
    await tester.tap(find.text('Tasks'));
    await tester.tap(find.text('People search'));
    await tester.tap(find.text('Customize'));
    await tester.tap(find.text('See all'));
    await tester.tap(find.bySemanticsLabel(InOneBottomNav.addLabel));
    await tester.tap(find.text(InOneBottomNav.profileLabel));
    expect(switchWorkspace, 1);
    expect(notifications, 1);
    expect(module, 1);
    expect(peopleSearch, 1);
    expect(customize, 1);
    expect(seeAll, 1);
    expect(add, 1);
    expect(tab, InOneTab.profile);
  });

  testWidgets('ST-01 notification setting enables and disables push with FCM provider', (tester) async {
    final enabledProviders = <InOnePushProvider>[];
    var disables = 0, menu = 0;
    await tester.pumpWidget(_host(InOneNotificationsSettingsScreen(
      initiallyEnabled: false,
      onEnable: (provider) async { enabledProviders.add(provider); return null; },
      onDisable: () async { disables++; return null; },
      onMenu: () => menu++,
    )));
    final sw = find.byType(InOneSwitch);
    expect(sw, findsOneWidget);
    await tester.tap(find.byType(InOneSwitch));
    await tester.pumpAndSettle();
    expect(enabledProviders, [InOnePushProvider.fcm]);
    expect(tester.widget<InOneSwitch>(sw).value, isTrue);
    await tester.tap(find.byType(InOneSwitch));
    await tester.pumpAndSettle();
    expect(disables, 1);
    expect(tester.widget<InOneSwitch>(sw).value, isFalse);
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(menu, 1);
  });

  testWidgets('ST-01 test environment locks push switch without calling repository', (tester) async {
    var enables = 0, disables = 0;
    await tester.pumpWidget(_host(InOneNotificationsSettingsScreen(
      initiallyEnabled: false, isTestEnvironment: true,
      onEnable: (_) async { enables++; return null; },
      onDisable: () async { disables++; return null; },
      onMenu: () {},
    )));
    final sw = tester.widget<InOneSwitch>(find.byType(InOneSwitch));
    expect(sw.onChanged, isNull);
    expect(enables, 0);
    expect(disables, 0);
  });

  testWidgets('ST-02 system status menu action is dispatched', (tester) async {
    var menu = 0;
    await tester.pumpWidget(_host(InOneSystemStatusScreen(
      status: const InOneSystemStatus(version: '1.0.0', maintenance: false, flags: {'feed': true}),
      onMenu: () => menu++,
    )));
    expect(find.text('1.0.0'), findsOneWidget);
    expect(find.text('միացված է'), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(menu, 1);
  });

  testWidgets('ST-02 renders the shared offline state banner', (tester) async {
    await tester.pumpWidget(_host(InOneStatusScope(
      state: InOneScreenState.offline,
      child: InOneSystemStatusScreen(
        status: const InOneSystemStatus(
          version: '1.0.0',
          maintenance: false,
          flags: {'feed': true},
        ),
        onMenu: () {},
      ),
    )));
    expect(find.text(InOneMessages.offline), findsOneWidget);
  });

  testWidgets('ST-03 banner catalog menu action is dispatched', (tester) async {
    var menu = 0;
    await tester.pumpWidget(_host(InOneBannersStatesScreen(onMenu: () => menu++)));
    expect(find.text(InOneMessages.offline), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Մենյու'));
    expect(menu, 1);
  });
  testWidgets('B2-CRM-LEADS back, filter, lead card and add actions dispatch callbacks', (tester) async {
    var back = 0, filter = 0, add = 0;
    String? openedLead;
    const leads = [
      InOneLead(id: 'lead-1', name: 'Fresh lead', source: 'Referral', status: InOneLeadStatus.fresh, statusLabel: 'New', timeAgo: '2m', initials: 'FL'),
      InOneLead(id: 'lead-2', name: 'Contacted lead', source: 'Website', status: InOneLeadStatus.contacted, statusLabel: 'Active', timeAgo: '5m', initials: 'CL'),
    ];
    await tester.pumpWidget(_host(InOneLeadsScreen(
      stats: const InOneLeadStats(newCount: 1, qualifiedCount: 0, wonThisMonth: 0),
      leads: leads,
      onOpenLead: (lead) => openedLead = lead.id,
      onAddLead: () => add++,
      onBack: () => back++,
      onFilter: () => filter++,
    )));
    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.bySemanticsLabel('Filter'));
    await tester.tap(find.text('Contacted'));
    await tester.pumpAndSettle();
    expect(find.text('Fresh lead'), findsNothing);
    expect(find.text('Contacted lead'), findsOneWidget);
    await tester.tap(find.text('Contacted lead'));
    final addLead = find.text('Add lead');
    await tester.ensureVisible(addLead);
    await tester.tap(addLead);
    expect(back, 1);
    expect(filter, 1);
    expect(openedLead, 'lead-2');
    expect(add, 1);
  });

  testWidgets('B2-CRM-DEALS-BOARD back, search, filter and deal card actions dispatch callbacks', (tester) async {
    var back = 0, search = 0, filter = 0;
    String? openedDeal;
    const deal = InOneDealCard(id: 'deal-1', title: 'Acme renewal', company: 'Acme', amount: r'$12,000', ownerInitials: 'AC');
    await tester.pumpWidget(_host(InOneDealsBoardScreen(
      pipelineLabel: 'Project pipeline',
      countLabel: '1 deal',
      columns: const [InOneKanbanColumn(title: 'New', color: Colors.blue, cards: [deal])],
      onOpenDeal: (value) => openedDeal = value.id,
      onBack: () => back++,
      onSearch: () => search++,
      onFilter: () => filter++,
    )));
    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.bySemanticsLabel('Search'));
    await tester.tap(find.bySemanticsLabel('Filter'));
    await tester.tap(find.text('Acme renewal'));
    expect(back, 1);
    expect(search, 1);
    expect(filter, 1);
    expect(openedDeal, 'deal-1');
  });

  testWidgets('B2-CRM-DEAL-DETAIL header, contact and deal actions dispatch callbacks', (tester) async {
    var back = 0, more = 0, call = 0, mail = 0, note = 0, move = 0;
    await tester.pumpWidget(_host(InOneDealDetailScreen(
      deal: const InOneDealDetail(
        id: 'deal-1', statusLabel: 'Negotiation', title: 'Acme renewal', amount: r'$12,000',
        probability: '70%', closeDate: 'Dec 20', age: '12 days', contactName: 'Mariam',
        contactInfo: 'mariam@example.com', contactInitials: 'MA',
        stages: ['New', 'Qualified', 'Negotiation', 'Won'], stageIndex: 2,
        activities: [InOneDealActivity(title: 'Call scheduled', time: 'Today', icon: Icons.call)],
      ),
      onBack: () => back++, onMore: () => more++, onCall: () => call++, onMail: () => mail++,
      onAddNote: () => note++, onMoveStage: () => move++,
    )));
    await tester.tap(find.bySemanticsLabel('Back'));
    await tester.tap(find.bySemanticsLabel('More'));
    await tester.tap(find.bySemanticsLabel('Call'));
    await tester.tap(find.bySemanticsLabel('Email'));
    await tester.tap(find.text('Add note'));
    await tester.tap(find.text('Move stage'));
    expect(back, 1);
    expect(more, 1);
    expect(call, 1);
    expect(mail, 1);
    expect(note, 1);
    expect(move, 1);
  });

  testWidgets('SHARED-EMPTY-STATES start chat, clear search and view all actions dispatch callbacks', (tester) async {
    var start = 0, clear = 0, viewAll = 0;
    await tester.pumpWidget(_host(InOneEmptyStatesScreen(
      onStartChat: () => start++,
      onClearSearch: () => clear++,
      onViewAllChats: () => viewAll++,
    )));
    for (final label in ['Start a chat', 'Clear search', 'View all chats']) {
      final action = find.text(label);
      await tester.ensureVisible(action);
      await tester.tap(action);
      await tester.pumpAndSettle();
    }
    expect(start, 1);
    expect(clear, 1);
    expect(viewAll, 1);
  });

  testWidgets('SHARED-LOADING-ERROR retry action dispatches callback', (tester) async {
    var retries = 0;
    await tester.pumpWidget(_host(InOneLoadingErrorScreen(onRetry: () => retries++)));
    final retry = find.text('Retry');
    await tester.ensureVisible(retry);
    await tester.tap(retry);
    expect(retries, 1);
  });
}
