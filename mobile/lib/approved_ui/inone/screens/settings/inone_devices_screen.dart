import 'package:flutter/material.dart' hide Text;

import '../../models/inone_settings_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 125 / D125 · Устройства: текущее и другие, выход с устройств.
class InOneDevicesScreen extends StatefulWidget {
  const InOneDevicesScreen({
    super.key,
    required this.devices,
    required this.onRevoke,
    required this.onRevokeOthers,
    required this.onBack,
  });

  final List<InOneDevice> devices;

  /// Выход с одного устройства. `null` — успех.
  final Future<InOneFailure?> Function(InOneDevice device) onRevoke;

  /// Выход со всех остальных устройств. `null` — успех.
  final Future<InOneFailure?> Function() onRevokeOthers;
  final VoidCallback onBack;

  @override
  State<InOneDevicesScreen> createState() => _InOneDevicesScreenState();
}

class _InOneDevicesScreenState extends State<InOneDevicesScreen> with InOneActionState<InOneDevicesScreen> {
  Future<void> _revokeOthers() async {
    final ok = await InOneConfirmDialog.show(
      context,
      message: 'Դուրս բերե՞լ մյուս բոլոր սարքերից',
      confirmLabel: 'Դուրս բերել',
    );
    if (!ok || !mounted) return;
    await run('others', widget.onRevokeOthers);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final current = widget.devices.where((d) => d.isCurrent).toList();
    final others = widget.devices.where((d) => !d.isCurrent).toList();
    return InOneKitScreen(
      title: 'Սարքեր',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        for (final d in current)
          InOneCardBox(
            tinted: true,
            margin: const EdgeInsets.fromLTRB(20, 10, 20, 0),
            child: Row(
              children: [
                InOneToneTile(icon: d.isDesktop ? InOneIcons.laptop : InOneIcons.device),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(d.name, style: InOneText.style(14, FontWeight.w700, c.text)),
                      const SizedBox(height: 2),
                      Text(d.subtitle, style: InOneText.style(12, FontWeight.w400, c.muted)),
                    ],
                  ),
                ),
                const InOneStatusChip('Այս սարքը'),
              ],
            ),
          ),
        if (others.isNotEmpty) const InOneSectionTitle('Այլ սարքեր'),
        for (final d in others)
          InOneRow(
            leading: InOneToneTile(icon: d.isDesktop ? InOneIcons.laptop : InOneIcons.device, tone: InOneChipTone.neutral),
            title: d.name,
            subtitle: d.subtitle,
            trailing: InOneSmallButton(
              label: 'Դուրս բերել',
              loading: isBusy(d.id),
              onTap: blocked ? null : () => run(d.id, () => widget.onRevoke(d)),
            ),
          ),
      ],
      dock: others.isEmpty
          ? null
          : InOneButton(
              label: 'Դուրս բերել մյուս սարքերից',
              kind: InOneButtonKind.danger,
              loading: isBusy('others'),
              onPressed: blocked ? null : _revokeOthers,
            ),
    );
  }
}
