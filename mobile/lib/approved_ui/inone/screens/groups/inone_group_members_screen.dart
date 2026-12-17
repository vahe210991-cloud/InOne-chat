import 'package:flutter/material.dart';

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_widgets.dart';
import '../../theme/inone_theme.dart';

/// Screen 72 / D72 · Участники группы: поиск, роли, «Ավելացնել անդամ».
class InOneGroupMembersScreen extends StatefulWidget {
  const InOneGroupMembersScreen({
    super.key,
    required this.members,
    required this.total,
    required this.onBack,
    required this.onAddMember,
    this.onMemberMore,
    this.onOpenMember,
  });

  final List<InOneGroupMember> members;
  final int total;
  final VoidCallback onBack;
  final VoidCallback onAddMember;
  final ValueChanged<InOneGroupMember>? onMemberMore;
  final ValueChanged<InOneGroupMember>? onOpenMember;

  @override
  State<InOneGroupMembersScreen> createState() => _InOneGroupMembersScreenState();
}

class _InOneGroupMembersScreenState extends State<InOneGroupMembersScreen> {
  final TextEditingController _query = TextEditingController();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final q = _query.text.trim().toLowerCase();
    final shown = widget.members.where((m) => q.isEmpty || m.name.toLowerCase().contains(q)).toList();
    return InOneKitScreen(
      title: context.trf('Անդամներ · {0}', [widget.total]),
      onBack: widget.onBack,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
          child: InOneSearchInput(controller: _query, hint: 'Որոնել անդամ', onChanged: (_) => setState(() {})),
        ),
        for (final m in shown)
          InOneRow(
            leading: InOneToneAvatar(initials: m.initials, tone: m.tone, size: 40),
            title: m.name,
            subtitle: m.presence.isEmpty ? null : m.presence,
            onTap: widget.onOpenMember == null ? null : () => widget.onOpenMember!(m),
            trailing: switch (m.role) {
              InOneGroupRole.owner => const InOneStatusChip('Սեփականատեր'),
              InOneGroupRole.admin => const InOneStatusChip('Ադմին', tone: InOneChipTone.blue),
              InOneGroupRole.member => GestureDetector(
                  onTap: widget.onMemberMore == null ? null : () => widget.onMemberMore!(m),
                  child: SizedBox(width: 28, height: 28, child: Icon(InOneIcons.more, size: 20, color: c.muted)),
                ),
            },
          ),
      ],
      dock: InOneButton(
        label: 'Ավելացնել անդամ',
        leading: Icon(InOneIcons.userAdd, size: 20, color: c.onAccent),
        onPressed: widget.onAddMember,
      ),
    );
  }
}
