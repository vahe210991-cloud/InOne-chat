import 'package:flutter/material.dart';

import '../models/inone_files_models.dart';
import '../theme/inone_theme.dart';
import 'inone_icons.dart';
import 'inone_screen_kit.dart';

InOneChipTone inOneFileTone(InOneFileKind kind) {
  switch (kind) {
    case InOneFileKind.folder:
      return InOneChipTone.warn;
    case InOneFileKind.pdf:
      return InOneChipTone.red;
    case InOneFileKind.spreadsheet:
      return InOneChipTone.green;
    case InOneFileKind.document:
      return InOneChipTone.blue;
    case InOneFileKind.image:
      return InOneChipTone.purple;
    case InOneFileKind.other:
      return InOneChipTone.neutral;
  }
}

IconData inOneFileIcon(InOneFileKind kind) {
  switch (kind) {
    case InOneFileKind.folder:
      return InOneIcons.folder;
    case InOneFileKind.image:
      return InOneIcons.image;
    case InOneFileKind.pdf:
    case InOneFileKind.spreadsheet:
    case InOneFileKind.document:
    case InOneFileKind.other:
      return InOneIcons.fileDoc;
  }
}

/// Строка файла/папки в списках.
class InOneFileRow extends StatelessWidget {
  const InOneFileRow({super.key, required this.item, required this.onTap, this.onMore});
  final InOneFileItem item;
  final VoidCallback onTap;
  final VoidCallback? onMore;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneRow(
      leading: InOneToneTile(icon: inOneFileIcon(item.kind), tone: inOneFileTone(item.kind), size: 44, iconSize: 22),
      title: item.name,
      subtitle: item.subtitle,
      onTap: onTap,
      trailing: GestureDetector(
        onTap: onMore,
        child: SizedBox(width: 28, height: 28, child: Icon(InOneIcons.more, size: 20, color: c.muted)),
      ),
    );
  }
}
