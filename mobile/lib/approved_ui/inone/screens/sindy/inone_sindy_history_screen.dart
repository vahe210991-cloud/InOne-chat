import 'package:flutter/material.dart' hide Text;

import '../../models/inone_files_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 92 / D92 · Sindy AI: история разговоров.
class InOneSindyHistoryScreen extends StatefulWidget {
  const InOneSindyHistoryScreen({
    super.key,
    required this.entries,
    required this.onOpen,
    required this.onBack,
    required this.onMore,
    required this.onNewChat,
  });

  final List<InOneSindyHistoryEntry> entries;
  final ValueChanged<InOneSindyHistoryEntry> onOpen;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final VoidCallback onNewChat;

  @override
  State<InOneSindyHistoryScreen> createState() => _InOneSindyHistoryScreenState();
}

class _InOneSindyHistoryScreenState extends State<InOneSindyHistoryScreen> {
  final TextEditingController _query = TextEditingController();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final q = _query.text.trim().toLowerCase();
    final shown = widget.entries
        .where((e) => q.isEmpty || e.title.toLowerCase().contains(q) || e.preview.toLowerCase().contains(q))
        .toList();
    final rows = <Widget>[];
    String? lastGroup;
    for (final e in shown) {
      if (e.groupLabel != lastGroup) {
        rows.add(InOneSectionTitle(e.groupLabel, top: 14));
        lastGroup = e.groupLabel;
      }
      rows.add(
        InOneRow(
          leading: const InOneToneTile(icon: InOneIcons.sparkle, circle: true, iconSize: 19),
          title: e.title,
          subtitle: e.preview,
          onTap: () => widget.onOpen(e),
          trailing: Text(e.timeLabel, style: InOneText.style(11, FontWeight.w400, c.muted)),
        ),
      );
    }
    return InOneKitScreen(
      title: 'Պատմություն',
      onBack: widget.onBack,
      actions: [InOneIconAction(icon: InOneIcons.more, semanticLabel: 'Ավելին', onTap: widget.onMore, size: 22)],
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: InOneSearchInput(controller: _query, hint: 'Որոնել զրույցներում', onChanged: (_) => setState(() {})),
        ),
        ...rows,
      ],
      dock: InOneButton(
        label: 'Նոր զրույց',
        leading: Icon(InOneIcons.plus, size: 20, color: c.onAccent),
        onPressed: widget.onNewChat,
      ),
    );
  }
}
