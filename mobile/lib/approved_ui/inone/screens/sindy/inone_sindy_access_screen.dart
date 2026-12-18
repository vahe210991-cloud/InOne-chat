import 'package:flutter/material.dart' hide Text;

import '../../models/inone_files_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 93 / D93 · Sindy AI: к каким данным у ассистента есть доступ.
/// Sindy видит только то, что доступно пользователю по его роли и организации
/// (ограничение действует на сервере; переключатели лишь сужают доступ).
class InOneSindyAccessScreen extends StatefulWidget {
  const InOneSindyAccessScreen({
    super.key,
    required this.initial,
    required this.onSave,
    required this.onBack,
    this.onSaved,
  });

  final InOneSindyAccess initial;

  /// Сохранение. `null` — успех.
  final Future<InOneFailure?> Function(InOneSindyAccess access) onSave;
  final VoidCallback onBack;
  final VoidCallback? onSaved;

  @override
  State<InOneSindyAccessScreen> createState() => _InOneSindyAccessScreenState();
}

class _InOneSindyAccessScreenState extends State<InOneSindyAccessScreen> with InOneActionState<InOneSindyAccessScreen> {
  late InOneSindyAccess _access = widget.initial;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Սինդիի հասանելիությունը',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 8),
          child: Text(
            'Ընտրեք, թե ինչ տվյալներ կարող է օգտագործել Սինդին ձեր հարցերին պատասխանելիս։',
            style: InOneText.style(13, FontWeight.w400, c.sub, height: 1.55),
          ),
        ),
        InOneSwitchTile(
          icon: InOneIcons.chat,
          title: 'Զրույցներ',
          description: 'Խմբերի և անձնական զրույցների ամփոփում',
          value: _access.chats,
          onChanged: (v) => setState(() => _access = _access.copyWith(chats: v)),
        ),
        InOneSwitchTile(
          icon: InOneIcons.fileDoc,
          title: 'Ֆայլեր',
          description: 'Փաստաթղթերի որոնում և ամփոփում',
          value: _access.files,
          onChanged: (v) => setState(() => _access = _access.copyWith(files: v)),
        ),
        InOneSwitchTile(
          icon: InOneIcons.calendar,
          title: 'Օրացույց',
          description: 'Հանդիպումների և ժամկետների դիտում',
          value: _access.calendar,
          onChanged: (v) => setState(() => _access = _access.copyWith(calendar: v)),
        ),
        InOneSwitchTile(
          icon: InOneIcons.group,
          title: 'CRM',
          description: 'Հաճախորդների և գործարքների տվյալներ',
          value: _access.crm,
          onChanged: (v) => setState(() => _access = _access.copyWith(crm: v)),
        ),
        const InOneInfoNote(
          icon: InOneIcons.lock,
          text: 'Սինդին տեսնում է միայն այն, ինչ հասանելի է ձեզ ըստ ձեր դերի և կազմակերպության։',
        ),
      ],
      dock: InOneButton(
        label: 'Պահպանել',
        loading: isBusy('save'),
        onPressed: blocked ? null : () => run('save', () => widget.onSave(_access), onSuccess: widget.onSaved),
      ),
    );
  }
}
