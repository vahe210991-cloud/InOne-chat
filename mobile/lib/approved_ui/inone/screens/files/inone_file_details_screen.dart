import 'package:flutter/material.dart' hide Text;

import '../../models/inone_files_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 82 / D82 · Карточка файла: превью, действия, сведения.
class InOneFileDetailsScreen extends StatefulWidget {
  const InOneFileDetailsScreen({
    super.key,
    required this.details,
    required this.onBack,
    required this.onMore,
    required this.onDownload,
    required this.onShare,
    required this.onRename,
    required this.onDelete,
    required this.onOpenFile,
    this.onDeleted,
  });

  final InOneFileDetails details;
  final VoidCallback onBack;
  final VoidCallback onMore;

  /// Скачивание. `null` — успех.
  final Future<InOneFailure?> Function() onDownload;
  final VoidCallback onShare;
  final VoidCallback onRename;

  /// Удаление (после подтверждения). `null` — успех.
  final Future<InOneFailure?> Function() onDelete;
  final VoidCallback onOpenFile;
  final VoidCallback? onDeleted;

  @override
  State<InOneFileDetailsScreen> createState() => _InOneFileDetailsScreenState();
}

class _InOneFileDetailsScreenState extends State<InOneFileDetailsScreen> with InOneActionState<InOneFileDetailsScreen> {
  Future<void> _delete() async {
    final ok = await InOneConfirmDialog.show(context, message: 'Ջնջե՞լ ֆայլը', confirmLabel: 'Ջնջել');
    if (!ok || !mounted) return;
    await run('delete', widget.onDelete, onSuccess: widget.onDeleted);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = widget.details;
    Widget kv(String k, String v, {bool last = false}) => Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(border: last ? null : Border(bottom: BorderSide(color: c.rowLine))),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(k, style: InOneText.style(13.5, FontWeight.w400, c.sub)),
              const SizedBox(width: 12),
              Flexible(child: Text(v, textAlign: TextAlign.right, style: InOneText.style(13.5, FontWeight.w700, c.text))),
            ],
          ),
        );
    return InOneKitScreen(
      banner: bannerText,
      header: Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Transform.translate(
              offset: const Offset(-10, 0),
              child: InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Հետ', onTap: widget.onBack, size: 28),
            ),
            InOneIconAction(icon: InOneIcons.more, semanticLabel: 'Ավելին', onTap: widget.onMore, size: 22),
          ],
        ),
      ),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
          child: SizedBox(
            height: 190,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: d.preview != null
                  ? Image(image: d.preview!, fit: BoxFit.cover)
                  : InOneStripeBox(
                      stripe: 6,
                      radius: 16,
                      borderColor: c.stripeB,
                      child: Center(child: Text(d.previewLabel, style: InOneText.style(13, FontWeight.w600, c.muted))),
                    ),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(d.item.name, style: InOneText.style(17, FontWeight.w700, c.text)),
              const SizedBox(height: 4),
              Text('${d.typeLabel} · ${d.sizeLabel}', style: InOneText.style(12, FontWeight.w400, c.muted)),
            ],
          ),
        ),
        InOneActionTiles(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          actions: [
            InOneTileAction(
              icon: InOneIcons.download,
              label: 'Ներբեռնել',
              onTap: blocked ? null : () => run('download', widget.onDownload),
            ),
            InOneTileAction(icon: InOneIcons.share, label: 'Կիսվել', onTap: widget.onShare),
            InOneTileAction(icon: InOneIcons.edit, label: 'Վերանվանել', onTap: widget.onRename),
            InOneTileAction(icon: InOneIcons.trash, label: 'Ջնջել', danger: true, onTap: blocked ? null : _delete),
          ],
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 12),
          child: Column(
            children: [
              kv('Տեսակ', d.typeLabel),
              kv('Չափ', d.sizeLabel),
              kv('Սեփականատեր', d.ownerName),
              kv('Փոփոխվել է', d.modifiedLabel),
              kv('Հասանելիություն', d.accessLabel, last: true),
            ],
          ),
        ),
      ],
      dock: inOneDockRow([
        InOneButton(label: 'Կիսվել', kind: InOneButtonKind.outline, onPressed: widget.onShare),
        InOneButton(label: 'Բացել', onPressed: widget.onOpenFile),
      ]),
    );
  }
}
