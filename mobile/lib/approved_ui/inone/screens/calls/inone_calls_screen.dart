import 'package:flutter/material.dart' hide Semantics, Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

String inOneCallDirectionLabel(InOneCallDirection d) {
  switch (d) {
    case InOneCallDirection.incoming:
      return 'Մուտքային';
    case InOneCallDirection.outgoing:
      return 'Ելքային';
    case InOneCallDirection.missed:
      return 'Բաց թողնված';
  }
}

IconData inOneCallDirectionIcon(InOneCallDirection d) {
  switch (d) {
    case InOneCallDirection.incoming:
      return InOneIcons.callIncoming;
    case InOneCallDirection.outgoing:
      return InOneIcons.callOutgoing;
    case InOneCallDirection.missed:
      return InOneIcons.callMissed;
  }
}

/// Screen 140 / D140 · Звонки: история, вкладки «Բոլորը / Բաց թողնվածներ», «Նոր զանգ».
/// Контакты открываются только через поиск (иконка в шапке и «Նոր զանգ»).
class InOneCallsScreen extends StatefulWidget {
  const InOneCallsScreen({
    super.key,
    required this.calls,
    required this.onOpen,
    required this.onCall,
    required this.onSearch,
    required this.onNewCall,
    required this.onTab,
    required this.onAdd,
  });

  final List<InOneCallEntry> calls;
  final ValueChanged<InOneCallEntry> onOpen;
  final ValueChanged<InOneCallEntry> onCall;
  final VoidCallback onSearch;
  final VoidCallback onNewCall;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;

  @override
  State<InOneCallsScreen> createState() => _InOneCallsScreenState();
}

class _InOneCallsScreenState extends State<InOneCallsScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final shown = _tab == 0
        ? widget.calls
        : widget.calls.where((e) => e.direction == InOneCallDirection.missed).toList();
    return InOneKitScreen(
      nav: InOneBottomNav(selected: InOneTab.calls, onSelected: widget.onTab, onAdd: widget.onAdd),
      bigTitle: 'Զանգեր',
      actions: [InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: widget.onSearch)],
      children: [
        const SizedBox(height: 6),
        InOneTabsBar(labels: const ['Բոլորը', 'Բաց թողնվածներ'], selected: _tab, onChanged: (i) => setState(() => _tab = i)),
        for (final e in shown) _row(context, e),
      ],
      dock: InOneButton(
        label: 'Նոր զանգ',
        leading: Icon(InOneIcons.call, size: 20, color: c.onAccent),
        onPressed: widget.onNewCall,
      ),
    );
  }

  Widget _row(BuildContext context, InOneCallEntry e) {
    final c = context.inone;
    final missed = e.direction == InOneCallDirection.missed;
    return InOneRow(
      leading: InOneToneAvatar(initials: e.initials, tone: e.tone, size: 44, fontSize: 14),
      title: e.name,
      titleColor: missed ? c.dangerText : null,
      onTap: () => widget.onOpen(e),
      subtitleWidget: Row(
        children: [
          Icon(inOneCallDirectionIcon(e.direction), size: 14, color: missed ? c.dangerText : c.link),
          const SizedBox(width: 5),
          Flexible(
            child: Text(
              '${context.tr(inOneCallDirectionLabel(e.direction))} · ${e.timeLabel}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: InOneText.style(12, FontWeight.w400, missed ? c.dangerText : c.muted),
            ),
          ),
        ],
      ),
      trailing: Semantics(
        button: true,
        label: 'Զանգել',
        child: GestureDetector(
          onTap: () => widget.onCall(e),
          child: SizedBox(width: 36, height: 36, child: Icon(InOneIcons.call, size: 22, color: c.link)),
        ),
      ),
    );
  }
}
