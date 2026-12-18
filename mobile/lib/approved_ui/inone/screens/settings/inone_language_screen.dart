import 'package:flutter/material.dart' hide Text;

import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Screen 129 / D129 · Язык (hy — основной, ru, en) и тема. Изменения применяются сразу.
class InOneLanguageScreen extends StatefulWidget {
  const InOneLanguageScreen({
    super.key,
    required this.language,
    required this.theme,
    required this.onChanged,
    required this.onBack,
  });

  final InOneAppLanguage language;
  final InOneThemeChoice theme;

  /// Применение выбора. `null` — успех; при ошибке значения возвращаются назад.
  final Future<InOneFailure?> Function(InOneAppLanguage language, InOneThemeChoice theme) onChanged;
  final VoidCallback onBack;

  @override
  State<InOneLanguageScreen> createState() => _InOneLanguageScreenState();
}

class _InOneLanguageScreenState extends State<InOneLanguageScreen> with InOneActionState<InOneLanguageScreen> {
  late InOneAppLanguage _language = widget.language;
  late InOneThemeChoice _theme = widget.theme;

  Future<void> _apply(InOneAppLanguage language, InOneThemeChoice theme) async {
    final prevLanguage = _language;
    final prevTheme = _theme;
    setState(() {
      _language = language;
      _theme = theme;
    });
    final ok = await attempt('apply', () => widget.onChanged(language, theme));
    if (!ok && mounted) {
      setState(() {
        _language = prevLanguage;
        _theme = prevTheme;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    const themeLabels = ['Բաց', 'Մուգ', 'Ավտոմատ'];
    return InOneKitScreen(
      title: 'Լեզու և տեսք',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        const InOneSectionTitle('Լեզու', top: 10),
        InOneRadioRow(
          title: 'Հայերեն',
          subtitle: 'Հիմնական լեզու',
          selected: _language == InOneAppLanguage.hy,
          onTap: blocked ? null : () => _apply(InOneAppLanguage.hy, _theme),
        ),
        InOneRadioRow(
          title: 'Русский',
          selected: _language == InOneAppLanguage.ru,
          onTap: blocked ? null : () => _apply(InOneAppLanguage.ru, _theme),
        ),
        InOneRadioRow(
          title: 'English',
          selected: _language == InOneAppLanguage.en,
          onTap: blocked ? null : () => _apply(InOneAppLanguage.en, _theme),
        ),
        const InOneSectionTitle('Տեսք'),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final t in InOneThemeChoice.values)
                InOneChoicePill(
                  label: themeLabels[t.index],
                  selected: _theme == t,
                  onTap: blocked ? null : () => _apply(_language, t),
                ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(20),
          child: Text(
            'Լեզուն և տեսքը կիրառվում են անմիջապես ամբողջ հավելվածում։',
            style: InOneText.style(12, FontWeight.w400, c.muted),
          ),
        ),
      ],
    );
  }
}
