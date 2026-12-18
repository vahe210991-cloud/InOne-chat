import 'package:flutter/material.dart';

import '../../theme/inone_theme.dart';

import '../../l10n/inone_l10n.dart';
import '../../models/inone_crm_org_models.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 191 / D191 · Անդամներ և դերեր: состав организации, фильтры и смена роли.
class InOneMembersRolesScreen extends StatefulWidget {
  const InOneMembersRolesScreen({
    super.key,
    required this.members,
    required this.onBack,
    required this.onSearch,
    required this.onInvite,
    required this.onPickRole,
  });

  final List<InOneOrgMember> members;
  final VoidCallback onBack;
  final VoidCallback onSearch;
  final VoidCallback onInvite;

  /// Выбор новой роли; `null` — отмена.
  final Future<InOneOrgRole?> Function(InOneOrgMember member) onPickRole;

  @override
  State<InOneMembersRolesScreen> createState() => _InOneMembersRolesScreenState();
}

class _InOneMembersRolesScreenState extends State<InOneMembersRolesScreen> {
  int _filter = 0;
  final Map<String, InOneOrgRole> _roles = {};

  InOneOrgRole _roleOf(InOneOrgMember m) => _roles[m.id] ?? m.role;

  List<InOneOrgMember> get _visible {
    switch (_filter) {
      case 1:
        return widget.members.where((m) => !m.invited && _roleOf(m) != InOneOrgRole.member).toList();
      case 2:
        return widget.members.where((m) => m.invited).toList();
      default:
        return widget.members.where((m) => !m.invited).toList();
    }
  }

  Future<void> _changeRole(InOneOrgMember m) async {
    final picked = await widget.onPickRole(m);
    if (picked == null || !mounted) return;
    setState(() => _roles[m.id] = picked);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final all = widget.members.where((m) => !m.invited).length;
    final admins = widget.members.where((m) => !m.invited && _roleOf(m) != InOneOrgRole.member).length;
    final invites = widget.members.where((m) => m.invited).length;
    return InOneKitScreen(
      title: 'Անդամներ և դերեր',
      onBack: widget.onBack,
      actions: [InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: widget.onSearch)],
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneFilterChips(
            labels: [
              context.trf('Բոլորը · {0}', [all]),
              context.trf('Ադմիններ · {0}', [admins]),
              context.trf('Հրավերներ · {0}', [invites]),
            ],
            selectedIndex: _filter,
            horizontalPadding: 13,
            fontSize: 12,
            onChanged: (i) => setState(() => _filter = i),
          ),
        ),
        const SizedBox(height: 8),
        for (final m in _visible)
          InOneRow(
            leading: InOneToneAvatar(initials: m.initials, tone: m.tone, size: 40, fontSize: 13),
            title: m.name,
            subtitle: m.email,
            trailing: _roleOf(m) == InOneOrgRole.owner
                ? InOneStatusChip(inOneOrgRoleKey(InOneOrgRole.owner), tone: inOneOrgRoleTone(InOneOrgRole.owner))
                : InOneRolePill(inOneOrgRoleKey(_roleOf(m)), onTap: () => _changeRole(m)),
          ),
      ],
      dock: InOneButton(
        label: 'Հրավիրել անդամ',
        leading: Icon(InOneIcons.userAdd, size: 20, color: c.onAccent),
        onPressed: widget.onInvite,
      ),
    );
  }
}
