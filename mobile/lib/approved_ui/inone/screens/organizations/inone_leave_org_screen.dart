import 'package:flutter/material.dart' hide Text;

import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_tasks_widgets.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 195 / D195 · Լքել կազմակերպությունը: подтверждение выхода с галочкой.
class InOneLeaveOrgScreen extends StatefulWidget {
  const InOneLeaveOrgScreen({
    super.key,
    required this.orgName,
    required this.onConfirm,
    required this.onCancel,
    required this.onBack,
    this.onLeft,
  });

  final String orgName;

  /// Выход из организации. `null` — успех.
  final Future<InOneFailure?> Function() onConfirm;
  final VoidCallback onCancel;
  final VoidCallback onBack;
  final VoidCallback? onLeft;

  @override
  State<InOneLeaveOrgScreen> createState() => _InOneLeaveOrgScreenState();
}

class _InOneLeaveOrgScreenState extends State<InOneLeaveOrgScreen> with InOneActionState<InOneLeaveOrgScreen> {
  bool _acknowledged = false;

  void _leave() => run('leave', widget.onConfirm, onSuccess: widget.onLeft);

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Լքել կազմակերպությունը',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
          child: Text(widget.orgName, style: InOneText.style(15, FontWeight.w700, c.text)),
        ),
        Container(
          margin: const EdgeInsets.fromLTRB(20, 14, 20, 0),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(color: c.dangerTint, borderRadius: BorderRadius.circular(16)),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 1),
                child: Icon(InOneIcons.warning, size: 19, color: c.danger),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  'Այս գործողությունը հնարավոր չէ չեղարկել։ Վերադառնալու համար նոր հրավեր է պետք։',
                  style: InOneText.style(12.5, FontWeight.w400, c.textSoft, height: 1.5),
                ),
              ),
            ],
          ),
        ),
        const InOneSectionTitle('Ինչ կփոխվի', top: 18),
        InOneRow(
          leading: InOneToneTile(icon: InOneIcons.lock, tone: InOneChipTone.red),
          title: 'Մուտքը նախագծերին',
          subtitle: 'Կկորչի անմիջապես',
        ),
        InOneRow(
          leading: InOneToneTile(icon: InOneIcons.fileDoc, tone: InOneChipTone.blue),
          title: 'Ֆայլերը',
          subtitle: 'Կմնան կազմակերպությունում',
        ),
        InOneRow(
          leading: InOneToneTile(icon: InOneIcons.chat, tone: InOneChipTone.purple),
          title: 'Խմբային զրույցներ',
          subtitle: 'Ծանուցումները կդադարեն',
          divider: false,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: Row(
            children: [
              InOneCheck(checked: _acknowledged, onTap: () => setState(() => _acknowledged = !_acknowledged)),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  'Հասկանում եմ, որ գործողությունը անդառնալի է',
                  style: InOneText.style(13, FontWeight.w400, c.text),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
      ],
      dock: inOneDockRow([
        InOneButton(label: 'Չեղարկել', kind: InOneButtonKind.outline, onPressed: widget.onCancel),
        InOneButton(
          label: 'Լքել',
          kind: InOneButtonKind.danger,
          loading: isBusy('leave'),
          onPressed: (blocked || !_acknowledged) ? null : _leave,
        ),
      ]),
    );
  }
}
