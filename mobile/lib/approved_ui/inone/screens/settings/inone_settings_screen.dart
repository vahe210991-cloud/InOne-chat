import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_settings_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Переходы главного экрана настроек.
class InOneSettingsActions {
  const InOneSettingsActions({
    required this.onProfile,
    required this.onContactInfo,
    required this.onLinkedAccounts,
    required this.onDevices,
    required this.onSecurity,
    required this.onPrivacy,
    required this.onNotifications,
    required this.onLanguage,
    required this.onGroups,
    required this.onStorage,
    required this.onHelp,
    required this.onLogout,
  });

  final VoidCallback onProfile;
  final VoidCallback onContactInfo;
  final VoidCallback onLinkedAccounts;
  final VoidCallback onDevices;
  final VoidCallback onSecurity;
  final VoidCallback onPrivacy;
  final VoidCallback onNotifications;
  final VoidCallback onLanguage;
  final VoidCallback onGroups;
  final VoidCallback onStorage;
  final VoidCallback onHelp;
  final VoidCallback onLogout;
}

/// Screen 120 / D120 · Настройки: профиль, безопасность, приложение.
class InOneSettingsScreen extends StatelessWidget {
  const InOneSettingsScreen({
    super.key,
    required this.account,
    required this.actions,
    required this.languageLabel,
    required this.themeLabel,
    required this.onTab,
    required this.onAdd,
  });

  final InOneAccountSummary account;
  final InOneSettingsActions actions;

  /// Текущие значения для строки «Լեզու և տեսք» («Հայերեն · Ավտոմատ»).
  final String languageLabel;
  final String themeLabel;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      nav: InOneBottomNav(selected: InOneTab.profile, onSelected: onTab, onAdd: onAdd),
      bigTitle: 'Կարգավորումներ',
      children: [
        InkWell(
          onTap: actions.onProfile,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 6, 20, 4),
            child: Row(
              children: [
                InOneToneAvatar(initials: account.initials, tone: account.tone, size: 64, fontSize: 20),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(account.name, style: InOneText.style(17, FontWeight.w700, c.text)),
                      const SizedBox(height: 2),
                      Text(account.nickname, style: InOneText.style(12, FontWeight.w400, c.muted)),
                      if (account.verified) ...[
                        const SizedBox(height: 3),
                        Row(
                          children: [
                            Icon(InOneIcons.check, size: 13, color: c.link),
                            const SizedBox(width: 5),
                            Text('Հաստատված հաշիվ', style: InOneText.style(11.5, FontWeight.w700, c.link)),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                const InOneChevron(),
              ],
            ),
          ),
        ),
        const InOneSectionTitle('Հաշիվ', top: 14),
        InOneSettingsRow(
          icon: InOneIcons.profile,
          title: 'Պրոֆիլ',
          subtitle: 'Անուն, մականուն, նկար',
          onTap: actions.onProfile,
        ),
        InOneSettingsRow(
          icon: InOneIcons.mail,
          tone: InOneChipTone.blue,
          title: 'Կապի տվյալներ',
          subtitle: 'Էլ. փոստ և հեռախոս',
          onTap: actions.onContactInfo,
        ),
        InOneSettingsRow(
          icon: InOneIcons.link,
          tone: InOneChipTone.purple,
          title: 'Կապակցված հաշիվներ',
          subtitle: 'Google, Apple',
          onTap: actions.onLinkedAccounts,
        ),
        InOneSettingsRow(
          icon: InOneIcons.device,
          tone: InOneChipTone.warn,
          title: 'Սարքեր',
          subtitle: context.trn('{0} ակտիվ սարք', account.deviceCount),
          onTap: actions.onDevices,
        ),
        const InOneSectionTitle('Անվտանգություն և գաղտնիություն'),
        InOneSettingsRow(
          icon: InOneIcons.privacy,
          title: 'Անվտանգություն',
          subtitle: 'PIN, կենսաչափական բացում',
          onTap: actions.onSecurity,
        ),
        InOneSettingsRow(
          icon: InOneIcons.lock,
          tone: InOneChipTone.blue,
          title: 'Գաղտնիություն',
          subtitle: 'Ով ինչ է տեսնում',
          onTap: actions.onPrivacy,
        ),
        const InOneSectionTitle('Հավելված'),
        InOneSettingsRow(
          icon: InOneIcons.bell,
          tone: InOneChipTone.warn,
          title: 'Ծանուցումներ',
          onTap: actions.onNotifications,
        ),
        InOneSettingsRow(
          icon: InOneIcons.globe,
          tone: InOneChipTone.purple,
          title: 'Լեզու և տեսք',
          subtitle: '$languageLabel · $themeLabel',
          onTap: actions.onLanguage,
        ),
        InOneSettingsRow(
          icon: InOneIcons.group,
          title: 'Խմբեր',
          subtitle: 'Լռելյայն կարգավորումներ',
          onTap: actions.onGroups,
        ),
        InOneSettingsRow(
          icon: InOneIcons.storage,
          tone: InOneChipTone.blue,
          title: 'Պահոց և տվյալներ',
          onTap: actions.onStorage,
        ),
        const InOneSectionTitle('Այլ'),
        InOneSettingsRow(
          icon: InOneIcons.help,
          tone: InOneChipTone.neutral,
          title: 'Օգնություն և մեր մասին',
          onTap: actions.onHelp,
        ),
        InOneSettingsRow(
          icon: InOneIcons.logout,
          tone: InOneChipTone.red,
          title: 'Դուրս գալ',
          showChevron: false,
          danger: true,
          onTap: actions.onLogout,
        ),
        const SizedBox(height: 12),
      ],
    );
  }
}
