import 'package:flutter/material.dart' hide Semantics, Text;

import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Красный цвет кнопок «Завершить/Отклонить» — одинаковый в обеих темах.
const Color inOneCallRed = Color(0xFFD63B25);

class _RoundCallButton extends StatelessWidget {
  const _RoundCallButton({
    required this.icon,
    required this.label,
    required this.background,
    required this.foreground,
    required this.onTap,
    this.size = 64,
  });

  final IconData icon;
  final String label;
  final Color background;
  final Color foreground;
  final VoidCallback? onTap;
  final double size;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Semantics(
      button: true,
      label: label,
      child: GestureDetector(
        onTap: onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: size,
              height: size,
              decoration: BoxDecoration(color: background, shape: BoxShape.circle),
              child: Icon(icon, size: size * 0.4, color: foreground),
            ),
            const SizedBox(height: 8),
            Text(label, style: InOneText.style(11.5, FontWeight.w600, c.sub)),
          ],
        ),
      ),
    );
  }
}

/// Screen 142 / D142 · Идущий звонок: таймер, микрофон/динамик/видео, завершение.
/// Состояние кнопок и таймер ведёт вызывающий код.
class InOneActiveCallScreen extends StatelessWidget {
  const InOneActiveCallScreen({
    super.key,
    required this.party,
    required this.timerLabel,
    required this.muted,
    required this.speakerOn,
    required this.videoOn,
    required this.onToggleMute,
    required this.onToggleSpeaker,
    required this.onToggleVideo,
    required this.onEnd,
  });

  final InOneCallParty party;
  final String timerLabel;
  final bool muted;
  final bool speakerOn;
  final bool videoOn;
  final VoidCallback onToggleMute;
  final VoidCallback onToggleSpeaker;
  final VoidCallback onToggleVideo;
  final VoidCallback onEnd;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    Widget toggle(IconData icon, String label, bool on, VoidCallback onTap) => _RoundCallButton(
          icon: icon,
          label: label,
          background: on ? c.chipOnBg : c.fill,
          foreground: on ? c.chipOnFg : c.textSoft,
          onTap: onTap,
        );
    return InOneShell(
      body: Column(
        children: [
          Expanded(
            child: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  InOneToneAvatar(initials: party.initials, tone: party.tone, size: 128, fontSize: 40),
                  const SizedBox(height: 18),
                  Text(party.name, style: InOneText.style(24, FontWeight.w700, c.text)),
                  const SizedBox(height: 6),
                  Text(timerLabel, style: InOneText.style(15, FontWeight.w600, c.sub)),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(InOneIcons.lock, size: 14, color: c.link),
                      const SizedBox(width: 6),
                      Text('Գաղտնագրված զանգ', style: InOneText.style(11.5, FontWeight.w600, c.link)),
                    ],
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 22),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    toggle(InOneIcons.micOff, 'Անձայն', muted, onToggleMute),
                    toggle(InOneIcons.speaker, 'Բարձրախոս', speakerOn, onToggleSpeaker),
                    toggle(InOneIcons.video, 'Տեսազանգ', videoOn, onToggleVideo),
                  ],
                ),
                const SizedBox(height: 22),
                _RoundCallButton(
                  icon: InOneIcons.endCall,
                  label: 'Ավարտել',
                  background: inOneCallRed,
                  foreground: Colors.white,
                  onTap: onEnd,
                  size: 72,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Screen 143 / D143 · Входящий звонок: принять, отклонить, ответить сообщением.
class InOneIncomingCallScreen extends StatelessWidget {
  const InOneIncomingCallScreen({
    super.key,
    required this.party,
    required this.onAccept,
    required this.onDecline,
    required this.onMessage,
  });

  final InOneCallParty party;
  final VoidCallback onAccept;
  final VoidCallback onDecline;
  final VoidCallback onMessage;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneShell(
      body: Column(
        children: [
          Expanded(
            child: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  InOneToneAvatar(initials: party.initials, tone: party.tone, size: 128, fontSize: 40),
                  const SizedBox(height: 22),
                  Text('Մուտքային զանգ', style: InOneText.style(13, FontWeight.w600, c.sub)),
                  const SizedBox(height: 6),
                  Text(party.name, style: InOneText.style(24, FontWeight.w700, c.text)),
                  const SizedBox(height: 10),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(InOneIcons.lock, size: 14, color: c.link),
                      const SizedBox(width: 6),
                      Text('Գաղտնագրված զանգ', style: InOneText.style(11.5, FontWeight.w600, c.link)),
                    ],
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(36, 6, 36, 26),
            child: Column(
              children: [
                Semantics(
                  button: true,
                  label: 'Հաղորդագրություն',
                  child: GestureDetector(
                    onTap: onMessage,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 11),
                      decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(InOneRadius.pill)),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(InOneIcons.chat, size: 18, color: c.textSoft),
                          const SizedBox(width: 8),
                          Text('Հաղորդագրություն', style: InOneText.style(13, FontWeight.w600, c.textSoft)),
                        ],
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 28),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    _RoundCallButton(
                      icon: InOneIcons.endCall,
                      label: 'Մերժել',
                      background: inOneCallRed,
                      foreground: Colors.white,
                      onTap: onDecline,
                      size: 72,
                    ),
                    _RoundCallButton(
                      icon: InOneIcons.call,
                      label: 'Ընդունել',
                      background: c.brand,
                      foreground: Colors.white,
                      onTap: onAccept,
                      size: 72,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
