import 'package:flutter/material.dart' hide Text;

import '../../models/inone_settings_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 123 / D123 · Контактные данные: e-mail, резервный e-mail, телефон.
class InOneContactInfoScreen extends StatelessWidget {
  const InOneContactInfoScreen({
    super.key,
    required this.info,
    required this.onAddBackupEmail,
    required this.onVerifyPhone,
    required this.onBack,
  });

  final InOneContactInfo info;
  final VoidCallback onAddBackupEmail;
  final VoidCallback onVerifyPhone;
  final VoidCallback onBack;

  Widget _card(
    BuildContext context, {
    required String title,
    required String value,
    required Widget badge,
    String? caption,
  }) {
    final c = context.inone;
    return InOneCardBox(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(title, style: InOneText.style(13, FontWeight.w700, c.text)),
              badge,
            ],
          ),
          const SizedBox(height: 8),
          Text(value, style: InOneText.style(15, FontWeight.w600, c.text)),
          if (caption != null) ...[
            const SizedBox(height: 4),
            Text(caption, style: InOneText.style(12, FontWeight.w400, c.muted)),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return InOneKitScreen(
      title: 'Կապի տվյալներ',
      onBack: onBack,
      children: [
        _card(
          context,
          title: 'Էլ. փոստ',
          value: info.email,
          badge: info.emailVerified
              ? const InOneStatusChip('Հաստատված')
              : const InOneStatusChip('Չհաստատված', tone: InOneChipTone.warn),
        ),
        _card(
          context,
          title: 'Պահուստային էլ. փոստ',
          value: info.backupEmail ?? '—',
          badge: info.backupEmail == null
              ? const InOneStatusChip('Նշված չէ', tone: InOneChipTone.neutral)
              : const InOneStatusChip('Հաստատված'),
          caption: 'Օգտագործվում է մուտքը վերականգնելու համար',
        ),
        _card(
          context,
          title: 'Հեռախոս',
          value: info.phoneMasked ?? '—',
          badge: info.phoneVerified
              ? const InOneStatusChip('Հաստատված')
              : const InOneStatusChip('Չհաստատված', tone: InOneChipTone.warn),
          caption: info.phoneVerified ? null : 'Հաստատեք համարը կոդով',
        ),
      ],
      dock: info.phoneVerified
          ? InOneButton(label: 'Ավելացնել փոստ', kind: InOneButtonKind.outline, onPressed: onAddBackupEmail)
          : inOneDockRow([
              InOneButton(label: 'Ավելացնել փոստ', kind: InOneButtonKind.outline, onPressed: onAddBackupEmail),
              InOneButton(label: 'Հաստատել համարը', onPressed: onVerifyPhone),
            ]),
    );
  }
}
