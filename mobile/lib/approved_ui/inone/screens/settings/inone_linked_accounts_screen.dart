import 'package:flutter/material.dart' hide Text;

import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Screen 124 / D124 · Привязанные аккаунты (Google, Apple) и основной способ входа.
class InOneLinkedAccountsScreen extends StatefulWidget {
  const InOneLinkedAccountsScreen({
    super.key,
    required this.accounts,
    required this.onLink,
    required this.onUnlink,
    required this.onBack,
    this.hasPassword = true,
  });

  final List<InOneLinkedAccount> accounts;

  /// Есть ли вход по e-mail и паролю. Если нет — последний привязанный аккаунт отключить нельзя.
  final bool hasPassword;

  /// Привязка/отвязка. `null` — успех.
  final Future<InOneFailure?> Function(InOneProvider provider) onLink;
  final Future<InOneFailure?> Function(InOneProvider provider) onUnlink;
  final VoidCallback onBack;

  @override
  State<InOneLinkedAccountsScreen> createState() => _InOneLinkedAccountsScreenState();
}

class _InOneLinkedAccountsScreenState extends State<InOneLinkedAccountsScreen> with InOneActionState<InOneLinkedAccountsScreen> {
  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final linkedCount = widget.accounts.where((a) => a.linked).length;
    final canUnlink = widget.hasPassword || linkedCount > 1;
    return InOneKitScreen(
      title: 'Կապակցված հաշիվներ',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        const InOneSectionTitle('Մուտքի եղանակներ', top: 10),
        if (widget.hasPassword)
          const InOneRow(
            leading: InOneToneTile(icon: InOneIcons.mail),
            title: 'Էլ. փոստ և գաղտնաբառ',
            subtitle: 'Հիմնական եղանակ',
            trailing: InOneStatusChip('Հիմնական'),
          ),
        for (final a in widget.accounts)
          InOneRow(
            leading: Container(
              width: 40,
              height: 40,
              alignment: Alignment.center,
              decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(12)),
              child: Text(
                a.provider == InOneProvider.google ? 'G' : 'A',
                style: InOneText.style(17, FontWeight.w800, c.text),
              ),
            ),
            title: a.provider == InOneProvider.google ? 'Google' : 'Apple',
            subtitle: a.linked ? (a.accountLabel ?? '') : 'Կապակցված չէ',
            trailing: a.linked
                ? InOneSmallButton(
                    label: 'Անջատել',
                    loading: isBusy(a.provider),
                    onTap: (blocked || !canUnlink) ? null : () => run(a.provider, () => widget.onUnlink(a.provider)),
                  )
                : InOneSmallButton(
                    label: 'Կապել',
                    primary: true,
                    loading: isBusy(a.provider),
                    onTap: blocked ? null : () => run(a.provider, () => widget.onLink(a.provider)),
                  ),
          ),
        const InOneInfoNote(
          text: 'Առնվազն մեկ մուտքի եղանակ պետք է մնա ակտիվ։ Վերջինը անջատել հնարավոր չէ։',
        ),
      ],
    );
  }
}
