import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_organization.dart';
import 'package:inone_mobile/approved_ui/host/approved_org_journal_screen_adapter.dart';
import 'package:inone_mobile/approved_ui/inone/models/inone_crm_org_models.dart';
import 'package:inone_mobile/approved_ui/inone/theme/inone_theme.dart';

void main() {
  test('maps known member and role actions to their matching filters', () {
    final mapped = mapOrganizationAdminLogForApprovedScreen(const [
      InOneOrganizationAdminAction(
        actor: 'owner-user',
        action: 'member_add',
        target: 'member-user',
        detail: 'member',
        at: 1700000000000,
      ),
      InOneOrganizationAdminAction(
        actor: 'owner-user',
        action: 'role_change',
        target: 'member-user',
        detail: 'member->admin',
        at: 1700000001000,
      ),
    ]);

    expect(mapped, hasLength(2));
    expect(mapped.first.category, InOneJournalCategory.roles);
    expect(mapped.first.text, 'role_change · member-user · member->admin');
    expect(mapped.last.category, InOneJournalCategory.members);
    expect(mapped.last.actorInitials, 'OW');
  });

  test('keeps unrecognized action types in All, not a guessed category', () {
    final mapped = mapOrganizationAdminLogForApprovedScreen(const [
      InOneOrganizationAdminAction(
        actor: 'actor-id',
        action: 'link_propose',
        target: 'org-id',
        detail: 'link-id',
        at: 1700000000000,
      ),
      InOneOrganizationAdminAction(
        actor: 'actor-id',
        action: 'setting_change',
        target: 'channelsEnabled',
        detail: 'true',
        at: 1700000001000,
      ),
    ]);

    expect(mapped, hasLength(2));
    expect(mapped.every((entry) => entry.category == InOneJournalCategory.all), isTrue);
  });

  testWidgets('shows loading and then renders server-backed journal entries', (tester) async {
    final completer = Completer<List<InOneOrganizationAdminAction>>();
    await tester.pumpWidget(MaterialApp(
      theme: InOneTheme.light(),
      home: ApprovedOrgJournalScreenAdapter(
        loadActions: () => completer.future,
        onBack: () {},
      ),
    ));
    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    completer.complete(const [
      InOneOrganizationAdminAction(
        actor: 'owner-user',
        action: 'member_add',
        target: 'member-user',
        detail: 'member',
        at: 1700000000000,
      ),
    ]);
    await tester.pumpAndSettle();

    expect(find.text('owner-user'), findsOneWidget);
    expect(find.text('member_add · member-user · member'), findsOneWidget);
  });
}
