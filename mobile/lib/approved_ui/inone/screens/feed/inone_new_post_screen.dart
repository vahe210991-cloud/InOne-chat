import 'package:flutter/material.dart' hide Semantics, Text;
import 'package:flutter/services.dart';

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

enum InOnePostTool { image, video, file, location, poll }

String inOneAudienceShort(InOneAudience a) {
  switch (a) {
    case InOneAudience.organization:
      return 'Կազմակերպության անդամներ';
    case InOneAudience.group:
      return 'Խումբ';
    case InOneAudience.contacts:
      return 'Իմ կոնտակտները';
    case InOneAudience.onlyMe:
      return 'Միայն ես';
  }
}

/// Screen 110 / D110 · Новая публикация (открывается кнопкой «+»).
class InOneNewPostScreen extends StatefulWidget {
  const InOneNewPostScreen({
    super.key,
    required this.authorName,
    required this.authorInitials,
    required this.onPublish,
    required this.onClose,
    required this.onPickAudience,
    required this.onPickTool,
    this.authorTone = InOneChipTone.green,
    this.initialAudience = InOneAudience.organization,
  });

  final String authorName;
  final String authorInitials;
  final InOneChipTone authorTone;
  final InOneAudience initialAudience;

  /// Публикация. `null` — успех (экран закрывает вызывающий код).
  final Future<InOneFailure?> Function(InOnePostDraft draft) onPublish;
  final VoidCallback onClose;

  /// Открывает экран выбора аудитории (Screen 111); `null` — выбор отменён.
  final Future<InOneAudience?> Function(InOneAudience current) onPickAudience;

  /// Выбор вложения: фото/видео/файл и т. д. `null` — отменено или инструмент без вложения.
  final Future<InOneAttachment?> Function(InOnePostTool tool) onPickTool;

  @override
  State<InOneNewPostScreen> createState() => _InOneNewPostScreenState();
}

class _InOneNewPostScreenState extends State<InOneNewPostScreen> with InOneActionState<InOneNewPostScreen> {
  static const int _maxLength = 2000;
  final TextEditingController _text = TextEditingController();
  final List<InOneAttachment> _attachments = [];
  late InOneAudience _audience = widget.initialAudience;

  @override
  void initState() {
    super.initState();
    _text.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  bool get _canPublish => _text.text.trim().isNotEmpty || _attachments.isNotEmpty;

  Future<void> _audiencePick() async {
    final result = await widget.onPickAudience(_audience);
    if (result == null || !mounted) return;
    setState(() => _audience = result);
  }

  Future<void> _tool(InOnePostTool tool) async {
    final item = await widget.onPickTool(tool);
    if (item == null || !mounted) return;
    setState(() => _attachments.add(item));
  }

  void _publish() {
    if (!_canPublish) return;
    final draft = InOnePostDraft(
      text: _text.text.trim(),
      audience: _audience,
      attachments: List<InOneAttachment>.unmodifiable(_attachments),
    );
    run('publish', () => widget.onPublish(draft));
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    Widget tool(IconData icon, String label, InOnePostTool t) => Semantics(
          button: true,
          label: label,
          child: GestureDetector(
            onTap: () => _tool(t),
            child: SizedBox(width: 40, height: 40, child: Icon(icon, size: 23, color: c.link)),
          ),
        );
    return InOneKitScreen(
      title: 'Նոր հրապարակում',
      onClose: widget.onClose,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 0),
          child: Row(
            children: [
              InOneToneAvatar(initials: widget.authorInitials, tone: widget.authorTone, size: 40, fontSize: 13),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(widget.authorName, style: InOneText.style(14, FontWeight.w700, c.text)),
                    const SizedBox(height: 3),
                    GestureDetector(
                      onTap: _audiencePick,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(InOneIcons.group, size: 14, color: c.link),
                          const SizedBox(width: 4),
                          Text(inOneAudienceShort(_audience), style: InOneText.style(11.5, FontWeight.w600, c.link)),
                          Icon(InOneIcons.chevronDown, size: 14, color: c.link),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 0),
          child: TextField(
            controller: _text,
            minLines: 5,
            maxLines: null,
            inputFormatters: [LengthLimitingTextInputFormatter(_maxLength)],
            cursorColor: c.link,
            style: InOneText.style(16, FontWeight.w400, c.text, height: 1.5),
            decoration: InputDecoration(
              isDense: true,
              border: InputBorder.none,
              hintText: context.tr('Ի՞նչ նորություն կա'),
              hintStyle: InOneText.style(16, FontWeight.w400, c.hint, height: 1.5),
            ),
          ),
        ),
        if (_attachments.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
            child: Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [for (final a in _attachments) _thumb(context, a)],
            ),
          ),
      ],
      footer: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(border: Border(top: BorderSide(color: c.border))),
        child: Row(
          children: [
            tool(InOneIcons.image, 'Նկար', InOnePostTool.image),
            tool(InOneIcons.video, 'Տեսանյութ', InOnePostTool.video),
            tool(InOneIcons.fileDoc, 'Ֆայլ', InOnePostTool.file),
            tool(InOneIcons.pin, 'Վայր', InOnePostTool.location),
            tool(InOneIcons.poll, 'Հարցում', InOnePostTool.poll),
            const Spacer(),
            Padding(
              padding: const EdgeInsets.only(right: 6),
              child: Text('${_text.text.length} / $_maxLength', style: InOneText.style(12, FontWeight.w400, c.muted)),
            ),
          ],
        ),
      ),
      dock: InOneButton(
        label: 'Հրապարակել',
        loading: isBusy('publish'),
        onPressed: (blocked || !_canPublish) ? null : _publish,
      ),
    );
  }

  Widget _thumb(BuildContext context, InOneAttachment a) {
    final c = context.inone;
    return SizedBox(
      width: 92,
      height: 92,
      child: Stack(
        children: [
          Positioned.fill(child: InOnePhoto(aspectRatio: 1, image: a.image, label: a.label.isEmpty ? 'նկար' : a.label)),
          Positioned(
            top: 6,
            right: 6,
            child: Semantics(
              button: true,
              label: 'Հեռացնել',
              child: GestureDetector(
                onTap: () => setState(() => _attachments.remove(a)),
                child: Container(
                  width: 22,
                  height: 22,
                  decoration: BoxDecoration(color: c.text, shape: BoxShape.circle),
                  child: Icon(InOneIcons.close, size: 14, color: c.bg),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
