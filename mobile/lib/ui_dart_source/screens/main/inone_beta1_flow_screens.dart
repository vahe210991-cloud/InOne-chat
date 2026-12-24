import 'package:flutter/material.dart';

import '../../../core/data/inone_beta1_flows.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';

class InOneActivityScreen extends StatelessWidget {
  const InOneActivityScreen({
    super.key,
    required this.items,
    required this.loading,
    required this.hasMore,
    required this.onBack,
    required this.onLoadMore,
    required this.onTab,
    this.onOpenEvent,
  });

  final List<InOneActivityEvent> items;
  final bool loading;
  final bool hasMore;
  final VoidCallback onBack;
  final VoidCallback onLoadMore;
  final ValueChanged<InOneTab> onTab;
  final ValueChanged<InOneActivityEvent>? onOpenEvent;

  String _time(int timestamp) {
    final elapsed = DateTime.now().millisecondsSinceEpoch - timestamp;
    if (elapsed < 60_000) return 'Just now';
    if (elapsed < 3_600_000) return '${elapsed ~/ 60_000}m ago';
    if (elapsed < 86_400_000) return '${elapsed ~/ 3_600_000}h ago';
    return '${elapsed ~/ 86_400_000}d ago';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneShell(
      nav: InOneBottomNav(selected: null, onSelected: onTab, availableTabs: const {InOneTab.feed, InOneTab.calls, InOneTab.messages, InOneTab.profile}),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 6, 20, 14),
            child: Row(
              children: [
                InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Back', onTap: onBack, size: 28),
                const SizedBox(width: 12),
                Expanded(child: Text('All activity', style: InOneText.style(22, FontWeight.w700, c.text))),
              ],
            ),
          ),
          Expanded(
            child: items.isEmpty && !loading
                ? Center(child: Text('No activity yet', style: InOneText.style(13, FontWeight.w500, c.muted)))
                : ListView.separated(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                    itemCount: items.length + (hasMore || loading ? 1 : 0),
                    separatorBuilder: (_, __) => Divider(height: 18, color: c.rowLine),
                    itemBuilder: (context, index) {
                      if (index == items.length) {
                        return Center(
                          child: loading
                              ? const Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator())
                              : TextButton(onPressed: onLoadMore, child: const Text('Load more')),
                        );
                      }
                      final item = items[index];
                      return InkWell(
                        onTap: onOpenEvent == null ? null : () => onOpenEvent!(item),
                        borderRadius: BorderRadius.circular(12),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4),
                          child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          InOneIconTile(
                            icon: item.type == 'room_message' ? Icons.chat_bubble_outline
                                : item.type.startsWith('call_') ? Icons.call_outlined
                                : item.type.startsWith('project_') ? Icons.folder_outlined
                                : Icons.business_outlined,
                            background: c.fill,
                            foreground: c.link,
                            size: 38,
                            radius: 12,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(item.title, style: InOneText.style(13, FontWeight.w700, c.text)),
                                if (item.summary.isNotEmpty) ...[
                                  const SizedBox(height: 3),
                                  Text(item.summary, style: InOneText.style(11.5, FontWeight.w400, c.muted)),
                                ],
                              ],
                            ),
                          ),
                          const SizedBox(width: 8),
                          Text(_time(item.createdAt), style: InOneText.style(10.5, FontWeight.w400, c.hint)),
                        ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}

class InOneProjectOverviewScreen extends StatelessWidget {
  const InOneProjectOverviewScreen({super.key, required this.project, required this.onBack});

  final InOneProject project;
  final VoidCallback onBack;

  String _date(int? timestamp) {
    if (timestamp == null) return 'Not set';
    final date = DateTime.fromMillisecondsSinceEpoch(timestamp).toLocal();
    return '${date.day.toString().padLeft(2, '0')}.${date.month.toString().padLeft(2, '0')}.${date.year}';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneShell(
      body: Padding(
        padding: const EdgeInsets.fromLTRB(20, 6, 20, 20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Back', onTap: onBack, size: 28),
                const SizedBox(width: 12),
                Expanded(child: Text('Project overview', style: InOneText.style(22, FontWeight.w700, c.text))),
              ],
            ),
            const SizedBox(height: 22),
            Text(project.title, style: InOneText.style(20, FontWeight.w700, c.text)),
            const SizedBox(height: 8),
            Container(
              alignment: Alignment.centerLeft,
              child: DecoratedBox(
                decoration: BoxDecoration(color: c.soft, borderRadius: BorderRadius.circular(20)),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
                  child: Text(project.status.replaceAll('_', ' '), style: InOneText.style(11, FontWeight.w700, c.link)),
                ),
              ),
            ),
            const SizedBox(height: 18),
            Text(project.summary.isEmpty ? 'No project summary has been added.' : project.summary,
                style: InOneText.style(13, FontWeight.w400, c.textMid, height: 1.5)),
            const SizedBox(height: 22),
            _ProjectMeta(label: 'Start date', value: _date(project.startAt)),
            _ProjectMeta(label: 'Due date', value: _date(project.dueAt)),
            _ProjectMeta(label: 'Last updated', value: _date(project.updatedAt)),
            const Spacer(),
            Text('Read-only project overview', textAlign: TextAlign.center,
                style: InOneText.style(11, FontWeight.w500, c.hint)),
          ],
        ),
      ),
    );
  }
}

class _ProjectMeta extends StatelessWidget {
  const _ProjectMeta({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        children: [
          Expanded(child: Text(label, style: InOneText.style(12, FontWeight.w500, c.muted))),
          Text(value, style: InOneText.style(12, FontWeight.w700, c.text)),
        ],
      ),
    );
  }
}
