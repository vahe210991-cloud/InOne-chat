import 'package:flutter/foundation.dart';

import '../network/api_exception.dart';

@immutable
class InOneFeedMedia {
  const InOneFeedMedia({
    required this.mediaId,
    required this.kind,
    required this.position,
    required this.readyAt,
  });

  final String mediaId;
  final String kind;
  final int position;
  final DateTime readyAt;

  factory InOneFeedMedia.fromJson(Map<String, dynamic> json) {
    final readyAt = DateTime.tryParse(
      json['readyAt'] is String ? json['readyAt'] as String : '',
    );
    if (json['mediaId'] is! String ||
        !RegExp(r'^[a-f0-9]{32}$').hasMatch(json['mediaId'] as String) ||
        !const {'image', 'video'}.contains(json['kind']) ||
        json['position'] is! int ||
        (json['position'] as int) < 0 ||
        readyAt == null) {
      throw const ApiException(
        code: 'invalid_response',
        statusCode: 502,
        retryable: false,
      );
    }
    return InOneFeedMedia(
      mediaId: json['mediaId'] as String,
      kind: json['kind'] as String,
      position: json['position'] as int,
      readyAt: readyAt,
    );
  }
}

@immutable
class InOneFeedPost {
  const InOneFeedPost({
    required this.postId,
    required this.caption,
    required this.audience,
    required this.authorNickname,
    required this.media,
    required this.commentsCount,
    required this.likesCount,
    required this.likedByMe,
    required this.createdAt,
    required this.updatedAt,
    required this.revision,
    required this.isMine,
  });

  final String postId;
  final String caption;
  final String audience;
  final String authorNickname;
  final List<InOneFeedMedia> media;
  final int commentsCount;
  final int likesCount;
  final bool likedByMe;
  final DateTime createdAt;
  final DateTime updatedAt;
  final int revision;
  final bool isMine;

  InOneFeedPost copyWith({
    int? commentsCount,
    int? likesCount,
    bool? likedByMe,
  }) =>
      InOneFeedPost(
        postId: postId,
        caption: caption,
        audience: audience,
        authorNickname: authorNickname,
        media: media,
        commentsCount: commentsCount ?? this.commentsCount,
        likesCount: likesCount ?? this.likesCount,
        likedByMe: likedByMe ?? this.likedByMe,
        createdAt: createdAt,
        updatedAt: updatedAt,
        revision: revision,
        isMine: isMine,
      );

  factory InOneFeedPost.fromJson(Map<String, dynamic> json) {
    final author = json['author'];
    final caption = json['caption'];
    final rawMedia = json['media'];
    final createdAt = DateTime.tryParse(
      json['createdAt'] is String ? json['createdAt'] as String : '',
    );
    final updatedAt = DateTime.tryParse(
      json['updatedAt'] is String ? json['updatedAt'] as String : '',
    );
    if (json['postId'] is! String ||
        !RegExp(r'^[a-f0-9]{32}$').hasMatch(json['postId'] as String) ||
        (caption != null && caption is! String) ||
        !const {'ALL', 'CONTACTS', 'ORGANIZATION', 'GROUP', 'ONLY_ME'}
            .contains(json['audience']) ||
        author is! Map ||
        author['nickname'] is! String ||
        (author['nickname'] as String).trim().isEmpty ||
        rawMedia is! List ||
        rawMedia.any((item) => item is! Map) ||
        json['commentsCount'] is! int ||
        (json['commentsCount'] as int) < 0 ||
        json['likesCount'] is! int ||
        (json['likesCount'] as int) < 0 ||
        json['likedByMe'] is! bool ||
        createdAt == null ||
        updatedAt == null ||
        json['revision'] is! int ||
        (json['revision'] as int) < 1 ||
        json['isMine'] is! bool) {
      throw const ApiException(
        code: 'invalid_response',
        statusCode: 502,
        retryable: false,
      );
    }
    final media = rawMedia
        .map((item) => InOneFeedMedia.fromJson(
              Map<String, dynamic>.from(item as Map),
            ))
        .toList(growable: false);
    for (var index = 0; index < media.length; index++) {
      if (media[index].position != index) {
        throw const ApiException(
          code: 'invalid_response',
          statusCode: 502,
          retryable: false,
        );
      }
    }
    return InOneFeedPost(
      postId: json['postId'] as String,
      caption: caption as String? ?? '',
      audience: json['audience'] as String,
      authorNickname: author['nickname'] as String,
      media: List<InOneFeedMedia>.unmodifiable(media),
      commentsCount: json['commentsCount'] as int,
      likesCount: json['likesCount'] as int,
      likedByMe: json['likedByMe'] as bool,
      createdAt: createdAt,
      updatedAt: updatedAt,
      revision: json['revision'] as int,
      isMine: json['isMine'] as bool,
    );
  }
}

@immutable
class InOneFeedPage {
  const InOneFeedPage({required this.posts, required this.nextCursor});

  final List<InOneFeedPost> posts;
  final String? nextCursor;

  factory InOneFeedPage.fromJson(Map<String, dynamic> json) {
    final raw = json['posts'];
    final cursor = json['nextCursor'];
    if (raw is! List ||
        raw.any((item) => item is! Map) ||
        (cursor != null && cursor is! String)) {
      throw const ApiException(
        code: 'invalid_response',
        statusCode: 502,
        retryable: false,
      );
    }
    return InOneFeedPage(
      posts: List<InOneFeedPost>.unmodifiable(raw.map((item) =>
          InOneFeedPost.fromJson(Map<String, dynamic>.from(item as Map)))),
      nextCursor: cursor as String?,
    );
  }
}
