import 'package:flutter_test/flutter_test.dart';
import 'package:inone_contact_card/inone_contact_card.dart';
import 'package:inone_mobile/core/contact_card/contact_card_profile_settings.dart';

class _Transport implements ContactCardTransport {
  final calls = <ContactCardRequest>[];
  ContactCardResponse Function(ContactCardRequest request)? respond;

  @override
  Future<ContactCardResponse> send(ContactCardRequest request) async {
    calls.add(request);
    return respond?.call(request) ?? const ContactCardResponse(
      statusCode: 200,
      headers: {'cache-control':'no-store'},
      json: {
        'publicId':'AAAAAAAAAAAAAAAAAAAAAA',
        'subjectRef':'subject-ref',
        'shareDisplayName':false,
        'shareInoneId':false,
        'headline':null,
        'shareHeadline':false,
        'organizationName':null,
        'shareOrganizationName':false,
        'description':null,
        'shareDescription':false,
        'updatedAt':'2026-12-03T10:00:00Z',
      },
    );
  }
}

void main() {
  test('loads private-by-default owner settings from the authenticated settings route', () async {
    final transport = _Transport();
    final repository = AppContactCardProfileSettingsRepository(transport);
    final settings = await repository.getMySettings();
    expect(settings.shareDisplayName,false);
    expect(settings.shareInoneId,false);
    expect(transport.calls.single.path,'/contact-cards/me/settings');
    expect(transport.calls.single.method,'GET');
  });

  test('sends only explicit owner field permissions and preserves nullable values', () async {
    final transport = _Transport();
    final repository = AppContactCardProfileSettingsRepository(transport);
    await repository.updateMySettings({'shareDisplayName':true,'shareInoneId':false,'headline':'Engineer','shareHeadline':true});
    expect(transport.calls.single.method,'PATCH');
    expect(transport.calls.single.jsonBody,{'shareDisplayName':true,'shareInoneId':false,'headline':'Engineer','shareHeadline':true});
  });

  test('lists private methods and does not discard unpublished entries', () async {
    final transport = _Transport()
      ..respond = (_) => const ContactCardResponse(
        statusCode:200,
        headers:{'cache-control':'no-store'},
        json:{'data':[{
          'id':'method-1','type':'email','value':'private@example.test',
          'isPublished':false,'sortOrder':0,'updatedAt':'2026-12-03T10:00:00Z',
        }]},
      );
    final methods = await AppContactCardProfileSettingsRepository(transport).listMyMethods();
    expect(methods.single.isPublished,false);
    expect(methods.single.value,'private@example.test');
  });

  test('encodes opaque identifiers as one URL path segment', () async {
    final transport = _Transport()..respond = (_) => const ContactCardResponse(statusCode:204,headers:{'cache-control':'no-store'});
    final repository = AppContactCardProfileSettingsRepository(transport);
    await repository.deleteOrganizationMethod('org/opaque','method/opaque');
    expect(transport.calls.single.path,'/contact-cards/organizations/org%2Fopaque/methods/method%2Fopaque');
    expect(transport.calls.single.method,'DELETE');
  });

  test('rejects unknown method fields before transport', () async {
    final transport = _Transport();
    final repository = AppContactCardProfileSettingsRepository(transport);
    await expectLater(
      repository.createMyMethod({'type':'email','value':'x','userId':'attacker'}),
      throwsArgumentError,
    );
    expect(transport.calls,isEmpty);
  });

  test('maps API error status and code without logging personal data', () async {
    final transport = _Transport()
      ..respond = (_) => const ContactCardResponse(
        statusCode:403,
        headers:{'cache-control':'no-store'},
        json:{'error':'FEATURE_DISABLED'},
      );
    await expectLater(
      AppContactCardProfileSettingsRepository(transport).getMySettings(),
      throwsA(isA<ContactCardSettingsFailure>().having((e)=>e.statusCode,'statusCode',403)),
    );
  });

  test('organization settings PATCH sends publish flag and opaque route selector', () async {
    final transport = _Transport()
      ..respond = (_) => const ContactCardResponse(
        statusCode:200,
        headers:{'cache-control':'no-store'},
        json:{
          'publicId':'AAAAAAAAAAAAAAAAAAAAAA',
          'subjectRef':'subject-ref',
          'headline':'Team',
          'description':null,
          'isPublished':false,
          'publishedAt':null,
          'updatedAt':'2026-12-03T10:00:00Z',
        },
      );
    final repository = AppContactCardProfileSettingsRepository(transport);
    await repository.updateOrganizationSettings('org-opaque', {'headline':'Team','publish':false});
    expect(transport.calls.single.path,'/contact-cards/organizations/org-opaque/settings');
    expect(transport.calls.single.method,'PATCH');
    expect(transport.calls.single.jsonBody,{'headline':'Team','publish':false});
  });

  test('organization method update uses the organization-scoped endpoint', () async {
    final transport = _Transport()
      ..respond = (_) => const ContactCardResponse(
        statusCode:200,
        headers:{'cache-control':'no-store'},
        json:{
          'id':'method-1','type':'phone','value':'+10000000000',
          'isPublished':false,'sortOrder':0,'updatedAt':'2026-12-03T10:00:00Z',
        },
      );
    final repository = AppContactCardProfileSettingsRepository(transport);
    await repository.updateOrganizationMethod('org-opaque','method-1',{
      'type':'phone','value':'+10000000000','isPublished':false,'sortOrder':0,
    });
    expect(transport.calls.single.path,'/contact-cards/organizations/org-opaque/methods/method-1');
    expect(transport.calls.single.method,'PUT');
  });
}
