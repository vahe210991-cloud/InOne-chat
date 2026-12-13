// Typed failures of the contact-card API. Pure Dart.
//
// Authentication failure, authorization failure, rate limiting and network
// failure are different things and are never collapsed into one "error".
// Messages never contain tokens or personal data.

sealed class ContactCardFailure implements Exception {
  const ContactCardFailure(this.message, {this.code});

  final String message;

  /// The backend error code (for example CANNOT_ADD_SELF), when there is one.
  final String? code;

  /// True when repeating the same request later may succeed. Rate limiting is
  /// NOT retryable: the client must not retry it automatically.
  bool get isRetryable => false;

  @override
  String toString() => '$runtimeType($message)';
}

/// 401. The host app's session layer decides what to do (refresh, log out).
final class ContactCardUnauthorized extends ContactCardFailure {
  const ContactCardUnauthorized() : super('unauthorized', code: 'UNAUTHORIZED');
}

/// 403 for a member who lacks the role.
final class ContactCardForbidden extends ContactCardFailure {
  const ContactCardForbidden() : super('forbidden', code: 'FORBIDDEN');
}

/// 403 FEATURE_DISABLED: the module is switched off for this user.
final class ContactCardFeatureDisabled extends ContactCardFailure {
  const ContactCardFeatureDisabled()
      : super('feature disabled', code: 'FEATURE_DISABLED');
}

/// 404. Invalid, expired, revoked, missing and not-allowed look the same on purpose.
final class ContactCardUnavailable extends ContactCardFailure {
  const ContactCardUnavailable()
      : super('card unavailable', code: 'CONTACT_CARD_UNAVAILABLE');
}

/// 409. The owner's own card lacks the data needed to build it.
final class ContactCardNotConfigured extends ContactCardFailure {
  const ContactCardNotConfigured()
      : super('card not configured', code: 'CONTACT_CARD_NOT_CONFIGURED');
}

/// 400, 422 and other rejections (SHARE_LIMIT_REACHED, CANNOT_ADD_SELF, ...).
final class ContactCardValidation extends ContactCardFailure {
  const ContactCardValidation(super.message, {super.code});
}

/// 429. Not retryable automatically.
final class ContactCardRateLimited extends ContactCardFailure {
  const ContactCardRateLimited({this.retryAfter})
      : super('rate limited', code: 'RATE_LIMITED');

  final Duration? retryAfter;
}

/// 409 SHARE_TOKEN_ALREADY_ISSUED: the same Idempotency-Key was replayed, but the
/// raw token is shown only once and the first response was lost. The repository
/// retires the orphan share and issues again; this reaches the caller only if
/// that fails too.
final class ContactCardShareTokenAlreadyIssued extends ContactCardFailure {
  const ContactCardShareTokenAlreadyIssued({this.shareId})
      : super('share token already issued', code: 'SHARE_TOKEN_ALREADY_ISSUED');

  final String? shareId;
}

/// The request did not reach the server or no answer came back.
final class ContactCardNetworkFailure extends ContactCardFailure {
  const ContactCardNetworkFailure(super.message);

  @override
  bool get isRetryable => true;
}

/// 5xx or an unexpected status.
final class ContactCardServerFailure extends ContactCardFailure {
  const ContactCardServerFailure(this.statusCode)
      : super('server error', code: 'INTERNAL_ERROR');

  final int statusCode;

  @override
  bool get isRetryable => statusCode >= 500;
}

/// The answer arrived but does not match the contract.
final class ContactCardMalformedResponse extends ContactCardFailure {
  const ContactCardMalformedResponse(super.message);
}
