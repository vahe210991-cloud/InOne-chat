import '../network/api_exception.dart';

class InOneNotificationTarget {
  const InOneNotificationTarget({required this.type, required this.id});

  final String type;
  final String id;

  factory InOneNotificationTarget.fromJson(Object? value) {
    if (value is! Map || value['type'] is! String || value['id'] is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneNotificationTarget(type: value['type'] as String, id: value['id'] as String);
  }
}

class InOneNotificationRecord {
  const InOneNotificationRecord({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.createdAt,
    required this.readAt,
    required this.mention,
    required this.target,
    required this.icon,
  });

  final String id;
  final String type;
  final String title;
  final String body;
  final DateTime createdAt;
  final DateTime? readAt;
  final bool mention;
  final InOneNotificationTarget target;
  final String icon;

  bool get unread => readAt == null;

  factory InOneNotificationRecord.fromJson(Object? value) {
    if (value is! Map ||
        value['id'] is! String ||
        value['type'] is! String ||
        value['title'] is! String ||
        value['body'] is! String ||
        value['createdAt'] is! String ||
        value['mention'] is! bool) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    final readAtRaw = value['readAt'];
    final display = value['display'];
    if (readAtRaw != null && readAtRaw is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    if (display is! Map || display['icon'] is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    try {
      return InOneNotificationRecord(
        id: value['id'] as String,
        type: value['type'] as String,
        title: value['title'] as String,
        body: value['body'] as String,
        createdAt: DateTime.parse(value['createdAt'] as String).toUtc(),
        readAt: readAtRaw == null ? null : DateTime.parse(readAtRaw as String).toUtc(),
        mention: value['mention'] as bool,
        target: InOneNotificationTarget.fromJson(value['target']),
        icon: display['icon'] as String,
      );
    } on FormatException {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
  }
}

class InOneNotificationPage {
  const InOneNotificationPage({
    required this.items,
    required this.nextCursor,
    required this.unreadCount,
  });

  final List<InOneNotificationRecord> items;
  final String? nextCursor;
  final int unreadCount;

  factory InOneNotificationPage.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final cursor = json['nextCursor'];
    final count = json['unreadCount'];
    if (rawItems is! List ||
        rawItems.any((item) => item is! Map) ||
        (cursor != null && cursor is! String) ||
        count is! int ||
        count < 0) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    return InOneNotificationPage(
      items: List<InOneNotificationRecord>.unmodifiable(
        rawItems.map(InOneNotificationRecord.fromJson),
      ),
      nextCursor: cursor as String?,
      unreadCount: count,
    );
  }
}
