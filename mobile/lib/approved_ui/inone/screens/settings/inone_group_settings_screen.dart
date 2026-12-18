import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Переходы экрана настроек группы.
class InOneGroupSettingsActions {
  const InOneGroupSettingsActions({
    required this.onEditBasics,
    required this.onOpenDescription,
    required this.onOpenAccess,
    required this.onOpenInvites,
    required this.onOpenAdmins,
    required this.onOpenPermissions,
  });

  final VoidCallback onEditBasics;
  final VoidCallback onOpenDescription;
  final VoidCallback onOpenAccess;
  final VoidCallback onOpenInvites;
  final VoidCallback onOpenAdmins;
  final VoidCallback onOpenPermissions;
}

/// Screen 130 / D130 · Настройки группы.
class InOneGroupSettingsScreen extends StatefulWidget {
  const InOneGroupSettingsScreen({
    super.key,
    required this.data,
    required this.actions,
    required this.onToggleMembersCanInvite,
    required this.onToggleNotifications,
    required this.onLeave,
    required this.onDelete,
    required this.onBack,
    this.onGone,
  });

  final InOneGroupSettingsData data;
  final InOneGroupSettingsActions actions;

  /// Переключатели. `null` — успех; при ошибке значение возвращается назад.
  final Future<InOneFailure?> Function(bool value) onToggleMembersCanInvite;
  final Future<InOneFailure?> Function(bool value) onToggleNotifications;

  /// Выход/удаление группы (после подтверждения). `null` — успех.
  final Future<InOneFailure?> Function() onLeave;
  final Future<InOneFailure?> Function() onDelete;
  final VoidCallback onBack;

  /// Группа покинута или удалена (закрыть экран).
  final VoidCallback? onGone;

  @override
  State<InOneGroupSettingsScreen> createState() => _InOneGroupSettingsScreenState();
}

class _InOneGroupSettingsScreenState extends State<InOneGroupSettingsScreen> with InOneActionState<InOneGroupSettingsScreen> {
  late bool _canInvite = widget.data.membersCanInvite;
  late bool _notifications = widget.data.notificationsOn;

  Future<void> _toggle(bool value, bool invite) async {
    final previous = invite ? _canInvite : _notifications;
    setState(() => invite ? _canInvite = value : _notifications = value);
    final ok = await attempt(
      invite ? 'invite' : 'notifications',
      () => invite ? widget.onToggleMembersCanInvite(value) : widget.onToggleNotifications(value),
    );
    if (!ok && mounted) setState(() => invite ? _canInvite = previous : _notifications = previous);
  }

  Future<void> _danger({required bool leave}) async {
    final ok = await InOneConfirmDialog.show(
      context,
      message: leave ? 'Լքե՞լ խումբը' : 'Ջնջե՞լ խումբը',
      confirmLabel: leave ? 'Լքել' : 'Ջնջել',
    );
    if (!ok || !mounted) return;
    await run(leave ? 'leave' : 'delete', leave ? widget.onLeave : widget.onDelete, onSuccess: widget.onGone);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = widget.data;
    final a = widget.actions;
    return InOneKitScreen(
      title: 'Խմբի կարգավորումներ',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 4),
          child: Row(
            children: [
              const InOneToneTile(icon: InOneIcons.group, size: 56, circle: true, iconSize: 26),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(d.name, style: InOneText.style(16, FontWeight.w700, c.text)),
                    const SizedBox(height: 2),
                    Text('${context.tr('Խումբ')} · ${context.trn('{0} անդամ', d.memberCount)}', style: InOneText.style(12, FontWeight.w400, c.muted)),
                  ],
                ),
              ),
              InOneSmallButton(label: 'Խմբագրել', onTap: a.onEditBasics),
            ],
          ),
        ),
        const InOneSectionTitle('Ընդհանուր', top: 14),
        InOneSettingsRow(
          icon: InOneIcons.note,
          tone: InOneChipTone.blue,
          title: 'Նկարագրություն',
          subtitle: d.descriptionPreview,
          onTap: a.onOpenDescription,
        ),
        InOneSettingsRow(icon: InOneIcons.lock, title: 'Մասնակցություն', value: d.accessLabel, onTap: a.onOpenAccess),
        InOneSettingsRow(
          icon: InOneIcons.link,
          tone: InOneChipTone.purple,
          title: 'Հրավերի հղում և հայտեր',
          subtitle: d.requestsLabel,
          onTap: a.onOpenInvites,
        ),
        const InOneSectionTitle('Անդամներ'),
        InOneSettingsRow(icon: InOneIcons.group, title: 'Ադմիններ', value: '${d.adminsCount}', onTap: a.onOpenAdmins),
        InOneSettingsRow(
          icon: InOneIcons.privacy,
          tone: InOneChipTone.warn,
          title: 'Թույլտվություններ',
          subtitle: 'Ով ինչ կարող է անել',
          onTap: a.onOpenPermissions,
        ),
        InOneSwitchTile(
          icon: InOneIcons.userAdd,
          tone: InOneChipTone.blue,
          title: 'Անդամները կարող են հրավիրել',
          value: _canInvite,
          onChanged: blocked ? null : (v) => _toggle(v, true),
        ),
        const InOneSectionTitle('Ծանուցումներ'),
        InOneSwitchTile(
          icon: InOneIcons.bell,
          tone: InOneChipTone.warn,
          title: 'Ծանուցումներ այս խմբից',
          value: _notifications,
          onChanged: blocked ? null : (v) => _toggle(v, false),
        ),
        const InOneSectionTitle('Վտանգավոր գոտի'),
        InOneSettingsRow(
          icon: InOneIcons.logout,
          tone: InOneChipTone.red,
          title: 'Լքել խումբը',
          showChevron: false,
          danger: true,
          onTap: blocked ? null : () => _danger(leave: true),
        ),
        InOneSettingsRow(
          icon: InOneIcons.trash,
          tone: InOneChipTone.red,
          title: 'Ջնջել խումբը',
          subtitle: 'Կջնջվեն բոլոր հաղորդագրությունները',
          showChevron: false,
          danger: true,
          onTap: blocked ? null : () => _danger(leave: false),
        ),
        const SizedBox(height: 12),
      ],
    );
  }
}
