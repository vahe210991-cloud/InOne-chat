import 'package:flutter/material.dart' hide Text;

import '../../models/inone_tasks_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_tasks_widgets.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_ds_widgets.dart';

/// Screen 171 / D171 · Նախագծի քարտ: обложка, прогресс, показатели, ближайшие задачи.
class InOneProjectCardScreen extends StatelessWidget {
  const InOneProjectCardScreen({
    super.key,
    required this.details,
    required this.onBack,
    required this.onMore,
    required this.onFiles,
    required this.onBoard,
    required this.onOpenTask,
  });

  final InOneProjectDetails details;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final VoidCallback onFiles;
  final VoidCallback onBoard;
  final ValueChanged<InOneTask> onOpenTask;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = details;
    final s = d.summary;
    final pct = (s.progress * 100).round();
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
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
          child: InOnePhoto(aspectRatio: 16 / 7, radius: 16),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 0),
          child: Row(
            children: [
              InOneStatusChip(s.statusLabel, tone: s.statusTone),
              const SizedBox(width: 10),
              Expanded(child: Text(s.meta, style: InOneText.style(12, FontWeight.w400, c.muted))),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
          child: Text(s.name, style: InOneText.style(21, FontWeight.w700, c.text, height: 1.25)),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
          child: Text(d.createdLabel, style: InOneText.style(12.5, FontWeight.w400, c.muted)),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 6),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Առաջընթաց', style: InOneText.style(13, FontWeight.w700, c.text)),
              Text('$pct%', style: InOneText.style(13, FontWeight.w700, c.text)),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneProgressBar(value: s.progress),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: Row(
            children: [
              _stat(context, '${d.openCount}', 'Բաց'),
              const SizedBox(width: 10),
              _stat(context, '${d.doneCount}', 'Ավարտված'),
              const SizedBox(width: 10),
              _stat(context, '${d.teamCount}', 'Թիմ'),
            ],
          ),
        ),
        const InOneSectionTitle('Մոտակա առաջադրանքներ', top: 18),
        for (final t in d.upcoming) InOneTaskRow(task: t, onTap: () => onOpenTask(t)),
        const SizedBox(height: 12),
      ],
      dock: inOneDockRow([
        InOneButton(
          label: 'Ֆայլեր',
          kind: InOneButtonKind.outline,
          leading: Icon(InOneIcons.folder, size: 20, color: c.text),
          onPressed: onFiles,
        ),
        InOneButton(
          label: 'Տախտակ',
          leading: Icon(InOneIcons.board, size: 20, color: c.onAccent),
          onPressed: onBoard,
        ),
      ]),
    );
  }

  Widget _stat(BuildContext context, String value, String label) {
    final c = context.inone;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
        decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(14)),
        child: Column(
          children: [
            Text(value, style: InOneText.style(16, FontWeight.w800, c.text)),
            const SizedBox(height: 2),
            Text(label, style: InOneText.style(11, FontWeight.w400, c.muted)),
          ],
        ),
      ),
    );
  }
}
