import 'package:flutter/material.dart' hide Text;

import '../models/inone_tasks_models.dart';
import '../theme/inone_theme.dart';
import 'inone_icons.dart';
import 'inone_screen_kit.dart';
import 'inone_text.dart';

/// Текст и тон метки статуса задачи. Текст переводится виджетом [Text].
(String, InOneChipTone) inOneTaskTag(InOneTask task) {
  if (task.done) return ('Ավարտված', InOneChipTone.green);
  if (task.urgent) return ('Հրատապ', InOneChipTone.red);
  return switch (task.status) {
    InOneTaskStatus.todo => ('Նոր', InOneChipTone.blue),
    InOneTaskStatus.inProgress => ('Ընթացքում', InOneChipTone.warn),
    InOneTaskStatus.review => ('Ստուգում', InOneChipTone.purple),
    InOneTaskStatus.done => ('Ավարտված', InOneChipTone.green),
  };
}

/// Галочка-чекбокс (`.chk`).
class InOneCheck extends StatelessWidget {
  const InOneCheck({super.key, required this.checked, this.onTap});

  final bool checked;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        width: 22,
        height: 22,
        decoration: BoxDecoration(
          color: checked ? c.brand : Colors.transparent,
          border: Border.all(color: checked ? c.brand : c.line, width: 2),
          borderRadius: BorderRadius.circular(7),
        ),
        child: checked ? Icon(InOneIcons.check, size: 14, color: Colors.white) : null,
      ),
    );
  }
}

/// Строка задачи: галочка, название, мета и метка статуса.
class InOneTaskRow extends StatelessWidget {
  const InOneTaskRow({super.key, required this.task, this.onTap, this.onToggle});

  final InOneTask task;
  final VoidCallback? onTap;
  final VoidCallback? onToggle;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final (tag, tone) = inOneTaskTag(task);
    final (tagBg, tagFg) = inOneToneOf(c, tone);
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 13),
        decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.rowLine))),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            InOneCheck(checked: task.done, onTap: onToggle),
            const SizedBox(width: 12),
            Expanded(
              child: Opacity(
                opacity: task.done ? 0.55 : 1,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      task.title,
                      style: InOneText.style(14, FontWeight.w700, c.text).copyWith(
                        decoration: task.done ? TextDecoration.lineThrough : TextDecoration.none,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(task.meta, style: InOneText.style(12, FontWeight.w400, c.muted)),
                  ],
                ),
              ),
            ),
            const SizedBox(width: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(color: tagBg, borderRadius: BorderRadius.circular(7)),
              child: Text(tag, maxLines: 1, style: InOneText.style(10, FontWeight.w700, tagFg)),
            ),
          ],
        ),
      ),
    );
  }
}
