import 'package:flutter/material.dart' hide Text;

import '../../models/inone_social_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';
import 'inone_calls_screen.dart' show inOneCallDirectionIcon, inOneCallDirectionLabel;

/// Screen 141 / D141 · Карточка звонков с контактом: действия и история.
class InOneCallDetailsScreen extends StatefulWidget {
  const InOneCallDetailsScreen({
    super.key,
    required this.details,
    required this.onBack,
    required this.onMore,
    required this.onCall,
    required this.onMessage,
    required this.onVideo,
    required this.onClearHistory,
    this.onCleared,
  });

  final InOneCallDetails details;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final VoidCallback onCall;
  final VoidCallback onMessage;
  final VoidCallback onVideo;

  /// Удаление истории (после подтверждения). `null` — успех.
  final Future<InOneFailure?> Function() onClearHistory;
  final VoidCallback? onCleared;

  @override
  State<InOneCallDetailsScreen> createState() => _InOneCallDetailsScreenState();
}

class _InOneCallDetailsScreenState extends State<InOneCallDetailsScreen> with InOneActionState<InOneCallDetailsScreen> {
  Future<void> _clear() async {
    final ok = await InOneConfirmDialog.show(context, message: 'Ջնջե՞լ պատմությունը', confirmLabel: 'Ջնջել');
    if (!ok || !mounted) return;
    await run('clear', widget.onClearHistory, onSuccess: widget.onCleared);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = widget.details;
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
        const SizedBox(height: 6),
        Center(child: InOneToneAvatar(initials: d.initials, tone: d.tone, size: 84, fontSize: 26)),
        const SizedBox(height: 12),
        Text(d.name, textAlign: TextAlign.center, style: InOneText.style(20, FontWeight.w700, c.text)),
        const SizedBox(height: 4),
        Text(d.nickname, textAlign: TextAlign.center, style: InOneText.style(12, FontWeight.w400, c.muted)),
        InOneActionTiles(
          actions: [
            InOneTileAction(icon: InOneIcons.call, label: 'Զանգել', onTap: widget.onCall),
            InOneTileAction(icon: InOneIcons.chat, label: 'Հաղորդագրություն', onTap: widget.onMessage),
            InOneTileAction(icon: InOneIcons.video, label: 'Տեսազանգ', onTap: widget.onVideo),
          ],
        ),
        InOneCardBox(
          margin: const EdgeInsets.fromLTRB(20, 18, 20, 12),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
          child: Column(
            children: [
              for (var i = 0; i < d.history.length; i++)
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  decoration: BoxDecoration(
                    border: i == d.history.length - 1 ? null : Border(bottom: BorderSide(color: c.rowLine)),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        inOneCallDirectionIcon(d.history[i].direction),
                        size: 18,
                        color: d.history[i].direction == InOneCallDirection.missed ? c.dangerText : c.link,
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          d.history[i].whenLabel,
                          style: InOneText.style(
                            13.5,
                            FontWeight.w700,
                            d.history[i].direction == InOneCallDirection.missed ? c.dangerText : c.text,
                          ),
                        ),
                      ),
                      Text(
                        d.history[i].durationLabel ?? inOneCallDirectionLabel(d.history[i].direction),
                        style: InOneText.style(12, FontWeight.w400, c.muted),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ],
      dock: InOneButton(
        label: 'Ջնջել պատմությունը',
        kind: InOneButtonKind.danger,
        loading: isBusy('clear'),
        onPressed: blocked ? null : _clear,
      ),
    );
  }
}
