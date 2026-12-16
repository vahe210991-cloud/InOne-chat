import 'package:flutter/material.dart' hide Text;

import '../../models/inone_files_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_file_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 84 / D84 · Доступ к файлу: ссылка, люди и их роли.
class InOneFileShareScreen extends StatefulWidget {
  const InOneFileShareScreen({
    super.key,
    required this.file,
    required this.linkEnabled,
    required this.linkLabel,
    required this.entries,
    required this.onToggleLink,
    required this.onCopyLink,
    required this.onChangeRole,
    required this.onAddPeople,
    required this.onBack,
  });

  final InOneFileItem file;
  final bool linkEnabled;

  /// Ссылка в сокращённом виде («inone.am/f/x7Kq…»).
  final String linkLabel;
  final List<InOneFileAccessEntry> entries;

  /// Включение/выключение доступа по ссылке. `null` — успех.
  final Future<InOneFailure?> Function(bool enabled) onToggleLink;
  final VoidCallback onCopyLink;
  final ValueChanged<InOneFileAccessEntry> onChangeRole;
  final VoidCallback onAddPeople;
  final VoidCallback onBack;

  @override
  State<InOneFileShareScreen> createState() => _InOneFileShareScreenState();
}

class _InOneFileShareScreenState extends State<InOneFileShareScreen> with InOneActionState<InOneFileShareScreen> {
  late bool _linkEnabled = widget.linkEnabled;

  String _role(InOneFileRole r) {
    switch (r) {
      case InOneFileRole.owner:
        return 'Սեփականատեր';
      case InOneFileRole.editor:
        return 'Խմբագիր';
      case InOneFileRole.viewer:
        return 'Դիտող';
    }
  }

  Future<void> _toggle(bool value) async {
    final previous = _linkEnabled;
    setState(() => _linkEnabled = value);
    final ok = await attempt('link', () => widget.onToggleLink(value));
    if (!ok && mounted) setState(() => _linkEnabled = previous);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      title: 'Հասանելիություն',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
          child: Row(
            children: [
              InOneToneTile(
                icon: inOneFileIcon(widget.file.kind),
                tone: inOneFileTone(widget.file.kind),
                size: 36,
                iconSize: 19,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(widget.file.name, style: InOneText.style(13.5, FontWeight.w700, c.text)),
                    const SizedBox(height: 1),
                    Text(widget.file.subtitle, style: InOneText.style(12, FontWeight.w400, c.muted)),
                  ],
                ),
              ),
            ],
          ),
        ),
        InOneCardBox(
          margin: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Հղումով մուտք', style: InOneText.style(13.5, FontWeight.w700, c.text)),
                        const SizedBox(height: 2),
                        Text(
                          'Դիտելու իրավունք՝ կազմակերպության անդամներին',
                          style: InOneText.style(12, FontWeight.w400, c.muted),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  InOneSwitch(value: _linkEnabled, onChanged: blocked ? null : _toggle, semanticLabel: 'Հղումով մուտք'),
                ],
              ),
              if (_linkEnabled) ...[
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Container(
                        height: 44,
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        decoration: BoxDecoration(
                          border: Border.all(color: c.line),
                          borderRadius: BorderRadius.circular(InOneRadius.field),
                        ),
                        child: Row(
                          children: [
                            Icon(InOneIcons.link, size: 18, color: c.sub),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                widget.linkLabel,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: InOneText.style(13, FontWeight.w400, c.sub),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    InOneSmallButton(label: 'Պատճենել', icon: InOneIcons.copy, onTap: widget.onCopyLink),
                  ],
                ),
              ],
            ],
          ),
        ),
        const InOneSectionTitle('Մարդիկ, ովքեր ունեն մուտք', top: 18),
        for (final e in widget.entries)
          InOneRow(
            leading: InOneToneAvatar(initials: e.initials, tone: e.tone, size: 40),
            title: e.name,
            subtitle: e.subtitle.isEmpty ? null : e.subtitle,
            trailing: e.role == InOneFileRole.owner
                ? const InOneStatusChip('Սեփականատեր')
                : InOneRolePill(_role(e.role), onTap: () => widget.onChangeRole(e)),
          ),
      ],
      dock: InOneButton(
        label: 'Ավելացնել մարդկանց',
        leading: Icon(InOneIcons.userAdd, size: 20, color: c.onAccent),
        onPressed: widget.onAddPeople,
      ),
    );
  }
}
