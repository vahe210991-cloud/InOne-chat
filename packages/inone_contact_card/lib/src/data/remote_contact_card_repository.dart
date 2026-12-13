// ContactCardRepository over a ContactCardTransport. Pure Dart.

import 'dart:async';
import 'dart:math';

import '../domain/contact_card.dart';
import '../domain/contact_card_failure.dart';
import '../domain/contact_card_repository.dart';
import '../domain/contact_card_share.dart';
import 'contact_card_dto.dart';
import 'contact_card_endpoints.dart';
import 'contact_card_transport.dart';
import 'share_link_parser.dart';

/// A random UUID v4 for the Idempotency-Key header.
String generateIdempotencyKey([Random? random]) {
  final r = random ?? Random.secure();
  final b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  String h(int i) => b[i].toRadixString(16).padLeft(2, '0');
  return '${h(0)}${h(1)}${h(2)}${h(3)}-${h(4)}${h(5)}-${h(6)}${h(7)}-'
      '${h(8)}${h(9)}-${h(10)}${h(11)}${h(12)}${h(13)}${h(14)}${h(15)}';
}

class RemoteContactCardRepository implements ContactCardRepository {
  /// [linkParser] carries the canonical host(s) of the app's contact-card links;
  /// it is required so that a link from the server is never trusted blindly.
  RemoteContactCardRepository({
    required ContactCardTransport transport,
    required ContactCardLinkParser linkParser,
    ContactCardEndpoints endpoints = const ContactCardEndpoints(),
    String Function()? idempotencyKeyFactory,
  })  : _transport = transport,
        _linkParser = linkParser,
        _endpoints = endpoints,
        _newKey = idempotencyKeyFactory ?? generateIdempotencyKey;

  final ContactCardTransport _transport;
  final ContactCardLinkParser _linkParser;
  final ContactCardEndpoints _endpoints;
  final String Function() _newKey;

  static const String _idempotencyHeader = 'Idempotency-Key';

  void _requireOrganization(ContactCardContext context, String? organizationId) {
    if (context != ContactCardContext.personal && (organizationId == null || organizationId.isEmpty)) {
      throw const ContactCardValidation('organizationId is required', code: 'VALIDATION_FAILED');
    }
  }

  @override
  Future<ContactCard> getMyCard({
    ContactCardContext context = ContactCardContext.personal,
    String? organizationId,
  }) async {
    _requireOrganization(context, organizationId);
    final json = await _send(ContactCardRequest(
      method: 'GET',
      path: _endpoints.me,
      query: {
        'context': context.name,
        if (organizationId != null) 'organizationId': organizationId,
      },
    ));
    return contactCardFromJson(json);
  }

  @override
  Future<ContactCard> getSubjectCard({
    required SubjectRef subject,
    ContactCardContext context = ContactCardContext.personal,
    String? organizationId,
  }) async {
    if (context == ContactCardContext.organization) {
      throw const ContactCardValidation('use an organization subject', code: 'VALIDATION_FAILED');
    }
    _requireOrganization(context, organizationId);
    final json = await _send(ContactCardRequest(
      method: 'GET',
      path: _endpoints.subject(subject),
      query: {
        if (context == ContactCardContext.business) 'context': context.name,
        if (organizationId != null) 'organizationId': organizationId,
      },
    ));
    return contactCardFromJson(json);
  }

  @override
  Future<CreatedShare> createShare({
    required ContactCardContext context,
    required ContactCardChannel channel,
    String? organizationId,
    Duration? ttl,
    String? idempotencyKey,
  }) async {
    _requireOrganization(context, organizationId);
    final body = <String, Object?>{
      'context': context.name,
      'channel': channel.name,
      if (organizationId != null) 'organizationId': organizationId,
      if (ttl != null) 'ttlSeconds': ttl.inSeconds,
    };
    try {
      return await _issue(body, idempotencyKey ?? _newKey());
    } on ContactCardShareTokenAlreadyIssued catch (replayed) {
      // The first response was lost and the raw token is shown only once, so the
      // share is useless to us: retire it and issue once more under a fresh key.
      // One attempt only, never a loop.
      final orphan = replayed.shareId;
      if (orphan != null) {
        try {
          await revokeShare(orphan);
        } on ContactCardFailure {
          // Best effort: an orphan expires on its own.
        }
      }
      return _issue(body, _newKey());
    }
  }

