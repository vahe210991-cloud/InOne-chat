import 'package:flutter/material.dart';

import '../../l10n/inone_l10n.dart';
import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';

enum InOnePrivacyField { findByNickname, phone, lastSeen, addToGroups }

String inOneVisibilityLabel(InOneVisibility v) {
  switch (v) {
    case InOneVisibility.everyone:
      return 'Բոլորը';
    case InOneVisibility.contacts:
      return 'Կոնտակտներ';
    case InOneVisibility.nobody:
      return 'Ոչ ոք';
  }
}

/// Screen 127 / D127 · Конфиденциальность.
class InOnePrivacyScreen extends StatefulWidget {
  const InOnePrivacyScreen({
    super.key,
    required this.initial,
    required this.onChanged,
    required this.onPickVisibility,
    required this.onOpenBlocked,
    required this.onBack,
  });

  final InOnePrivacySettings initial;

  /// Применение изменений. `null` — успех; при ошибке значение возвращается назад.
  final Future<InOneFailure?> Function(InOnePrivacySettings settings) onChanged;

  /// Выбор значения для поля (список вариантов открывает вызывающий код); `null` — отмена.
  final Future<InOneVisibility?> Function(InOnePrivacyField field, InOneVisibility current) onPickVisibility;
  final VoidCallback onOpenBlocked;
  final VoidCallback onBack;

  @override
  State<InOnePrivacyScreen> createState() => _InOnePrivacyScreenState();
}

class _InOnePrivacyScreenState extends State<InOnePrivacyScreen> with InOneActionState<InOnePrivacyScreen> {
  late InOnePrivacySettings _s = widget.initial;

  Future<void> _apply(InOnePrivacySettings next) async {
    final previous = _s;
    setState(() => _s = next);
    final ok = await attempt('apply', () => widget.onChanged(next));
    if (!ok && mounted) setState(() => _s = previous);
  }

  Future<void> _pick(InOnePrivacyField field, InOneVisibility current) async {
    final result = await widget.onPickVisibility(field, current);
    if (result == null || !mounted) return;
    switch (field) {
      case InOnePrivacyField.findByNickname:
        await _apply(_s.copyWith(findByNickname: result));
      case InOnePrivacyField.phone:
        await _apply(_s.copyWith(phoneVisibility: result));
      case InOnePrivacyField.lastSeen:
        await _apply(_s.copyWith(lastSeen: result));
      case InOnePrivacyField.addToGroups:
        await _apply(_s.copyWith(addToGroups: result));
    }
  }

  @override
  Widget build(BuildContext context) {
    return InOneKitScreen(
      title: 'Գաղտնիություն',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        const InOneSectionTitle('Ով կարող է', top: 10),
        InOneSettingsRow(
          icon: InOneIcons.search,
          tone: InOneChipTone.blue,
          title: 'Գտնել ինձ մականունով',
          value: inOneVisibilityLabel(_s.findByNickname),
          onTap: blocked ? null : () => _pick(InOnePrivacyField.findByNickname, _s.findByNickname),
        ),
        InOneSettingsRow(
          icon: InOneIcons.call,
          title: 'Տեսնել հեռախոսահամարս',
          value: inOneVisibilityLabel(_s.phoneVisibility),
          onTap: blocked ? null : () => _pick(InOnePrivacyField.phone, _s.phoneVisibility),
        ),
        InOneSettingsRow(
          icon: InOneIcons.history,
          tone: InOneChipTone.purple,
          title: 'Տեսնել վերջին այցելությունս',
          value: inOneVisibilityLabel(_s.lastSeen),
          onTap: blocked ? null : () => _pick(InOnePrivacyField.lastSeen, _s.lastSeen),
        ),
        InOneSettingsRow(
          icon: InOneIcons.group,
          tone: InOneChipTone.warn,
          title: 'Ավելացնել ինձ խմբերում',
          value: inOneVisibilityLabel(_s.addToGroups),
          onTap: blocked ? null : () => _pick(InOnePrivacyField.addToGroups, _s.addToGroups),
        ),
        const InOneSectionTitle('Հաղորդագրություններ'),
        InOneSwitchTile(
          icon: InOneIcons.check,
          title: 'Ընթերցման նշումներ',
          description: 'Ցուցադրել, որ կարդացել եք',
          value: _s.readReceipts,
          onChanged: blocked ? null : (v) => _apply(_s.copyWith(readReceipts: v)),
        ),
        const InOneSectionTitle('Արգելափակում'),
        InOneSettingsRow(
          icon: InOneIcons.ban,
          tone: InOneChipTone.red,
          title: 'Արգելափակված օգտատերեր',
          subtitle: context.trn('{0} օգտատեր', _s.blockedCount),
          onTap: widget.onOpenBlocked,
        ),
      ],
    );
  }
}
