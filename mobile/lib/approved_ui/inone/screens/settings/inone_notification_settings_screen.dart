import 'package:flutter/material.dart' hide Text;

import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 128 / D128 · Настройки уведомлений по категориям, звук, «тихие часы».
/// (Включение push на устройстве — отдельный экран ST-01.)
class InOneNotificationSettingsScreen extends StatefulWidget {
  const InOneNotificationSettingsScreen({
    super.key,
    required this.initial,
    required this.onChanged,
    required this.onPickSound,
    required this.onPickQuietHours,
    required this.onBack,
  });

  final InOneNotificationPrefs initial;

  /// Применение изменений. `null` — успех; при ошибке значение возвращается назад.
  final Future<InOneFailure?> Function(InOneNotificationPrefs prefs) onChanged;
  final VoidCallback onPickSound;
  final VoidCallback onPickQuietHours;
  final VoidCallback onBack;

  @override
  State<InOneNotificationSettingsScreen> createState() => _InOneNotificationSettingsScreenState();
}

class _InOneNotificationSettingsScreenState extends State<InOneNotificationSettingsScreen>
    with InOneActionState<InOneNotificationSettingsScreen> {
  late InOneNotificationPrefs _p = widget.initial;

  Future<void> _apply(InOneNotificationPrefs next) async {
    final previous = _p;
    setState(() => _p = next);
    final ok = await attempt('apply', () => widget.onChanged(next));
    if (!ok && mounted) setState(() => _p = previous);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    ValueChanged<bool>? guard(ValueChanged<bool> f) => blocked ? null : f;
    return InOneKitScreen(
      title: 'Ծանուցումներ',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        InOneSwitchTile(
          icon: InOneIcons.chat,
          title: 'Հաղորդագրություններ',
          description: 'Անձնական զրույցներ',
          value: _p.messages,
          onChanged: guard((v) => _apply(_p.copyWith(messages: v))),
        ),
        InOneSwitchTile(
          icon: InOneIcons.group,
          tone: InOneChipTone.blue,
          title: 'Խմբեր',
          description: 'Խմբերի և ալիքների հաղորդագրություններ',
          value: _p.groups,
          onChanged: guard((v) => _apply(_p.copyWith(groups: v))),
        ),
        InOneSwitchTile(
          icon: InOneIcons.call,
          tone: InOneChipTone.purple,
          title: 'Զանգեր',
          description: 'Մուտքային և բաց թողնված',
          value: _p.calls,
          onChanged: guard((v) => _apply(_p.copyWith(calls: v))),
        ),
        InOneSwitchTile(
          icon: InOneIcons.calendar,
          tone: InOneChipTone.warn,
          title: 'Օրացույց',
          description: 'Հիշեցումներ և հրավերներ',
          value: _p.calendar,
          onChanged: guard((v) => _apply(_p.copyWith(calendar: v))),
        ),
        InOneSwitchTile(
          icon: InOneIcons.feed,
          title: 'Լրահոս',
          description: 'Նոր հրապարակումներ',
          value: _p.feed,
          onChanged: guard((v) => _apply(_p.copyWith(feed: v))),
        ),
        const InOneSectionTitle('Ձայն և ցուցադրում'),
        InOneSettingsRow(
          icon: InOneIcons.bell,
          tone: InOneChipTone.neutral,
          title: 'Ծանուցման ձայն',
          value: _p.soundLabel,
          onTap: widget.onPickSound,
        ),
        InOneSwitchTile(
          icon: InOneIcons.eye,
          tone: InOneChipTone.neutral,
          title: 'Ցուցադրել տեքստը',
          description: 'Ծանուցման մեջ',
          value: _p.showText,
          onChanged: guard((v) => _apply(_p.copyWith(showText: v))),
        ),
        const InOneSectionTitle('Լռության ժամեր'),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 14),
          child: Row(
            children: [
              Expanded(
                child: GestureDetector(
                  onTap: widget.onPickQuietHours,
                  behavior: HitTestBehavior.opaque,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Չանհանգստացնել', style: InOneText.style(14, FontWeight.w700, c.text)),
                      const SizedBox(height: 2),
                      Text(_p.quietRangeLabel, style: InOneText.style(12, FontWeight.w400, c.muted)),
                    ],
                  ),
                ),
              ),
              InOneSwitch(
                value: _p.quietHours,
                semanticLabel: 'Չանհանգստացնել',
                onChanged: guard((v) => _apply(_p.copyWith(quietHours: v))),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
