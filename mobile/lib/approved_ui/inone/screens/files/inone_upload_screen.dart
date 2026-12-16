import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_files_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_file_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

enum InOneUploadSource { camera, gallery, files }

/// Screen 83 / D83 · Загрузка файлов: источники и список загрузок с прогрессом.
class InOneUploadScreen extends StatefulWidget {
  const InOneUploadScreen({
    super.key,
    required this.items,
    required this.onPickSource,
    required this.onCancelItem,
    required this.onRetry,
    required this.onCancelAll,
    required this.onDone,
    required this.onClose,
  });

  final List<InOneUploadItem> items;
  final ValueChanged<InOneUploadSource> onPickSource;
  final ValueChanged<InOneUploadItem> onCancelItem;

  /// Повторная загрузка файла с ошибкой. `null` — успех.
  final Future<InOneFailure?> Function(InOneUploadItem item) onRetry;
  final VoidCallback onCancelAll;
  final VoidCallback onDone;
  final VoidCallback onClose;

  @override
  State<InOneUploadScreen> createState() => _InOneUploadScreenState();
}

class _InOneUploadScreenState extends State<InOneUploadScreen> with InOneActionState<InOneUploadScreen> {
  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Վերբեռնել',
      onClose: widget.onClose,
      banner: bannerText,
      children: [
        InOneActionTiles(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 4),
          actions: [
            InOneTileAction(
              icon: InOneIcons.camera,
              label: 'Տեսախցիկ',
              onTap: () => widget.onPickSource(InOneUploadSource.camera),
            ),
            InOneTileAction(
              icon: InOneIcons.image,
              label: 'Պատկերասրահ',
              onTap: () => widget.onPickSource(InOneUploadSource.gallery),
            ),
            InOneTileAction(
              icon: InOneIcons.folder,
              label: 'Ֆայլեր',
              onTap: () => widget.onPickSource(InOneUploadSource.files),
            ),
          ],
        ),
        const InOneSectionTitle('Վերբեռնումներ', top: 18),
        for (final item in widget.items) _row(context, item),
      ],
      dock: inOneDockRow([
        InOneButton(label: 'Չեղարկել', kind: InOneButtonKind.outline, onPressed: widget.onCancelAll),
        InOneButton(label: 'Պատրաստ է', onPressed: widget.onDone),
      ]),
    );
  }

  Widget _row(BuildContext context, InOneUploadItem item) {
    final c = context.inone;
    final Widget? trailing;
    final Widget sub;
    switch (item.state) {
      case InOneUploadState.done:
        trailing = Icon(InOneIcons.check, size: 22, color: c.link);
        sub = Text(context.trf('{0} · Ավարտված', [item.sizeLabel]), style: InOneText.style(12, FontWeight.w400, c.muted));
      case InOneUploadState.error:
        trailing = InOneSmallButton(
          label: 'Կրկնել',
          loading: isBusy(item.id),
          onTap: blocked ? null : () => run(item.id, () => widget.onRetry(item)),
        );
        sub = Text(
          item.errorText ?? 'Սխալ',
          style: InOneText.style(12, FontWeight.w400, c.dangerText),
        );
      case InOneUploadState.uploading:
        trailing = GestureDetector(
          onTap: () => widget.onCancelItem(item),
          child: SizedBox(width: 28, height: 28, child: Icon(InOneIcons.close, size: 18, color: c.muted)),
        );
        sub = Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              context.trf('{0} · Վերբեռնվում է {1}%', [item.sizeLabel, (item.progress * 100).round()]),
              style: InOneText.style(12, FontWeight.w400, c.muted),
            ),
            const SizedBox(height: 8),
            InOneProgressBar(value: item.progress),
          ],
        );
    }
    return InOneRow(
      leading: InOneToneTile(icon: inOneFileIcon(item.kind), tone: inOneFileTone(item.kind), size: 44, iconSize: 22),
      title: item.name,
      subtitleWidget: sub,
      trailing: trailing,
    );
  }
}
