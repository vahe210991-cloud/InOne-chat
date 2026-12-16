import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/approved_ui/approved_screens.dart';

void main() {
  test('all 92 owner-approved screens are exported and registered', () {
    expect(approvedScreenRegistry, hasLength(92));
    expect(approvedScreenRegistry.map((s) => s.className).toSet(), hasLength(92));
    expect(approvedScreenRegistry.map((s) => s.sourcePath).toSet(), hasLength(91));
    expect(approvedScreenRegistry.map((s) => s.screenType).toSet(), hasLength(92));
  });
}
