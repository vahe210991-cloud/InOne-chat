import 'package:flutter/material.dart';

import '../../core/data/inone_organization.dart' as data;
import '../inone/models/inone_crm_org_models.dart' as ui_model;
import '../inone/screens/organizations/inone_org_journal_screen.dart';
import '../inone/widgets/inone_screen_kit.dart' show InOneChipTone;

/// Maps only action categories explicitly emitted by the organization API.
/// Unknown actions remain visible in "All" and are never mislabeled as projects.
List<ui_model.InOneJournalEntry> mapOrganizationAdminLogForApprovedScreen(
  List<data.InOneOrganizationAdminAction> actions,
) {
  final ordered = actions.reversed.toList(growable: false);
  return List<ui_model.InOneJournalEntry>.unmodifiable([
    for (final action in ordered)
      ui_model.InOneJournalEntry(
        id: '${action.at}:${action.actor}:${action.action}:${action.target ?? ''}',
        actorName: action.actor,
        actorInitials: _actorInitials(action.actor),
        actorTone: _toneForAction(action.action),
        text: [
          action.action,
          if (action.target != null && action.target!.isNotEmpty) action.target!,
          if (action.detail != null && action.detail!.isNotEmpty) action.detail!,
        ].join(' · '),
        timeLabel: _formatActionTime(action.at),
        category: _categoryForAction(action.action),
      ),
  ]);
}

ui_model.InOneJournalCategory _categoryForAction(String action) {
  return switch (action) {
    'member_add' || 'member_remove' || 'member_leave' =>
      ui_model.InOneJournalCategory.members,
    'role_change' => ui_model.InOneJournalCategory.roles,
    // No project-admin action is emitted by the current API contract.
    // Keep settings/link/future actions visible only in the unfiltered view.
    _ => ui_model.InOneJournalCategory.all,
  };
}

InOneChipTone _toneForAction(String action) {
  return switch (_categoryForAction(action)) {
    ui_model.InOneJournalCategory.members => InOneChipTone.green,
    ui_model.InOneJournalCategory.roles => InOneChipTone.blue,
    _ => InOneChipTone.neutral,
  };
}

String _actorInitials(String actor) {
  final normalized = actor.trim();
  if (normalized.isEmpty) return '?';
  final parts = normalized.split(RegExp(r'\\s+')).where((part) => part.isNotEmpty).toList();
  if (parts.length > 1) {
    return String.fromCharCodes([parts.first.runes.first, parts.last.runes.first])
        .toUpperCase();
  }
  return String.fromCharCodes(normalized.runes.take(2)).toUpperCase();
}

String _formatActionTime(int milliseconds) {
  final date = DateTime.fromMillisecondsSinceEpoch(milliseconds).toLocal();
  String two(int value) => value.toString().padLeft(2, '0');
  return '${two(date.day)}.${two(date.month)} ${two(date.hour)}:${two(date.minute)}';
}

/// Loads the owner/admin-only audit endpoint through an injected typed host
/// callback. The UI never fabricates entries and exposes retry on read failure.
class ApprovedOrgJournalScreenAdapter extends StatefulWidget {
  const ApprovedOrgJournalScreenAdapter({
    super.key,
    required this.loadActions,
    required this.onBack,
  });

  final Future<List<data.InOneOrganizationAdminAction>> Function() loadActions;
  final VoidCallback onBack;

  @override
  State<ApprovedOrgJournalScreenAdapter> createState() =>
      _ApprovedOrgJournalScreenAdapterState();
}

class _ApprovedOrgJournalScreenAdapterState
    extends State<ApprovedOrgJournalScreenAdapter> {
  late Future<List<data.InOneOrganizationAdminAction>> _loading;

  @override
  void initState() {
    super.initState();
    _loading = widget.loadActions();
  }

  void _retry() {
    setState(() => _loading = widget.loadActions());
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<data.InOneOrganizationAdminAction>>(
      future: _loading,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }
        if (snapshot.hasError) {
          return Scaffold(
            appBar: AppBar(
              leading: IconButton(
                icon: const Icon(Icons.arrow_back),
                onPressed: widget.onBack,
              ),
              title: const Text('Журнал действий организации'),
            ),
            body: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('Не удалось загрузить журнал.'),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: _retry,
                    child: const Text('Повторить'),
                  ),
                ],
              ),
            ),
          );
        }
        return InOneOrgJournalScreen(
          entries: mapOrganizationAdminLogForApprovedScreen(
            snapshot.data ?? const [],
          ),
          onBack: widget.onBack,
        );
      },
    );
  }
}
