import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_crm_org_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 180 / D180 · Նոր լիդ: форма нового лида, поля внизу экрана.
class InOneAddLeadScreen extends StatefulWidget {
  const InOneAddLeadScreen({super.key, required this.onSubmit, required this.onClose, this.onDone});

  /// Сохранение лида. `null` — успех.
  final Future<InOneFailure?> Function(InOneLeadDraft draft) onSubmit;
  final VoidCallback onClose;
  final VoidCallback? onDone;

  @override
  State<InOneAddLeadScreen> createState() => _InOneAddLeadScreenState();
}

class _InOneAddLeadScreenState extends State<InOneAddLeadScreen> with InOneActionState<InOneAddLeadScreen> {
  final InOneFormController _form = InOneFormController(required: const ['name']);
  final TextEditingController _note = TextEditingController();
  InOneLeadSource _source = InOneLeadSource.website;

  @override
  void dispose() {
    _form.dispose();
    _note.dispose();
    super.dispose();
  }

  void _submit() {
    if (!_form.validate()) return;
    final draft = InOneLeadDraft(
      name: _form.value('name').trim(),
      company: _form.value('company').trim(),
      phone: _form.value('phone').trim(),
      email: _form.value('email').trim(),
      source: _source,
      note: _note.text.trim(),
    );
    run('submit', () => widget.onSubmit(draft), onSuccess: widget.onDone);
  }

  String _sourceLabel(InOneLeadSource s) {
    return switch (s) {
      InOneLeadSource.website => 'Կայք',
      InOneLeadSource.referral => 'Ռեկոմենդացիա',
      InOneLeadSource.ads => 'Գովազդ',
      InOneLeadSource.coldCall => 'Ցուրտ զանգ',
    };
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Նոր լիդ',
      onClose: widget.onClose,
      bottomAligned: true,
      banner: bannerText,
      children: [
        InOneField(form: _form, name: 'name', label: 'Անուն', textInputAction: TextInputAction.next),
        InOneField(form: _form, name: 'company', label: 'Կազմակերպություն', textInputAction: TextInputAction.next),
        InOneField(
          form: _form,
          name: 'phone',
          label: 'Հեռախոս',
          keyboardType: TextInputType.phone,
          textInputAction: TextInputAction.next,
        ),
        InOneField(
          form: _form,
          name: 'email',
          label: 'Էլ. փոստ',
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
        ),
        InOneFormGroup(
          label: 'Աղբյուր',
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final s in InOneLeadSource.values)
                InOneChoicePill(
                  label: _sourceLabel(s),
                  selected: s == _source,
                  onTap: () => setState(() => _source = s),
                ),
            ],
          ),
        ),
        InOneFormGroup(
          label: 'Նշում',
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              border: Border.all(color: c.line),
              borderRadius: BorderRadius.circular(InOneRadius.field),
            ),
            child: TextField(
              controller: _note,
              minLines: 3,
              maxLines: 3,
              cursorColor: c.link,
              style: InOneText.style(15, FontWeight.w500, c.text, height: 1.4),
              decoration: InputDecoration(
                isDense: true,
                border: InputBorder.none,
                hintText: context.tr('Կարճ մեկնաբանություն'),
                hintStyle: InOneText.style(15, FontWeight.w500, c.hint),
              ),
            ),
          ),
        ),
      ],
      dock: InOneButton(label: 'Ավելացնել լիդ', loading: isBusy('submit'), onPressed: blocked ? null : _submit),
    );
  }
}
