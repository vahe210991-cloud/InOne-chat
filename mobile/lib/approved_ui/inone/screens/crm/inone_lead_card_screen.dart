import 'package:flutter/material.dart' hide Text;

import '../../models/inone_crm_org_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 181 / D181 · Լիդի քարտ: обложка 4:1, аватар на половину на обложке,
/// имя с меткой статуса, действия, контакты и история. Чужой профиль не редактируется.
class InOneLeadCardScreen extends StatelessWidget {
  const InOneLeadCardScreen({
    super.key,
    required this.card,
    required this.onBack,
    required this.onMore,
    required this.onCall,
    required this.onMessage,
    required this.onEmail,
    required this.onChangeStage,
    required this.onConvert,
  });

  final InOneLeadCardData card;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final VoidCallback onCall;
  final VoidCallback onMessage;
  final VoidCallback onEmail;
  final VoidCallback onChangeStage;
  final VoidCallback onConvert;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = card;
    return InOneKitScreen(
      header: Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Transform.translate(
              offset: const Offset(-10, 0),
              child: InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Հետ', onTap: onBack, size: 28),
            ),
            InOneIconAction(icon: InOneIcons.more, semanticLabel: 'Ավելին', onTap: onMore, size: 22),
          ],
        ),
      ),
      children: [
        const SizedBox(height: 8),
        InOnePhoto(aspectRatio: 4, radius: 0, label: 'cover · 4:1 · upload 2400×600, crops to fit'),
        Transform.translate(
          offset: const Offset(0, -40),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 80,
                  height: 80,
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: c.bg,
                    shape: BoxShape.circle,
                    boxShadow: [BoxShadow(color: c.avatarShadow, blurRadius: 14, offset: const Offset(0, 4))],
                  ),
                  child: InOneToneAvatar(initials: d.initials, tone: d.tone, size: 72, fontSize: 26),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(top: 50),
                    child: Row(
                      children: [
                        Flexible(
                          child: Text(
                            d.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: InOneText.style(17, FontWeight.w700, c.text),
                          ),
                        ),
                        const SizedBox(width: 8),
                        InOneStatusChip(d.statusLabel, tone: d.statusTone),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
        InOneActionTiles(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          actions: [
            InOneTileAction(icon: InOneIcons.call, label: 'Զանգել', onTap: onCall),
            InOneTileAction(icon: InOneIcons.chat, label: 'Գրել', onTap: onMessage),
            InOneTileAction(icon: InOneIcons.mail, label: 'Էլ. փոստ', onTap: onEmail),
          ],
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
          child: Column(
            children: [
              InOneInfoRow(icon: InOneIcons.mail, title: d.email, subtitle: 'Էլ. փոստ'),
              InOneInfoRow(icon: InOneIcons.call, title: d.phone, subtitle: 'Հեռախոս'),
              InOneInfoRow(icon: InOneIcons.building, title: d.company, subtitle: 'Կազմակերպություն'),
              InOneInfoRow(icon: InOneIcons.group, title: d.responsible, subtitle: 'Պատասխանատու', last: true),
            ],
          ),
        ),
        const InOneSectionTitle('Գործողություններ', top: 18),
        for (final item in d.timeline)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 0),
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 10),
              decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.rowLine))),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Builder(
                      builder: (context) {
                        final (_, dot) = inOneToneOf(context.inone, item.tone);
                        return Container(width: 8, height: 8, decoration: BoxDecoration(color: dot, shape: BoxShape.circle));
                      },
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(item.title, style: InOneText.style(13, FontWeight.w700, c.text)),
                        const SizedBox(height: 2),
                        Text(item.subtitle, style: InOneText.style(11.5, FontWeight.w400, c.muted)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 12),
      ],
      dock: inOneDockRow([
        InOneButton(label: 'Փոխել փուլը', kind: InOneButtonKind.outline, onPressed: onChangeStage),
        InOneButton(label: 'Վերածել գործարքի', onPressed: onConvert),
      ]),
    );
  }
}
