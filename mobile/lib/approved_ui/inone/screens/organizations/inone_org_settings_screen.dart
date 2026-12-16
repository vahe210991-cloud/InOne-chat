import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_crm_org_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 192 / D192 · Կազմակերպության կարգավորումներ: аватар с редактированием, права, журнал, связи.
class InOneOrgSettingsScreen extends StatefulWidget {
  const InOneOrgSettingsScreen({
    super.key,
    required this.data,
    required this.onBack,
    required this.onEditProfile,
    required this.onPickAvatar,
    required this.onEditDescription,
    required this.onOpenVisibility,
    required this.onOpenPermissions,
    required this.onOpenJournal,
    required this.onOpenLinks,
    required this.onToggleInvite,
    required this.onToggleNotifications,
  });

  final InOneOrgSettingsData data;
  final VoidCallback onBack;
  final VoidCallback onEditProfile;
  final VoidCallback onPickAvatar;
  final VoidCallback onEditDescription;
  final VoidCallback onOpenVisibility;
  final VoidCallback onOpenPermissions;
  final VoidCallback onOpenJournal;
  final VoidCallback onOpenLinks;

  /// Переключатели. `null` — успех; при ошибке значение возвращается назад.
  final Future<InOneFailure?> Function(bool value) onToggleInvite;
  final Future<InOneFailure?> Function(bool value) onToggleNotifications;

  @override
  State<InOneOrgSettingsScreen> createState() => _InOneOrgSettingsScreenState();
}

class _InOneOrgSettingsScreenState extends State<InOneOrgSettingsScreen> with InOneActionState<InOneOrgSettingsScreen> {
  late bool _invite = widget.data.membersCanInvite;
  late bool _notify = widget.data.notificationsOn;

  Future<void> _toggleInvite(bool v) async {
    final prev = _invite;
    setState(() => _invite = v);
    final ok = await attempt('invite', () => widget.onToggleInvite(v));
    if (!ok && mounted) setState(() => _invite = prev);
  }

  Future<void> _toggleNotify(bool v) async {
    final prev = _notify;
    setState(() => _notify = v);
    final ok = await attempt('notify', () => widget.onToggleNotifications(v));
    if (!ok && mounted) setState(() => _notify = prev);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = widget.data;
    final blockedNow = blocked;
    return InOneKitScreen(
      title: 'Կազմակերպության կարգավորումներ',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 4),
          child: Row(
            children: [
              SizedBox(
                width: 64,
                height: 64,
                child: Stack(
                  clipBehavior: Clip.none,
                  children: [
                    InOneStripeBox(width: 64, height: 64, circle: true, borderColor: c.stripeB),
                    Positioned(
                      right: -2,
                      bottom: -2,
                      child: GestureDetector(
                        onTap: widget.onPickAvatar,
                        child: Container(
                          width: 26,
                          height: 26,
                          decoration: BoxDecoration(
                            color: c.accent,
                            shape: BoxShape.circle,
                            border: Border.all(color: c.bg, width: 3),
                          ),
                          child: Icon(InOneIcons.camera, size: 13, color: c.onAccent),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(d.name, style: InOneText.style(16, FontWeight.w700, c.text)),
                    const SizedBox(height: 2),
                    Text(
                      '${context.tr('Կազմակերպություն')} · ${context.trn('{0} անդամ', d.memberCount)}',
                      style: InOneText.style(12, FontWeight.w400, c.muted),
                    ),
                    const SizedBox(height: 6),
                    GestureDetector(
                      onTap: widget.onPickAvatar,
                      child: Text('Ընտրել և փոխել նկարը', style: InOneText.style(12.5, FontWeight.w700, c.link)),
                    ),
                  ],
                ),
              ),
              InOneSmallButton(label: 'Խմբագրել', onTap: blockedNow ? null : widget.onEditProfile),
            ],
          ),
        ),
        const InOneSectionTitle('Ընդհանուր', top: 14),
        InOneSettingsRow(
          icon: InOneIcons.note,
          tone: InOneChipTone.blue,
          title: 'Նկարագրություն',
          subtitle: d.description,
          onTap: widget.onEditDescription,
        ),
        InOneSettingsRow(
          icon: InOneIcons.eye,
          tone: InOneChipTone.purple,
          title: 'Տեսանելիություն',
          value: d.visibilityLabel,
          onTap: widget.onOpenVisibility,
        ),
        const InOneSectionTitle('Դերեր և թույլտվություններ'),
        InOneSwitchTile(
          icon: InOneIcons.userAdd,
          tone: InOneChipTone.blue,
          title: 'Ադմինները կարող են հրավիրել',
          value: _invite,
          onChanged: blockedNow ? null : _toggleInvite,
        ),
        InOneSettingsRow(
          icon: InOneIcons.privacy,
          tone: InOneChipTone.warn,
          title: 'Թույլտվություններ',
          subtitle: 'Ով ինչ կարող է անել',
          onTap: widget.onOpenPermissions,
        ),
        const InOneSectionTitle('Ծանուցումներ'),
        InOneSwitchTile(
          icon: InOneIcons.bell,
          tone: InOneChipTone.warn,
          title: 'Ծանուցումներ կազմակերպությունից',
          value: _notify,
          onChanged: blockedNow ? null : _toggleNotify,
        ),
        const InOneSectionTitle('Կառավարում'),
        InOneSettingsRow(
          icon: InOneIcons.journal,
          tone: InOneChipTone.green,
          title: 'Մատյան',
          subtitle: 'Գործողությունների պատմություն',
          onTap: widget.onOpenJournal,
        ),
        InOneSettingsRow(
          icon: InOneIcons.link,
          tone: InOneChipTone.purple,
          title: 'Կապեր',
          subtitle: d.linksLabel,
          onTap: widget.onOpenLinks,
        ),
        const SizedBox(height: 12),
      ],
    );
  }
}
