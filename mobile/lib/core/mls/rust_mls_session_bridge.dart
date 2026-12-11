import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:inone_mobile/src/rust/api/session.dart' as rust;
import 'package:inone_mobile/src/rust/frb_generated.dart';
import 'package:path_provider/path_provider.dart';
import 'mls_session_bridge.dart';

int _checkedNativeCount(BigInt value, String field) {
  if (value < BigInt.zero || value > BigInt.from(0x7fffffffffffffff)) {
    throw RangeError('$field is outside the supported Dart int range');
  }
  return value.toInt();
}

/// Production Flutter adapter for the generated flutter_rust_bridge API.
///
/// The database is placed in the app-private support directory. Rust derives
/// the database filename from user + device identity and keeps its SQLCipher
/// key in the platform credential store.
class RustMlsSessionBridge implements MlsSessionBridge {
  RustMlsSessionBridge({
    Future<Directory> Function()? supportDirectory,
  }) : _supportDirectory = supportDirectory ?? getApplicationSupportDirectory;

  final Future<Directory> Function() _supportDirectory;
  rust.MlsSession? _session;

  // flutter_rust_bridge has one process-wide RustLib entrypoint. Keep its
  // initialization future static so separate bridge instances never
  // initialize the same native library more than once.
  static Future<void>? _sharedInitialization;

  Future<void> _ensureInitialized() {
    final active = _sharedInitialization;
    if (active != null) return active;

    final operation = RustLib.init();
    late final Future<void> guarded;
    guarded = operation.catchError((Object error, StackTrace stackTrace) {
      if (identical(_sharedInitialization, guarded)) {
        _sharedInitialization = null;
      }
      Error.throwWithStackTrace(error, stackTrace);
    });
    _sharedInitialization = guarded;
    return guarded;
  }

  Future<String> _databaseDirectory() async {
    final support = await _supportDirectory();
    final directory = Directory('${support.path}/inone/mls');
    await directory.create(recursive: true);
    return directory.path;
  }

  rust.MlsSession _requireSession() {
    final session = _session;
    if (session == null) {
      throw StateError('Native MLS session is not open');
    }
    return session;
  }

  @override
  Future<void> open({
    required String baseUrl,
    required String userId,
    required String deviceId,
    required String accessToken,
    required String refreshToken,
  }) async {
    await _ensureInitialized();
    final previous = _session;
    _session = null;
    if (previous != null) await previous.close();
    _session = await rust.openSession(
      baseUrl: baseUrl,
      userId: userId,
      deviceId: deviceId,
      accessToken: accessToken,
      refreshToken: refreshToken,
      databaseDirectory: await _databaseDirectory(),
    );
  }

  @override
  Future<void> resume({
    required String baseUrl,
    required String userId,
    required String deviceId,
  }) async {
    await _ensureInitialized();
    final previous = _session;
    _session = null;
    if (previous != null) await previous.close();
    _session = await rust.resumeSession(
      baseUrl: baseUrl,
      userId: userId,
      deviceId: deviceId,
      databaseDirectory: await _databaseDirectory(),
    );
  }

  @override
  Future<String> accessTokenSnapshot() =>
      _requireSession().accessTokenSnapshot();

  @override
  Future<String> cleanupSigningPublicKeyJson() =>
      _requireSession().cleanupSigningPublicKeyJson();

  @override
  Future<String> signCleanupChallenge(String message) =>
      _requireSession().signCleanupChallenge(message: message);

  @override
  Future<String> refreshSession() =>
      _requireSession().refreshSession();

  @override
  Future<void> ensureKeyPackages(int target) =>
      _requireSession().ensureKeyPackages(target: BigInt.from(target));

  @override
  Future<void> createRoom(String roomId) =>
      _requireSession().createRoom(roomId: roomId);

  @override
  Future<void> invite(String roomId, String userId) =>
      _requireSession().invite(roomId: roomId, userId: userId);

  @override
  Future<void> approveJoinRequest(String roomId, String userId) =>
      _requireSession().approveJoinRequest(roomId: roomId, userId: userId);