  Future<CreatedShare> _issue(Map<String, Object?> body, String key) async {
    final json = await _send(ContactCardRequest(
      method: 'POST',
      path: _endpoints.shares,
      headers: {_idempotencyHeader: key},
      jsonBody: body,
    ));
    return createdShareFromJson(json, linkParser: _linkParser);
  }

  @override
  Future<SharesPage> listShares({
    ContactCardContext? context,
    String? organizationId,
    int limit = 20,
    String? cursor,
  }) async {
    final json = await _send(ContactCardRequest(
      method: 'GET',
      path: _endpoints.shares,
      query: {
        if (context != null) 'context': context.name,
        if (organizationId != null) 'organizationId': organizationId,
        'limit': '${limit.clamp(1, 50)}',
        if (cursor != null) 'cursor': cursor,
      },
    ));
    return sharesPageFromJson(json);
  }

  @override
  Future<void> revokeShare(String shareId) async {
    await _send(ContactCardRequest(method: 'DELETE', path: _endpoints.share(shareId)));
  }

  @override
  Future<ResolvedCard> resolveShare(String token) async {
    // A string that cannot be a token never leaves the device.
    if (!isPlausibleShareToken(token)) throw const ContactCardUnavailable();
    final json = await _send(ContactCardRequest(
      method: 'POST',
      path: _endpoints.resolve,
      jsonBody: {'token': token},
    ));
    return resolvedCardFromJson(json);
  }

  @override
  Future<AddToContactsResult> addToContacts({
    required SubjectRef subject,
    required ContactAddSource source,
    String? idempotencyKey,
  }) async {
    final json = await _send(ContactCardRequest(
      method: 'PUT',
      path: _endpoints.contact(subject),
      headers: {_idempotencyHeader: idempotencyKey ?? _newKey()},
      jsonBody: {'source': source.name},
    ));
    return addToContactsResultFromJson(json);
  }

  Future<Object?> _send(ContactCardRequest request) async {
    final ContactCardResponse response;
    try {
      response = await _transport.send(request);
    } on ContactCardFailure {
      rethrow;
    } on TimeoutException {
      throw const ContactCardNetworkFailure('timeout');
    } on FormatException {
      throw const ContactCardMalformedResponse('undecodable response');
    } on Exception {
      throw const ContactCardNetworkFailure('network error');
    }
    final status = response.statusCode;
    if (status >= 200 && status < 300) return response.json;
    throw _failureFor(response);
  }

  ContactCardFailure _failureFor(ContactCardResponse r) {
    final code = _errorCode(r.json);
    switch (r.statusCode) {
      case 401:
        return const ContactCardUnauthorized();
      case 403:
        return code == 'FEATURE_DISABLED'
            ? const ContactCardFeatureDisabled()
            : const ContactCardForbidden();
      case 404:
        return const ContactCardUnavailable();
      case 409:
        if (code == 'CONTACT_CARD_NOT_CONFIGURED') return const ContactCardNotConfigured();
        if (code == 'SHARE_TOKEN_ALREADY_ISSUED') {
          return ContactCardShareTokenAlreadyIssued(shareId: shareIdFromErrorDetails(r.json));
        }
        return ContactCardValidation('conflict', code: code);
      case 400:
      case 422:
        return ContactCardValidation('rejected', code: code);
      case 429:
        return ContactCardRateLimited(retryAfter: _retryAfter(r.headers));
      default:
        return ContactCardServerFailure(r.statusCode);
    }
  }

  String? _errorCode(Object? json) {
    if (json is Map) {
      final e = json['error'];
      if (e is String && RegExp(r'^[A-Z][A-Z0-9_]{2,63}$').hasMatch(e)) return e;
    }
    return null;
  }

  Duration? _retryAfter(Map<String, String> headers) {
    for (final e in headers.entries) {
      if (e.key.toLowerCase() == 'retry-after') {
        final n = int.tryParse(e.value.trim());
        if (n != null && n > 0) return Duration(seconds: n > 3600 ? 3600 : n);
      }
    }
    return null;
  }
}
