import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/approved_ui/host/approved_devices_screen_adapter.dart';
import 'package:inone_mobile/core/data/inone_device.dart';

void main() {
  test('maps active server devices without guessing platform metadata', () {
    final mapped = mapDevicesForApprovedScreen(
      currentDeviceId: 'device-current',
      devices: const [
        InOneDevice(
          deviceId: 'device-current',
          label: 'My phone',
          revoked: false,
          pushRegistered: true,
        ),
        InOneDevice(
          deviceId: 'device-other',
          label: null,
          revoked: false,
          pushRegistered: false,
        ),
        InOneDevice(
          deviceId: 'device-revoked',
          label: 'Old tablet',
          revoked: true,
          pushRegistered: false,
        ),
      ],
    );

    expect(mapped, hasLength(2));
    expect(mapped[0].id, 'device-current');
    expect(mapped[0].name, 'My phone');
    expect(mapped[0].isCurrent, isTrue);
    expect(mapped[0].isDesktop, isFalse);
    expect(mapped[0].subtitle, 'Push включён');
    expect(mapped[1].id, 'device-other');
    expect(mapped[1].name, 'Устройство');
    expect(mapped[1].isCurrent, isFalse);
    expect(mapped[1].subtitle, 'Push выключен');
  });

  test('does not expose revoked devices to revoke-capable screen', () {
    final mapped = mapDevicesForApprovedScreen(
      currentDeviceId: 'current',
      devices: const [
        InOneDevice(
          deviceId: 'revoked',
          label: 'Old device',
          revoked: true,
          pushRegistered: false,
        ),
      ],
    );
    expect(mapped, isEmpty);
  });
}
