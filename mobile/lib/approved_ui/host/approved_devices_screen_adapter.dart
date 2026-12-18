import 'package:flutter/material.dart';

import '../../core/data/inone_device.dart' as data;
import '../inone/models/inone_settings_models.dart' as ui_model;
import '../inone/screens/settings/inone_devices_screen.dart';
import '../inone/state/inone_state.dart' as ui_state;

/// Converts the authenticated device DTOs into the approved Devices screen model.
///
/// Revoked devices are intentionally omitted: the approved screen only exposes
/// revoke actions and has no "already revoked" state. The host retains the
/// authoritative device list and can still show revoked records in an audit view.
List<ui_model.InOneDevice> mapDevicesForApprovedScreen({
  required List<data.InOneDevice> devices,
  required String currentDeviceId,
}) {
  return List<ui_model.InOneDevice>.unmodifiable([
    for (final device in devices)
      if (!device.revoked)
        ui_model.InOneDevice(
          id: device.deviceId,
          name: device.label?.trim().isNotEmpty == true
              ? device.label!.trim()
              : 'Устройство',
          subtitle: device.pushRegistered ? 'Push включён' : 'Push выключен',
          isCurrent: device.deviceId == currentDeviceId,
          // The server DTO does not identify the device platform. Do not guess.
          isDesktop: false,
        ),
  ]);
}

/// Host adapter for the approved Devices screen.
///
/// Repository calls remain owned by the authenticated app host. This adapter
/// only maps the existing typed DTO and forwards already-authorized callbacks.
class ApprovedDevicesScreenAdapter extends StatelessWidget {
  const ApprovedDevicesScreenAdapter({
    super.key,
    required this.devices,
    required this.currentDeviceId,
    required this.onRevoke,
    required this.onRevokeOthers,
    required this.onBack,
  });

  final List<data.InOneDevice> devices;
  final String currentDeviceId;
  final Future<ui_state.InOneFailure?> Function(data.InOneDevice device) onRevoke;
  final Future<ui_state.InOneFailure?> Function() onRevokeOthers;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final activeById = <String, data.InOneDevice>{
      for (final device in devices)
        if (!device.revoked) device.deviceId: device,
    };
    return InOneDevicesScreen(
      devices: mapDevicesForApprovedScreen(
        devices: devices,
        currentDeviceId: currentDeviceId,
      ),
      onRevoke: (screenDevice) {
        final source = activeById[screenDevice.id];
        if (source == null) {
          return Future<ui_state.InOneFailure?>.value(
            const ui_state.InOneFailure(
              ui_state.InOneScreenState.error,
              message: 'Устройство больше недоступно. Обновите список.',
            ),
          );
        }
        return onRevoke(source);
      },
      onRevokeOthers: onRevokeOthers,
      onBack: onBack,
    );
  }
}
