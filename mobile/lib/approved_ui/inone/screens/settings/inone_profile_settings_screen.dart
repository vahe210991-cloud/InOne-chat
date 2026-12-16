import 'package:flutter/material.dart' hide Text;

import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 121 / D121 · Настройки профиля: обложка, аватар, имя, никнейм, «о себе».
class InOneProfileSettingsScreen extends StatefulWidget {
  const InOneProfileSettingsScreen({
    super.key,
    required this.data,
    required this.onSave,
    required this.onChangeCover,
    required this.onRemoveCover,
    required this.onChangeAvatar,
    required this.onChangeNickname,
    required this.onBack,
    this.cover,
    this.onSaved,
  });

  final InOneProfileEditData data;

  /// Текущая обложка (если есть).
  final ImageProvider? cover;

  /// Сохранение имени и описания. `null` — успех.
  final Future<InOneFailure?> Function(InOneProfileSave save) onSave;
  final VoidCallback onChangeCover;

  /// Удаление обложки. `null` — успех.
  final Future<InOneFailure?> Function() onRemoveCover;
  final VoidCallback onChangeAvatar;

  /// Переход к экрану смены никнейма (Screen 122).
  final VoidCallback onChangeNickname;
  final VoidCallback onBack;
  final VoidCallback? onSaved;

  @override
  State<InOneProfileSettingsScreen> createState() => _InOneProfileSettingsScreenState();
}

class _InOneProfileSettingsScreenState extends State<InOneProfileSettingsScreen> with InOneActionState<InOneProfileSettingsScreen> {
  late final TextEditingController _name = TextEditingController(text: widget.data.name);
  late final TextEditingController _bio = TextEditingController(text: widget.data.bio);
  bool _nameBad = false;

  @override
  void dispose() {
    _name.dispose();
    _bio.dispose();
    super.dispose();
  }

  void _save() {
    if (_name.text.trim().isEmpty) {
      setState(() => _nameBad = true);
      return;
    }
    run('save', () => widget.onSave(InOneProfileSave(name: _name.text.trim(), bio: _bio.text.trim())), onSuccess: widget.onSaved);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = widget.data;
    return InOneKitScreen(
      title: 'Պրոֆիլ',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const InOneFieldLabel('Շապիկ'),
              AspectRatio(
                aspectRatio: 4,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      if (widget.cover != null)
                        Image(image: widget.cover!, fit: BoxFit.cover)
                      else
                        const InOneStripeBox(stripe: 6),
                      if (widget.cover == null)
                        Positioned(
                          left: 12,
                          top: 10,
                          child: Text(
                            'cover · 4:1 · upload 2400×600, crops to fit',
                            style: InOneText.style(10, FontWeight.w400, c.muted),
                          ),
                        ),
                      Positioned(
                        right: 10,
                        bottom: 10,
                        child: GestureDetector(
                          onTap: widget.onChangeCover,
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                            decoration: BoxDecoration(color: c.coverPill, borderRadius: BorderRadius.circular(InOneRadius.pill)),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(InOneIcons.edit, size: 14, color: c.text),
                                const SizedBox(width: 6),
                                Text('Փոխել շապիկը', style: InOneText.style(11.5, FontWeight.w700, c.text)),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('Խորհուրդ է տրվում՝ 2400×600', style: InOneText.style(12, FontWeight.w400, c.muted)),
                  GestureDetector(
                    onTap: blocked ? null : () => run('removeCover', widget.onRemoveCover),
                    child: Text('Հեռացնել շապիկը', style: InOneText.style(12.5, FontWeight.w700, c.dangerText)),
                  ),
                ],
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 6),
          child: Column(
            children: [
              GestureDetector(
                onTap: widget.onChangeAvatar,
                child: SizedBox(
                  width: 88,
                  height: 88,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Positioned.fill(child: InOneToneAvatar(initials: d.initials, tone: d.tone, size: 88, fontSize: 28)),
                      Positioned(
                        right: -2,
                        bottom: -2,
                        child: Container(
                          width: 30,
                          height: 30,
                          decoration: BoxDecoration(
                            color: c.accent,
                            shape: BoxShape.circle,
                            border: Border.all(color: c.bg, width: 3),
                          ),
                          child: Icon(InOneIcons.camera, size: 15, color: c.onAccent),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 10),
              GestureDetector(
                onTap: widget.onChangeAvatar,
                child: Text('Փոխել նկարը', style: InOneText.style(12.5, FontWeight.w700, c.link)),
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              InOneFormGroup(
                label: 'Անուն',
                child: InOneFormBox(
                  child: TextField(
                    controller: _name,
                    onChanged: (_) {
                      if (_nameBad) setState(() => _nameBad = false);
                    },
                    cursorColor: c.link,
                    style: InOneText.style(15, FontWeight.w500, c.text),
                    decoration: const InputDecoration(isDense: true, border: InputBorder.none),
                  ),
                ),
              ),
              if (_nameBad)
                Padding(
                  padding: const EdgeInsets.only(left: 2, bottom: 10),
                  child: Text('Լրացրեք անունը', style: InOneText.style(12, FontWeight.w600, c.dangerText)),
                ),
              InOneFormGroup(
                label: 'Մականուն',
                child: InOneFormBox(
                  onTap: widget.onChangeNickname,
                  child: Row(
                    children: [
                      Text('@', style: InOneText.style(15, FontWeight.w500, c.muted)),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          d.nickname.startsWith('@') ? d.nickname.substring(1) : d.nickname,
                          style: InOneText.style(15, FontWeight.w500, c.text),
                        ),
                      ),
                      Icon(InOneIcons.chevronRight, size: 20, color: c.muted),
                    ],
                  ),
                ),
              ),
              InOneFormGroup(
                label: 'Իմ մասին',
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  decoration: BoxDecoration(
                    border: Border.all(color: c.line),
                    borderRadius: BorderRadius.circular(InOneRadius.field),
                  ),
                  child: TextField(
                    controller: _bio,
                    minLines: 3,
                    maxLines: 3,
                    cursorColor: c.link,
                    style: InOneText.style(14, FontWeight.w400, c.text, height: 1.45),
                    decoration: const InputDecoration(isDense: true, border: InputBorder.none),
                  ),
                ),
              ),
              InOneFormGroup(
                label: 'Կազմակերպություն',
                child: InOneFormBox(
                  filled: true,
                  child: Text(d.organizationLine, style: InOneText.style(14, FontWeight.w400, c.sub)),
                ),
              ),
            ],
          ),
        ),
      ],
      dock: InOneButton(label: 'Պահպանել', loading: isBusy('save'), onPressed: blocked ? null : _save),
    );
  }
}
