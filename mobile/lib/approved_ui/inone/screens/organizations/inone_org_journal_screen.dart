import 'package:flutter/material.dart' hide Text;

import '../../models/inone_crm_org_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 193 / D193 · Մատյան: журнал действий в организации с фильтрами по категориям.
class InOneOrgJournalScreen extends StatefulWidget {
  const InOneOrgJournalScreen({super.key, required this.entries, required this.onBack});

  final List<InOneJournalEntry> entries;
  final VoidCallback onBack;

  @override
  State<InOneOrgJournalScreen> createState() => _InOneOrgJournalScreenState();
}

class _InOneOrgJournalScreenState extends State<InOneOrgJournalScreen> {
  int _filter = 0;

  List<InOneJournalEntry> get _visible {
    if (_filter == 0) return widget.entries;
    final cat = InOneJournalCategory.values[_filter];
    return widget.entries.where((e) => e.category == cat).toList();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Մատյան',
      onBack: widget.onBack,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneFilterChips(
            labels: const ['Բոլորը', 'Անդամներ', 'Դերեր', 'Նախագծեր'],
            selectedIndex: _filter,
            horizontalPadding: 13,
            fontSize: 12,
            onChanged: (i) => setState(() => _filter = i),
          ),
        ),
        const SizedBox(height: 8),
        for (final e in _visible)
          InOneRow(
            leading: InOneToneAvatar(initials: e.actorInitials, tone: e.actorTone, size: 36, fontSize: 11),
            title: e.actorName,
            subtitle: e.text,
            trailing: Text(e.timeLabel, maxLines: 1, style: InOneText.style(11, FontWeight.w400, c.muted)),
          ),
      ],
    );
  }
}
