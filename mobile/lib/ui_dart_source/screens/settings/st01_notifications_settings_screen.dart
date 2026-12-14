import 'package:flutter/material.dart';

import '../../state/inone_state.dart';
import '../../widgets/inone_widgets.dart';

enum InOnePushProvider { fcm }

/// ST-01 · Ծանուցումներ: включение push-уведомлений устройства.
class InOneNotificationsSettingsScreen extends StatefulWidget {
  const InOneNotificationsSettingsScreen({
    super.key,
    required this.initiallyEnabled,
    required this.onEnable,
    required this.onDisable,
    required this.onMenu,
    this.registrationStatusText,
    this.isTestEnvironment = false,
  });

  final bool initiallyEnabled;

  /// PUT /devices/me/push. `null` — успех.
  final Future<InOneFailure?> Function(InOnePushProvider provider) onEnable;

  /// DELETE /devices/me/push. `null` — успех.
  final Future<InOneFailure?> Function() onDisable;
  final VoidCallback onMenu;
  final String? registrationStatusText;

  /// В тестовом окружении переключатель недоступен.
  final bool isTestEnvironment;

  @override
  State<InOneNotificationsSettingsScreen> createState() => _InOneNotificationsSettingsScreenState();
}

class _InOneNotificationsSettingsScreenState extends State<InOneNotificationsSettingsScreen>
    with InOneActionState<InOneNotificationsSettingsScreen> {
  late bool _enabled = widget.initiallyEnabled;
  InOnePushProvider _provider = InOnePushProvider.fcm;

  void _toggle(bool on) {
    if (on) {
      run('toggle', () => widget.onEnable(_provider), onSuccess: () => setState(() => _enabled = true));
    } else {
      // Persisted opt-out takes effect before remote cleanup can complete.
      setState(() => _enabled = false);
      run('toggle', widget.onDisable);
    }
  }

  @override
  Widget build(BuildContext context) {
    final disabled = blocked || widget.isTestEnvironment;
    return InOneScreen.bar(
      title: 'Ծանուցումներ',
      onMenu: widget.onMenu,
      banner: bannerText,
      dock: [
        InOneSwitchRow(
          label: 'Ծանուցումներ',
          value: _enabled,
          onChanged: disabled ? null : _toggle,
        ),
        if (widget.registrationStatusText != null)
          InOneNote(widget.registrationStatusText!),
        if (_enabled) ...[
          const InOneLabel('Մատակարար'),
          const InOneNote('FCM · Android և iOS (iOS delivery через APNs)'),
        ],
        if (widget.isTestEnvironment) const InOneNote('Հասանելի չէ թեստային էկրանում'),
      ],
    );
  }
}
