import 'package:flutter/material.dart' hide Text;

import '../../models/inone_files_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_file_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 81 / D81 · Папка: «хлебные крошки», сортировка, список, «Վերբեռնել».
class InOneFolderScreen extends StatelessWidget {
  const InOneFolderScreen({
    super.key,
    required this.folderName,
    required this.items,
    required this.onOpen,
    required this.onBack,
    required this.onMore,
    required this.onUpload,
    required this.onSort,
    required this.onToggleView,
    required this.onTab,
    required this.onAdd,
    this.sortLabel = 'Անվանմամբ',
    this.rootLabel = 'Ֆայլեր',
    this.onItemMore,
  });

  final String folderName;
  final String rootLabel;
  final String sortLabel;
  final List<InOneFileItem> items;
  final ValueChanged<InOneFileItem> onOpen;
  final ValueChanged<InOneFileItem>? onItemMore;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final VoidCallback onUpload;
  final VoidCallback onSort;
  final VoidCallback onToggleView;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      nav: InOneBottomNav(selected: null, onSelected: onTab, onAdd: onAdd),
      title: folderName,
      onBack: onBack,
      actions: [InOneIconAction(icon: InOneIcons.more, semanticLabel: 'Ավելին', onTap: onMore, size: 22)],
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
          child: Row(
            children: [
              Text(rootLabel, style: InOneText.style(12, FontWeight.w400, c.muted)),
              const SizedBox(width: 6),
              Icon(InOneIcons.chevronRight, size: 14, color: c.muted),
              const SizedBox(width: 6),
              Text(folderName, style: InOneText.style(12, FontWeight.w700, c.text)),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 4),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              GestureDetector(
                onTap: onSort,
                child: Row(
                  children: [
                    Text(sortLabel, style: InOneText.style(12.5, FontWeight.w600, c.textSoft)),
                    const SizedBox(width: 6),
                    Icon(InOneIcons.chevronDown, size: 16, color: c.textSoft),
                  ],
                ),
              ),
              GestureDetector(
                onTap: onToggleView,
                child: Icon(InOneIcons.gridView, size: 20, color: c.textSoft),
              ),
            ],
          ),
        ),
        for (final item in items)
          InOneFileRow(
            item: item,
            onTap: () => onOpen(item),
            onMore: onItemMore == null ? null : () => onItemMore!(item),
          ),
      ],
      dock: InOneButton(
        label: 'Վերբեռնել',
        leading: Icon(InOneIcons.upload, size: 20, color: c.onAccent),
        onPressed: onUpload,
      ),
    );
  }
}
