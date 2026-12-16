import 'package:flutter/material.dart';

import '../../core/data/inone_organization.dart' as data;
import '../inone/models/inone_crm_org_models.dart' as ui_model;
import '../inone/screens/organizations/inone_members_roles_screen.dart';

/// The current roster API exposes only userId and role. Until a privacy-safe
/// member profile contract exists, the opaque user ID is shown explicitly
/// instead of inventing a name or email address.
List<ui_model.InOneOrgMember> mapOrganizationMembersForApprovedScreen(
  List<data.InOneOrganizationMember> members,
) {
  return List<ui_model.InOneOrgMember>.unmodifiable([
    for (final member in members)
      ui_model.InOneOrgMember(
        id: member.userId,
        name: member.userId,
        initials: _memberInitials(member.userId),
        email: '',
        role: _mapRole(member.role),
      ),
  ]);
}

ui_model.InOneOrgRole _mapRole(String role) {
  return switch (role) {
    'owner' => ui_model.InOneOrgRole.owner,
    'admin' => ui_model.InOneOrgRole.admin,
    _ => ui_model.InOneOrgRole.member,
  };
}

String _memberInitials(String userId) {
  final normalized = userId.trim();
  if (normalized.isEmpty) return '?';
  return String.fromCharCodes(normalized.runes.take(2)).toUpperCase();
}

/// Host callbacks remain explicit: the adapter does not invent invitation,
/// search, or role-write behavior absent from the roster read contract.
class ApprovedOrgMembersRolesScreenAdapter extends StatefulWidget {
  const ApprovedOrgMembersRolesScreenAdapter({
    super.key,
    required this.loadMembers,
    required this.onBack,
    required this.onSearch,
    required this.onInvite,
    required this.onPickRole,
  });

  final Future<List<data.InOneOrganizationMember>> Function() loadMembers;
  final VoidCallback onBack;
  final VoidCallback onSearch;
  final VoidCallback onInvite;
  final Future<ui_model.InOneOrgRole?> Function(ui_model.InOneOrgMember member)
      onPickRole;

  @override
  State<ApprovedOrgMembersRolesScreenAdapter> createState() =>
      _ApprovedOrgMembersRolesScreenAdapterState();
}

class _ApprovedOrgMembersRolesScreenAdapterState
    extends State<ApprovedOrgMembersRolesScreenAdapter> {
  late Future<List<data.InOneOrganizationMember>> _loading;

  @override
  void initState() {
    super.initState();
    _loading = widget.loadMembers();
  }

  void _retry() {
    setState(() => _loading = widget.loadMembers());
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<data.InOneOrganizationMember>>(
      future: _loading,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }
        if (snapshot.hasError) {
          return Scaffold(
            appBar: AppBar(
              leading: IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: widget.onBack,
              ),
              title: const Text('Участники организации'),
            ),
            body: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('Не удалось загрузить участников.'),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: _retry,
                    child: const Text('Повторить'),
                  ),
                ],
              ),
            ),
          );
        }
        return InOneMembersRolesScreen(
          members: mapOrganizationMembersForApprovedScreen(
            snapshot.data ?? const [],
          ),
          onBack: widget.onBack,
          onSearch: widget.onSearch,
          onInvite: widget.onInvite,
          onPickRole: widget.onPickRole,
        );
      },
    );
  }
}
