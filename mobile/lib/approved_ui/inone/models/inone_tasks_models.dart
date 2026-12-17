import 'package:flutter/widgets.dart';

import '../widgets/inone_screen_kit.dart' show InOneChipTone;

/// Статус задачи (колонки доски).
enum InOneTaskStatus { todo, inProgress, review, done }

/// Приоритет задачи (выбор при создании).
enum InOneTaskPriority { low, medium, high }

@immutable
class InOneTask {
  const InOneTask({
    required this.id,
    required this.title,
    required this.meta,
    required this.status,
    this.done = false,
    this.urgent = false,
    this.priority = InOneTaskPriority.medium,
    this.projectName = '',
    this.dueLabel = '',
    this.assigneeInitials = '',
    this.assigneeTone = InOneChipTone.blue,
  });

  final String id;
  final String title;
  final String meta;
  final InOneTaskStatus status;
  final bool done;
  final bool urgent;
  final InOneTaskPriority priority;
  final String projectName;
  final String dueLabel;
  final String assigneeInitials;
  final InOneChipTone assigneeTone;
}

@immutable
class InOneSubtask {
  const InOneSubtask({required this.id, required this.title, this.done = false});
  final String id;
  final String title;
  final bool done;
}

@immutable
class InOneTaskDetails {
  const InOneTaskDetails({
    required this.task,
    required this.statusLabel,
    required this.statusTone,
    required this.description,
    required this.assigneeName,
    required this.dueLabel,
    required this.priorityLabel,
    required this.projectName,
    required this.subtasks,
  });

  final InOneTask task;
  final String statusLabel;
  final InOneChipTone statusTone;
  final String description;
  final String assigneeName;
  final String dueLabel;
  final String priorityLabel;
  final String projectName;
  final List<InOneSubtask> subtasks;
}

@immutable
class InOneTaskDraft {
  const InOneTaskDraft({
    required this.title,
    required this.description,
    required this.projectName,
    required this.assigneeName,
    required this.dueLabel,
    required this.priority,
  });

  final String title;
  final String description;
  final String projectName;
  final String assigneeName;
  final String dueLabel;
  final InOneTaskPriority priority;
}

@immutable
class InOneTaskBoardColumn {
  const InOneTaskBoardColumn({required this.title, required this.tone, required this.tasks});
  final String title;
  final InOneChipTone tone;
  final List<InOneTask> tasks;
}

@immutable
class InOneProjectSummary {
  const InOneProjectSummary({
    required this.id,
    required this.name,
    required this.meta,
    required this.progress,
    required this.statusLabel,
    required this.statusTone,
    required this.openTasks,
  });

  final String id;
  final String name;
  final String meta;

  /// Прогресс от 0 до 1.
  final double progress;
  final String statusLabel;
  final InOneChipTone statusTone;
  final int openTasks;
}

@immutable
class InOneProjectDetails {
  const InOneProjectDetails({
    required this.summary,
    required this.createdLabel,
    required this.doneCount,
    required this.openCount,
    required this.teamCount,
    required this.upcoming,
  });

  final InOneProjectSummary summary;
  final String createdLabel;
  final int doneCount;
  final int openCount;
  final int teamCount;
  final List<InOneTask> upcoming;
}
