import 'package:flutter/material.dart' hide Text;

import '../../models/inone_tasks_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 163 / D163 · Նախագծի տախտակ: доска задач по колонкам с горизонтальной прокруткой.
class InOneKanbanBoardScreen extends StatelessWidget {
  const InOneKanbanBoardScreen({
    super.key,
    required this.columns,
    required this.onOpenTask,
    required this.onNewTask,
    required this.onBack,
    required this.onListView,
  });

  final List<InOneTaskBoardColumn> columns;
  final ValueChanged<InOneTask> onOpenTask;
  final VoidCallback onNewTask;
  final VoidCallback onBack;

  /// Переключение на список задач.
  final VoidCallback onListView;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneShell(
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
            child: Row(
              children: [
                InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Հետ', onTap: onBack, size: 28),
                const SizedBox(width: 4),
                Expanded(
                  child: Text('Նախագծի տախտակ', style: InOneText.style(16, FontWeight.w700, c.text)),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              children: [
                InOneChoicePill(label: 'Ցուցակ', selected: false, onTap: onListView),
                const SizedBox(width: 8),
                InOneChoicePill(label: 'Տախտակ', selected: true, onTap: null),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Expanded(
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              itemCount: columns.length,
              separatorBuilder: (_, __) => const SizedBox(width: 12),
              itemBuilder: (context, i) => SizedBox(width: 196, child: _column(context, columns[i])),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
            child: InOneButton(
              label: 'Նոր առաջադրանք',
              leading: Icon(InOneIcons.plus, size: 20, color: c.onAccent),
              onPressed: onNewTask,
            ),
          ),
        ],
      ),
    );
  }

  Widget _column(BuildContext context, InOneTaskBoardColumn col) {
    final c = context.inone;
    final (_, dot) = inOneToneOf(c, col.tone);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Container(width: 8, height: 8, decoration: BoxDecoration(color: dot, shape: BoxShape.circle)),
            const SizedBox(width: 7),
            Expanded(child: Text(col.title, style: InOneText.style(12.5, FontWeight.w700, c.text))),
            Text('${col.tasks.length}', style: InOneText.style(11, FontWeight.w400, c.muted)),
          ],
        ),
        const SizedBox(height: 10),
        Expanded(
          child: ListView.separated(
            itemCount: col.tasks.length,
            separatorBuilder: (_, __) => const SizedBox(height: 10),
            itemBuilder: (context, i) => _card(context, col, col.tasks[i]),
          ),
        ),
      ],
    );
  }

  Widget _card(BuildContext context, InOneTaskBoardColumn col, InOneTask t) {
    final c = context.inone;
    final (tagBg, tagFg) = inOneToneOf(c, col.tone);
    return Material(
      color: c.bg,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: c.border)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => onOpenTask(t),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: tagBg, borderRadius: BorderRadius.circular(7)),
                child: Text(t.projectName, maxLines: 1, style: InOneText.style(10, FontWeight.w700, tagFg)),
              ),
              const SizedBox(height: 8),
              Text(t.title, style: InOneText.style(12.5, FontWeight.w700, c.text, height: 1.35)),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: Text(t.dueLabel, style: InOneText.style(11, FontWeight.w400, c.muted))),
                  InOneToneAvatar(initials: t.assigneeInitials, tone: t.assigneeTone, size: 22, fontSize: 9),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
