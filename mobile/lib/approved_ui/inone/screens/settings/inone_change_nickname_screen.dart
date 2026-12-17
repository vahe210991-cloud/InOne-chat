import 'dart:async';

import 'package:flutter/material.dart' hide Text;

import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 122 / D122 · Смена никнейма (форма внизу экрана).
class InOneChangeNicknameScreen extends StatefulWidget {
  const InOneChangeNicknameScreen({
    super.key,
    required this.onCheck,
    required this.onSave,
    required this.onClose,
    this.onSaved,
  });

  /// Проверка доступности (без @). `true` — свободен, `false` — занят, `null` — не удалось проверить.
  final Future<bool?> Function(String nickname) onCheck;

  /// Сохранение. `null` — успех.
  final Future<InOneFailure?> Function(String nickname) onSave;
  final VoidCallback onClose;
  final VoidCallback? onSaved;

  @override
  State<InOneChangeNicknameScreen> createState() => _InOneChangeNicknameScreenState();
}

class _InOneChangeNicknameScreenState extends State<InOneChangeNicknameScreen> with InOneActionState<InOneChangeNicknameScreen> {
  final TextEditingController _input = TextEditingController();
  Timer? _debounce;
  bool? _available;
  bool _checking = false;

  @override
  void dispose() {
    _debounce?.cancel();
    _input.dispose();
    super.dispose();
  }

  String get _value => _input.text.trim();

  void _onChanged(String _) {
    _debounce?.cancel();
    setState(() {
      _available = null;
      _checking = _value.isNotEmpty;
    });
    if (_value.isEmpty) return;
    final asked = _value;
    _debounce = Timer(const Duration(milliseconds: 400), () async {
      bool? result;
      try {
        result = await widget.onCheck(asked);
      } catch (_) {
        result = null;
      }
      if (!mounted || asked != _value) return;
      setState(() {
        _available = result;
        _checking = false;
      });
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final ok = _available == true;
    final taken = _available == false;
    return InOneKitScreen(
      title: 'Մականունի փոփոխություն',
      onClose: widget.onClose,
      bottomAligned: true,
      banner: bannerText,
      children: [
        const InOneInfoNote(
          margin: EdgeInsets.only(bottom: 18),
          text: 'Մականունը եզակի է։ Այն կարելի է փոխել 30 օրը մեկ անգամ, հին մականունն այդ ընթացքում ազատ չի դառնում։',
        ),
        InOneFormGroup(
          label: 'Նոր մականուն',
          child: InOneFormBox(
            highlight: ok,
            child: Row(
              children: [
                Text('@', style: InOneText.style(15, FontWeight.w500, c.muted)),
                const SizedBox(width: 4),
                Expanded(
                  child: TextField(
                    controller: _input,
                    onChanged: _onChanged,
                    autocorrect: false,
                    enableSuggestions: false,
                    cursorColor: c.link,
                    style: InOneText.style(15, FontWeight.w500, c.text),
                    decoration: const InputDecoration(isDense: true, border: InputBorder.none),
                  ),
                ),
                if (_checking)
                  SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2, color: c.muted))
                else if (ok)
                  Icon(InOneIcons.check, size: 20, color: c.link),
              ],
            ),
          ),
        ),
        if (ok || taken)
          Padding(
            padding: const EdgeInsets.fromLTRB(2, 0, 0, 14),
            child: Text(
              ok ? 'Մականունը հասանելի է' : 'Մականունը զբաղված է',
              style: InOneText.style(12, FontWeight.w600, ok ? c.link : c.dangerText),
            ),
          ),
      ],
      dock: InOneButton(
        label: 'Պահպանել',
        loading: isBusy('save'),
        onPressed: (blocked || !ok) ? null : () => run('save', () => widget.onSave(_value), onSuccess: widget.onSaved),
      ),
    );
  }
}
