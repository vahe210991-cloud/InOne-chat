import 'package:flutter/material.dart';

import '../../models/inone_tasks_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_tasks_widgets.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 160 / D160 · Առաջադրանքներ: список задач с фильтрами.
class InOneTasksListScreen extends StatefulWidget {
  const InOneTasksListScreen({
    super.key,
    required this.tasks,
    required this.onOpen,
    required this.onToggle,
    required this.onNew,
    required this.onSearch,
    this.onSort,
  });

  final List<InOneTask> tasks;
  final ValueChanged<InOneTask> onOpen;
  final ValueChanged<InOneTask> onToggle;
  final VoidCallback onNew;
  final VoidCallback onSearch;
  final VoidCallback? onSort;

  @override
  State<InOneTasksListScreen> createState() => _InOneTasksListScreenState();
}

class _InOneTasksListScreenState extends State<InOneTasksListScreen> {
  int _filter = 0;

  List<InOneTask> get _visible {
    switch (_filter) {
      case 1:
        return widget.tasks.where((t) => !t.done).toList();
      case 2:
        return widget.tasks
            .where((t) => !t.done && (t.urgent || t.priority == InOneTaskPriority.high))
            .toList();
      case 3:
        return widget.tasks.where((t) => t.done).toList();
      default:
        return widget.tasks;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      bigTitle: 'Առաջադրանքներ',
      actions: [
        InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: widget.onSearch),
        InOneIconAction(icon: InOneIcons.filter, semanticLabel: 'Տեսակավորում', onTap: widget.onSort),
      ],
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 12),
          child: InOneSearchBar(hint: 'Որոնել առաջադրանքներ', onTap: widget.onSearch),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneFilterChips(
            labels: const ['Բոլորը', 'Իմը', 'Ժամկետով', 'Ավարտված'],
            selectedIndex: _filter,
            horizontalPadding: 13,
            fontSize: 12,
            onChanged: (i) => setState(() => _filter = i),
          ),
        ),
        const SizedBox(height: 8),
        for (final t in _visible)
          InOneTaskRow(task: t, onTap: () => widget.onOpen(t), onToggle: () => widget.onToggle(t)),
      ],
      dock: InOneButton(
        label: 'Նոր առաջադրանք',
        leading: Icon(InOneIcons.plus, size: 20, color: c.onAccent),
        onPressed: widget.onNew,
      ),
    );
  }
}