  @override
  Future<void> cancelInvite(String roomId, String userId) =>
      _requireSession().cancelInvite(roomId: roomId, userId: userId);

  @override
  Future<String?> roomRecoveryStatus(String roomId) =>
      _requireSession().roomRecoveryStatus(roomId: roomId);

  @override
  Future<List<MlsUndecryptableEvent>> undecryptable() async {
    final decoded = jsonDecode(await _requireSession().undecryptableJson());
    if (decoded is! List) {
      throw const FormatException('Native MLS returned invalid undecryptable diagnostics');
    }
    return decoded.map((item) {
      if (item is! List || item.length != 3 ||
          item[0] is! String || item[1] is! String || item[2] is! String) {
        throw const FormatException('Native MLS returned an invalid undecryptable event');
      }
      return MlsUndecryptableEvent(
        eventId: item[0] as String,
        roomId: item[1] as String,
        reason: item[2] as String,
      );
    }).toList(growable: false);
  }

  @override
  Future<String?> quarantinedCommitReason(String roomId, int epoch) =>
      _requireSession().quarantinedCommitReason(
        roomId: roomId,
        epoch: BigInt.from(epoch),
      );

  @override
  Future<String> sendText(String roomId, String plaintext) =>
      _requireSession().sendText(roomId: roomId, plaintext: plaintext);

  @override
  Future<String> sendTextWithId(
    String roomId,
    String plaintext,
    String clientMessageId,
  ) =>
      _requireSession().sendTextWithId(
        roomId: roomId,
        plaintext: plaintext,
        clientMessageId: clientMessageId,
      );

  @override
  Future<List<MlsPendingOutboxItem>> pendingOutbox(String roomId) async {
    final source = await _requireSession().pendingOutboxForRoomJson(roomId: roomId);
    final decoded = jsonDecode(source);
    if (decoded is! List) {
      throw const FormatException('Native MLS returned an invalid pending outbox');
    }
    return decoded.map((item) {
      if (item is! Map) {
        throw const FormatException('Native MLS returned an invalid pending outbox item');
      }
      return MlsPendingOutboxItem.fromJson(Map<String, dynamic>.from(item));
    }).toList(growable: false);
  }

  @override
  Future<String> sendAttachment({
    required String roomId,
    required String name,
    required String mimeType,
    required Uint8List plaintext,
  }) =>
      _requireSession().sendAttachment(
        roomId: roomId,
        name: name,
        mimeType: mimeType,
        plaintext: plaintext,
      );

  @override
  Future<String> sendAttachmentWithId({
    required String roomId,
    required String name,
    required String mimeType,
    required Uint8List plaintext,
    required String clientMessageId,
  }) =>
      _requireSession().sendAttachmentWithId(
        roomId: roomId,
        name: name,
        mimeType: mimeType,
        plaintext: plaintext,
        clientMessageId: clientMessageId,
      );

  @override
  Future<Uint8List> downloadAttachment(String fileId) =>
      _requireSession().downloadAttachment(fileId: fileId);

  @override
  Future<String> enqueueText(String roomId, String plaintext) =>
      _requireSession().enqueueText(roomId: roomId, plaintext: plaintext);

  @override
  Future<List<MlsIncomingMessage>> sync() async =>
      _decodeIncoming(await _requireSession().syncJson());

  @override
  Future<List<MlsIncomingMessage>> pendingIncoming() async =>
      _decodeIncoming(await _requireSession().pendingIncomingJson());

  @override
  Future<List<MlsIncomingMessage>> messagesForRoom(String roomId) async =>
      _decodeIncoming(await _requireSession().messagesForRoomJson(roomId: roomId));

  @override
  Future<List<String>> localRoomIds() => _requireSession().localRoomIds();

  @override
  Future<void> acknowledgeIncoming(List<String> eventIds) =>
      _requireSession().acknowledgeIncoming(eventIds: eventIds);

