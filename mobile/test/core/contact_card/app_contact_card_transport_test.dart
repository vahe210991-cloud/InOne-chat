import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:inone_mobile/core/contact_card/app_contact_card_transport.dart';
import 'package:inone_mobile/core/network/api_client.dart';
import 'package:inone_contact_card/inone_contact_card.dart';

void main() {
  test('public resolve omits Authorization and preserves HTTP errors and headers', () async {
    final client = ApiClient(
      baseUrl: 'https://api.inone.test',
      accessTokenProvider: () => 'must-not-be-read',
      httpClient: MockClient((request) async {
        expect(request.method, 'POST');
        expect(request.url.path, '/contact-cards/resolve');
        expect(request.headers['authorization'], isNull);
        expect(request.body, contains('opaque-share-token'));
        return http.Response(
          '{"error":"CONTACT_CARD_UNAVAILABLE"}',
          404,
          headers: {'cache-control': 'no-store', 'x-content-type-options': 'nosniff'},
        );
      }),
    );
    final response = await AppContactCardTransport(client).send(const ContactCardRequest(
      method: 'POST',
      path: '/contact-cards/resolve',
      jsonBody: {'token': 'opaque-share-token'},
    ));
    expect(response.statusCode, 404);
    expect(response.json, {'error': 'CONTACT_CARD_UNAVAILABLE'});
    expect(response.headers['cache-control'], 'no-store');
    client.close();
  });

  test('authenticated share issuance uses ApiClient session and Idempotency-Key', () async {
    final client = ApiClient(
      baseUrl: 'https://api.inone.test',
      accessTokenProvider: () => 'session-token',
      httpClient: MockClient((request) async {
        expect(request.headers['authorization'], 'Bearer session-token');
        expect(request.headers['idempotency-key'], 'contact-card-key-0001');
        expect(request.url.path, '/contact-cards/shares');
        return http.Response(
          '{"error":"SHARE_LIMIT_REACHED"}',
          422,
          headers: {'cache-control': 'private, no-store'},
        );
      }),
    );
    final response = await AppContactCardTransport(client).send(const ContactCardRequest(
      method: 'POST',
      path: '/contact-cards/shares',
      headers: {'Idempotency-Key': 'contact-card-key-0001'},
      jsonBody: {'context': 'personal', 'channel': 'qr'},
    ));
    expect(response.statusCode, 422);
    expect(response.json, {'error': 'SHARE_LIMIT_REACHED'});
    client.close();
  });

  test('rejects a response that could be cached by an intermediary', () async {
    final client = ApiClient(
      baseUrl: 'https://api.inone.test',
      accessTokenProvider: () => 'session-token',
      httpClient: MockClient((request) async => http.Response('{}', 200)),
    );
    await expectLater(
      AppContactCardTransport(client).send(
        const ContactCardRequest(method: 'GET', path: '/contact-cards/me'),
      ),
      throwsA(isA<ContactCardMalformedResponse>()),
    );
    client.close();
  });

  test('rejects paths outside the feature and caller-supplied Authorization', () async {
    final client = ApiClient(
      baseUrl: 'https://api.inone.test',
      accessTokenProvider: () => null,
      httpClient: MockClient((request) async => http.Response('{}', 200)),
    );
    final transport = AppContactCardTransport(client);
    await expectLater(
      transport.send(const ContactCardRequest(method: 'GET', path: '/profile')),
      throwsArgumentError,
    );
    await expectLater(
      transport.send(const ContactCardRequest(
        method: 'GET',
        path: '/contact-cards/me',
        headers: {'Authorization': 'Bearer injected'},
      )),
      throwsArgumentError,
    );
    client.close();
  });

  test('allows only documented owner and organization settings resources', () async {
    final client = ApiClient(
      baseUrl: 'https://api.inone.test',
      accessTokenProvider: () => 'session-token',
      httpClient: MockClient((request) async {
        expect(request.headers['authorization'], 'Bearer session-token');
        return http.Response('{}', 200, headers: {'cache-control':'no-store'});
      }),
    );
    final transport = AppContactCardTransport(client);
    for (final request in const [
      ContactCardRequest(method:'GET',path:'/contact-cards/me/settings'),
      ContactCardRequest(method:'GET',path:'/contact-cards/me/methods'),
      ContactCardRequest(method:'GET',path:'/contact-cards/organizations/org-opaque/settings'),
      ContactCardRequest(method:'GET',path:'/contact-cards/organizations/org-opaque/methods'),
      ContactCardRequest(method:'DELETE',path:'/contact-cards/organizations/org-opaque/methods/method-opaque'),
    ]) {
      final response = await transport.send(request);
      expect(response.statusCode,200);
    }
    await expectLater(
      transport.send(const ContactCardRequest(method:'GET',path:'/contact-cards/organizations/org-opaque/secrets')),
      throwsArgumentError,
    );
    client.close();
  });

}
