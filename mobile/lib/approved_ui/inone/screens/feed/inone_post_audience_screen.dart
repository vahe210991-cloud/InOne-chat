import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 111 / D111 · Кто может видеть публикацию.
class InOnePostAudienceScreen extends StatefulWidget {
  const InOnePostAudienceScreen({
    super.key,
    required this.selected,
    required this.onConfirm,
    required this.onClose,
    this.groupName,
  });

  final InOneAudience selected;
  final ValueChanged<InOneAudience> onConfirm;
  final VoidCallback onClose;

  /// Название выбранной группы (показывается в подписи варианта «Խումբ»).
  final String? groupName;

  @override
  State<InOnePostAudienceScreen> createState() => _InOnePostAudienceScreenState();
}

class _InOnePostAudienceScreenState extends State<InOnePostAudienceScreen> {
  late InOneAudience _value = widget.selected;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    Widget option(InOneAudience a, String title, String sub) =>
        InOneRadioRow(title: title, subtitle: sub, selected: _value == a, onTap: () => setState(() => _value = a));
    return InOneKitScreen(
      title: 'Ով կարող է տեսնել',
      onClose: widget.onClose,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 8),
          child: Text('Ընտրեք՝ ում համար է հրապարակումը։', style: InOneText.style(13, FontWeight.w400, c.sub)),
        ),
        option(InOneAudience.organization, 'Կազմակերպության բոլոր անդամները', 'Բոլորը, ովքեր ունեն մուտք կազմակերպությանը'),
        option(InOneAudience.group, 'Խումբ', widget.groupName == null ? 'Ընտրեք խումբ' : context.trf('Ընտրեք խումբ՝ {0}', [widget.groupName])),
        option(InOneAudience.contacts, 'Իմ կոնտակտները', 'Միայն ձեր կոնտակտները'),
        option(InOneAudience.onlyMe, 'Միայն ես', 'Պահպանել որպես սևագիր'),
      ],
      dock: InOneButton(label: 'Պատրաստ է', onPressed: () => widget.onConfirm(_value)),
    );
  }
}
