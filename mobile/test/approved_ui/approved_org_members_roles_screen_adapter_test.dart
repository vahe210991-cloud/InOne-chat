import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_organization.dart';
import 'package:inone_mobile/approved_ui/host/approved_org_members_roles_screen_adapter.dart';
import 'package:inone_mobile/approved_ui/inone/models/inone_crm_org_models.dart';

void main() {
  test('maps only roster fields supplied by the authenticated API', () {
    final mapped = mapOrganizationMembersForApprovedScreen(const [
      InOneOrganizationMember(userId: 'user-owner-01', role: 'owner'),
      InOneOrganizationMember(userId: 'user-admin-02', role: 'admin'),
      InOneOrganizationMember(userId: 'user-member-03', role: 'member'),
    ]);

    expect(mapped, hasLength(3));
    expect(mapped[0].id, 'user-owner-01');
    expect(mapped[0].name, 'user-owner-01');
    expect(mapped[0].email, isEmpty);
    expect(mapped[0].initials, 'US');
    expect(mapped[0].role, InOneOrgRole.owner);
    expect(mapped[1].role, InOneOrgRole.admin);
    expect(mapped[2].role, InOneOrgRole.member);
    expect(() => mapped.add(mapped.first), throwsUnsupportedError);
  });

  test('does not invent invitations or profile details', () {
    final mapped = mapOrganizationMembersForApprovedScreen(const [
      InOneOrganizationMember(userId: 'opaque-id', role: 'member'),
    ]);

    expect(mapped.single.invited, isFalse);
    expect(mapped.single.email, isEmpty);
    expect(mapped.single.name, 'opaque-id');
  });
}
