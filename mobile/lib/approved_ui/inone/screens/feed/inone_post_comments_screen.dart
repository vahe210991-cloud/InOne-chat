import 'package:flutter/material.dart' hide Semantics, Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Screen 101 / D101 · Комментарии к публикации.
class InOnePostCommentsScreen extends StatefulWidget {
  const InOnePostCommentsScreen({
    super.key,
    required this.post,
    required this.comments,
    required this.currentUserInitials,
    required this.onSend,
    required this.onBack,
    this.onLikeComment,
    this.onReply,
    this.currentUserTone = InOneChipTone.green,
  });

  final InOnePost post;
  final List<InOneComment> comments;
  final String currentUserInitials;
  final InOneChipTone currentUserTone;

  /// Отправка комментария. `null` — успех.
  final Future<InOneFailure?> Function(String text) onSend;
  final VoidCallback onBack;
  final ValueChanged<InOneComment>? onLikeComment;
  final ValueChanged<InOneComment>? onReply;

  @override
  State<InOnePostCommentsScreen> createState() => _InOnePostCommentsScreenState();
}

class _InOnePostCommentsScreenState extends State<InOnePostCommentsScreen> with InOneActionState<InOnePostCommentsScreen> {
  final TextEditingController _input = TextEditingController();

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _input.text.trim();
    if (text.isEmpty) return;
    final ok = await attempt('send', () => widget.onSend(text));
    if (ok && mounted) _input.clear();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final p = widget.post;
    return InOneKitScreen(
      title: context.trf('Մեկնաբանություններ · {0}', [widget.comments.length]),
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Container(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 12),
          decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.rowLine))),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  InOneToneAvatar(initials: p.authorInitials, tone: p.authorTone, size: 36, fontSize: 12),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(p.authorName, style: InOneText.style(13.5, FontWeight.w700, c.text)),
                        Text(p.meta, style: InOneText.style(12, FontWeight.w400, c.muted)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Text(p.text, style: InOneText.style(13, FontWeight.w400, c.text, height: 1.5)),
            ],
          ),
        ),
        for (final cm in widget.comments) _comment(context, cm),
        const SizedBox(height: 8),
      ],
      footer: Padding(
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
        child: Row(
          children: [
            InOneToneAvatar(initials: widget.currentUserInitials, tone: widget.currentUserTone, size: 36, fontSize: 12),
            const SizedBox(width: 10),
            Expanded(
              child: Container(
                height: 44,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(InOneRadius.pill)),
                child: TextField(
                  controller: _input,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => _send(),
                  cursorColor: c.link,
                  style: InOneText.style(13.5, FontWeight.w400, c.text),
                  decoration: InputDecoration(
                    border: InputBorder.none,
                    hintText: context.tr('Գրեք մեկնաբանություն…'),
                    hintStyle: InOneText.style(13.5, FontWeight.w400, c.hint),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Semantics(
              button: true,
              label: 'Ուղարկել',
              child: GestureDetector(
                onTap: blocked ? null : _send,
                child: Opacity(
                  opacity: blocked ? 0.5 : 1,
                  child: Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(color: c.accent, shape: BoxShape.circle),
                    child: isBusy('send')
                        ? Padding(
                            padding: const EdgeInsets.all(13),
                            child: CircularProgressIndicator(strokeWidth: 2, color: c.onAccent),
                          )
                        : Icon(InOneIcons.send, size: 22, color: c.onAccent),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _comment(BuildContext context, InOneComment cm) {
    final c = context.inone;
    TextStyle meta = InOneText.style(11, FontWeight.w600, c.muted);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InOneToneAvatar(initials: cm.initials, tone: cm.tone, size: 32, fontSize: 11),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                  decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(14)),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(cm.authorName, style: InOneText.style(12.5, FontWeight.w700, c.text)),
                      const SizedBox(height: 2),
                      Text(cm.text, style: InOneText.style(13, FontWeight.w400, c.text, height: 1.45)),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(4, 5, 0, 0),
                  child: Row(
                    children: [
                      Text(cm.timeLabel, style: meta),
                      const SizedBox(width: 14),
                      GestureDetector(
                        onTap: widget.onLikeComment == null ? null : () => widget.onLikeComment!(cm),
                        child: Text(cm.likes > 0 ? context.trf('Հավանել · {0}', [cm.likes]) : 'Հավանել', style: meta),
                      ),
                      const SizedBox(width: 14),
                      GestureDetector(
                        onTap: widget.onReply == null ? null : () => widget.onReply!(cm),
                        child: Text('Պատասխանել', style: meta),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
