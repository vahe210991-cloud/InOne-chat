import '../network/api_exception.dart';

/// Minimal public identity returned by the approved people-search contract.
class InOneUserSearchResult {
  const InOneUserSearchResult({
    required this.userId,
    required this.nickname,
    required this.verificationLevel,
  });

  final String userId;
  final String nickname;
  final int verificationLevel;

  factory InOneUserSearchResult.fromJson(Map<String, dynamic> json) {
    final userId = json['userId'];
    final nickname = json['nickname'];
    final verificationLevel = json['verificationLevel'];
    if (userId is! String ||
        userId.trim().isEmpty ||
        nickname is! String ||
        nickname.trim().isEmpty ||
        verificationLevel is! int ||
        verificationLevel < 0 ||
        verificationLevel > 2) {
      throw const ApiException(
        code: 'invalid_response',
        statusCode: 200,
        retryable: false,
      );
    }
    return InOneUserSearchResult(
      userId: userId,
      nickname: nickname,
      verificationLevel: verificationLevel,
    );
  }
}
