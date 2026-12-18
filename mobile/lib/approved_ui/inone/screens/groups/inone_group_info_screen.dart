import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 71 / D71 · Карточка группы: действия, описание, участники, «Լքել խումբը».
class InOneGroupInfoScreen extends StatefulWidget {
  const InOneGroupInfoScreen({
    super.key,
    required this.info,
    required this.onBack,
    required this.onMore,
    required this.onNotifications,
    required this.onSearch,
    required this.onShareLink,
    required this.onSeeAllMembers,
    required this.onLeave,
    this.onOpenMember,
    this.onLeft,
  });

  final InOneGroupInfo info;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final VoidCallback onNotifications;
  final VoidCallback onSearch;
  final VoidCallback onShareLink;
  final VoidCallback onSeeAllMembers;
  final ValueChanged<InOneGroupMember>? onOpenMember;

  /// Выход из группы. `null` — успех.
  final Future<InOneFailure?> Function() onLeave;

  /// Вышли из группы (закрыть экран).
  final VoidCallback? onLeft;

  @override
  State<InOneGroupInfoScreen> createState() => _InOneGroupInfoScreenState();
}

class _InOneGroupInfoScreenState extends State<InOneGroupInfoScreen> with InOneActionState<InOneGroupInfoScreen> {
  String _roleLabel(InOneGroupRole r) {
    switch (r) {
      case InOneGroupRole.owner:
        return 'Սեփականատեր';
      case InOneGroupRole.admin:
        return 'Ադմին';
      case InOneGroupRole.member:
        return 'Անդամ';
    }
  }

  Future<void> _leave() async {
    final ok = await InOneConfirmDialog.show(context, message: 'Լքե՞լ խումբը', confirmLabel: 'Լքել');
    if (!ok || !mounted) return;
    await run('leave', widget.onLeave, onSuccess: widget.onLeft);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final info = widget.info;
    final isChannel = info.kind == InOneGroupKind.channel;
    return InOneKitScreen(
      banner: bannerText,
      header: Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Transform.translate(
              offset: const Offset(-10, 0),
              child: InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Հետ', onTap: widget.onBack, size: 28),
            ),
            InOneIconAction(icon: InOneIcons.more, semanticLabel: 'Ավելին', onTap: widget.onMore, size: 22),
          ],
        ),
      ),
      children: [
        const SizedBox(height: 6),
        Center(
          child: InOneToneTile(
            icon: isChannel ? InOneIcons.campaign : InOneIcons.group,
            tone: isChannel ? InOneChipTone.blue : InOneChipTone.green,
            size: 84,
            circle: true,
            iconSize: 36,
          ),
        ),
        const SizedBox(height: 12),
        Text(
          info.name,
          textAlign: TextAlign.center,
          style: InOneText.style(20, FontWeight.w700, c.text),
        ),
        const SizedBox(height: 4),
        Text(
          '${context.tr(isChannel ? 'Ալիք' : 'Խումբ')} · ${context.trn('{0} անդամ', info.memberCount)}',
          textAlign: TextAlign.center,
          style: InOneText.style(12, FontWeight.w400, c.muted),
        ),
        InOneActionTiles(
          actions: [
            InOneTileAction(icon: InOneIcons.bell, label: 'Ծանուցումներ', onTap: widget.onNotifications),
            InOneTileAction(icon: InOneIcons.search, label: 'Որոնում', onTap: widget.onSearch),
            InOneTileAction(icon: InOneIcons.link, label: 'Հղում', onTap: widget.onShareLink),
          ],
        ),
        InOneCardBox(
          margin: const EdgeInsets.fromLTRB(20, 18, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Նկարագրություն', style: InOneText.style(13, FontWeight.w700, c.text)),
              const SizedBox(height: 6),
              Text(info.description, style: InOneText.style(12.5, FontWeight.w400, c.sub, height: 1.55)),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 4),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(context.trf('Անդամներ · {0}', [info.memberCount]), style: InOneText.style(14, FontWeight.w700, c.text)),
              GestureDetector(
                onTap: widget.onSeeAllMembers,
                child: Text('Տեսնել բոլորը', style: InOneText.style(12, FontWeight.w600, c.link)),
              ),
            ],
          ),
        ),
        for (final m in info.previewMembers)
          InOneRow(
            leading: InOneToneAvatar(initials: m.initials, tone: m.tone, size: 40),
            title: m.name,
            subtitle: _roleLabel(m.role),
            onTap: widget.onOpenMember == null ? null : () => widget.onOpenMember!(m),
          ),
        const SizedBox(height: 8),
      ],
      dock: InOneButton(
        label: 'Լքել խումբը',
        kind: InOneButtonKind.danger,
        loading: isBusy('leave'),
        onPressed: blocked ? null : _leave,
      ),
    );
  }
}
