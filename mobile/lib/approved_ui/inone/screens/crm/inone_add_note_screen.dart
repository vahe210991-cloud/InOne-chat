import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_crm_org_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 183 / D183 · Նոր նշում: заметка к лиду или сделке с напоминанием.
class InOneAddNoteScreen extends StatefulWidget {
  const InOneAddNoteScreen({
    super.key,
    required this.target,
    required this.onSave,
    required this.onClose,
    this.onAttach,
    this.onDone,
  });

  final InOneNoteContext target;

  /// Сохранение заметки. `null` — успех.
  final Future<InOneFailure?> Function(InOneNoteDraft draft) onSave;
  final VoidCallback onClose;
  final VoidCallback? onAttach;
  final VoidCallback? onDone;

  @override
  State<InOneAddNoteScreen> createState() => _InOneAddNoteScreenState();
}

class _InOneAddNoteScreenState extends State<InOneAddNoteScreen> with InOneActionState<InOneAddNoteScreen> {
  final TextEditingController _text = TextEditingController();
  InOneNoteReminder _reminder = InOneNoteReminder.none;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _save() {
    final text = _text.text.trim();
    if (text.isEmpty) return;
    run('save', () => widget.onSave(InOneNoteDraft(text: text, reminder: _reminder)), onSuccess: widget.onDone);
  }

  String _reminderLabel(InOneNoteReminder r) {
    return switch (r) {
      InOneNoteReminder.none => 'Առանց հիշեցման',
      InOneNoteReminder.tomorrow => 'Վաղը',
      InOneNoteReminder.nextWeek => 'Այս շաբաթ',
    };
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final t = widget.target;
    return InOneKitScreen(
      title: 'Նոր նշում',
      onClose: widget.onClose,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: Row(
            children: [
              InOneToneAvatar(initials: t.initials, tone: t.tone, size: 36, fontSize: 12),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(t.title, style: InOneText.style(13.5, FontWeight.w700, c.text)),
                    const SizedBox(height: 2),
                    Text(t.subtitle, style: InOneText.style(12, FontWeight.w400, c.muted)),
                  ],
                ),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: Container(
            height: 180,
            padding: const EdgeInsets.fromLTRB(16, 15, 16, 12),
            decoration: BoxDecoration(
              border: Border.all(color: c.line),
              borderRadius: BorderRadius.circular(InOneRadius.field),
            ),
            child: TextField(
              controller: _text,
              expands: true,
              maxLines: null,
              minLines: null,
              textAlignVertical: TextAlignVertical.top,
              cursorColor: c.link,
              style: InOneText.style(16, FontWeight.w400, c.text, height: 1.5),
              decoration: InputDecoration(
                isDense: true,
                border: InputBorder.none,
                hintText: context.tr('Ի՞նչ եք ուզում նշել…'),
                hintStyle: InOneText.style(16, FontWeight.w400, c.hint, height: 1.5),
              ),
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: Row(
            children: [
              GestureDetector(
                onTap: widget.onAttach,
                child: SizedBox(width: 36, height: 36, child: Icon(InOneIcons.attach, size: 22, color: c.link)),
              ),
              const SizedBox(width: 14),
              Icon(InOneIcons.mic, size: 22, color: c.link),
              const SizedBox(width: 14),
              Icon(InOneIcons.pin, size: 22, color: c.link),
            ],
          ),
        ),
        InOneFormGroup(
          label: 'Հիշեցում',
          child: Padding(
            padding: const EdgeInsets.only(top: 0),
            child: Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final r in InOneNoteReminder.values)
                  InOneChoicePill(
                    label: _reminderLabel(r),
                    selected: r == _reminder,
                    onTap: () => setState(() => _reminder = r),
                  ),
              ],
            ),
          ),
        ),
      ],
      dock: InOneButton(label: 'Պահպանել', loading: isBusy('save'), onPressed: blocked ? null : _save),
    );
  }
}
