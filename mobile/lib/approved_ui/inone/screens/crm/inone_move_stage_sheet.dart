import 'package:flutter/material.dart' hide Text;

import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 182 / D182 · Փոխել փուլը: нижняя шторка выбора этапа сделки.
class InOneMoveStageSheet extends StatefulWidget {
  const InOneMoveStageSheet({
    super.key,
    required this.stages,
    required this.current,
    required this.onSave,
    this.onSaved,
  });

  final List<String> stages;
  final String current;

  /// Сохранение выбранного этапа. `null` — успех.
  final Future<InOneFailure?> Function(String stage) onSave;
  final VoidCallback? onSaved;

  /// Открывает шторку. Закрывается сама после успешного сохранения.
  static Future<void> show(
    BuildContext context, {
    required List<String> stages,
    required String current,
    required Future<InOneFailure?> Function(String stage) onSave,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: context.inone.bg,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
      builder: (sheetContext) => InOneMoveStageSheet(
        stages: stages,
        current: current,
        onSave: onSave,
        onSaved: () => Navigator.of(sheetContext).pop(),
      ),
    );
  }

  @override
  State<InOneMoveStageSheet> createState() => _InOneMoveStageSheetState();
}

class _InOneMoveStageSheetState extends State<InOneMoveStageSheet> with InOneActionState<InOneMoveStageSheet> {
  late String _selected = widget.current;

  void _save() => run('save', () => widget.onSave(_selected), onSuccess: widget.onSaved);

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final text = bannerText;
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.only(top: 10, bottom: 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                margin: const EdgeInsets.only(bottom: 14),
                decoration: BoxDecoration(color: c.line, borderRadius: BorderRadius.circular(2)),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
              child: Text('Փոխել փուլը', style: InOneText.style(16, FontWeight.w700, c.text)),
            ),
            for (final s in widget.stages)
              InOneRadioRow(
                title: s,
                selected: s == _selected,
                onTap: blocked ? null : () => setState(() => _selected = s),
              ),
            if (text != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                child: InOneBanner.error(text, bottom: 0),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
              child: InOneButton(label: 'Պահպանել', loading: isBusy('save'), onPressed: blocked ? null : _save),
            ),
          ],
        ),
      ),
    );
  }
}
