import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:inone_mobile/core/data/inone_encrypted_document_store.dart';

void main() {
  late Directory root;
  late Map<String, String> storedKeys;
  late InOneEncryptedDocumentStore store;

  setUp(() async {
    root = await Directory.systemTemp.createTemp('inone-documents-');
    storedKeys = <String, String>{};
    store = InOneEncryptedDocumentStore(
      rootDirectory: () async => root,
      readKey: (keyName) async => storedKeys[keyName],
      writeKey: (keyName, value) async => storedKeys[keyName] = value,
      deleteKey: (keyName) async {
        storedKeys.remove(keyName);
      },
    );
  });

  tearDown(() async {
    if (await root.exists()) await root.delete(recursive: true);
  });

  test('persists ciphertext only and restores the exact owner-bound document', () async {
    final plaintext = utf8.encode('confidential company registration document');
    final file = await store.save(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-456',
      filename: 'registration.pdf',
      bytes: plaintext,
    );

    expect(await file.exists(), isTrue);
    final ciphertext = await file.readAsBytes();
    expect(base64Encode(ciphertext), isNot(contains(base64Encode(plaintext))));
    expect(ciphertext, isNot(plaintext));
    expect(storedKeys, hasLength(1));

    final restored = await store.read(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-456',
      filename: 'registration.pdf',
    );
    expect(restored, plaintext);

    await expectLater(
      store.read(
        ownerUserId: '@another:inone.test',
        requestId: 'request-123',
        documentId: 'document-456',
        filename: 'registration.pdf',
      ),
      throwsA(anything),
      reason: 'encrypted documents are bound to the account owner',
    );
    await expectLater(
      store.read(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-456',
        filename: 'renamed.pdf',
      ),
      throwsA(anything),
      reason: 'the authenticated filename is bound to the encrypted document',
    );
  });

  test('concurrent first writes share one secure key', () async {
    await Future.wait([
      store.save(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-1',
        filename: 'one.pdf',
        bytes: utf8.encode('first document'),
      ),
      store.save(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-2',
        filename: 'two.pdf',
        bytes: utf8.encode('second document'),
      ),
    ]);

    expect(
      await store.read(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-1',
        filename: 'one.pdf',
      ),
      utf8.encode('first document'),
    );
    expect(
      await store.read(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-2',
        filename: 'two.pdf',
      ),
      utf8.encode('second document'),
    );
  });

  test('rejects modified ciphertext instead of returning unauthenticated bytes', () async {
    final file = await store.save(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-456',
      filename: 'registration.pdf',
      bytes: utf8.encode('confidential document'),
    );
    final encrypted = await file.readAsBytes();
    encrypted[encrypted.length - 1] ^= 0x01;
    await file.writeAsBytes(encrypted, flush: true);

    await expectLater(
      store.read(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-456',
        filename: 'registration.pdf',
      ),
      throwsA(anything),
    );
  });


  test('purges one account key and ciphertext without affecting another account', () async {
    final first = await store.save(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-1',
      filename: 'owner.pdf',
      bytes: utf8.encode('owner private document'),
    );
    final second = await store.save(
      ownerUserId: '@other:inone.test',
      requestId: 'request-123',
      documentId: 'document-2',
      filename: 'other.pdf',
      bytes: utf8.encode('other private document'),
    );
    expect(storedKeys, hasLength(2));

    await store.purgeAccount('@owner:inone.test');

    expect(await first.exists(), isFalse);
    expect(await second.exists(), isTrue);
    expect(storedKeys, hasLength(1));
    await expectLater(
      store.read(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-1',
        filename: 'owner.pdf',
      ),
      throwsA(anything),
    );
    expect(
      await store.read(
        ownerUserId: '@other:inone.test',
        requestId: 'request-123',
        documentId: 'document-2',
        filename: 'other.pdf',
      ),
      utf8.encode('other private document'),
    );
  });

  test('account purge retry marker survives failure and clears only after verified retry', () async {
    final file = await store.save(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-retry',
      filename: 'private.pdf',
      bytes: utf8.encode('private document'),
    );
    var failKeyDeletion = true;
    final retryStore = InOneEncryptedDocumentStore(
      rootDirectory: () async => root,
      readKey: (keyName) async => storedKeys[keyName],
      writeKey: (keyName, value) async => storedKeys[keyName] = value,
      deleteKey: (keyName) async {
        if (failKeyDeletion && keyName != 'inone.organization_document_purge_pending.v1') {
          throw StateError('secure key store unavailable');
        }
        storedKeys.remove(keyName);
      },
    );

    await expectLater(
      retryStore.purgeAccountWithRetry('@owner:inone.test'),
      throwsA(isA<StateError>()),
    );
    const markerKey = 'inone.organization_document_purge_pending.v1';
    expect(storedKeys[markerKey], contains('@owner:inone.test'));
    expect(await file.exists(), isFalse);

    failKeyDeletion = false;
    await retryStore.retryPendingAccountPurges();

    expect(storedKeys.containsKey(markerKey), isFalse);
    expect(storedKeys.keys.where((key) => key.startsWith('inone.organization_document_key.v1.')), isEmpty);
  });

  test('app-private fallback retains purge owner when secure index is unavailable', () async {
    final file = await store.save(
      ownerUserId: '@fallback-owner:inone.test',
      requestId: 'request-fallback',
      documentId: 'document-fallback',
      filename: 'fallback.pdf',
      bytes: utf8.encode('fallback private document'),
    );
    var secureIndexUnavailable = true;
    final interruptedStore = InOneEncryptedDocumentStore(
      rootDirectory: () async => root,
      readKey: (keyName) async {
        if (secureIndexUnavailable &&
            keyName == 'inone.organization_document_purge_pending.v1') {
          throw StateError('platform secure storage unavailable');
        }
        return storedKeys[keyName];
      },
      writeKey: (keyName, value) async => storedKeys[keyName] = value,
      deleteKey: (keyName) async { storedKeys.remove(keyName); },
    );

    await expectLater(
      interruptedStore.purgeAccountWithRetry('@fallback-owner:inone.test'),
      throwsA(isA<StateError>()),
    );
    final fallbackIndex = File(
      '${root.path}${Platform.pathSeparator}InOne'
      '${Platform.pathSeparator}pending-account-document-purges.v1',
    );
    expect(await fallbackIndex.exists(), isTrue);
    expect(
      (jsonDecode(await fallbackIndex.readAsString()) as List).cast<String>(),
      contains('@fallback-owner:inone.test'),
    );
    expect(await file.exists(), isTrue, reason: 'no destructive work starts before a durable marker is recorded');

    secureIndexUnavailable = false;
    final recoveredStore = InOneEncryptedDocumentStore(
      rootDirectory: () async => root,
      readKey: (keyName) async => storedKeys[keyName],
      writeKey: (keyName, value) async => storedKeys[keyName] = value,
      deleteKey: (keyName) async { storedKeys.remove(keyName); },
    );
    await recoveredStore.retryPendingAccountPurges();

    expect(await file.exists(), isFalse);
    expect(await fallbackIndex.exists(), isFalse);
    expect(
      storedKeys.keys.where((key) => key.startsWith('inone.organization_document_key.v1.')),
      isEmpty,
    );
  });

  test('pending purge index serializes concurrent account updates without losing owners', () async {
    var failKeyDeletion = true;
    final concurrentStore = InOneEncryptedDocumentStore(
      rootDirectory: () async => root,
      readKey: (keyName) async => storedKeys[keyName],
      writeKey: (keyName, value) async => storedKeys[keyName] = value,
      deleteKey: (keyName) async {
        if (failKeyDeletion && keyName != 'inone.organization_document_purge_pending.v1') {
          throw StateError('secure key store unavailable');
        }
        storedKeys.remove(keyName);
      },
    );

    await Future.wait([
      expectLater(concurrentStore.purgeAccountWithRetry('@first:inone.test'), throwsA(isA<StateError>())),
      expectLater(concurrentStore.purgeAccountWithRetry('@second:inone.test'), throwsA(isA<StateError>())),
    ]);
    const markerKey = 'inone.organization_document_purge_pending.v1';
    final pending = (jsonDecode(storedKeys[markerKey]!) as List).cast<String>();
    expect(pending.toSet(), {'@first:inone.test', '@second:inone.test'});

    failKeyDeletion = false;
    await concurrentStore.retryPendingAccountPurges();
    expect(storedKeys.containsKey(markerKey), isFalse);
  });

  test('purge waits for an in-flight save and cannot leave a resurrected key or file', () async {
    final save = store.save(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-race',
      filename: 'race.pdf',
      bytes: utf8.encode('race document'),
    );
    final purge = store.purgeAccount('@owner:inone.test');
    await save;
    await purge;

    expect(storedKeys, isEmpty);
    final ownerDirectory = Directory(
      '${root.path}${Platform.pathSeparator}InOne'
      '${Platform.pathSeparator}organization-documents',
    );
    if (await ownerDirectory.exists()) {
      expect(await ownerDirectory.list(recursive: true).toList(), isEmpty);
    }
  });

  test('purge still deletes ciphertext when secure-key deletion fails', () async {
    final file = await store.save(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-key-failure',
      filename: 'private.pdf',
      bytes: utf8.encode('private document'),
    );
    final failingStore = InOneEncryptedDocumentStore(
      rootDirectory: () async => root,
      readKey: (keyName) async => storedKeys[keyName],
      writeKey: (keyName, value) async => storedKeys[keyName] = value,
      deleteKey: (_) async => throw StateError('platform key store unavailable'),
    );

    await expectLater(
      failingStore.purgeAccount('@owner:inone.test'),
      throwsA(isA<StateError>()),
    );
    expect(await file.exists(), isFalse);
  });

  test('legacy cleanup removes unscoped data but preserves hashed owner directories', () async {
    var legacyKeyDeleted = false;
    final legacyStore = InOneEncryptedDocumentStore(
      rootDirectory: () async => root,
      readKey: (keyName) async => storedKeys[keyName],
      writeKey: (keyName, value) async => storedKeys[keyName] = value,
      deleteKey: (keyName) async => storedKeys.remove(keyName),
      deleteLegacyKey: () async {
        legacyKeyDeleted = true;
      },
    );
    final ownerFile = await legacyStore.save(
      ownerUserId: '@owner:inone.test',
      requestId: 'request-123',
      documentId: 'document-legacy-test',
      filename: 'owner.pdf',
      bytes: utf8.encode('owner document'),
    );
    final legacyDirectory = Directory(
      '${root.path}${Platform.pathSeparator}InOne'
      '${Platform.pathSeparator}organization-documents'
      '${Platform.pathSeparator}legacy-request',
    );
    await legacyDirectory.create(recursive: true);
    await File('${legacyDirectory.path}${Platform.pathSeparator}plain.tmp')
        .writeAsString('legacy plaintext');

    await legacyStore.purgeLegacyUnscopedData();

    expect(legacyKeyDeleted, isTrue);
    expect(await legacyDirectory.exists(), isFalse);
    expect(await ownerFile.exists(), isTrue);
  });

  test('purge is idempotent when account has no local documents or key', () async {
    await store.purgeAccount('@empty:inone.test');
    await store.purgeAccount('@empty:inone.test');
    expect(storedKeys, isEmpty);
  });

  test('rejects path-like identifiers and empty documents', () async {
    await expectLater(
      store.save(
        ownerUserId: '@owner:inone.test',
        requestId: '../escape',
        documentId: 'document-456',
        filename: 'document.pdf',
        bytes: [1],
      ),
      throwsArgumentError,
    );
    await expectLater(
      store.save(
        ownerUserId: '@owner:inone.test',
        requestId: 'request-123',
        documentId: 'document-456',
        filename: 'document.pdf',
        bytes: const [],
      ),
      throwsArgumentError,
    );
  });
}
