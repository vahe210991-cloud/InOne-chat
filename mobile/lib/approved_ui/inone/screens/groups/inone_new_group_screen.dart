import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 73 / D73 · Новая группа (форма внизу экрана).
class InOneNewGroupScreen extends StatefulWidget {
  const InOneNewGroupScreen({
    super.key,
    required this.onCreate,
    required this.onClose,
    required this.onPickPhoto,
    required this.onPickMembers,
    this.initialMembers = const <InOneGroupMember>[],
  });

  /// Создание. `null` — успех (экран закрывает вызывающий код).
  final Future<InOneFailure?> Function(InOneGroupDraft draft) onCreate;
  final VoidCallback onClose;
  final VoidCallback onPickPhoto;

  /// Выбор участников; возвращает новый список или `null`, если выбор отменён.
  final Future<List<InOneGroupMember>?> Function(List<InOneGroupMember> current) onPickMembers;
  final List<InOneGroupMember> initialMembers;

  @override
  State<InOneNewGroupScreen> createState() => _InOneNewGroupScreenState();
}

class _InOneNewGroupScreenState extends State<InOneNewGroupScreen> with InOneActionState<InOneNewGroupScreen> {
  final InOneFormController _form = InOneFormController(required: const ['name']);
  final TextEditingController _description = TextEditingController();
  InOneGroupKind _kind = InOneGroupKind.group;
  bool _inviteOnly = true;
  late List<InOneGroupMember> _members = widget.initialMembers;

  @override
  void dispose() {
    _form.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _pickMembers() async {
    final result = await widget.onPickMembers(_members);
    if (result == null || !mounted) return;
    setState(() => _members = result);
  }

  void _create() {
    if (!_form.validate()) return;
    final draft = InOneGroupDraft(
      name: _form.value('name').trim(),
      description: _description.text.trim(),
      kind: _kind,
      inviteOnly: _inviteOnly,
      memberCount: _members.length,
    );
    run('create', () => widget.onCreate(draft));
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Նոր խումբ',
      onClose: widget.onClose,
      bottomAligned: true,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.only(bottom: 16),
          child: Row(
            children: [
              GestureDetector(
                onTap: widget.onPickPhoto,
                child: InOneStripeBox(
                  width: 64,
                  height: 64,
                  circle: true,
                  borderColor: c.stripeB,
                  child: Icon(InOneIcons.camera, size: 24, color: c.muted),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Ավելացնել նկար', style: InOneText.style(13.5, FontWeight.w700, c.text)),
                    const SizedBox(height: 2),
                    Text('Խմբի նկար՝ ըստ ցանկության', style: InOneText.style(12, FontWeight.w400, c.muted)),
                  ],
                ),
              ),
            ],
          ),
        ),
        InOneField(form: _form, name: 'name', label: 'Խմբի անվանումը', maxLength: 80, textInputAction: TextInputAction.next),
        InOneFormGroup(
          label: 'Նկարագրություն',
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
            decoration: BoxDecoration(
              border: Border.all(color: c.line),
              borderRadius: BorderRadius.circular(InOneRadius.field),
            ),
            child: TextField(
              controller: _description,
              minLines: 3,
              maxLines: 3,
              cursorColor: c.link,
              style: InOneText.style(15, FontWeight.w500, c.text, height: 1.4),
              decoration: InputDecoration(
                isDense: true,
                border: InputBorder.none,
                hintText: context.tr('Կարճ նկարագրություն'),
                hintStyle: InOneText.style(15, FontWeight.w500, c.hint),
              ),
            ),
          ),
        ),
        InOneFormGroup(
          label: 'Տեսակ',
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              InOneChoicePill(
                label: 'Խումբ',
                selected: _kind == InOneGroupKind.group,
                onTap: () => setState(() => _kind = InOneGroupKind.group),
              ),
              InOneChoicePill(
                label: 'Ալիք',
                selected: _kind == InOneGroupKind.channel,
                onTap: () => setState(() => _kind = InOneGroupKind.channel),
              ),
            ],
          ),
        ),
        InOneFormGroup(
          label: 'Մասնակցություն',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  InOneChoicePill(label: 'Միայն հրավերով', selected: _inviteOnly, onTap: () => setState(() => _inviteOnly = true)),
                  InOneChoicePill(label: 'Բաց', selected: !_inviteOnly, onTap: () => setState(() => _inviteOnly = false)),
                ],
              ),
              const SizedBox(height: 8),
              Padding(
                padding: const EdgeInsets.only(left: 2),
                child: Text(
                  'Անդամներին ավելացնում են միայն ադմինները։',
                  style: InOneText.style(12, FontWeight.w400, c.muted),
                ),
              ),
            ],
          ),
        ),
        InOneFormGroup(
          label: 'Անդամներ',
          child: InOneFormBox(
            onTap: _pickMembers,
            child: Row(
              children: [
                for (var i = 0; i < _members.take(3).length; i++)
                  Transform.translate(
                    offset: Offset(-8.0 * i, 0),
                    child: Container(
                      decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c.bg, width: 2)),
                      child: InOneToneAvatar(initials: _members[i].initials, tone: _members[i].tone, size: 28, fontSize: 10),
                    ),
                  ),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(context.trn('{0} անդամ', _members.length), style: InOneText.style(14, FontWeight.w400, c.sub)),
                ),
                Icon(InOneIcons.plus, size: 20, color: c.link),
              ],
            ),
          ),
        ),
      ],
      dock: InOneButton(label: 'Ստեղծել', loading: isBusy('create'), onPressed: blocked ? null : _create),
    );
  }
}
