import 'package:flutter_test/flutter_test.dart';
import 'package:inone_contact_card/inone_contact_card.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

void main() {
  test('InOne light and dark themes register Contact Card design tokens', () {
    final light = InOneTheme.light().extension<InOneContactCardStyle>();
    final dark = InOneTheme.dark().extension<InOneContactCardStyle>();
    expect(light, isNotNull);
    expect(dark, isNotNull);
    expect(light!.bg.value, 0xFFFFFFFF);
    expect(light.accent.value, 0xFFC9F53F);
    expect(dark!.bg.value, 0xFF181C15);
    expect(dark.text.value, 0xFFF3F5F0);
  });
}
