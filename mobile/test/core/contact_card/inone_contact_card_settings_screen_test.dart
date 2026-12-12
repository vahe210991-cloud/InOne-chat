import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/contact_card/contact_card_profile_settings.dart';
import 'package:inone_mobile/core/contact_card/inone_contact_card_settings_screen.dart';
import 'package:inone_mobile/ui_dart_source/theme/inone_theme.dart';

const strings = ContactCardSettingsStrings(
  title:'My Contact Card',loading:'Loading',loadFailed:'Unavailable',retry:'Retry',
  save:'Save',saved:'Saved',publicId:'Public InOne ID',copy:'Copy',
  displayName:'Display name',shareDisplayName:'Show my name',shareInoneId:'Show my InOne ID',
  headline:'Position',shareHeadline:'Show position',organizationName:'Organization',
  shareOrganizationName:'Show organization',description:'Description',shareDescription:'Show description',
  methods:'Contact methods',addMethod:'Add method',noMethods:'No methods',
  phone:'Phone',email:'Email',website:'Website',telegram:'Telegram',address:'Address',
  work:'Work',general:'General',personal:'Personal',methodValue:'Value',methodLabel:'Label',
  publishMethod:'Publish this method',add:'Add',cancel:'Cancel',delete:'Delete',
  privateLabel:'Private',publishedLabel:'Published',saveFailed:'Save failed',
);

class _FakeRepository implements ContactCardProfileSettingsRepository {
  var savedPatch = <String,Object?>{};
  var methods = <ContactCardMethodSettings>[];
  ContactCardProfileSettings settings({bool shareDisplayName=false}) => ContactCardProfileSettings(
    publicId:'A'*22,subjectRef:'opaque-subject',shareDisplayName:shareDisplayName,
    shareInoneId:false,shareHeadline:false,shareOrganizationName:false,shareDescription:false,
    updatedAt:DateTime.utc(2026,12,3),
  );
  @override
  Future<ContactCardProfileSettings> getMySettings() async => settings();
  @override
  Future<ContactCardProfileSettings> updateMySettings(Map<String,Object?> patch) async {
    savedPatch=patch;
    return settings(shareDisplayName:patch['shareDisplayName'] as bool);
  }
  @override
  Future<List<ContactCardMethodSettings>> listMyMethods() async => methods;
  @override
  Future<ContactCardMethodSettings> createMyMethod(Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<ContactCardMethodSettings> updateMyMethod(String id,Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<void> deleteMyMethod(String id) async {}
  @override
  Future<ContactCardOrganizationSettings> getOrganizationSettings(String id) async => throw UnimplementedError();
  @override
  Future<ContactCardOrganizationSettings> updateOrganizationSettings(String id,Map<String,Object?> patch) async => throw UnimplementedError();
  @override
  Future<List<ContactCardMethodSettings>> listOrganizationMethods(String id) async => [];
  @override
  Future<ContactCardMethodSettings> createOrganizationMethod(String id,Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<ContactCardMethodSettings> updateOrganizationMethod(String id,String methodId,Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<void> deleteOrganizationMethod(String id,String methodId) async {}
}

void main() {
  testWidgets('all personal publication permissions start private', (tester) async {
    final repository = _FakeRepository();
    await tester.pumpWidget(MaterialApp(
      theme:InOneTheme.light(),
      home:InOneContactCardSettingsScreen(repository:repository,strings:strings),
    ));
    await tester.pumpAndSettle();
    final switches = tester.widgetList<SwitchListTile>(find.byType(SwitchListTile)).toList();
    expect(switches.take(5).every((item)=>!item.value),true);
    expect(find.text('Public InOne ID'),findsOneWidget);
  });

  testWidgets('save sends explicit field-level publication permissions', (tester) async {
    final repository = _FakeRepository();
    await tester.pumpWidget(MaterialApp(
      theme:InOneTheme.light(),
      home:InOneContactCardSettingsScreen(repository:repository,strings:strings),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(SwitchListTile,'Display name'));
    final saveButton = find.text(strings.save);
    await tester.scrollUntilVisible(
      saveButton,
      300,
      scrollable: find
          .descendant(
            of: find.byType(ListView),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    await tester.pumpAndSettle();
    expect(saveButton, findsOneWidget);
    await tester.tap(saveButton);
    await tester.pumpAndSettle();
    expect(repository.savedPatch['shareDisplayName'],true);
    expect(repository.savedPatch['shareInoneId'],false);
    expect(repository.savedPatch['shareHeadline'],false);
  });
}
