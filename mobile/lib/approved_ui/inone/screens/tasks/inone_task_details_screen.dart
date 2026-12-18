import 'package:flutter/material.dart' hide Text;

import '../../models/inone_tasks_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_tasks_widgets.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';
import '../../l10n/inone_l10n.dart';
import '../../widgets/inone_ds_widgets.dart';

/// Screen 161 / D161 · Карточка задачи: сведения, описание, ենթաառաջադրանքներ, действия.
class InOneTaskDetailsScreen extends StatefulWidget {
  const InOneTaskDetailsScreen({
    super.key,
    required this.details,
    required this.onBack,
    required this.onMore,
    required this.onToggleSubtask,
    required this.onChangeStatus,
    this.onComplete,
    this.onCompleted,
  });

  final InOneTaskDetails details;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final ValueChanged<InOneSubtask> onToggleSubtask;
  final VoidCallback onChangeStatus;

  /// Завершение задачи. `null` — успех.
  final Future<InOneFailure?> Function()? onComplete;
  final VoidCallback? onCompleted;

  @override
  State<InOneTaskDetailsScreen> createState() => _InOneTaskDetailsScreenState();
}

class _InOneTaskDetailsScreenState extends State<InOneTaskDetailsScreen> with InOneActionState<InOneTaskDetailsScreen> {
  void _complete() {
    final call = widget.onComplete;
    if (call == null) return;
    run('complete', call, onSuccess: widget.onCompleted);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = widget.details;
    final total = d.subtasks.length;
    final doneCount = d.subtasks.where((s) => s.done).length;
    final value = total == 0 ? 0.0 : doneCount / total;
    return InOneKitScreen(
      banner: bannerText,
      header: Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Transform.translate(
              offset: const Offset(-10, 0),
              child: InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Հետ', onTap: widget.onBack, size: 28),
            ),
            InOneIconAction(icon: InOneIcons.more, semanticLabel: 'Ավելին', onTap: widget.onMore, size: 22),
          ],
        ),
      ),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              InOneStatusChip(d.statusLabel, tone: d.statusTone),
              const SizedBox(height: 10),
              Text(d.task.title, style: InOneText.style(21, FontWeight.w700, c.text, height: 1.25)),
              const SizedBox(height: 6),
              Text(d.projectName, style: InOneText.style(12.5, FontWeight.w400, c.muted)),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
          child: Column(
            children: [
              InOneInfoRow(icon: InOneIcons.profile, title: d.assigneeName, subtitle: 'Պատասխանատու'),
              InOneInfoRow(icon: InOneIcons.calendar, title: d.dueLabel, subtitle: 'Ժամկետ'),
              InOneInfoRow(icon: InOneIcons.privacy, title: d.priorityLabel, subtitle: 'Առաջնահերթություն'),
              InOneInfoRow(icon: InOneIcons.folder, title: d.projectName, subtitle: 'Նախագիծ', last: true),
            ],
          ),
        ),
        const InOneSectionTitle('Նկարագրություն', top: 18),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Text(d.description, style: InOneText.style(12.5, FontWeight.w400, c.sub, height: 1.55)),
        ),
        InOneSectionTitle(context.trf('Ենթաառաջադրանքներ · {0}/{1}', [doneCount, total]), top: 18),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneProgressBar(value: value),
        ),
        const SizedBox(height: 6),
        for (final s in d.subtasks)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
            decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.rowLine))),
            child: Row(
              children: [
                InOneCheck(checked: s.done, onTap: () => widget.onToggleSubtask(s)),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    s.title,
                    style: InOneText.style(13, FontWeight.w400, s.done ? c.muted : c.text).copyWith(
                      decoration: s.done ? TextDecoration.lineThrough : TextDecoration.none,
                    ),
                  ),
                ),
              ],
            ),
          ),
        const SizedBox(height: 12),
      ],
      dock: inOneDockRow([
        InOneButton(label: 'Փոխել փուլը', kind: InOneButtonKind.outline, onPressed: widget.onChangeStatus),
        InOneButton(
          label: 'Ավարտել',
          leading: Icon(InOneIcons.check, size: 20, color: c.onAccent),
          loading: isBusy('complete'),
          onPressed: (blocked || widget.onComplete == null) ? null : _complete,
        ),
      ]),
    );
  }
}
