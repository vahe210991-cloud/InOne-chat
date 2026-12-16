import 'package:flutter/material.dart' hide Text;

import '../../models/inone_crm_org_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 194 / D194 · Կապեր: связи с другими организациями, входящие запросы и поиск.
class InOneOrgLinksScreen extends StatefulWidget {
  const InOneOrgLinksScreen({
    super.key,
    required this.links,
    required this.onAccept,
    required this.onDecline,
    required this.onSearch,
    required this.onNewLink,
    required this.onBack,
  });

  final List<InOneOrgLink> links;

  /// Решение по запросу. `null` — успех.
  final Future<InOneFailure?> Function(InOneOrgLink link) onAccept;
  final Future<InOneFailure?> Function(InOneOrgLink link) onDecline;
  final ValueChanged<String> onSearch;
  final VoidCallback onNewLink;
  final VoidCallback onBack;

  @override
  State<InOneOrgLinksScreen> createState() => _InOneOrgLinksScreenState();
}

class _InOneOrgLinksScreenState extends State<InOneOrgLinksScreen> with InOneActionState<InOneOrgLinksScreen> {
  final TextEditingController _query = TextEditingController();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final active = widget.links.where((l) => !l.pending).toList();
    final pending = widget.links.where((l) => l.pending).toList();
    return InOneKitScreen(
      title: 'Կապեր',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 8),
          child: Text(
            'Կապը թույլ է տալիս կիսվել նախագծերով և ֆայլերով այլ կազմակերպությունների հետ։',
            style: InOneText.style(13, FontWeight.w400, c.sub, height: 1.55),
          ),
        ),
        const InOneSectionTitle('Կապեր', top: 6),
        for (final l in active)
          InOneRow(
            leading: InOneToneTile(icon: InOneIcons.building, tone: InOneChipTone.green, size: 44, iconSize: 22),
            title: l.name,
            subtitle: l.subtitle,
            trailing: InOneStatusChip('Հաստատված', tone: InOneChipTone.green),
          ),
        for (final l in pending)
          InOneRow(
            leading: InOneToneTile(icon: InOneIcons.building, tone: InOneChipTone.warn, size: 44, iconSize: 22),
            title: l.name,
            subtitle: 'Սպասում է հաստատման',
            trailing: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                InOneSmallButton(
                  label: 'Մերժել',
                  loading: isBusy('d${l.id}'),
                  onTap: blocked ? null : () => run('d${l.id}', () => widget.onDecline(l)),
                ),
                const SizedBox(width: 8),
                InOneSmallButton(
                  label: 'Ընդունել',
                  primary: true,
                  loading: isBusy('a${l.id}'),
                  onTap: blocked ? null : () => run('a${l.id}', () => widget.onAccept(l)),
                ),
              ],
            ),
          ),
        const InOneSectionTitle('Նոր կապ', top: 18),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneSearchInput(
            controller: _query,
            hint: 'Որոնել կազմակերպություն',
            onChanged: widget.onSearch,
          ),
        ),
        const SizedBox(height: 12),
      ],
      dock: InOneButton(
        label: 'Ավելացնել կապ',
        leading: Icon(InOneIcons.plus, size: 20, color: c.onAccent),
        onPressed: widget.onNewLink,
      ),
    );
  }
}
