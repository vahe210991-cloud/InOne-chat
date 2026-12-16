import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_tasks_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 170 / D170 · Նախագծեր: список проектов с прогрессом.
class InOneProjectsListScreen extends StatelessWidget {
  const InOneProjectsListScreen({
    super.key,
    required this.projects,
    required this.onOpen,
    required this.onNew,
    required this.onSearch,
  });

  final List<InOneProjectSummary> projects;
  final ValueChanged<InOneProjectSummary> onOpen;
  final VoidCallback onNew;
  final VoidCallback onSearch;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      bigTitle: 'Նախագծեր',
      actions: [InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: onSearch)],
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
          child: InOneSearchBar(hint: 'Որոնել նախագծեր', onTap: onSearch),
        ),
        for (final p in projects) _card(context, p),
        const SizedBox(height: 12),
      ],
      dock: InOneButton(
        label: 'Նոր նախագիծ',
        leading: Icon(InOneIcons.plus, size: 20, color: c.onAccent),
        onPressed: onNew,
      ),
    );
  }

  Widget _card(BuildContext context, InOneProjectSummary p) {
    final c = context.inone;
    final pct = (p.progress * 100).round();
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
      child: Material(
        color: c.bg,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: c.border)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => onOpen(p),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    InOneToneTile(icon: InOneIcons.folder, tone: p.statusTone, size: 44, iconSize: 22),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(p.name, style: InOneText.style(14, FontWeight.w700, c.text)),
                          const SizedBox(height: 2),
                          Text(p.meta, style: InOneText.style(11.5, FontWeight.w400, c.muted)),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    InOneStatusChip(p.statusLabel, tone: p.statusTone),
                  ],
                ),
                const SizedBox(height: 14),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('$pct%', style: InOneText.style(11.5, FontWeight.w600, c.sub)),
                    Text(
                      context.trn('{0} բաց առաջադրանք', p.openTasks),
                      style: InOneText.style(11.5, FontWeight.w600, c.sub),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                InOneProgressBar(value: p.progress),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
