import 'package:flutter/material.dart';

import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';

/// Screen 126 / D126 · Безопасность: PIN, биометрия, автоблокировка.
class InOneSecurityScreen extends StatefulWidget {
  const InOneSecurityScreen({
    super.key,
    required this.initial,
    required this.onChanged,
    required this.onChangePin,
    required this.onBack,
  });

  final InOneSecuritySettings initial;

  /// Применение изменений. `null` — успех; при ошибке значение возвращается назад.
  final Future<InOneFailure?> Function(InOneSecuritySettings settings) onChanged;
  final VoidCallback onChangePin;
  final VoidCallback onBack;

  @override
  State<InOneSecurityScreen> createState() => _InOneSecurityScreenState();
}

class _InOneSecurityScreenState extends State<InOneSecurityScreen> with InOneActionState<InOneSecurityScreen> {
  late InOneSecuritySettings _s = widget.initial;

  Future<void> _apply(InOneSecuritySettings next) async {
    final previous = _s;
    setState(() => _s = next);
    final ok = await attempt('apply', () => widget.onChanged(next));
    if (!ok && mounted) setState(() => _s = previous);
  }

  static const _lockLabels = ['1 րոպե', '5 րոպե', '15 րոպե', 'Երբեք'];

  @override
  Widget build(BuildContext context) {
    return InOneKitScreen(
      title: 'Անվտանգություն',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        InOneSwitchTile(
          icon: InOneIcons.key,
          title: 'PIN կոդ',
          description: 'Պահանջել PIN հավելվածը բացելիս',
          value: _s.pinEnabled,
          onChanged: blocked
              ? null
              : (v) => _apply(InOneSecuritySettings(
                    pinEnabled: v,
                    biometricsEnabled: v ? _s.biometricsEnabled : false,
                    autoLock: _s.autoLock,
                  )),
        ),
        if (_s.pinEnabled)
          InOneSettingsRow(
            icon: InOneIcons.lock,
            tone: InOneChipTone.blue,
            title: 'Փոխել PIN',
            onTap: widget.onChangePin,
          ),
        InOneSwitchTile(
          icon: InOneIcons.eye,
          tone: InOneChipTone.purple,
          title: 'Կենսաչափական բացում',
          description: 'Face ID կամ մատնահետք',
          value: _s.biometricsEnabled,
          onChanged: (blocked || !_s.pinEnabled)
              ? null
              : (v) => _apply(InOneSecuritySettings(
                    pinEnabled: _s.pinEnabled,
                    biometricsEnabled: v,
                    autoLock: _s.autoLock,
                  )),
        ),
        const InOneSectionTitle('Ավտոմատ արգելափակում'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final lock in InOneAutoLock.values)
                InOneChoicePill(
                  label: _lockLabels[lock.index],
                  selected: _s.autoLock == lock,
                  onTap: blocked
                      ? null
                      : () => _apply(InOneSecuritySettings(
                            pinEnabled: _s.pinEnabled,
                            biometricsEnabled: _s.biometricsEnabled,
                            autoLock: lock,
                          )),
                ),
            ],
          ),
        ),
        const InOneInfoNote(
          icon: InOneIcons.privacy,
          text: 'Հաղորդագրությունները գաղտնագրված են։ Բանալիները պահվում են միայն ձեր սարքերում։',
        ),
      ],
    );
  }
}
