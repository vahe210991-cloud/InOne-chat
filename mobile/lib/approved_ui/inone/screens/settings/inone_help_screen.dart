import 'package:flutter/material.dart' hide Text;

import '../../theme/inone_theme.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Screen 133 / D133 · Помощь и информация о приложении.
class InOneHelpScreen extends StatelessWidget {
  const InOneHelpScreen({
    super.key,
    required this.versionLabel,
    required this.onHelpCenter,
    required this.onSupport,
    required this.onTerms,
    required this.onPrivacyPolicy,
    required this.onBack,
  });

  /// «Տարբերակ 1.0.0 (100)».
  final String versionLabel;
  final VoidCallback onHelpCenter;
  final VoidCallback onSupport;
  final VoidCallback onTerms;
  final VoidCallback onPrivacyPolicy;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Օգնություն և մեր մասին',
      onBack: onBack,
      children: [
        InOneSettingsRow(
          icon: InOneIcons.help,
          title: 'Օգնության կենտրոն',
          subtitle: 'Հաճախ տրվող հարցեր',
          onTap: onHelpCenter,
        ),
        InOneSettingsRow(
          icon: InOneIcons.chat,
          tone: InOneChipTone.blue,
          title: 'Կապ աջակցության հետ',
          subtitle: 'Գրեք մեզ',
          onTap: onSupport,
        ),
        InOneSettingsRow(
          icon: InOneIcons.note,
          tone: InOneChipTone.neutral,
          title: 'Օգտագործման պայմաններ',
          onTap: onTerms,
        ),
        InOneSettingsRow(
          icon: InOneIcons.lock,
          tone: InOneChipTone.neutral,
          title: 'Գաղտնիության քաղաքականություն',
          onTap: onPrivacyPolicy,
        ),
        InOneCardBox(
          margin: const EdgeInsets.fromLTRB(20, 20, 20, 0),
          child: Column(
            children: [
              Text('InOne', style: InOneText.style(15, FontWeight.w700, c.text)),
              const SizedBox(height: 4),
              Text(versionLabel, style: InOneText.style(12, FontWeight.w400, c.muted)),
            ],
          ),
        ),
      ],
    );
  }
}
