import 'package:flutter/foundation.dart';

import '../network/api_exception.dart';

@immutable
class InOneFeedComment {
  const InOneFeedComment({
    required this.commentId,
    required this.postId,
    required this.body,
    required this.authorNickname,
    required this.createdAt,
    required this.updatedAt,
    required this.revision,
    required this.isMine,
  });

  final String commentId;
  final String postId;
  final String body;
  final String authorNickname;
  final DateTime createdAt;
  final DateTime updatedAt;
  final int revision;
  final bool isMine;

  factory InOneFeedComment.fromJson(Map<String, dynamic> json) {
    final author = json['author'];
    final createdAt = DateTime.tryParse(json['createdAt'] is String ? json['createdAt'] as String : '');
    final updatedAt = DateTime.tryParse(json['updatedAt'] is String ? json['updatedAt'] as String : '');
    if (json['commentId'] is! String ||
        !RegExp(r'^[a-f0-9]{32}$').hasMatch(json['commentId'] as String) ||
        json['postId'] is! String ||
        !RegExp(r'^[a-f0-9]{32}$').hasMatch(json['postId'] as String) ||
        json['body'] is! String ||
        author is! Map ||
        author['nickname'] is! String ||
        (author['nickname'] as String).trim().isEmpty ||
        createdAt == null ||
        updatedAt == null ||
        json['revision'] is! int ||
        (json['revision'] as int) < 1 ||
        json['isMine'] is! bool) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneFeedComment(
      commentId: json['commentId'] as String,
      postId: json['postId'] as String,
      body: json['body'] as String,
      authorNickname: author['nickname'] as String,
      createdAt: createdAt,
      updatedAt: updatedAt,
      revision: json['revision'] as int,
      isMine: json['isMine'] as bool,
    );
  }
}

@immutable
class InOneFeedCommentPage {
  const InOneFeedCommentPage({required this.items, required this.nextCursor});

  final List<InOneFeedComment> items;
  final String? nextCursor;

  factory InOneFeedCommentPage.fromJson(Map<String, dynamic> json) {
    final raw = json['items'];
    final cursor = json['nextCursor'];
    if (raw is! List ||
        raw.any((item) => item is! Map) ||
        (cursor != null && cursor is! String)) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneFeedCommentPage(
      items: List<InOneFeedComment>.unmodifiable(raw.map((item) =>
        InOneFeedComment.fromJson(Map<String, dynamic>.from(item as Map)))),
      nextCursor: cursor as String?,
    );
  }
}

@immutable
class InOneFeedLikeState {
  const InOneFeedLikeState({
    required this.postId,
    required this.likedByMe,
    required this.likesCount,
  });

  final String postId;
  final bool likedByMe;
  final int likesCount;

  factory InOneFeedLikeState.fromJson(Map<String, dynamic> json) {
    if (json['postId'] is! String ||
        !RegExp(r'^[a-f0-9]{32}$').hasMatch(json['postId'] as String) ||
        json['likedByMe'] is! bool ||
        json['likesCount'] is! int ||
        (json['likesCount'] as int) < 0) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneFeedLikeState(
      postId: json['postId'] as String,
      likedByMe: json['likedByMe'] as bool,
      likesCount: json['likesCount'] as int,
    );
  }
}
