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

/// Screen 80 / D80 · Файлы: занятое место, фильтр, список, «Վերբեռնել».
class InOneFilesScreen extends StatefulWidget {
  const InOneFilesScreen({
    super.key,
    required this.storage,
    required this.items,
    required this.onOpen,
    required this.onUpload,
    required this.onSearch,
    required this.onTab,
    required this.onAdd,
    this.onItemMore,
  });

  final InOneStorageUsage storage;
  final List<InOneFileItem> items;
  final ValueChanged<InOneFileItem> onOpen;
  final ValueChanged<InOneFileItem>? onItemMore;
  final VoidCallback onUpload;
  final VoidCallback onSearch;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;

  @override
  State<InOneFilesScreen> createState() => _InOneFilesScreenState();
}

class _InOneFilesScreenState extends State<InOneFilesScreen> {
  InOneFilesFilter _filter = InOneFilesFilter.all;

  bool _match(InOneFileItem i) {
    switch (_filter) {
      case InOneFilesFilter.all:
        return true;
      case InOneFilesFilter.documents:
        return i.kind == InOneFileKind.pdf || i.kind == InOneFileKind.document;
      case InOneFilesFilter.images:
        return i.kind == InOneFileKind.image;
      case InOneFilesFilter.spreadsheets:
        return i.kind == InOneFileKind.spreadsheet;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final s = widget.storage;
    return InOneKitScreen(
      nav: InOneBottomNav(selected: null, onSelected: widget.onTab, onAdd: widget.onAdd),
      bigTitle: 'Ֆայլեր',
      actions: [InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: widget.onSearch)],
      children: [
        InOneCardBox(
          margin: const EdgeInsets.fromLTRB(20, 14, 20, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Օգտագործված տարածք', style: InOneText.style(13, FontWeight.w700, c.text)),
                  Text('${s.usedLabel} / ${s.totalLabel}', style: InOneText.style(12, FontWeight.w400, c.muted)),
                ],
              ),
              const SizedBox(height: 10),
              InOneProgressBar(value: s.fraction),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: InOneFilterChips(
            labels: const ['Բոլորը', 'Փաստաթղթեր', 'Պատկերներ', 'Աղյուսակներ'],
            selectedIndex: _filter.index,
            horizontalPadding: 13,
            fontSize: 12,
            onChanged: (i) => setState(() => _filter = InOneFilesFilter.values[i]),
          ),
        ),
        const SizedBox(height: 6),
        for (final item in widget.items.where(_match))
          InOneFileRow(
            item: item,
            onTap: () => widget.onOpen(item),
            onMore: widget.onItemMore == null ? null : () => widget.onItemMore!(item),
          ),
      ],
      dock: InOneButton(
        label: 'Վերբեռնել',
        leading: Icon(InOneIcons.upload, size: 20, color: c.onAccent),
        onPressed: widget.onUpload,
      ),
    );
  }
}
