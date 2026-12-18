import 'package:flutter/material.dart' hide Semantics, Text;

import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Screen 150 / D150 · Поиск контактов. Единственный вход к контактам:
/// отдельной кнопки «Контакты» нет. Поиск идёт только среди общей организации и связей;
/// результат открывает карточку профиля (Screen 02 · Profile look).
class InOneContactSearchScreen extends StatefulWidget {
  const InOneContactSearchScreen({
    super.key,
    required this.results,
    required this.onQueryChanged,
    required this.onOpenContact,
    required this.onBack,
  });

  /// Результаты текущего запроса (поиск выполняет вызывающий код).
  final List<InOneContactHit> results;
  final ValueChanged<String> onQueryChanged;
  final ValueChanged<InOneContactHit> onOpenContact;
  final VoidCallback onBack;

  @override
  State<InOneContactSearchScreen> createState() => _InOneContactSearchScreenState();
}

class _InOneContactSearchScreenState extends State<InOneContactSearchScreen> {
  final TextEditingController _query = TextEditingController();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  void _clear() {
    _query.clear();
    widget.onQueryChanged('');
    setState(() {});
  }

  Widget _row(InOneContactHit h) {
    return InOneRow(
      leading: InOneToneAvatar(initials: h.initials, tone: h.tone, size: 44, fontSize: 14),
      title: h.name,
      subtitle: h.organization == null ? h.nickname : '${h.nickname} · ${h.organization}',
      onTap: () => widget.onOpenContact(h),
      trailing: const InOneChevron(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final contacts = widget.results.where((h) => h.organization == null).toList();
    final inOrg = widget.results.where((h) => h.organization != null).toList();
    final hasQuery = _query.text.trim().isNotEmpty;
    return InOneKitScreen(
      title: 'Որոնել կոնտակտ',
      onBack: widget.onBack,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
          child: Text(
            'Որոնումը աշխատում է միայն ընդհանուր կազմակերպության կամ կապերի շրջանակում։',
            style: InOneText.style(12.5, FontWeight.w400, c.muted, height: 1.5),
          ),
        ),
        if (contacts.isNotEmpty) ...[
          const InOneSectionTitle('Կոնտակտներ', top: 14),
          for (final h in contacts) _row(h),
        ],
        if (inOrg.isNotEmpty) ...[
          const InOneSectionTitle('Կազմակերպությունում'),
          for (final h in inOrg) _row(h),
        ],
        if (widget.results.isEmpty && hasQuery)
          Padding(
            padding: const EdgeInsets.all(24),
            child: Text(
              'Ոչինչ չի գտնվել',
              textAlign: TextAlign.center,
              style: InOneText.style(14, FontWeight.w400, c.sub),
            ),
          ),
      ],
      footer: Padding(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
        child: Row(
          children: [
            Expanded(
              child: InOneSearchInput(
                controller: _query,
                hint: 'Մականուն կամ անուն…',
                autofocus: true,
                focusedStyle: true,
                onChanged: (v) {
                  widget.onQueryChanged(v);
                  setState(() {});
                },
              ),
            ),
            const SizedBox(width: 6),
            Semantics(
              button: true,
              label: 'Մաքրել',
              child: GestureDetector(
                onTap: _clear,
                child: SizedBox(width: 44, height: 44, child: Icon(InOneIcons.close, size: 22, color: c.muted)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
