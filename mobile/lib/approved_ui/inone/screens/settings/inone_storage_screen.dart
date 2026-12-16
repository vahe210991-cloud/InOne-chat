import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 132 / D132 · Хранилище и данные: занято, автозагрузка, очистка кэша.
class InOneStorageScreen extends StatefulWidget {
  const InOneStorageScreen({
    super.key,
    required this.data,
    required this.onChanged,
    required this.onClearCache,
    required this.onBack,
  });

  final InOneStorageData data;

  /// Применение переключателей. `null` — успех; при ошибке значение возвращается назад.
  final Future<InOneFailure?> Function(bool photos, bool videos, bool files, bool dataSaver) onChanged;

  /// Очистка кэша (после подтверждения). `null` — успех.
  final Future<InOneFailure?> Function() onClearCache;
  final VoidCallback onBack;

  @override
  State<InOneStorageScreen> createState() => _InOneStorageScreenState();
}

class _InOneStorageScreenState extends State<InOneStorageScreen> with InOneActionState<InOneStorageScreen> {
  late bool _photos = widget.data.autoPhotos;
  late bool _videos = widget.data.autoVideos;
  late bool _files = widget.data.autoFiles;
  late bool _saver = widget.data.dataSaver;

  Future<void> _apply({bool? photos, bool? videos, bool? files, bool? saver}) async {
    final prev = (_photos, _videos, _files, _saver);
    setState(() {
      _photos = photos ?? _photos;
      _videos = videos ?? _videos;
      _files = files ?? _files;
      _saver = saver ?? _saver;
    });
    final ok = await attempt('apply', () => widget.onChanged(_photos, _videos, _files, _saver));
    if (!ok && mounted) {
      setState(() {
        _photos = prev.$1;
        _videos = prev.$2;
        _files = prev.$3;
        _saver = prev.$4;
      });
    }
  }

  Future<void> _clear() async {
    final ok = await InOneConfirmDialog.show(
      context,
      message: context.trf('Մաքրե՞լ քեշը ({0})', [widget.data.cacheLabel]),
      confirmLabel: 'Մաքրել',
    );
    if (!ok || !mounted) return;
    await run('clear', widget.onClearCache);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = widget.data;
    int flex(double v) => (v * 100).round().clamp(1, 10000).toInt();
    Widget legend(Color color, String text) => Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(width: 10, height: 10, decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(3))),
            const SizedBox(width: 6),
            Text(text, style: InOneText.style(11.5, FontWeight.w400, c.sub)),
          ],
        );
    return InOneKitScreen(
      title: 'Պահոց և տվյալներ',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        InOneCardBox(
          margin: const EdgeInsets.fromLTRB(20, 10, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Օգտագործված տարածք', style: InOneText.style(13, FontWeight.w700, c.text)),
                  Text(d.totalLabel, style: InOneText.style(12, FontWeight.w400, c.muted)),
                ],
              ),
              const SizedBox(height: 12),
              ClipRRect(
                borderRadius: BorderRadius.circular(5),
                child: SizedBox(
                  height: 10,
                  child: Row(
                    children: [
                      Expanded(flex: flex(d.photosGb), child: Container(color: c.brand)),
                      const SizedBox(width: 2),
                      Expanded(flex: flex(d.filesGb), child: Container(color: c.blue)),
                      const SizedBox(width: 2),
                      Expanded(flex: flex(d.cacheGb), child: Container(color: c.warn)),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 16,
                runSpacing: 6,
                children: [
                  legend(c.brand, context.trf('Նկարներ {0}', [d.photosLabel])),
                  legend(c.blue, context.trf('Ֆայլեր {0}', [d.filesLabel])),
                  legend(c.warn, context.trf('Քեշ {0}', [d.cacheLabel])),
                ],
              ),
            ],
          ),
        ),
        const InOneSectionTitle('Ավտոմատ ներբեռնում'),
        InOneSwitchTile(
          icon: InOneIcons.image,
          tone: InOneChipTone.blue,
          title: 'Նկարներ',
          description: 'Միայն Wi‑Fi-ով',
          value: _photos,
          onChanged: blocked ? null : (v) => _apply(photos: v),
        ),
        InOneSwitchTile(
          icon: InOneIcons.video,
          tone: InOneChipTone.purple,
          title: 'Տեսանյութեր',
          description: 'Միայն Wi‑Fi-ով',
          value: _videos,
          onChanged: blocked ? null : (v) => _apply(videos: v),
        ),
        InOneSwitchTile(
          icon: InOneIcons.fileDoc,
          title: 'Ֆայլեր',
          description: 'Միայն Wi‑Fi-ով',
          value: _files,
          onChanged: blocked ? null : (v) => _apply(files: v),
        ),
        const InOneSectionTitle('Տվյալներ'),
        InOneSwitchTile(
          icon: InOneIcons.storage,
          tone: InOneChipTone.neutral,
          title: 'Տվյալների խնայում',
          description: 'Նվազեցնել տրաֆիկը',
          value: _saver,
          onChanged: blocked ? null : (v) => _apply(saver: v),
        ),
      ],
      dock: InOneButton(
        label: context.trf('Մաքրել քեշը ({0})', [d.cacheLabel]),
        kind: InOneButtonKind.danger,
        loading: isBusy('clear'),
        onPressed: blocked ? null : _clear,
      ),
    );
  }
}
