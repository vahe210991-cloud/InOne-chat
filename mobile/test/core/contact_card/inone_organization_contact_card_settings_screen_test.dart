import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/contact_card/contact_card_profile_settings.dart';
import 'package:inone_mobile/core/contact_card/inone_contact_card_settings_screen.dart';
import 'package:inone_mobile/core/contact_card/inone_organization_contact_card_settings_screen.dart';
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
  privateLabel:'Private',publishedLabel:'Publish card',saveFailed:'Save failed',
);

class _Repository implements ContactCardProfileSettingsRepository {
  Map<String,Object?>? saved;
  ContactCardOrganizationSettings settings({bool published=false}) => ContactCardOrganizationSettings(
    publicId:'P'*22,subjectRef:'opaque-ref',headline:null,description:null,
    isPublished:published,updatedAt:DateTime.utc(2026,12,3),
  );
  @override
  Future<ContactCardOrganizationSettings> getOrganizationSettings(String id) async => settings();
  @override
  Future<ContactCardOrganizationSettings> updateOrganizationSettings(String id,Map<String,Object?> patch) async {
    saved=patch;
    return settings(published:patch['publish'] as bool);
  }
  @override
  Future<List<ContactCardMethodSettings>> listOrganizationMethods(String id) async => [];
  @override
  Future<ContactCardMethodSettings> createOrganizationMethod(String id,Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<ContactCardMethodSettings> updateOrganizationMethod(String id,String methodId,Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<void> deleteOrganizationMethod(String id,String methodId) async {}
  @override
  Future<ContactCardProfileSettings> getMySettings() async => throw UnimplementedError();
  @override
  Future<ContactCardProfileSettings> updateMySettings(Map<String,Object?> patch) async => throw UnimplementedError();
  @override
  Future<List<ContactCardMethodSettings>> listMyMethods() async => [];
  @override
  Future<ContactCardMethodSettings> createMyMethod(Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<ContactCardMethodSettings> updateMyMethod(String methodId,Map<String,Object?> method) async => throw UnimplementedError();
  @override
  Future<void> deleteMyMethod(String methodId) async {}
}

void main() {
  testWidgets('organization contact method add button enables after value entry', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme:InOneTheme.light(),
      home:InOneOrganizationContactCardSettingsScreen(
        organizationId:'org-opaque',repository:_Repository(),strings:strings,
      ),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add method'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).last,'+10000000000');
    await tester.pump();
    final add = tester.widget<FilledButton>(find.widgetWithText(FilledButton,'Add'));
    expect(add.onPressed,isNotNull);
  });

  testWidgets('organization publication defaults to private and is explicit', (tester) async {
    final repository = _Repository();
    await tester.pumpWidget(MaterialApp(
      theme:InOneTheme.light(),
      home:InOneOrganizationContactCardSettingsScreen(
        organizationId:'org-opaque',repository:repository,strings:strings,
      ),
    ));
    await tester.pumpAndSettle();
    final publicationSwitch = tester.widget<SwitchListTile>(
      find.widgetWithText(SwitchListTile,'Publish card'),
    );
    expect(publicationSwitch.value,false);
    await tester.tap(find.widgetWithText(SwitchListTile,'Publish card'));
    await tester.tap(find.widgetWithText(FilledButton,'Save'));
    await tester.pumpAndSettle();
    expect(repository.saved?['publish'],true);
    expect(repository.saved?.containsKey('organizationId'),false);
  });
}
