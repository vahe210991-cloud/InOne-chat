import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_tasks_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 162 / D162 · Նոր առաջադրանք: форма внизу экрана.
class InOneNewTaskScreen extends StatefulWidget {
  const InOneNewTaskScreen({
    super.key,
    required this.onCreate,
    required this.onClose,
    required this.onPickProject,
    required this.onPickAssignee,
    required this.onPickDue,
    this.initialProject = '',
    this.initialAssignee = '',
    this.initialDue = '',
  });

  /// Создание. `null` — успех (экран закрывает вызывающий код).
  final Future<InOneFailure?> Function(InOneTaskDraft draft) onCreate;
  final VoidCallback onClose;

  /// Выбор проекта / исполнителя / срока; возвращают новое значение или `null`, если выбор отменён.
  final Future<String?> Function() onPickProject;
  final Future<String?> Function() onPickAssignee;
  final Future<String?> Function(String current) onPickDue;
  final String initialProject;
  final String initialAssignee;
  final String initialDue;

  @override
  State<InOneNewTaskScreen> createState() => _InOneNewTaskScreenState();
}

class _InOneNewTaskScreenState extends State<InOneNewTaskScreen> with InOneActionState<InOneNewTaskScreen> {
  final InOneFormController _form = InOneFormController(required: const ['title']);
  final TextEditingController _description = TextEditingController();
  late String _project = widget.initialProject;
  late String _assignee = widget.initialAssignee;
  late String _due = widget.initialDue;
  InOneTaskPriority _priority = InOneTaskPriority.medium;

  @override
  void dispose() {
    _form.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _chooseProject() async {
    final v = await widget.onPickProject();
    if (v == null || !mounted) return;
    setState(() => _project = v);
  }

  Future<void> _chooseAssignee() async {
    final v = await widget.onPickAssignee();
    if (v == null || !mounted) return;
    setState(() => _assignee = v);
  }

  Future<void> _chooseDue() async {
    final v = await widget.onPickDue(_due);
    if (v == null || !mounted) return;
    setState(() => _due = v);
  }

  void _create() {
    if (!_form.validate()) return;
    final draft = InOneTaskDraft(
      title: _form.value('title').trim(),
      description: _description.text.trim(),
      projectName: _project,
      assigneeName: _assignee,
      dueLabel: _due,
      priority: _priority,
    );
    run('create', () => widget.onCreate(draft));
  }

  String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '';
    return parts.take(2).map((p) => p.substring(0, 1)).join();
  }

  String _priorityLabel(InOneTaskPriority p) {
    switch (p) {
      case InOneTaskPriority.low:
        return 'Ցածր';
      case InOneTaskPriority.medium:
        return 'Միջին';
      case InOneTaskPriority.high:
        return 'Բարձր';
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Նոր առաջադրանք',
      onClose: widget.onClose,
      bottomAligned: true,
      banner: bannerText,
      children: [
        InOneField(
          form: _form,
          name: 'title',
          label: 'Վերնագիր',
          maxLength: 120,
          textInputAction: TextInputAction.next,
        ),
        InOneFormGroup(
          label: 'Նկարագրություն',
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              border: Border.all(color: c.line),
              borderRadius: BorderRadius.circular(InOneRadius.field),
            ),
            child: TextField(
              controller: _description,
              minLines: 3,
              maxLines: 3,
              cursorColor: c.link,
              style: InOneText.style(15, FontWeight.w500, c.text, height: 1.4),
              decoration: InputDecoration(
                isDense: true,
                border: InputBorder.none,
                hintText: context.tr('Կարճ նկարագրություն'),
                hintStyle: InOneText.style(15, FontWeight.w500, c.hint),
              ),
            ),
          ),
        ),
        InOneFormGroup(
          label: 'Նախագիծ',
          child: InOneFormBox(
            onTap: _chooseProject,
            child: Row(
              children: [
                Icon(InOneIcons.folder, size: 19, color: c.muted),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    _project.isEmpty ? 'Ընտրել նախագիծ' : _project,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: InOneText.style(15, FontWeight.w500, c.text),
                  ),
                ),
                Icon(InOneIcons.chevronRight, size: 20, color: c.muted),
              ],
            ),
          ),
        ),
        InOneFormGroup(
          label: 'Պատասխանատու',
          child: InOneFormBox(
            onTap: _chooseAssignee,
            child: Row(
              children: [
                InOneToneAvatar(initials: _initials(_assignee), tone: InOneChipTone.blue, size: 28, fontSize: 10),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    _assignee.isEmpty ? 'Ընտրել' : _assignee,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: InOneText.style(15, FontWeight.w500, c.text),
                  ),
                ),
                Icon(InOneIcons.plus, size: 20, color: c.link),
              ],
            ),
          ),
        ),
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              flex: 10,
              child: InOneFormGroup(
                label: 'Ժամկետ',
                child: InOneFormBox(
                  onTap: _chooseDue,
                  child: Text(
                    _due.isEmpty ? 'Ընտրել' : _due,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: InOneText.style(14, FontWeight.w500, c.text),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              flex: 14,
              child: InOneFormGroup(
                label: 'Առաջնահերթություն',
                child: Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    for (final p in InOneTaskPriority.values)
                      InOneChoicePill(
                        label: _priorityLabel(p),
                        selected: p == _priority,
                        onTap: () => setState(() => _priority = p),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ],
      dock: InOneButton(label: 'Ստեղծել', loading: isBusy('create'), onPressed: blocked ? null : _create),
    );
  }
}
