import 'package:flutter/material.dart' hide Text;

import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 70 / D70 · Группы и каналы: список с фильтром и кнопкой «Նոր խումբ».
class InOneGroupsScreen extends StatefulWidget {
  const InOneGroupsScreen({
    super.key,
    required this.groups,
    required this.onOpen,
    required this.onSearch,
    required this.onNewGroup,
    required this.onTab,
    required this.onAdd,
  });

  final List<InOneGroupSummary> groups;
  final ValueChanged<InOneGroupSummary> onOpen;
  final VoidCallback onSearch;
  final VoidCallback onNewGroup;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;

  @override
  State<InOneGroupsScreen> createState() => _InOneGroupsScreenState();
}

class _InOneGroupsScreenState extends State<InOneGroupsScreen> {
  int _filter = 0;

  List<InOneGroupSummary> get _visible {
    switch (_filter) {
      case 1:
        return widget.groups.where((g) => g.kind == InOneGroupKind.group).toList();
      case 2:
        return widget.groups.where((g) => g.kind == InOneGroupKind.channel).toList();
      default:
        return widget.groups;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      nav: InOneBottomNav(selected: InOneTab.messages, onSelected: widget.onTab, onAdd: widget.onAdd),
      bigTitle: 'Խմբեր',
      actions: [InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: widget.onSearch)],
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 12),
          child: InOneSearchBar(hint: 'Որոնել խմբեր', onTap: widget.onSearch),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneFilterChips(
            labels: const ['Բոլորը', 'Խմբեր', 'Ալիքներ'],
            selectedIndex: _filter,
            onChanged: (i) => setState(() => _filter = i),
          ),
        ),
        const SizedBox(height: 8),
        for (final g in _visible)
          InOneRow(
            leading: InOneToneTile(
              icon: g.kind == InOneGroupKind.channel ? InOneIcons.campaign : InOneIcons.group,
              tone: g.kind == InOneGroupKind.channel ? InOneChipTone.blue : InOneChipTone.green,
              size: 44,
              circle: true,
              iconSize: 22,
            ),
            title: g.name,
            subtitle: g.lastMessage,
            onTap: () => widget.onOpen(g),
            trailing: Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Text(g.time, style: InOneText.style(11, FontWeight.w400, c.muted)),
                if (g.unread > 0) ...[const SizedBox(height: 5), InOneCountBadge(g.unread)],
              ],
            ),
          ),
      ],
      dock: InOneButton(
        label: 'Նոր խումբ',
        leading: Icon(InOneIcons.plus, size: 20, color: c.onAccent),
        onPressed: widget.onNewGroup,
      ),
    );
  }
}
