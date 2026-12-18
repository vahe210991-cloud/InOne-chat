import 'package:flutter/material.dart' hide Text;

import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

String inOneScopeLabel(InOnePermissionScope s) {
  switch (s) {
    case InOnePermissionScope.everyone:
      return 'Բոլորը';
    case InOnePermissionScope.admins:
      return 'Ադմիններ';
    case InOnePermissionScope.owner:
      return 'Սեփականատեր';
  }
}

/// Screen 131 / D131 · Права в группе: кто что может делать.
class InOneGroupPermissionsScreen extends StatefulWidget {
  const InOneGroupPermissionsScreen({
    super.key,
    required this.initial,
    required this.onPickScope,
    required this.onSave,
    required this.onBack,
    this.onSaved,
  });

  final Map<InOnePermissionKey, InOnePermissionScope> initial;

  /// Выбор роли для действия (список вариантов открывает вызывающий код); `null` — отмена.
  final Future<InOnePermissionScope?> Function(InOnePermissionKey key, InOnePermissionScope current) onPickScope;

  /// Сохранение. `null` — успех.
  final Future<InOneFailure?> Function(Map<InOnePermissionKey, InOnePermissionScope> values) onSave;
  final VoidCallback onBack;
  final VoidCallback? onSaved;

  @override
  State<InOneGroupPermissionsScreen> createState() => _InOneGroupPermissionsScreenState();
}

class _InOneGroupPermissionsScreenState extends State<InOneGroupPermissionsScreen> with InOneActionState<InOneGroupPermissionsScreen> {
  late Map<InOnePermissionKey, InOnePermissionScope> _values = Map.of(widget.initial);

  static const _titles = <InOnePermissionKey, String>{
    InOnePermissionKey.sendMessages: 'Ուղարկել հաղորդագրություններ',
    InOnePermissionKey.sendFiles: 'Ուղարկել ֆայլեր',
    InOnePermissionKey.addMembers: 'Ավելացնել անդամներ',
    InOnePermissionKey.deleteMessages: 'Ջնջել հաղորդագրությունները',
    InOnePermissionKey.changeSettings: 'Փոխել խմբի կարգավորումները',
  };
  static const _icons = <InOnePermissionKey, IconData>{
    InOnePermissionKey.sendMessages: InOneIcons.chat,
    InOnePermissionKey.sendFiles: InOneIcons.fileDoc,
    InOnePermissionKey.addMembers: InOneIcons.userAdd,
    InOnePermissionKey.deleteMessages: InOneIcons.trash,
    InOnePermissionKey.changeSettings: InOneIcons.settings,
  };
  static const _tones = <InOnePermissionKey, InOneChipTone>{
    InOnePermissionKey.sendMessages: InOneChipTone.green,
    InOnePermissionKey.sendFiles: InOneChipTone.blue,
    InOnePermissionKey.addMembers: InOneChipTone.purple,
    InOnePermissionKey.deleteMessages: InOneChipTone.warn,
    InOnePermissionKey.changeSettings: InOneChipTone.neutral,
  };

  Future<void> _pick(InOnePermissionKey key) async {
    final current = _values[key] ?? InOnePermissionScope.everyone;
    final result = await widget.onPickScope(key, current);
    if (result == null || !mounted) return;
    setState(() => _values = {..._values, key: result});
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Թույլտվություններ',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 4),
          child: Text(
            'Ընտրեք, թե ով կարող է կատարել յուրաքանչյուր գործողությունը այս խմբում։',
            style: InOneText.style(13, FontWeight.w400, c.sub, height: 1.5),
          ),
        ),
        for (final key in InOnePermissionKey.values)
          InOneSettingsRow(
            icon: _icons[key]!,
            tone: _tones[key]!,
            title: _titles[key]!,
            value: inOneScopeLabel(_values[key] ?? InOnePermissionScope.everyone),
            onTap: blocked ? null : () => _pick(key),
          ),
      ],
      dock: InOneButton(
        label: 'Պահպանել',
        loading: isBusy('save'),
        onPressed: blocked ? null : () => run('save', () => widget.onSave(_values), onSuccess: widget.onSaved),
      ),
    );
  }
}