  List<MlsIncomingMessage> _decodeIncoming(String source) {
    final decoded = jsonDecode(source);
    if (decoded is! List) {
      throw const FormatException('Native MLS returned an invalid inbox payload');
    }
    return decoded.map((item) {
      if (item is! Map) {
        throw const FormatException('Native MLS returned an invalid message');
      }
      final value = Map<String, dynamic>.from(item);
      final kind = value['type'];
      final roomId = value['room_id'];
      final eventId = value['event_id'];
      final mineValue = value['mine'];
      if (roomId is! String || eventId is! String) {
        throw const FormatException('Native MLS message has no room/event identity');
      }
      if (mineValue != null && mineValue is! bool) {
        throw const FormatException('Native MLS message has an invalid sender direction');
      }
      final mine = mineValue == true;
      if (kind == 'text') {
        final text = value['text'];
        if (text is! String) {
          throw const FormatException('Native MLS text message has no plaintext');
        }
        return MlsIncomingMessage(
          roomId: roomId,
          eventId: eventId,
          text: text,
          mine: mine,
        );
      }
      if (kind == 'attachment') {
        final fileId = value['file_id'];
        final name = value['name'];
        final mimeType = value['mime_type'];
        final size = value['size'];
        if (fileId is! String || fileId.isEmpty ||
            name is! String || name.isEmpty ||
            mimeType is! String || mimeType.isEmpty ||
            size is! int || size <= 0) {
          throw const FormatException('Native MLS attachment metadata is invalid');
        }
        return MlsIncomingMessage(
          roomId: roomId,
          eventId: eventId,
          fileId: fileId,
          name: name,
          mimeType: mimeType,
          size: size,
          mine: mine,
        );
      }
      if (kind == 'unreadable') {
        return MlsIncomingMessage(roomId: roomId, eventId: eventId, mine: mine);
      }
      throw const FormatException('Native MLS returned an unknown message kind');
    }).toList(growable: false);
  }

  @override
  Future<int> flushOutbox() async =>
      _checkedNativeCount(await _requireSession().flushOutbox(), 'flushOutbox');

  @override
  Future<int> outboxLength() async =>
      _checkedNativeCount(await _requireSession().outboxLen(), 'outboxLength');

  @override
  Future<int?> localEpoch(String roomId) async {
    final epoch = await _requireSession().localEpoch(roomId: roomId);
    return epoch == null ? null : _checkedNativeCount(epoch, 'localEpoch');
  }

  @override
  Future<List<String>> membersOf(String roomId) =>
      _requireSession().membersOf(roomId: roomId);

  @override
  Future<void> removeMember(String roomId, String userId) =>
      _requireSession().removeMember(roomId: roomId, userId: userId);

  @override
  Future<void> revokeDevice(String deviceId) =>
      _requireSession().revokeDevice(deviceId: deviceId);

  @override
  Future<List<String>> stagePendingOrganizationPurges() =>
      _requireSession().stagePendingOrganizationPurges();

  @override
  Future<List<String>> acknowledgeOrganizationPurges(List<String> operationIds) =>
      _requireSession().acknowledgeOrganizationPurges(operationIds: operationIds);

  @override
  Future<List<String>> stageRevokedDeviceOrganizationPurges(String keyId) =>
      _requireSession().stageRevokedDeviceOrganizationPurges(keyId: keyId);

  @override
  Future<List<String>> acknowledgeRevokedDeviceOrganizationPurges(
    List<String> operationIds,
    String keyId,
  ) =>
      _requireSession().acknowledgeRevokedDeviceOrganizationPurges(
        operationIds: operationIds,
        keyId: keyId,
      );

  @override
  Future<int> removeRevokedDevices() async => _checkedNativeCount(
        await _requireSession().removeRevokedDevices(),
        'removeRevokedDevices',
      );

  @override
  Future<void> purgeLocalSession({
    required String userId,
    required String deviceId,
  }) async {
    await _ensureInitialized();
    await rust.purgeLocalSession(
      userId: userId,
      deviceId: deviceId,
      databaseDirectory: await _databaseDirectory(),
    );
  }

  @override
  Future<void> logout() async {
    final current = _session;
    if (current == null) return;
    try {
      await current.logout();
    } finally {
      _session = null;
      await current.close();
    }
  }

  @override
  Future<void> close() async {
    final current = _session;
    _session = null;
    if (current != null) await current.close();
  }
}
