import 'dart:async';
import 'dart:io' show Directory, File, Platform;
import 'dart:typed_data';
import 'dart:math' as math;

import 'package:file_picker/file_picker.dart';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:inone_contact_card/inone_contact_card.dart';

import '../core/data/inone_beta1_flows.dart';

import '../core/data/inone_device.dart';

import '../approved_ui/host/approved_org_journal_screen_adapter.dart';
import '../core/data/inone_notification.dart';
import '../core/data/inone_profile.dart';
import '../core/data/inone_room.dart';
import '../core/data/inone_push_repository.dart' show InOnePushRepository;
import '../core/data/inone_public_config.dart';
import '../core/data/inone_organization.dart';
import '../core/data/inone_chat_preview_mapper.dart';
import '../core/data/inone_encrypted_document_store.dart';
import '../core/data/inone_repositories.dart';
import '../core/mls/mls_session_bridge.dart';
import '../core/mls/rust_mls_session_bridge.dart';
import '../core/network/api_environment.dart';
import '../core/network/api_exception.dart';
import '../core/session/inone_session.dart';
import '../core/session/inone_native_provider_auth.dart';
import '../core/contact_card/app_contact_card_transport.dart';
import '../core/contact_card/contact_card_profile_settings.dart';
import '../core/contact_card/inone_my_contact_card_screen.dart';
import '../core/contact_card/inone_contact_card_settings_screen.dart';
import '../core/contact_card/inone_organization_contact_card_settings_screen.dart';
import '../core/organization/inone_organization_purge_coordinator.dart';
import '../core/session/inone_push_lifecycle.dart';
import '../core/session/inone_push_receive_lifecycle.dart';
import '../core/session/recovery_deep_link.dart';
import '../ui_dart_source/inone.dart';

const _configuredApiBaseUrl = String.fromEnvironment('INONE_API_BASE_URL');
const _contactCardEnabled = bool.fromEnvironment('INONE_CONTACT_CARD_ENABLED', defaultValue: true);

const _contactCardViewStrings = InOneContactCardStrings(
  addToContacts: 'Add to contacts', openProfile: 'Open profile', openWebsite: 'Open website',
  saveToDeviceContacts: 'Save to device contacts', organization: 'Organization',
  phone: 'Phone', workPhone: 'Work phone', email: 'Email', workEmail: 'Work email',
  website: 'Website', address: 'Address', telegram: 'Telegram', moreTemplate: 'Show {n} more',
  noContactData: 'No contact details published.', modeView: 'Contact card', modeExchange: 'Exchange',
  receivedTemplate: 'Received via {channel}', channelQr: 'QR', channelNfc: 'NFC',
  channelLink: 'Link', channelBluetooth: 'Bluetooth', showQr: 'Show QR code',
);
const _myContactCardScreenStrings = ContactCardScreenStrings(
  title: 'My Contact Card', retry: 'Retry', unavailable: 'This card is unavailable.',
  offline: 'No connection. Check your internet connection and try again.',
  featureDisabled: 'Contact cards are not available yet.', rateLimited: 'Too many attempts. Try again later.',
  unauthorized: 'Please sign in again.', notConfigured: 'Complete your profile to create a card.',
  error: 'Could not load the contact card.',
);

Set<String> _contactCardAllowedLinkHosts() {
  final host = Uri.tryParse(_configuredApiBaseUrl)?.host;
  return host == null || host.isEmpty ? const <String>{} : <String>{host};
}

Widget _contactCardIconBuilder(BuildContext context, InOneCardIcon icon, double size, Color color) {
  final data = switch (icon) {
    InOneCardIcon.phone => Icons.phone_outlined,
    InOneCardIcon.email => Icons.email_outlined,
    InOneCardIcon.website => Icons.language,
    InOneCardIcon.telegram => Icons.send_outlined,
    InOneCardIcon.address => Icons.location_on_outlined,
    InOneCardIcon.qr => Icons.qr_code_2,
    InOneCardIcon.nfc => Icons.nfc,
    InOneCardIcon.bluetooth => Icons.bluetooth,
    InOneCardIcon.link => Icons.link,
  };
  return Icon(data, size: size, color: color);
}

Widget _contactCardAvatarBuilder(BuildContext context, InOneCardAvatarSpec spec) {
  final uri = spec.card.avatarUrl == null ? null : Uri.tryParse(spec.card.avatarUrl!);
  final imageUri = uri != null && uri.scheme == 'https' && uri.userInfo.isEmpty ? uri : null;
  final child = imageUri == null
      ? spec.fallback
      : Image.network(imageUri.toString(), fit: BoxFit.cover, errorBuilder: (_, __, ___) => spec.fallback);
  return ClipRRect(
    borderRadius: spec.borderRadius,
    child: SizedBox(width: spec.size, height: spec.size, child: child),
  );
}
// Native MLS is enabled by default for the owner-requested Beta 1.0 rollout.
// An explicit false override remains available for diagnosis only. The Rust
// bridge still fails closed: no plaintext or legacy-message fallback exists.
const _nativeMlsEnabled = bool.fromEnvironment(
  'INONE_MLS_NATIVE_ENABLED',
  defaultValue: true,
);

const _contactCardStrings = ContactCardSettingsStrings(
  title: 'Contact Card settings',
  loading: 'Loading settings…',
  loadFailed: 'Could not load Contact Card settings.',
  retry: 'Retry',
  save: 'Save changes',
  saved: 'Contact Card settings saved.',
  publicId: 'Public InOne ID',
  copy: 'Copy',
  displayName: 'Display name',
  shareDisplayName: 'Show my name on the Contact Card',
  shareInoneId: 'Show my public InOne ID',
  headline: 'Headline',
  shareHeadline: 'Show headline',
  organizationName: 'Organization name',
  shareOrganizationName: 'Show organization name',
  description: 'Description',
  shareDescription: 'Show description',
  methods: 'Contact methods',
  addMethod: 'Add contact method',
  noMethods: 'No contact methods added yet.',
  phone: 'Phone',
  email: 'Email',
  website: 'Website',
  telegram: 'Telegram',
  address: 'Address',
  work: 'Work',
  general: 'General',
  personal: 'Personal',
  methodValue: 'Value',
  methodLabel: 'Label',
  publishMethod: 'Show on Contact Card',
  add: 'Add',
  cancel: 'Cancel',
  delete: 'Delete',
  privateLabel: 'Private',
  publishedLabel: 'Published',
  saveFailed: 'Could not save changes. Please try again.',
);

class InOneMobileApp extends StatefulWidget {
  const InOneMobileApp({super.key, this.enablePush = false, this.session});

  final bool enablePush;

  /// Optional session injection for real-Engine integration tests. Production
  /// callers omit this and the app creates its platform-configured session.
  final InOneSession? session;

  @override
  State<InOneMobileApp> createState() => _InOneMobileAppState();
}

class _InOneMobileAppState extends State<InOneMobileApp> with WidgetsBindingObserver {
  static const bool _organizationPurgeReady = false;
  bool _organizationPurgeBlocked = false;
  final _messengerKey = GlobalKey<ScaffoldMessengerState>();
  late final InOneSession _session;
  late final AppContactCardTransport _contactCardTransport = AppContactCardTransport(_session);
  late final ContactCardProfileSettingsRepository _contactCardSettingsRepository =
      AppContactCardProfileSettingsRepository(_contactCardTransport);
  late final ContactCardRepository _contactCardRepository = RemoteContactCardRepository(
    transport: _contactCardTransport,
    linkParser: ContactCardLinkParser(allowedHosts: _contactCardAllowedLinkHosts()),
  );
  late final InOneRepositories _repositories;
  late final InOneOrganizationPurgeCoordinator _organizationPurgeCoordinator;
  late final InOneEncryptedDocumentStore _documentStore;
  String? _documentOwnerId;
  bool _wasAuthenticated = false;
  bool _manualLogoutInProgress = false;
  String? _volatileDocumentPurgeOwner;
  bool _documentViewerHandOffActive = false;
  Future<void>? _revocationCleanupInFlight;
  Future<void>? _organizationLifecycleBarrierInFlight;
  InOnePushLifecycle? _pushLifecycle;
  InOnePushReceiveLifecycle? _pushReceiveLifecycle;
  bool _pushSettingsEnabled = true;
  bool? _pushSettingsRegistered;
  final InOnePushRouteQueue _pendingPushRoutes = InOnePushRouteQueue();
  bool _pushRouteInFlight = false;
  String _screen = 'login';
  String _registrationEmail = '';
  String? _providerRegistrationEmail;
  String? _providerStubWarning;
  String _recoveryEmail = '';
  String _recoveryUserId = '';
  String _pendingLoginEmail = '';
  String _pendingLoginPassword = '';
  String _waitingActivateAt = '';
  InOneProfile? _profile;
  List<InOneOrganization> _organizations = const [];
  InOneOrganization? _selectedOrganization;
  int? _organizationMemberCount;
  List<InOneOrganizationMember> _organizationMembers = const [];
  InOneSystemStatus? _systemStatus;
  InOneOrgRequest? _selectedAdminRequest;
  List<InOneOrgRequest> _adminRequests = const [];
  List<InOneDocument> _adminDocuments = const [];
  List<InOneChatPreview> _mlsChats = const [];
  InOneFeedPost? _selectedFeedPost;
  List<InOneNotificationRecord> _notificationRecords = const [];
  List<InOneActivityEvent> _beta1Activity = const [];
  String? _beta1ActivityCursor;
  bool _beta1ActivityLoading = false;
  InOneProject? _selectedBeta1Project;
  String? _notificationCursor;
  String _notificationFilter = 'all';
  int _notificationRequestGeneration = 0;
  bool _notificationsFilterLoading = false;
  int _notificationUnreadCount = 0;
  bool _notificationsLoadingMore = false;
  String? _activeMlsRoomId;
  String _activeMlsRoomName = '';
  List<InOneThreadItem> _activeMlsThread = const [];
  Uint8List? _profileAvatarBytes;
  Uint8List? _organizationCoverBytes;
  InOneWorkspacePreferences? _workspacePreferences;
  List<InOneActivityEvent> _activityEvents = const [];
  String? _activityCursor;
  bool _activityLoading = false;
  InOneProject? _activeProject;
  String _screenBeforeBeta1Project = 'beta1Activity';
  InOneAudioCall? _activeCall;
  bool _outgoingCall = false;
  String _screenBeforeCall = 'workspace';
  Timer? _incomingCallTimer;
  bool _incomingCallDialogOpen = false;
  final Set<String> _handledIncomingCallIds = <String>{};
  bool _messagesLoading = false;
  String? _messagesError;
  bool _darkMode = false;
  bool _initializing = true;
  final Completer<void> _initializationComplete = Completer<void>();
  bool _recoveryLinkInFlight = false;
  final Set<int> _handledRecoveryLinkFingerprints = <int>{};

  @override
  void initState() {
    super.initState();
    final baseUrl = resolveInOneApiBaseUrl(
      configured: _configuredApiBaseUrl,
      isAndroid: Platform.isAndroid,
    );
    _session = widget.session ?? InOneSession(
      baseUrl: baseUrl,
      nativeMlsBridge: _nativeMlsEnabled &&
              (Platform.isAndroid || Platform.isIOS)
          ? RustMlsSessionBridge()
          : null,
    );
    _repositories = InOneRepositories(_session);
    _organizationPurgeCoordinator = InOneOrganizationPurgeCoordinator(
      repositories: _repositories,
      session: _session,
    );
    _documentStore = InOneEncryptedDocumentStore();
    _session.addListener(_handleSessionStateChanged);
    unawaited(_purgeLegacyDocumentCache());
    if (widget.enablePush) {
      _pushLifecycle = InOnePushLifecycle.firebase(
        session: _session,
        repository: InOnePushRepository(_session),
      )..start();
      _pushReceiveLifecycle = InOnePushReceiveLifecycle.firebase(
        onForeground: _showForegroundPush,
        onOpen: _openPushRoute,
      );
      unawaited(_pushReceiveLifecycle!.start().catchError((Object _) {}));
    }
    WidgetsBinding.instance.addObserver(this);
    final initialRoute = WidgetsBinding.instance.platformDispatcher.defaultRouteName;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      unawaited(_handleRecoveryRoute(initialRoute));
    });
    unawaited(_initialize());
  }

  Future<void> _initialize() async {
    try {
      var documentCleanupReady = true;
      try {
        await _retryDocumentCleanupBeforeLogin();
      } catch (_) {
        documentCleanupReady = false;
        if (mounted) {
          _notice('Локальная очистка документов не завершена. Вход будет доступен после успешного повтора очистки.');
        }
      }
      if (documentCleanupReady) {
        try {
          await _session.initialize();
        } catch (_) {
          // Session restoration errors are handled by the first authenticated action.
        }
      }
      if (!mounted) return;
      setState(() => _initializing = false);
      if (_session.isAuthenticated) {
        await _loadAuthenticatedData();
      } else if (_session.hasNativeMlsSession) {
        await _handleUnauthorizedSession();
      }
    } finally {
      if (!_initializationComplete.isCompleted) {
        _initializationComplete.complete();
      }
    }
  }

  Future<void> _retryDocumentCleanupBeforeLogin() async {
    await _documentStore.retryPendingAccountPurges();
    final volatileOwner = _volatileDocumentPurgeOwner;
    if (volatileOwner != null) {
      await _documentStore.purgeAccountWithRetry(volatileOwner);
      _volatileDocumentPurgeOwner = null;
    }
    await _clearDocumentPreviewCache();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _documentViewerHandOffActive) {
      _documentViewerHandOffActive = false;
      unawaited(_clearDocumentPreviewCache().catchError((Object _) {}));
    }
    if (state != AppLifecycleState.resumed) return;
    unawaited(_pollIncomingCalls());
    final pushLifecycle = _pushLifecycle;
    if (pushLifecycle != null) {
      unawaited(pushLifecycle.refreshRegistration().catchError((Object _) {}));
    }
    if (_session.hasNativeMlsSession) {
      if (_session.isAuthenticated) {
        unawaited(_resumeNativeMlsAfterPurgeBarrier());
      } else {
        unawaited(_handleUnauthorizedSession());
      }
    }
  }

  Future<void> _runOrganizationLifecycleBarrier({
    bool requireNativeMlsSession = false,
    bool forceFresh = false,
  }) {
    if (requireNativeMlsSession) {
      try {
        _session.requireNativeMlsSessionForOrganizationPurge();
      } catch (error) {
        return Future<void>.error(error);
      }
    }
    if (!_session.hasNativeMlsSession || !_session.isAuthenticated) {
      return Future<void>.value();
    }
    final active = _organizationLifecycleBarrierInFlight;
    if (active != null) {
      if (!forceFresh) return active;
      // A barrier that started before the server accepted leave may have
      // already fetched its purge work. Serialize a second pass after it ends
      // so the newly created leave operation cannot be missed.
      return active.then((_) => _runOrganizationLifecycleBarrier(
            requireNativeMlsSession: requireNativeMlsSession,
          ));
    }
    final actorUserId = _session.userId;
    if (actorUserId == null) {
      return Future<void>.error(
        StateError('Authenticated native MLS session has no user identity'),
      );
    }

    late final Future<void> tracked;
    tracked = () async {
      if (mounted) {
        setState(() {
          _organizationPurgeBlocked = true;
          _mlsChats = const [];
          _activeMlsRoomId = null;
          _activeMlsRoomName = '';
          _activeMlsThread = const [];
          _messagesLoading = false;
          _messagesError = 'Доступ к данным организации заблокирован до проверки очистки.';
          _screen = 'loadError';
        });
      }
      try {
        await _runTargetDeviceOrganizationPurges();
        await _organizationPurgeCoordinator.processInitiated(
          actorUserId: actorUserId,
        );
        await _organizationPurgeCoordinator.processDelegated();
        // MLS processing can advance an operation to awaiting_device_purge.
        // Stage and ACK again before releasing the deny barrier so this device
        // cannot retain organization rows until a later app resume.
        await _runTargetDeviceOrganizationPurges();
      } catch (_) {
        // Keep the deny barrier and the empty in-memory organization view active.
        rethrow;
      }
      if (mounted) {
        setState(() {
          _organizationPurgeBlocked = false;
          _messagesError = null;
          _screen = 'messages';
        });
      }
    }().whenComplete(() {
      if (identical(_organizationLifecycleBarrierInFlight, tracked)) {
        _organizationLifecycleBarrierInFlight = null;
      }
    });
    _organizationLifecycleBarrierInFlight = tracked;
    return tracked;
  }

  Future<void> _runTargetDeviceOrganizationPurges() async {
    if (!_session.hasNativeMlsSession) return;
    final staged = await _session.stagePendingOrganizationPurges();
    if (staged.isEmpty) return;

    // Hide cached room content immediately. The native executor keeps this
    // barrier active until legacy rows, isolated databases, sidecars and keys
    // are verified absent and the authenticated server ACK succeeds.
    if (mounted) {
      setState(() {
        _organizationPurgeBlocked = true;
        _mlsChats = const [];
        _activeMlsRoomId = null;
        _activeMlsRoomName = '';
        _activeMlsThread = const [];
        _messagesLoading = false;
        _messagesError = 'Доступ к данным организации заблокирован до безопасного удаления.';
        _screen = 'loadError';
      });
    }

    final completed = await _session.acknowledgeOrganizationPurges(staged);
    final completedSet = completed.toSet();
    if (completed.length != staged.length ||
        !staged.every(completedSet.contains)) {
      throw StateError(
        'Native organization purge executor did not complete every staged operation',
      );
    }
  }

  Future<void> _resumeNativeMlsAfterPurgeBarrier() async {
    final actorUserId = _session.userId;
    if (!_session.isAuthenticated || actorUserId == null) return;
    try {
      await _runOrganizationLifecycleBarrier();
      if (!mounted || !_session.hasNativeMlsSession) return;
      // Resume retries durable Engine B outbox work only after initiated and
      // delegated organization MLS purge work has been processed or left pending.
      if (_activeMlsRoomId != null) {
        await _refreshActiveMlsChat();
      } else {
        await _loadMlsRooms();
      }
      if (_pendingPushRoutes.next != null) {
        unawaited(_processPendingPushRoute());
      }
    } catch (error) {
      if (mounted) {
        _notice('Не удалось завершить отзыв доступа к комнатам организации: ${_toFailure(error).message}');
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _session.removeListener(_handleSessionStateChanged);
    unawaited(_clearDocumentPreviewCache().catchError((Object _) {}));
    _incomingCallTimer?.cancel();
    _pushLifecycle?.dispose();
    unawaited(_pushReceiveLifecycle?.dispose() ?? Future<void>.value());
    _session.dispose();
    super.dispose();
  }

  void _handleSessionStateChanged() {
    if (_session.isAuthenticated) {
      _wasAuthenticated = true;
      _documentOwnerId ??= _profile?.userId ?? _session.userId;
      return;
    }
    if (!_wasAuthenticated) return;
    _wasAuthenticated = false;
    _selectedFeedPost = null;
    if (_manualLogoutInProgress) return;
    final owner = _documentOwnerId ?? _profile?.userId ?? _session.userId;
    _documentOwnerId = null;
    if (owner != null || _session.hasNativeMlsSession) {
      unawaited(_handleUnauthorizedSession(owner));
    }
  }

  Future<void> _handleUnauthorizedSession([String? requestedOwnerUserId]) {
    final active = _revocationCleanupInFlight;
    if (active != null) return active;
    final operation = _handleUnauthorizedSessionOnce(requestedOwnerUserId);
    _revocationCleanupInFlight = operation;
    return operation.whenComplete(() {
      if (identical(_revocationCleanupInFlight, operation)) {
        _revocationCleanupInFlight = null;
      }
    });
  }

  Future<void> _handleUnauthorizedSessionOnce(String? requestedOwnerUserId) async {
    final ownerUserId = requestedOwnerUserId ?? _documentOwnerId ?? _profile?.userId ?? _session.userId;

    // A revoked device must use its enrolled proof-of-possession key before
    // logout can destroy the native session and its protected cleanup identity.
    Object? revokedCleanupFailure;
    var revokedCleanupKeyUnavailable = false;
    if (_session.hasNativeMlsSession) {
      try {
        final keyId = await _session.cleanupSigningKeyIdForCurrentDevice();
        if (keyId == null) {
          // No key means the cleanup-only channel cannot authenticate this device.
          // Do not imply organization erasure: its immutable server assignment,
          // if any, must remain pending/unverified.
          revokedCleanupKeyUnavailable = true;
        } else {
          final staged = await _session.stageRevokedDeviceOrganizationPurges(keyId);
          if (staged.isNotEmpty) {
            if (staged.toSet().length != staged.length) {
              throw StateError('Revoked-device cleanup returned duplicate operation IDs');
            }

            // The native executor sends the signed server ACK only after its
            // MLS/database erasure. Flutter-owned organization documents and
            // exported previews must also be gone before that ACK is allowed.
            // This is intentionally before ACK: a crash leaves the durable
            // native tombstone in place, so startup/resume retries the purge.
            if (ownerUserId == null) {
              throw StateError(
                'Cannot verify revoked-device document cleanup without the account owner',
              );
            }
            await _documentStore.purgeAccountWithRetry(ownerUserId);
            await _clearDocumentPreviewCache();

            final completed = await _session.acknowledgeRevokedDeviceOrganizationPurges(
              staged,
              keyId,
            );
            final completedSet = completed.toSet();
            if (completed.length != staged.length ||
                !staged.every(completedSet.contains)) {
              throw StateError(
                'Signed revoked-device cleanup did not complete every assigned operation',
              );
            }
          }
        }
      } catch (error) {
        revokedCleanupFailure = error;
      }
    }
    if (revokedCleanupFailure != null) {
      if (mounted) {
        setState(() {
          _organizationPurgeBlocked = true;
          _mlsChats = const [];
          _activeMlsRoomId = null;
          _activeMlsRoomName = '';
          _activeMlsThread = const [];
          _messagesLoading = false;
          _messagesError = 'Очистка отозванного устройства не завершена. Данные организации заблокированы.';
          _screen = 'loadError';
        });
        _notice(
          'Безопасная очистка не завершена. Сессия и защищённый ключ сохранены для повторной попытки: ${_toFailure(revokedCleanupFailure).message}',
        );
      }
      return;
    }

    Object? cleanupFailure;
    try {
      if (ownerUserId != null) {
        await _documentStore.purgeAccountWithRetry(ownerUserId);
      }
      await _clearDocumentPreviewCache();
    } catch (error) {
      cleanupFailure = error;
      _volatileDocumentPurgeOwner = ownerUserId;
    }
    try {
      await _session.logout();
    } catch (_) {
      // A revoked device may no longer be able to complete remote logout.
    }
    if (mounted) {
      setState(() {
        _documentOwnerId = null;
        _profile = null;
        _profileAvatarBytes = null;
        _organizationCoverBytes = null;
        _workspacePreferences = null;
        _activityEvents = const [];
        _activityCursor = null;
        _activeProject = null;
        _activeCall = null;
        _handledIncomingCallIds.clear();
        _incomingCallTimer?.cancel();
        _organizations = const [];
        _selectedOrganization = null;
        _organizationMemberCount = null;
        _organizationMembers = const [];
        _selectedAdminRequest = null;
        _adminRequests = const [];
        _adminDocuments = const [];
        _screen = 'login';
      });
      if (cleanupFailure == null) {
        _volatileDocumentPurgeOwner = null;
        if (revokedCleanupKeyUnavailable) {
          _notice('Сессия отозвана. Локальные документы очищены, но удаление данных организации не подтверждено: ключ очистки не зарегистрирован. Если для устройства назначена очистка организации, она остаётся pending/unverified.');
        } else {
          _notice('Сессия отозвана. Локальные документы очищены; подтверждение удаления данных организации учитывается отдельно.');
        }
      } else {
        _notice('Сессия отозвана, но локальная очистка документов не завершена. Вход заблокирован до успешного повтора очистки.');
      }
    }
  }

  Future<void> _clearDocumentPreviewCache() async {
    final temporary = await getTemporaryDirectory();
    final directory = Directory(
      '${temporary.path}${Platform.pathSeparator}InOne'
      '${Platform.pathSeparator}organization-document-preview',
    );
    if (await directory.exists()) await directory.delete(recursive: true);
  }

  Future<void> _purgeLegacyDocumentCache() async {
    try {
      await _documentStore.purgeLegacyUnscopedData();
    } catch (_) {
      if (mounted) _notice('Не удалось полностью удалить устаревший кеш документов.');
    }
  }

  Future<Directory> _documentPreviewDirectory() async {
    final temporary = await getTemporaryDirectory();
    final directory = Directory(
      '${temporary.path}${Platform.pathSeparator}InOne'
      '${Platform.pathSeparator}organization-document-preview',
    );
    await directory.create(recursive: true);
    return directory;
  }

  Future<void> _openNativeDocument(String requestId, InOneDocument document, List<int> bytes) async {
    final directory = await _documentPreviewDirectory();
    final safeName = document.name.replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_');
    final file = File(
      '${directory.path}${Platform.pathSeparator}${requestId}_'
      '${document.id}_$safeName',
    );
    await file.writeAsBytes(bytes, flush: true);
    _documentViewerHandOffActive = true;
    try {
      final result = await OpenFilex.open(file.path, type: document.mimeType);
      if (result.type != ResultType.done) {
        _documentViewerHandOffActive = false;
        if (await file.exists()) await file.delete();
        throw StateError('Native document viewer failed: ${result.message}');
      }
    } catch (_) {
      _documentViewerHandOffActive = false;
      if (await file.exists()) await file.delete();
      rethrow;
    }
  }

  InOneFailure _toFailure(Object error) {
    if (error is ApiException) {
      if (error.code == 'network_unavailable' || error.code == 'request_timeout') {
        return const InOneFailure(
          InOneScreenState.offline,
          message: 'Нет соединения с сервером. Проверьте подключение и повторите попытку.',
        );
      }
      if (error.statusCode == 429) {
        return const InOneFailure(
          InOneScreenState.rateLimited,
          message: 'Слишком много запросов. Подождите и попробуйте снова.',
        );
      }
      if (error.statusCode == 503) {
        return const InOneFailure(
          InOneScreenState.maintenance,
          message: 'Сервис временно недоступен. Попробуйте позже.',
        );
      }
      final message = switch (error.statusCode) {
        400 => 'Проверьте введённые данные.',
        401 => 'Неверные данные для входа или сессия завершена.',
        403 => 'Операция не разрешена для этой учётной записи.',
        404 => 'Запрошенные данные не найдены.',
        409 => 'Операция конфликтует с текущим состоянием учётной записи.',
        _ => 'Не удалось выполнить запрос. Попробуйте позже.',
      };
      return InOneFailure(InOneScreenState.error, message: message);
    }
    return const InOneFailure(
      InOneScreenState.error,
      message: 'Не удалось выполнить операцию. Попробуйте позже.',
    );
  }

  Future<InOneFailure?> _runApi(Future<Object?> Function() operation) async {
    final ownerUserId = _documentOwnerId ?? _session.userId ?? _profile?.userId;
    try {
      await operation();
      return null;
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(ownerUserId);
      }
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _login(String email, String password) async {
    try {
      try {
        await _retryDocumentCleanupBeforeLogin();
      } catch (_) {
        return const InOneFailure(
          InOneScreenState.error,
          message: 'Не удалось завершить локальную очистку документов. Вход заблокирован до успешного повтора очистки.',
        );
      }
      final response = await _session.login(email: email, password: password);
      if (_session.isAuthenticated) return null;

      final status = response['status'];
      if (status == 'waiting_period' && response['activateAt'] is String) {
        _pendingLoginEmail = email.trim();
        _pendingLoginPassword = password;
        _waitingActivateAt = _formatActivationTime(response['activateAt'] as String);
        if (mounted) setState(() => _screen = 'loginWaiting');
        return null;
      }
      if (status == 'approval_required') {
        return const InOneFailure(
          InOneScreenState.error,
          message: 'Вход ожидает подтверждения на другом устройстве. Сценарий подтверждения устройства ещё не подключён.',
        );
      }
      if (status == 'identity_check_required') {
        return const InOneFailure(
          InOneScreenState.error,
          message: 'Для этого входа требуется дополнительное подтверждение. Текущий мобильный контракт его не поддерживает; вход не выполнен.',
        );
      }
      return const InOneFailure(
        InOneScreenState.error,
        message: 'Сервер не выдал активную сессию. Вход не выполнен.',
      );
    } catch (error) {
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _providerLogin(InOneAuthProvider provider) async {
    try {
      if (kDebugMode) {
        final result = await _session.verifyProviderTestStub(provider: provider.name);
        final warning = result['warning'];
        if (result['mode'] != 'TEST_STUB' || warning is! String || warning.isEmpty) {
          return const InOneFailure(
            InOneScreenState.error,
            message: 'Сервер не подтвердил режим TEST STUB. Вход остановлен.',
          );
        }
        _providerStubWarning = warning;
        _providerRegistrationEmail = result['status'] == 'registration_required'
            ? result['email'] as String?
            : null;
        return null;
      }

      final authenticator = InOneNativeProviderAuthenticator(_session);
      late final Map<String, dynamic> result;
      if (provider == InOneAuthProvider.google &&
          (Platform.isAndroid || Platform.isIOS)) {
        result = await authenticator.authenticateGoogle();
      } else if (provider == InOneAuthProvider.apple && Platform.isIOS) {
        result = await authenticator.authenticateApple();
      } else {
        return const InOneFailure(
          InOneScreenState.error,
          message: 'Нативный вход для этой платформы ещё не подключён.',
        );
      }
      _providerStubWarning = null;
      _providerRegistrationEmail = result['status'] == 'registration_required'
          ? result['email'] as String?
          : null;
      return null;
    } catch (error) {
      return _toFailure(error);
    }
  }

  void _afterProviderLogin() {
    if (_providerRegistrationEmail != null) {
      setState(() => _screen = 'providerNickname');
      return;
    }
    _afterLogin();
  }

  Future<InOneFailure?> _registerProviderNickname(String nickname) async {
    try {
      await _session.registerProviderAccount(nickname: nickname);
      return null;
    } catch (error) {
      return _toFailure(error);
    }
  }

  void _afterLogin() {
    if (_session.isAuthenticated) unawaited(_loadAuthenticatedData());
  }

  Future<void> _refreshNotificationUnreadCount() async {
    if (!_session.isAuthenticated) return;
    final ownerUserId = _session.userId;
    try {
      final count = await _repositories.notificationUnreadCount();
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId) return;
      setState(() => _notificationUnreadCount = count);
    } catch (_) {
      // Badge refresh is best-effort and must not interrupt message delivery.
    }
  }

  void _showForegroundPush(InOnePushRoute route) {
    unawaited(_showForegroundPushIfAuthorized(route));
  }

  Future<void> _showForegroundPushIfAuthorized(InOnePushRoute route) async {
    await _initializationComplete.future;
    if (!mounted || !_session.isAuthenticated) return;
    try {
      await _runOrganizationLifecycleBarrier();
      if (!mounted || _organizationPurgeBlocked) return;
      final history = await _session.request(
        'GET',
        '/rooms/${Uri.encodeComponent(route.roomId)}/events',
      );
      final rawEvents = history['events'];
      final eventExists = rawEvents is List &&
          rawEvents.any((entry) =>
              entry is Map && entry['event_id'] == route.eventId);
      if (!eventExists || !mounted) return;
      unawaited(_refreshNotificationUnreadCount());
      _messengerKey.currentState?.showSnackBar(
        SnackBar(
          content: const Text('Новое сообщение'),
          action: SnackBarAction(
            label: 'Открыть',
            onPressed: () => unawaited(_openPushRoute(route)),
          ),
        ),
      );
    } catch (_) {
      // Stale or unauthorized push routes are intentionally silent. The
      // provider payload contains no message plaintext.
    }
  }

  Future<void> _openPushRoute(InOnePushRoute route) async {
    await _initializationComplete.future;
    if (!mounted) return;
    _pendingPushRoutes.enqueue(route);
    if (!_session.isAuthenticated) {
      _notice('Войдите в InOne, чтобы открыть новое сообщение.');
      return;
    }
    try {
      await _runOrganizationLifecycleBarrier();
    } catch (_) {
      if (mounted) {
        _notice('Данные организации пока заблокированы до завершения безопасной проверки.');
      }
      return;
    }
    await _processPendingPushRoute();
  }

  Future<void> _processPendingPushRoute() async {
    final route = _pendingPushRoutes.next;
    if (route == null ||
        _pushRouteInFlight ||
        _organizationPurgeBlocked ||
        _organizationLifecycleBarrierInFlight != null ||
        !_session.isAuthenticated) {
      return;
    }
    _pushRouteInFlight = true;
    try {
      final history = await _session.request(
        'GET',
        '/rooms/${Uri.encodeComponent(route.roomId)}/events',
      );
      final rawEvents = history['events'];
      final eventExists = rawEvents is List &&
          rawEvents.any((entry) =>
              entry is Map && entry['event_id'] == route.eventId);
      if (!eventExists) {
        throw StateError('push event is not available to this device');
      }

      if (!_session.hasNativeMlsSession) {
        if (mounted) setState(() => _screen = 'messages');
        _notice('Уведомление открыто. Для просмотра содержимого требуется активный нативный MLS-сеанс. Зашифрованное сообщение не открывается в обход MLS.');
        return;
      }

      await _session.syncMlsMessages();
      // Read the durable SQLCipher history first. This acknowledges only
      // readable inbox events that are already persisted for this room.
      final incoming = await _session.loadMlsRoomHistory(route.roomId);
      final target = incoming
          .where((message) => message.eventId == route.eventId)
          .toList(growable: false);
      if (target.isEmpty || target.every((message) => !message.isReadable)) {
        if (mounted) setState(() => _screen = 'messages');
        _notice('Сообщение ещё не расшифровано на этом устройстве или недоступно.');
        return;
      }

      final epoch = await _session.mlsLocalEpoch(route.roomId);
      final items = target
          .where((message) => message.isReadable)
          .map((message) => message.isAttachment
              ? InOneThreadItem(
                  kind: InOneThreadItemKind.file,
                  fileId: message.fileId,
                  fileLabel: message.name ?? 'Вложение',
                  text: '${message.size ?? 0} bytes · ${message.mimeType ?? 'file'}',
                  mine: message.mine,
                  meta: 'MLS · epoch ${epoch ?? '—'}',
                )
              : InOneThreadItem(
                  kind: InOneThreadItemKind.text,
                  text: message.text,
                  mine: message.mine,
                  meta: 'MLS · epoch ${epoch ?? '—'}',
                ))
          .toList(growable: false);
      if (!mounted) return;
      setState(() {
        _activeMlsRoomId = route.roomId;
        _activeMlsRoomName = route.roomId;
        _activeMlsThread = items;
        _screen = 'chatThread';
      });
    } catch (_) {
      if (mounted) {
        setState(() => _screen = 'messages');
        _notice('Не удалось безопасно открыть сообщение. Проверьте подключение и членство в комнате.');
      }
    } finally {
      _pendingPushRoutes.complete(route);
      _pushRouteInFlight = false;
      if (_pendingPushRoutes.next != null && mounted && _session.isAuthenticated) {
        unawaited(_processPendingPushRoute());
      }
    }
  }
  String _formatActivationTime(String raw) {
    final parsed = DateTime.tryParse(raw)?.toLocal();
    if (parsed == null) return raw;
    return '${parsed.day.toString().padLeft(2, '0')}.${parsed.month.toString().padLeft(2, '0')}.${parsed.year} ${parsed.hour.toString().padLeft(2, '0')}:${parsed.minute.toString().padLeft(2, '0')}';
  }

  Future<InOneFailure?> _recheckWaitingLogin() async {
    try {
      final result = await _session.login(email: _pendingLoginEmail, password: _pendingLoginPassword);
      if (_session.isAuthenticated) return null;
      if (result['status'] == 'waiting_period' && result['activateAt'] is String) {
        _waitingActivateAt = _formatActivationTime(result['activateAt'] as String);
        if (mounted) setState(() {});
        return null;
      }
      return const InOneFailure(InOneScreenState.error, message: 'Вход пока не подтверждён.');
    } catch (error) {
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _startRecovery(String email) async {
    _recoveryEmail = email.trim();
    _recoveryUserId = '';
    try {
      await _session.startRecovery(email: _recoveryEmail);
      return null;
    } catch (error) {
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _completeRecovery(String code, String newPassword, String pin) async {
    try {
      await _session.completeRecovery(
        email: _recoveryEmail,
        userId: _recoveryUserId,
        code: code,
        newPassword: newPassword,
        pin: pin,
      );
      return null;
    } catch (error) {
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _cancelRecoveryByCode(String email, String code) async {
    try {
      await _session.cancelRecoveryByCode(email: email, code: code);
      return null;
    } catch (error) {
      return _toFailure(error);
    }
  }

  void _finishRecovery() {
    setState(() {
      _recoveryEmail = '';
      _recoveryUserId = '';
      _screen = 'login';
    });
    _notice('Восстановление завершено. Теперь войдите с новым паролем.');
  }

  void _finishRecoveryCancellation() {
    setState(() {
      _recoveryEmail = '';
      _recoveryUserId = '';
      _screen = 'login';
    });
    _notice('Восстановление отменено. Прежний пароль восстановлен.');
  }


  String? _profileImageMimeType(String filename) {
    final extension = filename.split('.').last.toLowerCase();
    return switch (extension) {
      'jpg' || 'jpeg' => 'image/jpeg',
      'png' => 'image/png',
      'webp' => 'image/webp',
      _ => null,
    };
  }

  Future<Uint8List?> _loadProtectedImage(String? assetId) async {
    if (assetId == null || assetId.isEmpty) return null;
    final response = await _session.requestRaw(
      'GET', '/files/${Uri.encodeComponent(assetId)}/url',
    );
    if (response.statusCode != 200 || response.json is! Map) {
      throw ApiException(
        code: 'image_url_failed',
        statusCode: response.statusCode,
        retryable: response.statusCode >= 500 || response.statusCode == 429,
      );
    }
    final downloadUrl = (response.json as Map)['downloadUrl'];
    if (downloadUrl is! String) {
      throw const ApiException(code: 'invalid_response', statusCode: 502, retryable: false);
    }
    final uri = Uri.tryParse(downloadUrl);
    final apiOrigin = Uri.parse(_session.baseUrl);
    if (uri == null ||
        uri.scheme != apiOrigin.scheme ||
        uri.origin != apiOrigin.origin ||
        uri.userInfo.isNotEmpty ||
        uri.hasFragment ||
        uri.pathSegments.length != 2 ||
        uri.pathSegments.first != 'objects' ||
        uri.pathSegments.last.isEmpty ||
        !uri.hasQuery) {
      throw const ApiException(code: 'invalid_download_url', statusCode: 502, retryable: false);
    }
    // The API signs same-origin /objects URLs. Convert to a relative path because
    // the session client intentionally rejects arbitrary absolute URLs.
    final signedPath = '${uri.path}?${uri.query}';
    final downloaded = await _session.download(signedPath, authenticated: false);
    if (downloaded.bodyBytes.isEmpty || downloaded.bodyBytes.length > 20 * 1024 * 1024) {
      throw const ApiException(code: 'invalid_image_size', statusCode: 502, retryable: false);
    }
    return Uint8List.fromList(downloaded.bodyBytes);
  }

  Future<void> _editProfileAvatar() async {
    try {
      final picked = await FilePicker.pickFiles(type: FileType.image, allowMultiple: false, withData: true);
      if (picked == null || picked.files.isEmpty) return;
      final file = picked.files.single;
      final contentType = _profileImageMimeType(file.name);
      final source = file.bytes;
      if (contentType == null || source == null || source.isEmpty || source.length > 5 * 1024 * 1024) {
        _notice('Выберите изображение JPEG, PNG или WebP размером не более 5 МиБ.');
        return;
      }
      final bytes = Uint8List.fromList(source);
      try {
        final updated = await _repositories.setProfileAvatar(bytes, contentType: contentType);
        final image = await _loadProtectedImage(updated.avatarAssetId);
        if (!mounted) return;
        setState(() {
          _profile = updated;
          _profileAvatarBytes = image;
        });
        _notice('Аватар профиля обновлён.');
      } finally {
        bytes.fillRange(0, bytes.length, 0);
      }
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(_documentOwnerId ?? _session.userId);
        return;
      }
      _notice('Не удалось обновить аватар: ${_toFailure(error).message}');
    }
  }

  Future<void> _editOrganizationCover() async {
    final organization = _selectedOrganization;
    if (organization == null || !['owner', 'admin'].contains(organization.role)) return;
    try {
      final picked = await FilePicker.pickFiles(type: FileType.image, allowMultiple: false, withData: true);
      if (picked == null || picked.files.isEmpty) return;
      final file = picked.files.single;
      final contentType = _profileImageMimeType(file.name);
      final source = file.bytes;
      if (contentType == null || source == null || source.isEmpty || source.length > 20 * 1024 * 1024) {
        _notice('Выберите изображение JPEG, PNG или WebP размером не более 20 МиБ.');
        return;
      }
      final bytes = Uint8List.fromList(source);
      try {
        await _repositories.setOrganizationCover(organization.orgId, bytes, contentType: contentType);
        final updatedOrganizations = await _repositories.myOrganizations();
        final parsed = InOneOrganizationList.fromJson(updatedOrganizations).orgs;
        final updated = parsed.firstWhere((item) => item.orgId == organization.orgId);
        final image = await _loadProtectedImage(updated.coverAssetId);
        if (!mounted) return;
        setState(() {
          _organizations = parsed;
          _selectedOrganization = updated;
          _organizationCoverBytes = image;
        });
        _notice('Обложка организации обновлена.');
      } finally {
        bytes.fillRange(0, bytes.length, 0);
      }
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(_documentOwnerId ?? _session.userId);
        return;
      }
      _notice('Не удалось обновить обложку: ${_toFailure(error).message}');
    }
  }

  List<InOneModuleTile> get _workspaceModuleTiles {
    final prefs = _workspacePreferences;
    final order = prefs?.moduleOrder ?? beta1WorkspaceModuleIds;
    final hidden = prefs?.hiddenModuleIds.toSet() ?? <String>{};
    final tiles = <String, InOneModuleTile>{
      'messages': InOneModuleTile(label: 'Messages', icon: Icons.forum_outlined, onTap: () => setState(() => _screen = 'messages')),
      'organization': InOneModuleTile(label: 'Organization', icon: Icons.business_outlined, onTap: _openOrganization),
      'profile': InOneModuleTile(label: 'Profile', icon: Icons.person_outline, onTap: () => setState(() => _screen = 'profile')),
      'system_status': InOneModuleTile(label: 'System status', icon: Icons.settings_outlined, onTap: () => unawaited(_loadSystemStatus())),
    };
    final ordered = order.where((id) => !hidden.contains(id)).map((id) => tiles[id]).whereType<InOneModuleTile>();
    // Preserve the newer main-only Workspace shortcuts. The approved preferences
    // contract customizes the four canonical modules; these shortcuts remain visible.
    final additional = <InOneModuleTile>[
      InOneModuleTile(label: 'People search', icon: Icons.person_search_outlined, onTap: () => setState(() => _screen = 'peopleSearch')),
      InOneModuleTile(label: 'Banners and states', icon: Icons.campaign_outlined, onTap: () => setState(() => _screen = 'bannersStates')),
      InOneModuleTile(label: 'Notifications', icon: Icons.notifications_outlined, onTap: () => unawaited(_openNotifications())),
      if (_pushLifecycle != null) InOneModuleTile(label: 'Push settings', icon: Icons.notifications_active_outlined, onTap: () => unawaited(_openPushSettings())),
    ];
    return [...ordered, ...additional];
  }

  String _activityTimeLabel(int timestamp) {
    final elapsed = DateTime.now().millisecondsSinceEpoch - timestamp;
    if (elapsed < 60_000) return 'now';
    if (elapsed < 3_600_000) return '${elapsed ~/ 60_000}m';
    if (elapsed < 86_400_000) return '${elapsed ~/ 3_600_000}h';
    return '${elapsed ~/ 86_400_000}d';
  }

  List<InOneActivityItem> get _workspaceActivityItems => _activityEvents.take(4).map((event) {
        final icon = event.type == 'room_message' ? Icons.chat_bubble_outline
            : event.type.startsWith('call_') ? Icons.call_outlined
            : event.type.startsWith('project_') ? Icons.folder_outlined
            : Icons.business_outlined;
        return InOneActivityItem(
          title: event.title,
          subtitle: event.summary,
          time: _activityTimeLabel(event.createdAt),
          icon: icon,
        );
      }).toList(growable: false);

  Future<void> _loadActivityPage({bool reset = false}) async {
    if (_activityLoading || (!reset && _activityCursor == null && _activityEvents.isNotEmpty)) return;
    if (mounted) setState(() => _activityLoading = true);
    try {
      final page = await _repositories.activity(cursor: reset ? null : _activityCursor);
      if (!mounted) return;
      setState(() {
        _activityEvents = reset ? page.items : [..._activityEvents, ...page.items];
        _activityCursor = page.nextCursor;
      });
    } catch (error) {
      if (mounted) _notice('Не удалось загрузить ленту активности: ${_toFailure(error).message}');
    } finally {
      if (mounted) setState(() => _activityLoading = false);
    }
  }

  Future<void> _customizeWorkspace() async {
    final initial = _workspacePreferences;
    final order = List<String>.from(initial?.moduleOrder ?? beta1WorkspaceModuleIds);
    final hidden = <String>{...?initial?.hiddenModuleIds};
    var saving = false;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Customize modules'),
          content: SizedBox(
            width: 380,
            height: 340,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Drag to reorder. Messages and Profile are always visible.'),
                const SizedBox(height: 10),
                Expanded(
                  child: ReorderableListView.builder(
                    itemCount: order.length,
                    onReorderItem: (oldIndex, newIndex) {
                      setDialogState(() {
                        final item = order.removeAt(oldIndex);
                        order.insert(newIndex, item);
                      });
                    },
                    itemBuilder: (context, index) {
                      final id = order[index];
                      final label = switch (id) {
                        'messages' => 'Messages',
                        'organization' => 'Organization',
                        'profile' => 'Profile',
                        _ => 'System status',
                      };
                      final mandatory = id == 'messages' || id == 'profile';
                      return ListTile(
                        key: ValueKey(id),
                        dense: true,
                        title: Text(label),
                        leading: const Icon(Icons.drag_handle),
                        trailing: mandatory
                            ? const Icon(Icons.lock_outline, size: 18)
                            : Checkbox(
                                value: !hidden.contains(id),
                                onChanged: (visible) => setDialogState(() {
                                  if (visible == true) {
                                    hidden.remove(id);
                                  } else {
                                    hidden.add(id);
                                  }
                                }),
                              ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: saving ? null : () => Navigator.of(dialogContext).pop(),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: saving ? null : () async {
                setDialogState(() => saving = true);
                try {
                  final updated = await _repositories.updateWorkspacePreferences(
                    moduleOrder: order,
                    hiddenModuleIds: hidden.toList(growable: false),
                  );
                  if (!mounted || !dialogContext.mounted) return;
                  setState(() => _workspacePreferences = updated);
                  Navigator.of(dialogContext).pop();
                  _notice('Workspace modules saved.');
                } catch (error) {
                  setDialogState(() => saving = false);
                  _notice('Could not save Workspace modules: ${_toFailure(error).message}');
                }
              },
              child: saving ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Text('Save'),
            ),
          ],
        ),
      ),
    );
  }

  void _startAudioCall() {
    final roomId = _activeMlsRoomId;
    if (roomId == null || roomId.isEmpty) {
      _notice('Откройте переписку, чтобы начать аудиозвонок.');
      return;
    }
    _screenBeforeCall = _screen;
    setState(() {
      _activeCall = null;
      _outgoingCall = true;
      _screen = 'call';
    });
  }

  Future<void> _pollIncomingCalls() async {
    if (!_session.isAuthenticated || _incomingCallDialogOpen || _screen == 'call' || !mounted) return;
    try {
      final calls = await _repositories.incomingAudioCalls();
      if (!mounted || _incomingCallDialogOpen || _screen == 'call') return;
      final pending = calls.where((call) => !_handledIncomingCallIds.contains(call.callId)).toList(growable: false);
      if (pending.isEmpty) return;
      final incoming = pending.first;
      _handledIncomingCallIds.add(incoming.callId);
      _incomingCallDialogOpen = true;
      final accepted = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Входящий аудиозвонок'),
          content: Text(
            InOneAudioCallScreen.identityBindingVerified
                ? 'Вам звонят. Ответить на аудиозвонок?'
                : 'Входящий звонок пока заблокирован: не принята криптографическая привязка DTLS к идентичности устройства.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Отклонить'),
            ),
            FilledButton.icon(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              icon: const Icon(Icons.call),
              label: const Text('Ответить'),
            ),
          ],
        ),
      );
      if (!mounted) return;
      if (accepted == true) {
        _screenBeforeCall = _screen;
        setState(() {
          _activeCall = incoming;
          _outgoingCall = false;
          _screen = 'call';
        });
      } else {
        try {
          await _repositories.transitionAudioCall(incoming.callId, 'decline');
        } catch (_) {
          // The caller may have ended or expired the call while the prompt was open.
        }
      }
    } catch (_) {
      // Incoming-call polling is best-effort and retries on the next interval.
    } finally {
      _incomingCallDialogOpen = false;
    }
  }

  void _startIncomingCallPolling() {
    _incomingCallTimer?.cancel();
    _incomingCallTimer = Timer.periodic(const Duration(seconds: 3), (_) {
      unawaited(_pollIncomingCalls());
    });
    unawaited(_pollIncomingCalls());
  }

  void _finishAudioCall() {
    if (!mounted) return;
    setState(() {
      _activeCall = null;
      _screen = _screenBeforeCall;
    });
  }

  void _openLinkedProject() {
    final project = _activeProject;
    if (project == null) return;
    setState(() {
      _selectedBeta1Project = project;
      _screenBeforeBeta1Project = 'chatThread';
      _screen = 'beta1ProjectOverview';
    });
  }

  Future<void> _loadAuthenticatedData() async {
    if (!_session.isAuthenticated) {
      setState(() => _screen = 'login');
      return;
    }
    setState(() => _screen = 'loading');
    try {
      // One serialized barrier protects startup, resume and push navigation.
      // No organization data is restored while target-device or coordinator
      // purge work is being resolved.
      await _runOrganizationLifecycleBarrier();
      final profile = await _repositories.profile();
      final organizationResponse = await _repositories.myOrganizations();
      final organizations = InOneOrganizationList.fromJson(organizationResponse).orgs;
      final workspacePreferences = await _repositories.workspacePreferences();
      Uint8List? avatarBytes;
      Uint8List? coverBytes;
      try {
        avatarBytes = await _loadProtectedImage(profile.avatarAssetId);
      } catch (_) {
        avatarBytes = null;
      }
      if (organizations.isNotEmpty) {
        try {
          coverBytes = await _loadProtectedImage(organizations.first.coverAssetId);
        } catch (_) {
          coverBytes = null;
        }
      }
      var notificationUnreadCount = 0;
      try {
        notificationUnreadCount = await _repositories.notificationUnreadCount();
      } catch (_) {
        // Notification availability must not block an otherwise valid sign-in.
      }
      if (!mounted) return;
      setState(() {
        _profile = profile;
        _profileAvatarBytes = avatarBytes;
        _organizationCoverBytes = coverBytes;
        _workspacePreferences = workspacePreferences;
        _activityEvents = const [];
        _activityCursor = null;
        _activeProject = null;
        _documentOwnerId = profile.userId;
        _wasAuthenticated = true;
        _organizations = organizations;
        _selectedOrganization = organizations.isEmpty ? null : organizations.first;
        _notificationUnreadCount = notificationUnreadCount;
        _notificationRecords = const [];
        _notificationCursor = null;
        _notificationFilter = 'all';
        _notificationRequestGeneration++;
        _notificationsFilterLoading = false;
        _notificationsLoadingMore = false;
        _organizationMemberCount = null;
        _organizationMembers = const [];
        _screen = 'messages';
      });
      if (organizations.isNotEmpty) {
        unawaited(_refreshOrganizationMemberCount(organizations.first));
      }
      await _loadMlsRooms();
      _startIncomingCallPolling();
      unawaited(_loadActivityPage(reset: true));
      if (_pendingPushRoutes.next != null) {
        unawaited(_processPendingPushRoute());
      }
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(_documentOwnerId ?? _session.userId);
        return;
      }
      if (mounted) setState(() => _screen = 'loadError');
    }
  }

  String _formatAdminRequestDate(Object? value) {
    if (value is! int || value < 0) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    final date = DateTime.fromMillisecondsSinceEpoch(value).toLocal();
    return '${date.day.toString().padLeft(2, '0')}.${date.month.toString().padLeft(2, '0')}.${date.year}';
  }

  InOneOrgRequest _parseAdminRequest(Map<String, dynamic> json) {
    final id = json['requestId'];
    final name = json['name'];
    final status = switch (json['status']) {
      'pending' => InOneRequestStatus.pending,
      'approved' => InOneRequestStatus.approved,
      'rejected' => InOneRequestStatus.rejected,
      _ => null,
    };
    if (id is! String || id.isEmpty || name is! String || name.isEmpty || status == null) {
      throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
    }
    return InOneOrgRequest(
      id: id,
      name: name,
      date: _formatAdminRequestDate(json['createdAt']),
      status: status,
    );
  }

  Future<void> _openAdminRequests() async {
    if (!(_profile?.canViewPlatformRequests ?? false)) {
      _notice('Недостаточно прав для просмотра заявок платформы.');
      return;
    }
    setState(() => _screen = 'adminRequestsLoading');
    try {
      final response = await _repositories.organizationRequests();
      final raw = response['requests'];
      if (raw is! List || raw.any((item) => item is! Map<String, dynamic>)) {
        throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
      }
      final requests = raw.cast<Map<String, dynamic>>().map(_parseAdminRequest).toList(growable: false);
      if (!mounted) return;
      setState(() {
        _adminRequests = requests;
        _screen = 'adminRequests';
      });
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(_documentOwnerId ?? _session.userId);
        return;
      }
      if (!mounted) return;
      final failure = _toFailure(error);
      setState(() => _screen = 'adminRequestsError');
      _notice(failure.message ?? 'Не удалось загрузить очередь заявок.');
    }
  }

  Future<void> _openAdminRequest(InOneOrgRequest request) async {
    if (!(_profile?.canViewPlatformRequests ?? false)) return;
    setState(() {
      _selectedAdminRequest = request;
      _screen = 'adminRequestLoading';
    });
    try {
      final response = await _repositories.organizationRequest(request.id);
      final rawRequest = response['request'];
      final rawDocuments = response['documents'];
      if (rawRequest is! Map<String, dynamic> || rawDocuments is! List ||
          rawDocuments.any((item) => item is! Map<String, dynamic>)) {
        throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
      }
      final parsedRequest = _parseAdminRequest(rawRequest);
      final documents = rawDocuments.cast<Map<String, dynamic>>().map((json) {
        final id = json['docId'];
        final kind = json['kind'];
        final size = json['size'];
        final filename = json['filename'];
        final mimeType = json['mimeType'];
        if (id is! String || id.isEmpty || kind is! String || size is! int || size < 0 ||
            filename is! String || filename.isEmpty ||
            mimeType is! String ||
            !const ['application/pdf', 'image/jpeg', 'image/png', 'application/octet-stream'].contains(mimeType)) {
          throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
        }
        final label = switch (kind) {
          'registration' => 'Регистрационный документ',
          'authority' => 'Подтверждение полномочий',
          'other' => 'Другой документ',
          _ => throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false),
        };
        return InOneDocument(
          id: id,
          name: filename,
          typeLabel: '$label · ${(size / 1024).ceil()} КБ',
          mimeType: mimeType,
        );
      }).toList(growable: false);
      if (!mounted) return;
      setState(() {
        _selectedAdminRequest = parsedRequest;
        _adminDocuments = documents;
        _screen = 'adminRequestDetails';
      });
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(_documentOwnerId ?? _session.userId);
        return;
      }
      if (!mounted) return;
      final failure = _toFailure(error);
      setState(() => _screen = 'adminRequestsError');
      _notice(failure.message ?? 'Не удалось загрузить заявку.');
    }
  }

  Future<InOneFailure?> _decideAdminRequest(InOneDecision decision) async {
    final request = _selectedAdminRequest;
    if (request == null || !(_profile?.canDecidePlatformRequests ?? false)) {
      return const InOneFailure(InOneScreenState.error, message: 'Решение доступно только владельцу платформы.');
    }
    try {
      final response = await _repositories.decideOrganizationRequest(
        request.id,
        decision: decision == InOneDecision.approve ? 'approve' : 'reject',
      );
      final expected = decision == InOneDecision.approve ? 'approved' : 'rejected';
      if (response['status'] != expected) {
        throw const ApiException(code: 'invalid_response', statusCode: 200, retryable: false);
      }
      return null;
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(_documentOwnerId ?? _session.userId);
      }
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _openAdminDocument(InOneDocument document) async {
    final request = _selectedAdminRequest;
    final ownerUserId = _documentOwnerId ?? _session.userId;
    if (request == null || ownerUserId == null || !(_profile?.canViewPlatformRequests ?? false)) {
      return const InOneFailure(
        InOneScreenState.error,
        message: 'Документ недоступен для этой учётной записи.',
      );
    }
    try {
      final response = await _repositories.downloadOrganizationRequestDocument(
        request.id,
        document.id,
      );
      final responseType = response.headers['content-type']?.split(';').first.trim().toLowerCase();
      if (document.mimeType != null && responseType != document.mimeType) {
        throw const ApiException(code: 'invalid_download_response', statusCode: 502, retryable: false);
      }
      await _documentStore.save(
        ownerUserId: ownerUserId,
        requestId: request.id,
        documentId: document.id,
        filename: document.name,
        bytes: response.bodyBytes,
      );
      final plaintext = await _documentStore.read(
        ownerUserId: ownerUserId,
        requestId: request.id,
        documentId: document.id,
        filename: document.name,
      );
      if (document.mimeType == 'image/jpeg' || document.mimeType == 'image/png') {
        if (!mounted) return null;
        await showDialog<void>(
          context: context,
          builder: (dialogContext) => Dialog(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(document.name, style: Theme.of(dialogContext).textTheme.titleMedium),
                ),
                Flexible(
                  child: InteractiveViewer(
                    child: Image.memory(
                      Uint8List.fromList(plaintext),
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => const Center(
                        child: Text('Не удалось отобразить изображение.'),
                      ),
                    ),
                  ),
                ),
                TextButton(
                  onPressed: () => Navigator.of(dialogContext).pop(),
                  child: const Text('Закрыть'),
                ),
              ],
            ),
          ),
        );
      } else {
        await _openNativeDocument(request.id, document, plaintext);
      }
      if (mounted) _notice('Документ открыт из зашифрованного локального хранилища.');
      return null;
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(ownerUserId);
      }
      return _toFailure(error);
    }
  }


  Future<InOneFailure?> _startEmailRegistration(String email) async {
    _registrationEmail = email.trim();
    return _runApi(() => _session.startEmailRegistration(_registrationEmail));
  }

  Future<InOneFailure?> _confirmEmailRegistration(String code) async {
    try {
      await _session.confirmEmailRegistration(
        email: _registrationEmail,
        code: code,
      );
      // The one-time registration ticket remains inside InOneSession.
      return null;
    } catch (error) {
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _createAccount(
    String nickname,
    String password,
    String phone,
  ) async {
    if (_registrationEmail.isEmpty) {
      return const InOneFailure(
        InOneScreenState.error,
        message: 'Сначала подтвердите адрес электронной почты.',
      );
    }
    return _runApi(() => _session.registerAccount(
          email: _registrationEmail,
          password: password,
          nickname: nickname,
          phone: phone,
        ));
  }

  Future<InOneFailure?> _logout() async {
    final ownerUserId = _documentOwnerId ?? _profile?.userId ?? _session.userId;

    // Establish and complete the durable document purge before clearing the
    // authenticated identity. If journaling or deletion fails, keep the session
    // available so the owner ID remains recoverable and logout can be retried.
    try {
      if (ownerUserId != null) {
        await _documentStore.purgeAccountWithRetry(ownerUserId);
        if (_volatileDocumentPurgeOwner == ownerUserId) {
          _volatileDocumentPurgeOwner = null;
        }
      }
      await _clearDocumentPreviewCache();
    } catch (error) {
      if (ownerUserId != null) _volatileDocumentPurgeOwner = ownerUserId;
      return _toFailure(error);
    }

    InOneFailure? failure;
    _manualLogoutInProgress = true;
    try {
      try {
        await _pushLifecycle?.unregisterBeforeLogout();
      } catch (_) {
        // Continue: local logout must not be blocked by push-service availability.
      }
      try {
        await _session.logout();
      } catch (error) {
        failure = _toFailure(error);
      }
    } finally {
      _manualLogoutInProgress = false;
    }
    return failure;
  }

  void _finishLogout() {
    setState(() {
      _profile = null;
      _documentOwnerId = null;
      _wasAuthenticated = false;
      _selectedAdminRequest = null;
      _adminRequests = const [];
      _adminDocuments = const [];
      _organizations = const [];
      _selectedOrganization = null;
      _organizationMemberCount = null;
      _organizationMembers = const [];
      _systemStatus = null;
      _registrationEmail = '';
      _pendingPushRoutes.clear();
      _activeMlsRoomId = null;
      _activeMlsRoomName = '';
      _activeMlsThread = const [];
      _mlsChats = const [];
      _notificationRecords = const [];
      _notificationCursor = null;
      _notificationFilter = 'all';
      _notificationRequestGeneration++;
      _notificationsFilterLoading = false;
      _notificationUnreadCount = 0;
      _notificationsLoadingMore = false;
      _messagesLoading = false;
      _messagesError = null;
      _screen = 'login';
    });
  }

  void _notice(String message) {
    _messengerKey.currentState?.showSnackBar(SnackBar(content: Text(message)));
  }

  InOneUserProfile get _userProfile {
    final profile = _profile!;
    return InOneUserProfile(
      name: profile.nickname?.isNotEmpty == true
          ? profile.nickname!
          : (profile.email ?? 'Пользователь'),
      handle: profile.email ?? 'Аккаунт InOne',
      myTasks: '—',
      activity: '—',
      projects: '—',
      verified: profile.verificationLevel > 0,
      avatar: _profileAvatarBytes == null ? null : MemoryImage(_profileAvatarBytes!),
    );
  }

  InOneWorkspaceSummary get _workspaceSummary => InOneWorkspaceSummary(
        name: _selectedOrganization?.name ?? 'Личное пространство',
        activeProjects: null,
        tasksDue: null,
        teamMembers: _organizationMemberCount,
        activeGroups: _messagesLoading || _messagesError != null
            ? null
            : _mlsChats.where((chat) => chat.kind == InOneChatKind.group).length,
        hasUnread: _notificationUnreadCount > 0,
        projectsCaption: '',
      );

  InOneOrgProfile get _organizationProfile {
    final org = _selectedOrganization!;
    return InOneOrgProfile(
      name: org.name,
      subtitle: '${org.role} · ${org.status}',
      members: _organizationMemberCount,
      organizationMembers: _organizationMembers
          .map((member) => (userId: member.userId, role: member.role))
          .toList(growable: false),
      currentUserId: _session.userId,
      canAddMembers: org.role == 'owner' || org.role == 'admin',
      canChangeMemberRoles: org.role == 'owner',
      removableMemberIds: _organizationMembers
          .where((member) => member.userId != _session.userId &&
              (org.role == 'owner' || (org.role == 'admin' && member.role == 'member')))
          .map((member) => member.userId)
          .toSet(),
      projects: null,
      teams: null,
      about: null,
      verified: false,
      cover: _organizationCoverBytes == null ? null : MemoryImage(_organizationCoverBytes!),
    );
  }

  Future<String?> _promptMlsInvitee({
    String title = 'Новый защищённый чат',
    String actionLabel = 'Создать',
  }) async {
    final controller = TextEditingController();
    try {
      return await showDialog<String>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(title),
          content: TextField(
            controller: controller,
            autofocus: true,
            autocorrect: false,
            decoration: const InputDecoration(
              labelText: 'ID пользователя',
              hintText: '@user:inone.test',
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(),
              child: const Text('Отмена'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(controller.text.trim()),
              child: Text(actionLabel),
            ),
          ],
        ),
      );
    } finally {
      controller.dispose();
    }
  }

  Future<void> _discoverPublicRooms() async {
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => InOneGroupSearchScreen(
          onBack: () => Navigator.of(context).pop(),
          onSearch: _repositories.searchPublicRooms,
          onJoin: _repositories.joinPublicRoom,
          onJoined: _loadMlsRooms,
          errorMessage: (error) => _toFailure(error).message ??
              'Не удалось выполнить операцию. Повторите попытку.',
        ),
      ),
    );
  }

  VoidCallback? get _createMlsRoomAction {
    if (!_session.hasNativeMlsSession) return null;
    return () => unawaited(_createMlsRoomAndInvite());
  }

  Future<void> _createMlsRoomAndInviteUser(String userId) async {
    try {
      await _createMlsRoomForInvitee(userId);
    } catch (error) {
      if (!mounted) return;
      _notice(
        _toFailure(error).message ??
            'Не удалось открыть защищённый чат. Повторите попытку.',
      );
    }
  }

  Future<void> _createMlsRoomAndInvite() async {
    if (!_session.hasNativeMlsSession) {
      _notice('Нативная MLS-сессия недоступна.');
      return;
    }
    await Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => InOneGroupCreateScreen(
          onBack: () => Navigator.of(context).pop(),
          onCreate: _createMlsRoomForInvitee,
          errorMessage: (error) => _toFailure(error).message ??
              'Не удалось создать защищённую группу. Повторите попытку.',
        ),
      ),
    );
  }

  Future<bool> _createMlsRoomForInvitee(String invitee) async {
    if (!_session.hasNativeMlsSession) {
      throw StateError('Нативная MLS-сессия недоступна.');
    }
    final normalizedInvitee = invitee.trim();
    if (normalizedInvitee.isEmpty || normalizedInvitee.length > 255) {
      throw ArgumentError.value(invitee, 'invitee');
    }
    await _session.ensureMlsKeyPackages(10);
    final random = math.Random.secure();
    final suffix = List<int>.generate(16, (_) => random.nextInt(256))
        .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
        .join();
    final roomId = '!$suffix:inone.test';
    await _session.createMlsRoom(roomId);
    try {
      await _session.inviteMlsMember(roomId, normalizedInvitee);
    } catch (error) {
      await _loadMlsRooms();
      if (mounted) {
        _notice('Защищённая группа создана, но приглашение не отправлено: $error. Откройте параметры группы, чтобы повторить приглашение.');
      }
      return true;
    }
    await _loadMlsRooms();
    if (mounted) {
      _notice('Защищённая группа создана. MLS-приглашение отправлено.');
    }
    return true;
  }

  Future<void> _loadMlsRooms({bool synchronize = true}) async {
    if (_organizationPurgeBlocked) {
      if (mounted) {
        setState(() {
          _mlsChats = const [];
          _messagesLoading = false;
          _messagesError =
              'Доступ к локальным данным организации заблокирован до безопасной очистки.';
        });
      }
      return;
    }
    if (mounted) {
      setState(() {
        _messagesLoading = true;
        _messagesError = null;
      });
    }
    try {
      // Authorization is refreshed before touching local history or outbox.
      final rows = (await _repositories.myRooms()).rooms;
      if (_session.hasNativeMlsSession) {
        final authorizedRoomIds = rows.map((room) => room.roomId).toSet();
        final localRoomIds = await _session.localMlsRoomIds();
        final roomsAwaitingPurge = localRoomIds
            .where((roomId) => !authorizedRoomIds.contains(roomId))
            .toList(growable: false);
        if (roomsAwaitingPurge.isNotEmpty) {
          // Do not sync, flush or render stale organization data until the
          // native scoped-purge operation has removed every unauthorized room.
          throw const ApiException(
            code: 'organization_purge_pending',
            statusCode: 503,
            retryable: false,
          );
        }
        if (synchronize) {
          try {
            await _session.syncMlsMessages();
          } catch (error) {
            _notice('Серверная синхронизация недоступна: $error');
          }
          try {
            await _session.flushMlsOutbox();
          } catch (error) {
            _notice('Исходящие MLS-сообщения останутся в защищённой очереди: $error');
          }
        }
      }

      final chats = <InOneChatPreview>[];
      for (final row in rows) {
        String? lastMessage;
        if (_session.hasNativeMlsSession) {
          final messages = await _session.loadMlsRoomHistory(row.roomId);
          final pendingOutgoing = await _session.pendingMlsOutbox(row.roomId);
          for (final message in messages) {
            if (message.text != null) {
              lastMessage = message.text;
            } else if (message.isAttachment) {
              lastMessage = '📎 ${message.name ?? 'Вложение'}';
            }
          }
          if (pendingOutgoing.isNotEmpty) {
            lastMessage = pendingOutgoing.last.text ?? '📎 Вложение в очереди';
          }
        }
        final kind = mapInOneRoomKind(row.kind);
        chats.add(InOneChatPreview(
          id: row.roomId,
          name: row.displayName,
          lastMessage: lastMessage,
          time: '—',
          kind: kind,
        ));
      }
      if (!mounted) return;
      setState(() {
        _mlsChats = chats;
        _messagesLoading = false;
        _messagesError = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _messagesLoading = false;
        _messagesError = error is ApiException &&
                error.code == 'organization_purge_pending'
            ? 'Доступ к локальным данным организации заблокирован до завершения безопасной очистки.'
            : 'Не удалось загрузить список комнат: $error';
      });
    }
  }

  Future<void> _markMlsRoomReadAfterPersistence(
    String roomId,
    List<MlsIncomingMessage> persistedMessages,
  ) async {
    final prefix = String.fromCharCode(36);
    final sequences = persistedMessages
        .where((message) => message.isReadable)
        .map((message) {
          final eventId = message.eventId;
          if (!eventId.startsWith(prefix)) return null;
          return int.tryParse(eventId.substring(1));
        })
        .whereType<int>()
        .toList(growable: false);
    if (sequences.isEmpty) return;
    final latest = sequences.reduce((a, b) => a > b ? a : b);
    try {
      await _repositories.markRoomRead(roomId, prefix + latest.toString());
    } catch (error) {
      _notice('История сохранена, но отметку прочтения не удалось отправить: ${_toFailure(error).message}');
    }
  }

  Future<void> _openMlsChat(InOneChatPreview chat) async {
    if (!_session.hasNativeMlsSession) {
      _notice('Нативная MLS-сессия недоступна. Переписка не открыта.');
      return;
    }
    try {
      try {
        await _session.syncMlsMessages();
      } catch (error) {
        _notice('Показываю локальную историю комнаты; синхронизация повторится позже: $error');
      }
      try {
        await _session.flushMlsOutbox();
      } catch (error) {
        _notice('Исходящие сообщения остаются в защищённой очереди: $error');
      }
      final epoch = await _session.mlsLocalEpoch(chat.id);
      if (epoch == null) {
        _notice('Для этой комнаты ещё не получен MLS Welcome. Сообщения не открыты.');
        return;
      }
      final messages = await _session.loadMlsRoomHistory(chat.id);
      InOneProject? linkedProject;
      try {
        linkedProject = await _repositories.linkedProjectForRoom(chat.id);
      } catch (_) {
        linkedProject = null;
      }
      await _markMlsRoomReadAfterPersistence(chat.id, messages);
      final pending = await _session.pendingMlsOutbox(chat.id);
      final items = messages.map((message) => message.isAttachment
          ? InOneThreadItem(
              kind: InOneThreadItemKind.file,
              fileId: message.fileId,
              fileLabel: message.name ?? 'Вложение',
              text: '${message.size ?? 0} bytes · ${message.mimeType ?? 'file'}',
              mine: message.mine,
              meta: 'MLS · epoch $epoch',
            )
          : InOneThreadItem(
              kind: InOneThreadItemKind.text,
              text: message.text ?? 'Не удалось расшифровать сообщение',
              mine: message.mine,
              meta: message.isReadable ? 'MLS · epoch $epoch' : 'Не расшифровано',
            )).toList();
      items.addAll(pending.map((message) => message.kind == 'attachment'
          ? InOneThreadItem(
              kind: InOneThreadItemKind.file,
              fileId: message.fileId,
              fileLabel: message.name ?? 'Вложение',
              text: '${message.size ?? 0} bytes · ${message.mimeType ?? 'file'}',
              mine: true,
              meta: 'В очереди · защищено SQLCipher',
            )
          : InOneThreadItem(
              kind: InOneThreadItemKind.text,
              text: message.text ?? 'Исходящее MLS-сообщение',
              mine: true,
              meta: 'В очереди · защищено SQLCipher',
            )));
      if (!mounted) return;
      setState(() {
        _activeMlsRoomId = chat.id;
        _activeMlsRoomName = chat.name;
        _activeProject = linkedProject;
        _activeMlsThread = items;
        _screen = 'chatThread';
      });
    } catch (error) {
      _notice('Не удалось открыть MLS-комнату: $error');
    }
  }

  Future<bool> _sendMlsMessage(String plaintext) async {
    final roomId = _activeMlsRoomId;
    if (roomId == null || plaintext.trim().isEmpty) return false;
    var enqueuedLocally = false;
    try {
      // Commit to SQLCipher before network I/O. Once this succeeds, the composer
      // must clear even if the server is temporarily unavailable; otherwise a
      // second tap could enqueue a duplicate copy of the same text.
      await _session.enqueueMlsText(roomId, plaintext);
      enqueuedLocally = true;
      if (mounted) {
        setState(() {
          _activeMlsThread = [
            ..._activeMlsThread,
            InOneThreadItem(
              kind: InOneThreadItemKind.text,
              text: plaintext,
              mine: true,
              meta: 'Сохранено в зашифрованной очереди',
            ),
          ];
          _mlsChats = _mlsChats.map((chat) => chat.id == roomId
              ? InOneChatPreview(
                  id: chat.id,
                  name: chat.name,
                  lastMessage: plaintext,
                  time: chat.time,
                  kind: chat.kind,
                  unread: chat.unread,
                  initials: chat.initials,
                )
              : chat).toList(growable: false);
        });
      }
      await _session.flushMlsOutbox();
      final queued = await _session.mlsOutboxLength();
      if (queued == 0) {
        await _refreshActiveMlsChat();
      } else {
        _notice('Сообщение сохранено в зашифрованной очереди и будет отправлено после восстановления связи.');
      }
      return true;
    } catch (error) {
      if (enqueuedLocally) {
        _notice('Сообщение уже сохранено в SQLCipher. Отправка будет повторена при следующей синхронизации: $error');
        return true;
      }
      _notice('Не удалось сохранить сообщение в зашифрованную очередь: $error');
      return false;
    }
  }

  String _newMlsClientMessageId() {
    final random = math.Random.secure();
    return List<int>.generate(16, (_) => random.nextInt(256))
        .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
        .join();
  }

  String _attachmentMimeType(String name) {
    final extension = name.split('.').last.toLowerCase();
    return switch (extension) {
      'pdf' => 'application/pdf',
      'png' => 'image/png',
      'jpg' || 'jpeg' => 'image/jpeg',
      'gif' => 'image/gif',
      'webp' => 'image/webp',
      'txt' => 'text/plain',
      'csv' => 'text/csv',
      'json' => 'application/json',
      'zip' => 'application/zip',
      'doc' => 'application/msword',
      'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'xls' => 'application/vnd.ms-excel',
      'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      _ => 'application/octet-stream',
    };
  }

  Future<void> _pickAndSendMlsAttachment() async {
    final roomId = _activeMlsRoomId;
    if (roomId == null || !_session.hasNativeMlsSession) return;
    try {
      final result = await FilePicker.pickFiles(
        type: FileType.any,
        allowMultiple: false,
        withData: true,
      );
      if (result == null || result.files.isEmpty) return;
      final selected = result.files.single;
      const maximumBytes = 50 * 1024 * 1024 - 16;
      if (selected.size <= 0 || selected.size > maximumBytes) {
        _notice('Размер вложения должен быть от 1 байта до 50 МиБ.');
        return;
      }
      final safeName = selected.name
          .replaceAll(RegExp(r'[/\\\x00-\x1F]'), '_');
      if (safeName.isEmpty) {
        _notice('У файла недопустимое имя.');
        return;
      }
      final displayName = safeName.length > 255 ? safeName.substring(0, 255) : safeName;
      final bytes = selected.bytes;
      if (bytes == null || bytes.isEmpty) {
        _notice('Не удалось прочитать выбранный файл. Выберите его повторно.');
        return;
      }
      try {
        if (bytes.isEmpty || bytes.length > maximumBytes) {
          _notice('Файл пустой или превышает допустимый размер.');
          return;
        }
        final clientMessageId = _newMlsClientMessageId();
        await _session.sendMlsAttachment(
          roomId,
          displayName,
          _attachmentMimeType(displayName),
          bytes,
          clientMessageId,
        );
        await _refreshActiveMlsChat();
        if (mounted) _notice('Вложение отправлено через MLS.');
      } finally {
        // The native FFI also zeroizes its owned copy after AES-GCM encryption.
        bytes.fillRange(0, bytes.length, 0);
      }
    } catch (error) {
      _notice('Не удалось отправить зашифрованное вложение: $error');
    }
  }

  Future<void> _downloadMlsAttachment(String fileId) async {
    try {
      String? rawName;
      for (final item in _activeMlsThread) {
        if (item.fileId == fileId) {
          rawName = item.fileLabel;
          break;
        }
      }
      final bytes = await _session.downloadMlsAttachment(fileId);
      try {
        final safeName = (rawName ?? 'attachment')
            .replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_');
        final savedPath = await FilePicker.saveFile(
          dialogTitle: 'Сохранить расшифрованное вложение',
          fileName: safeName,
          bytes: bytes,
        );
        if (savedPath != null && mounted) {
          _notice('Расшифрованное вложение сохранено: $savedPath');
        }
      } finally {
        bytes.fillRange(0, bytes.length, 0);
      }
    } catch (error) {
      _notice('Не удалось получить вложение: $error');
    }
  }

  Future<void> _changeRoomMemberRole(String roomId, String memberId, String role) async {
    final roleLabel = role == 'admin' ? 'администратором' : 'участником';
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Изменить роль?'),
        content: Text('Назначить участника $memberId: $roleLabel?'),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Отмена')),
          FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Подтвердить')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await _repositories.updateRoomMemberRole(roomId, userId: memberId, role: role);
      if (!mounted) return;
      _notice('Роль участника обновлена на сервере.');
    } catch (error) {
      if (mounted) _notice('Не удалось изменить роль: ${_toFailure(error).message}');
    }
  }

  Future<void> _approveRoomJoinRequest(String roomId, String userId) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Одобрить заявку?'),
        content: Text(
          'Пользователь $userId будет добавлен в защищённую MLS-группу. '
          'Каждое его устройство получит Welcome после подтверждения Commit.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: const Text('Отмена')),
          FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: const Text('Одобрить')),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await _session.approveMlsJoinRequest(roomId, userId);
      if (!mounted) return;
      _notice('Заявка одобрена: MLS Commit подтверждён, Welcome поставлен на доставку.');
    } catch (error) {
      if (mounted) _notice('Не удалось одобрить заявку: ${_toFailure(error).message}');
    }
  }

  Future<void> _showRoomJoinRequests(String roomId) async {
    List<InOneRoomJoinRequest> requests;
    try {
      requests = await _repositories.roomJoinRequests(roomId);
    } catch (error) {
      if (mounted) _notice('Не удалось загрузить заявки: ${_toFailure(error).message}');
      return;
    }
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Заявки на вступление'),
          content: SizedBox(
            width: 420,
            height: 360,
            child: requests.isEmpty
                ? const Text('Новых заявок нет.')
                : ListView(
                    shrinkWrap: true,
                    children: [
                      for (final request in requests)
                        ListTile(
                          dense: true,
                          title: Text(request.userId, maxLines: 1, overflow: TextOverflow.ellipsis),
                          subtitle: Text('Заявка: ${DateTime.fromMillisecondsSinceEpoch(request.createdAt).toLocal()}'),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                tooltip: 'Одобрить через MLS',
                                icon: const Icon(Icons.check_circle_outline),
                                onPressed: () async {
                                  await _approveRoomJoinRequest(roomId, request.userId);
                                  if (!dialogContext.mounted) return;
                                  try {
                                    final refreshed = await _repositories.roomJoinRequests(roomId);
                                    setDialogState(() => requests = refreshed);
                                  } catch (_) {
                                    // Keep the current list visible; the next open reloads server state.
                                  }
                                },
                              ),
                              IconButton(
                                tooltip: 'Отклонить заявку',
                                icon: const Icon(Icons.close),
                                onPressed: () async {
                                  try {
                                    await _repositories.rejectRoomJoinRequest(roomId, request.userId);
                                    if (!dialogContext.mounted) return;
                                    setDialogState(() {
                                      requests = requests.where((item) => item.userId != request.userId).toList(growable: false);
                                    });
                                  } catch (error) {
                                    if (dialogContext.mounted) {
                                      ScaffoldMessenger.of(dialogContext).showSnackBar(
                                        SnackBar(content: Text('Не удалось отклонить заявку: ${_toFailure(error).message}')),
                                      );
                                    }
                                  }
                                },
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Закрыть')),
          ],
        ),
      ),
    );
  }

  Future<void> _editRoomMemberCapabilities(String roomId, String memberId, List<String> currentCapabilities) async {
    const labels = <String, String>{
      'invite_members': 'Приглашать участников',
      'remove_members': 'Удалять участников',
      'send_messages': 'Отправлять сообщения',
      'send_stickers_gifs': 'Стикеры и GIF',
      'forward_messages': 'Пересылать сообщения',
      'edit_own_messages': 'Редактировать свои сообщения',
      'delete_own_messages': 'Удалять свои сообщения',
      'delete_any_messages': 'Удалять чужие сообщения',
      'edit_group_name': 'Менять название группы',
      'edit_group_appearance': 'Менять оформление группы',
      'edit_group_settings': 'Менять настройки группы',
    };
    final selected = currentCapabilities.toSet();
    var saving = false;
    String? errorMessage;
    final saved = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Права участника'),
          content: SizedBox(
            width: 420,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (final entry in labels.entries)
                    CheckboxListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: Text(entry.value),
                      value: selected.contains(entry.key),
                      onChanged: saving ? null : (checked) {
                        setDialogState(() {
                          if (checked == true) { selected.add(entry.key); }
                          else { selected.remove(entry.key); }
                        });
                      },
                    ),
                  if (errorMessage != null)
                    Text(errorMessage!, style: const TextStyle(color: Colors.red)),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: saving ? null : () => Navigator.of(dialogContext).pop(false),
              child: const Text('Отмена'),
            ),
            FilledButton(
              onPressed: saving ? null : () async {
                setDialogState(() { saving = true; errorMessage = null; });
                try {
                  await _repositories.updateRoomMemberCapabilities(
                    roomId, userId: memberId, capabilities: selected.toList(growable: false),
                  );
                  if (dialogContext.mounted) Navigator.of(dialogContext).pop(true);
                } catch (error) {
                  if (dialogContext.mounted) setDialogState(() => errorMessage = _toFailure(error).message);
                } finally {
                  if (dialogContext.mounted) setDialogState(() => saving = false);
                }
              },
              child: const Text('Сохранить права'),
            ),
          ],
        ),
      ),
    );
    if (saved == true && mounted) {
      _notice('Права участника обновлены на сервере.');
    }
  }

  Future<void> _removeMlsRoomMember(String roomId, String memberId) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Удалить участника из группы?'),
        content: Text(
          'Все устройства пользователя $memberId будут удалены из MLS-группы. '
          'После подтверждённого Commit участник потеряет доступ к новым сообщениям.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Отмена'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Удалить'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await _session.removeMlsMember(roomId, memberId);
      if (!mounted) return;
      _notice('Участник удалён из защищённой группы. MLS Commit подтверждён.');
    } catch (error) {
      if (mounted) {
        _notice('Не удалось удалить участника: ${_toFailure(error).message}');
      }
    }
  }

  Future<void> _inviteMlsRoomMember(String roomId) async {
    if (!_session.hasNativeMlsSession) {
      throw StateError('Нативная MLS-сессия недоступна.');
    }
    final invitee = await _promptMlsInvitee(
      title: 'Пригласить в группу',
      actionLabel: 'Пригласить',
    );
    if (invitee == null || invitee.trim().isEmpty) return;
    await _session.inviteMlsMember(roomId, invitee.trim());
    await _refreshActiveMlsChat();
    if (mounted) {
      _notice('MLS-приглашение отправлено. Новый участник получит доступ после обработки защищённого приглашения.');
    }
  }

  Future<void> _saveMlsRoomSettings(
    String roomId,
    String? name,
    String? visibility,
    String? joinPolicy,
  ) async {
    await _repositories.updateRoomSettings(
      roomId,
      name: name,
      visibility: visibility,
      joinPolicy: joinPolicy,
    );
    if (name != null && mounted) {
      setState(() {
        _activeMlsRoomName = name;
        _mlsChats = _mlsChats.map((chat) => chat.id == roomId
            ? InOneChatPreview(
                id: chat.id,
                name: name,
                lastMessage: chat.lastMessage,
                time: chat.time,
                kind: chat.kind,
                unread: chat.unread,
                initials: chat.initials,
              )
            : chat).toList(growable: false);
      });
    }
    if (mounted) _notice('Настройки группы обновлены на сервере.');
  }

  Future<void> _showMlsRoomDetails() async {
    final roomId = _activeMlsRoomId;
    if (roomId == null) return;
    try {
      final details = await _repositories.roomDetails(roomId);
      if (!mounted) return;
      await Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => InOneGroupDetailsScreen(
            details: details,
            currentUserId: _session.userId,
            nativeMlsAvailable: _session.hasNativeMlsSession,
            onBack: () => Navigator.of(context).pop(),
            onReload: () => _repositories.roomDetails(roomId),
            onSaveSettings: (name, visibility, joinPolicy) =>
                _saveMlsRoomSettings(roomId, name, visibility, joinPolicy),
            onChangeRole: (memberId, role) =>
                _changeRoomMemberRole(roomId, memberId, role),
            onEditCapabilities: (memberId, capabilities) =>
                _editRoomMemberCapabilities(roomId, memberId, capabilities),
            onRemoveMember: (memberId) =>
                _removeMlsRoomMember(roomId, memberId),
            onInviteMember: () => _inviteMlsRoomMember(roomId),
            onJoinRequests: () => _showRoomJoinRequests(roomId),
            errorMessage: (error) => _toFailure(error).message ??
                'Не удалось выполнить операцию. Повторите попытку.',
          ),
        ),
      );
    } catch (error) {
      if (mounted) {
        _notice('Не удалось загрузить параметры группы: ${_toFailure(error).message}');
      }
    }
  }

  Future<void> _refreshActiveMlsChat() async {
    final roomId = _activeMlsRoomId;
    if (roomId == null) return;
    try {
      try {
        await _session.syncMlsMessages();
      } catch (error) {
        _notice('Показываю локальную историю; серверная синхронизация повторится позже: $error');
      }
      try {
        await _session.flushMlsOutbox();
      } catch (error) {
        _notice('Очередь MLS сохранена до восстановления связи: $error');
      }
      final messages = await _session.loadMlsRoomHistory(roomId);
      await _markMlsRoomReadAfterPersistence(roomId, messages);
      final pending = await _session.pendingMlsOutbox(roomId);
      if (!mounted) return;
      setState(() {
        _activeMlsThread = [
          ...messages.map((message) => message.isAttachment
              ? InOneThreadItem(
                  kind: InOneThreadItemKind.file,
                  fileId: message.fileId,
                  fileLabel: message.name ?? 'Вложение',
                  text: '${message.size ?? 0} bytes · ${message.mimeType ?? 'file'}',
                  mine: message.mine,
                  meta: 'MLS',
                )
              : InOneThreadItem(
                  kind: InOneThreadItemKind.text,
                  text: message.text ?? 'Не удалось расшифровать сообщение',
                  mine: message.mine,
                  meta: message.isReadable ? 'MLS' : 'Не расшифровано',
                )),
          ...pending.map((message) => message.kind == 'attachment'
              ? InOneThreadItem(
                  kind: InOneThreadItemKind.file,
                  fileId: message.fileId,
                  fileLabel: message.name ?? 'Вложение',
                  text: '${message.size ?? 0} bytes · ${message.mimeType ?? 'file'}',
                  mine: true,
                  meta: 'В очереди · защищено SQLCipher',
                )
              : InOneThreadItem(
                  kind: InOneThreadItemKind.text,
                  text: message.text ?? 'Исходящее MLS-сообщение',
                  mine: true,
                  meta: 'В очереди · защищено SQLCipher',
                )),
        ];
      });
    } catch (error) {
      _notice('Синхронизация MLS не выполнена: $error');
    }
  }

  Future<void> _openNotifications() async {
    if (!_session.isAuthenticated) return;
    final ownerUserId = _session.userId;
    final generation = ++_notificationRequestGeneration;
    setState(() {
      _screen = 'notificationsLoading';
      _notificationFilter = 'all';
      _notificationsFilterLoading = false;
    });
    try {
      final page = await _repositories.notifications(filter: 'all');
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId
          || generation != _notificationRequestGeneration) return;
      setState(() {
        _notificationRecords = page.items;
        _notificationCursor = page.nextCursor;
        _notificationUnreadCount = page.unreadCount;
        _notificationsLoadingMore = false;
        _screen = 'notifications';
      });
    } catch (error) {
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId
          || generation != _notificationRequestGeneration) return;
      setState(() => _screen = 'notificationsError');
      _notice(_toFailure(error).message ?? 'Не удалось загрузить уведомления.');
    }
  }

  Future<void> _changeNotificationFilter(int index) async {
    const filters = ['all', 'unread', 'mentions'];
    if (index < 0 || index >= filters.length || !_session.isAuthenticated) return;
    final filter = filters[index];
    if (filter == _notificationFilter) return;
    final ownerUserId = _session.userId;
    final generation = ++_notificationRequestGeneration;
    setState(() {
      _notificationFilter = filter;
      _notificationCursor = null;
      _notificationsFilterLoading = true;
      _notificationsLoadingMore = false;
    });
    try {
      final page = await _repositories.notifications(filter: filter);
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId
          || generation != _notificationRequestGeneration) return;
      setState(() {
        _notificationRecords = page.items;
        _notificationCursor = page.nextCursor;
        _notificationUnreadCount = page.unreadCount;
        _notificationsFilterLoading = false;
      });
    } catch (error) {
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId
          || generation != _notificationRequestGeneration) return;
      setState(() => _notificationsFilterLoading = false);
      _notice(_toFailure(error).message ?? 'Не удалось применить фильтр уведомлений.');
    }
  }

  Future<void> _loadMoreNotifications() async {
    final cursor = _notificationCursor;
    final ownerUserId = _session.userId;
    final generation = _notificationRequestGeneration;
    final filter = _notificationFilter;
    if (!_session.isAuthenticated || cursor == null || _notificationsLoadingMore
        || _notificationsFilterLoading) return;
    setState(() => _notificationsLoadingMore = true);
    try {
      final page = await _repositories.notifications(filter: filter, cursor: cursor);
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId
          || generation != _notificationRequestGeneration || filter != _notificationFilter) return;
      setState(() {
        _notificationRecords = [..._notificationRecords, ...page.items];
        _notificationCursor = page.nextCursor;
        _notificationUnreadCount = page.unreadCount;
        _notificationsLoadingMore = false;
      });
    } catch (error) {
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId
          || generation != _notificationRequestGeneration) return;
      setState(() => _notificationsLoadingMore = false);
      _notice(_toFailure(error).message ?? 'Не удалось загрузить следующие уведомления.');
    }
  }

  String _notificationTimeAgo(DateTime createdAt) {
    final elapsed = DateTime.now().toUtc().difference(createdAt.toUtc());
    if (elapsed.isNegative || elapsed.inMinutes < 1) return 'now';
    if (elapsed.inMinutes < 60) return '${elapsed.inMinutes}m ago';
    if (elapsed.inHours < 24) return '${elapsed.inHours}h ago';
    if (elapsed.inDays < 7) return '${elapsed.inDays}d ago';
    return '${createdAt.day.toString().padLeft(2, '0')}.${createdAt.month.toString().padLeft(2, '0')}.${createdAt.year}';
  }

  List<InOneNotificationItem> get _notificationItems =>
      _notificationRecords.map((record) => InOneNotificationItem(
        id: record.id,
        title: record.title,
        body: record.body,
        timeAgo: _notificationTimeAgo(record.createdAt),
        kind: InOneNotificationKind.message,
        unread: record.unread,
        mention: record.mention,
      )).toList(growable: false);

  Future<void> _openNotification(InOneNotificationItem item) async {
    InOneNotificationRecord? found;
    for (final candidate in _notificationRecords) {
      if (candidate.id == item.id) {
        found = candidate;
        break;
      }
    }
    final record = found;
    if (record == null || !_session.isAuthenticated) return;
    final ownerUserId = _session.userId;

    try {
      final readAt = await _repositories.markNotificationRead(record.id);
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId) return;
      if (mounted) {
        setState(() {
          _notificationUnreadCount = _notificationUnreadCount > 0
              ? _notificationUnreadCount - (record.unread ? 1 : 0)
              : 0;
          _notificationRecords = _notificationRecords.map((candidate) =>
            candidate.id != record.id
                ? candidate
                : InOneNotificationRecord(
                    id: candidate.id,
                    type: candidate.type,
                    title: candidate.title,
                    body: candidate.body,
                    createdAt: candidate.createdAt,
                    readAt: DateTime.parse(readAt).toUtc(),
                    mention: candidate.mention,
                    target: candidate.target,
                    icon: candidate.icon,
                  )).toList(growable: false);
        });
      }
    } catch (error) {
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId) return;
      _notice('Не удалось отметить уведомление прочитанным: ${_toFailure(error).message}');
    }

    if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId) return;
    if (record.target.type != 'room') {
      _notice('Этот тип уведомления пока не поддерживает переход.');
      return;
    }
    if (!_session.hasNativeMlsSession) {
      _notice('Для безопасного открытия комнаты требуется активная нативная MLS-сессия.');
      return;
    }
    InOneChatPreview? findTargetChat() {
      for (final candidate in _mlsChats) {
        if (candidate.id == record.target.id) return candidate;
      }
      return null;
    }
    var chat = findTargetChat();
    if (chat == null) {
      await _loadMlsRooms(synchronize: false);
      if (!mounted || !_session.isAuthenticated || _session.userId != ownerUserId) return;
      chat = findTargetChat();
    }
    if (chat == null) {
      _notice('Комната больше недоступна или не входит в список ваших комнат.');
      return;
    }
    await _openMlsChat(chat);
  }

  Future<void> _openPushSettings() async {
    final lifecycle = _pushLifecycle;
    if (lifecycle == null) {
      _notice('Настройки push-уведомлений доступны на Android и iOS.');
      return;
    }
    setState(() => _screen = 'pushSettingsLoading');
    try {
      await lifecycle.waitForPreferenceReady();
      final devices = await _repositories.myDevices();
      final deviceId = _session.deviceId;
      InOneDevice? current;
      for (final device in devices) {
        if (device.deviceId == deviceId && !device.revoked) {
          current = device;
          break;
        }
      }
      if (!mounted) return;
      setState(() {
        _pushSettingsEnabled = lifecycle.notificationsEnabled;
        _pushSettingsRegistered = current?.pushRegistered;
        _screen = 'pushSettings';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _screen = 'pushSettingsError');
      _notice(_toFailure(error).message ?? 'Не удалось загрузить настройки уведомлений.');
    }
  }

  Future<void> _refreshPushSettingsRegistration() async {
    final devices = await _repositories.myDevices();
    final deviceId = _session.deviceId;
    InOneDevice? current;
    for (final device in devices) {
      if (device.deviceId == deviceId && !device.revoked) {
        current = device;
        break;
      }
    }
    if (mounted) setState(() => _pushSettingsRegistered = current?.pushRegistered);
  }

  Future<InOneFailure?> _enablePushNotifications(InOnePushProvider provider) async {
    if (provider != InOnePushProvider.fcm) {
      return const InOneFailure(
        InOneScreenState.error,
        message: 'Этот поставщик уведомлений не поддерживается.',
      );
    }
    final lifecycle = _pushLifecycle;
    if (lifecycle == null) {
      return const InOneFailure(
        InOneScreenState.error,
        message: 'Push-уведомления недоступны на этой платформе.',
      );
    }
    try {
      final registered = await lifecycle.enableNotifications();
      await _refreshPushSettingsRegistration();
      if (!registered) {
        return const InOneFailure(
          InOneScreenState.error,
          message: 'Разрешите уведомления в настройках устройства и повторите попытку.',
        );
      }
      return null;
    } catch (error) {
      return _toFailure(error);
    }
  }

  Future<InOneFailure?> _disablePushNotifications() async {
    final lifecycle = _pushLifecycle;
    if (lifecycle == null) return const InOneFailure(InOneScreenState.error);
    try {
      await lifecycle.disableNotifications();
      await _refreshPushSettingsRegistration();
      return null;
    } catch (error) {
      // The durable opt-out is written before remote cleanup. Keep the UI off
      // even when the server is temporarily unavailable.
      _pushSettingsEnabled = false;
      try {
        await _refreshPushSettingsRegistration();
      } catch (_) {}
      return _toFailure(error);
    }
  }

  Future<void> _loadSystemStatus() async {
    setState(() => _screen = 'systemStatusLoading');
    try {
      final config = InOnePublicConfig.fromJson(await _repositories.publicConfig());
      if (!mounted) return;
      setState(() {
        _systemStatus = InOneSystemStatus(
          version: config.minimumAppVersion,
          maintenance: config.maintenanceEnabled,
          flags: {'maintenance.enabled': config.maintenanceEnabled},
        );
        _screen = 'systemStatus';
      });
    } catch (_) {
      if (mounted) setState(() => _screen = 'systemStatusError');
    }
  }

  Future<List<InOneOrganizationMember>> _readOrganizationMembers(String orgId) =>
      _repositories.organizationMembers(orgId);

  Future<void> _refreshOrganizationMemberCount(InOneOrganization org) async {
    try {
      final members = await _readOrganizationMembers(org.orgId);
      Uint8List? coverBytes;
      try {
        coverBytes = await _loadProtectedImage(org.coverAssetId);
      } catch (_) {
        coverBytes = null;
      }
      if (!mounted || _selectedOrganization?.orgId != org.orgId) return;
      setState(() {
        _organizationMembers = members;
        _organizationMemberCount = members.length;
        _organizationCoverBytes = coverBytes;
      });
    } catch (_) {
      // Keep the roster unknown when access is denied or the server is offline.
    }
  }

  Future<void> _addOrganizationMember() async {
    final org = _selectedOrganization;
    if (org == null || (org.role != 'owner' && org.role != 'admin')) return;
    final controller = TextEditingController();
    var role = 'member';
    try {
      final selection = await showDialog<({String userId, String role})>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
          builder: (context, setDialogState) => AlertDialog(
            title: const Text('Добавить участника'),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: controller,
                  autofocus: true,
                  autocorrect: false,
                  decoration: const InputDecoration(labelText: 'ID пользователя'),
                ),
                if (org.role == 'owner')
                  DropdownButtonFormField<String>(
                    initialValue: role,
                    decoration: const InputDecoration(labelText: 'Роль'),
                    items: const [
                      DropdownMenuItem(value: 'member', child: Text('Участник')),
                      DropdownMenuItem(value: 'admin', child: Text('Администратор')),
                      DropdownMenuItem(value: 'owner', child: Text('Владелец')),
                    ],
                    onChanged: (value) {
                      if (value != null) setDialogState(() => role = value);
                    },
                  ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                child: const Text('Отмена'),
              ),
              FilledButton(
                onPressed: () {
                  final userId = controller.text.trim();
                  if (userId.isNotEmpty) {
                    Navigator.of(dialogContext).pop((userId: userId, role: role));
                  }
                },
                child: const Text('Добавить'),
              ),
            ],
          ),
        ),
      );
      if (selection == null) return;
      await _repositories.addOrganizationMember(
        org.orgId,
        userId: selection.userId,
        role: org.role == 'admin' ? 'member' : selection.role,
      );
      await _refreshOrganizationMemberCount(org);
      if (mounted) _notice('Участник добавлен в организацию.');
    } catch (error) {
      _notice('Не удалось добавить участника: ${_toFailure(error).message}');
    } finally {
      controller.dispose();
    }
  }

  Future<void> _removeOrganizationMember(String userId) async {
    final org = _selectedOrganization;
    final actorUserId = _session.userId;
    if (org == null || actorUserId == null ||
        (org.role != 'owner' && org.role != 'admin') ||
        userId == actorUserId) {
      return;
    }
    InOneOrganizationMember? target;
    for (final member in _organizationMembers) {
      if (member.userId == userId) {
        target = member;
        break;
      }
    }
    if (target == null || target.role == 'owner' ||
        (org.role == 'admin' && target.role != 'member')) {
      return;
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Удалить участника?'),
        content: Text(
          'Для пользователя $userId будет запущено защищённое удаление: '
          'сначала сервер проверит MLS-состав комнат, затем устройства участника '
          'должны завершить локальную очистку. До подтверждения MLS участник '
          'останется в списке организации.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Отмена'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Начать удаление'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      final operation = await _repositories.removeOrganizationMember(org.orgId, userId);
      var mlsVerified = false;
      try {
        final advanced = await _organizationPurgeCoordinator.processInitiated(
          actorUserId: actorUserId,
        );
        mlsVerified = advanced.any((item) => item.operationId == operation.operationId);
      } catch (_) {
        // The durable operation remains pending and is retried by the existing
        // authenticated startup/resume purge lifecycle.
      }
      if (mlsVerified) await _refreshOrganizationMemberCount(org);
      if (!mounted) return;
      _notice(
        mlsVerified
            ? 'MLS-проверка завершена. Ожидается подтверждение очистки устройств участника.'
            : 'Запрос создан. Удаление ожидает координации MLS и очистки устройств.',
      );
    } catch (error) {
      if (mounted) {
        _notice('Не удалось запустить удаление участника: ${_toFailure(error).message}');
      }
    }
  }

  Future<void> _changeOrganizationMemberRole(String userId, String role) async {
    final org = _selectedOrganization;
    if (org == null || org.role != 'owner') return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Изменить роль участника?'),
        content: Text('Назначить пользователю $userId роль «$role»?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Отмена'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Подтвердить'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await _repositories.updateOrganizationMemberRole(org.orgId, userId, role);
      if (userId == _session.userId && mounted) {
        final updated = InOneOrganization(
          orgId: org.orgId,
          name: org.name,
          status: org.status,
          role: role,
        );
        setState(() {
          _selectedOrganization = updated;
          _organizations = _organizations
              .map((item) => item.orgId == updated.orgId ? updated : item)
              .toList(growable: false);
        });
      }
      await _refreshOrganizationMemberCount(_selectedOrganization?.orgId == org.orgId
          ? _selectedOrganization!
          : org);
      if (mounted) _notice('Роль участника обновлена.');
    } catch (error) {
      _notice('Не удалось изменить роль: ${_toFailure(error).message}');
    }
  }

  void _showOrganizationAdminLog() {
    final org = _selectedOrganization;
    if (org == null || (org.role != 'owner' && org.role != 'admin')) return;
    // Close the organization-settings dialog before switching the host screen.
    Navigator.of(context).pop();
    if (mounted) setState(() => _screen = 'approvedOrgJournal');
  }

  Future<void> _showOrganizationLinks() async {
    final org = _selectedOrganization;
    if (org == null || (org.role != 'owner' && org.role != 'admin')) return;
    List<InOneOrganizationLink> links;
    try {
      links = await _repositories.organizationLinks(org.orgId);
    } catch (error) {
      _notice('Не удалось загрузить связи организаций: ${_toFailure(error).message}');
      return;
    }
    if (!mounted) return;
    final targetController = TextEditingController();
    var busy = false;
    String? errorMessage;
    try {
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => StatefulBuilder(
          builder: (context, setDialogState) {
            Future<void> refresh() async {
              final updated = await _repositories.organizationLinks(org.orgId);
              if (dialogContext.mounted) setDialogState(() => links = updated);
            }

            Future<void> propose() async {
              final target = targetController.text.trim();
              if (target.isEmpty || target == org.orgId) {
                setDialogState(() => errorMessage = 'Укажите ID другой организации.');
                return;
              }
              setDialogState(() {
                busy = true;
                errorMessage = null;
              });
              try {
                await _repositories.proposeOrganizationLink(org.orgId, target);
                targetController.clear();
                await refresh();
              } catch (error) {
                if (dialogContext.mounted) {
                  setDialogState(() => errorMessage = _toFailure(error).message);
                }
              } finally {
                if (dialogContext.mounted) setDialogState(() => busy = false);
              }
            }

            Future<void> act(InOneOrganizationLink link, String action) async {
              final other = link.otherOrganization(org.orgId);
              final confirmed = await showDialog<bool>(
                context: dialogContext,
                builder: (confirmContext) => AlertDialog(
                  title: Text(action == 'accept' ? 'Принять связь?' : 'Отозвать связь?'),
                  content: Text('Организация: $other'),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.of(confirmContext).pop(false),
                      child: const Text('Отмена'),
                    ),
                    FilledButton(
                      onPressed: () => Navigator.of(confirmContext).pop(true),
                      child: const Text('Подтвердить'),
                    ),
                  ],
                ),
              );
              if (confirmed != true || !dialogContext.mounted) return;
              setDialogState(() {
                busy = true;
                errorMessage = null;
              });
              try {
                await _repositories.actOnOrganizationLink(org.orgId, link.linkId, action);
                await refresh();
              } catch (error) {
                if (dialogContext.mounted) {
                  setDialogState(() => errorMessage = _toFailure(error).message);
                }
              } finally {
                if (dialogContext.mounted) setDialogState(() => busy = false);
              }
            }

            return AlertDialog(
              title: const Text('Связи организаций'),
              content: SizedBox(
                width: 460,
                height: 360,
                child: Column(
                  children: [
                    TextField(
                      controller: targetController,
                      enabled: !busy,
                      decoration: const InputDecoration(
                        labelText: 'ID организации для связи',
                      ),
                    ),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: busy ? null : () => unawaited(propose()),
                        child: const Text('Предложить связь'),
                      ),
                    ),
                    if (errorMessage != null)
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Text(errorMessage!, style: const TextStyle(color: Colors.red)),
                      ),
                    Expanded(
                      child: links.isEmpty
                          ? const Center(child: Text('Связей организаций пока нет.'))
                          : ListView(
                              children: [
                                for (final link in links)
                                  ListTile(
                                    contentPadding: EdgeInsets.zero,
                                    title: Text(link.otherOrganization(org.orgId)),
                                    subtitle: Text(
                                      link.status == 'active'
                                          ? 'Активна'
                                          : link.status == 'revoked'
                                              ? 'Отозвана'
                                              : link.proposingOrg == org.orgId
                                                  ? 'Ожидает принятия другой стороной'
                                                  : 'Ожидает вашего решения',
                                    ),
                                    trailing: Wrap(
                                      spacing: 2,
                                      children: [
                                        if (link.status == 'proposed' && link.proposingOrg != org.orgId)
                                          TextButton(
                                            onPressed: busy ? null : () => unawaited(act(link, 'accept')),
                                            child: const Text('Принять'),
                                          ),
                                        if (link.status != 'revoked')
                                          TextButton(
                                            onPressed: busy ? null : () => unawaited(act(link, 'revoke')),
                                            child: const Text('Отозвать'),
                                          ),
                                      ],
                                    ),
                                  ),
                              ],
                            ),
                    ),
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.of(dialogContext).pop(),
                  child: const Text('Закрыть'),
                ),
              ],
            );
          },
        ),
      );
    } finally {
      targetController.dispose();
    }
  }

  Future<void> _showOrganizationSettings() async {
    final org = _selectedOrganization;
    if (org == null) return;
    try {
      var settings = await _repositories.organizationSettings(org.orgId);
      if (!mounted) return;
      final canEdit = org.role == 'owner' || org.role == 'admin';
      final maxMembersController = TextEditingController(
        text: settings.maxGroupMembers?.toString() ?? '',
      );
      final quotaController = TextEditingController(
        text: settings.fileQuotaBytes?.toString() ?? '',
      );
      var channelsEnabled = settings.channelsEnabled;
      var saving = false;
      String? errorMessage;
      try {
        await showDialog<void>(
          context: context,
          builder: (dialogContext) => StatefulBuilder(
            builder: (context, setDialogState) {
              Future<void> save(String field, Object? value) async {
                setDialogState(() {
                  saving = true;
                  errorMessage = null;
                });
                try {
                  final updated = await _repositories.updateOrganizationSetting(
                    org.orgId,
                    field: field,
                    value: value,
                  );
                  if (!dialogContext.mounted) return;
                  setDialogState(() {
                    settings = updated;
                    channelsEnabled = updated.channelsEnabled;
                    maxMembersController.text = updated.maxGroupMembers?.toString() ?? '';
                    quotaController.text = updated.fileQuotaBytes?.toString() ?? '';
                  });
                  if (mounted) _notice('Настройки организации сохранены на сервере.');
                } catch (error) {
                  if (dialogContext.mounted) {
                    setDialogState(() {
                      errorMessage = _toFailure(error).message;
                      channelsEnabled = settings.channelsEnabled;
                    });
                  }
                } finally {
                  if (dialogContext.mounted) {
                    setDialogState(() => saving = false);
                  }
                }
              }

              Future<void> showLog() async {
                try {
                  final entries = await _repositories.organizationSettingsLog(org.orgId);
                  if (!dialogContext.mounted) return;
                  await showDialog<void>(
                    context: dialogContext,
                    builder: (logContext) => AlertDialog(
                      title: const Text('Журнал настроек'),
                      content: SizedBox(
                        width: 460,
                        height: 320,
                        child: entries.isEmpty
                            ? const Center(child: Text('Изменений пока нет.'))
                            : ListView(
                                children: [
                                  for (final entry in entries.reversed)
                                    ListTile(
                                      contentPadding: EdgeInsets.zero,
                                      title: Text(entry.field),
                                      subtitle: Text(
                                        '${entry.actor} · ${entry.oldValue ?? '—'} → ${entry.newValue ?? '—'}',
                                      ),
                                      trailing: Text(
                                        DateTime.fromMillisecondsSinceEpoch(entry.at)
                                            .toLocal()
                                            .toString()
                                            .split('.')
                                            .first,
                                        style: const TextStyle(fontSize: 10),
                                      ),
                                    ),
                                ],
                              ),
                      ),
                      actions: [
                        TextButton(
                          onPressed: () => Navigator.of(logContext).pop(),
                          child: const Text('Закрыть'),
                        ),
                      ],
                    ),
                  );
                } catch (error) {
                  if (dialogContext.mounted) {
                    setDialogState(() => errorMessage = _toFailure(error).message);
                  }
                }
              }

              return AlertDialog(
                title: const Text('Настройки организации'),
                content: SizedBox(
                  width: 460,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      TextField(
                        controller: maxMembersController,
                        enabled: canEdit && !saving,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Максимум участников в группе',
                          helperText: 'Пустое значение — лимит платформы',
                        ),
                      ),
                      if (canEdit)
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: saving ? null : () {
                              final raw = maxMembersController.text.trim();
                              final value = raw.isEmpty ? null : int.tryParse(raw);
                              if (raw.isNotEmpty && (value == null || value < 2)) {
                                setDialogState(() => errorMessage = 'Введите целое число не меньше 2 или оставьте поле пустым.');
                                return;
                              }
                              unawaited(save('maxGroupMembers', value));
                            },
                            child: const Text('Сохранить лимит'),
                          ),
                        ),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        title: const Text('Каналы организации'),
                        value: channelsEnabled,
                        onChanged: !canEdit || saving
                            ? null
                            : (value) {
                                setDialogState(() => channelsEnabled = value);
                                unawaited(save('channelsEnabled', value));
                              },
                      ),
                      TextField(
                        controller: quotaController,
                        enabled: canEdit && !saving,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Квота файлов (байт)',
                          helperText: 'Пустое значение — значение по умолчанию',
                        ),
                      ),
                      if (canEdit)
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: saving ? null : () {
                              final raw = quotaController.text.trim();
                              final value = raw.isEmpty ? null : int.tryParse(raw);
                              if (raw.isNotEmpty && (value == null || value < 1)) {
                                setDialogState(() => errorMessage = 'Введите положительное целое число или оставьте поле пустым.');
                                return;
                              }
                              unawaited(save('fileQuotaBytes', value));
                            },
                            child: const Text('Сохранить квоту'),
                          ),
                        ),
                      if (errorMessage != null)
                        Text(errorMessage!, style: const TextStyle(color: Colors.red)),
                    ],
                  ),
                ),
                actions: [
                  if (canEdit)
                    TextButton(
                      onPressed: saving ? null : () => unawaited(showLog()),
                      child: const Text('Журнал изменений'),
                    ),
                  if (canEdit)
                    TextButton(
                      onPressed: saving ? null : () => unawaited(_showOrganizationLinks()),
                      child: const Text('Связи организаций'),
                    ),
                  if (canEdit)
                    TextButton(
                      onPressed: saving ? null : _showOrganizationAdminLog,
                      child: const Text('Журнал действий'),
                    ),
                  TextButton(
                    onPressed: saving
                        ? null
                        : () {
                            Navigator.of(dialogContext).pop();
                            if (mounted) {
                              setState(() => _screen = 'leaveOrganization');
                            }
                          },
                    child: const Text('Выйти из организации'),
                  ),
                  TextButton(
                    onPressed: () => Navigator.of(dialogContext).pop(),
                    child: const Text('Закрыть'),
                  ),
                ],
              );
            },
          ),
        );
      } finally {
        maxMembersController.dispose();
        quotaController.dispose();
      }
    } catch (error) {
      _notice('Не удалось загрузить настройки организации: ${_toFailure(error).message}');
    }
  }

  Future<void> _openOrganization() async {
    final org = _selectedOrganization;
    if (org == null) {
      _notice('У этой учётной записи пока нет подтверждённых организаций.');
      return;
    }
    setState(() => _screen = 'organizationLoading');
    try {
      final members = await _readOrganizationMembers(org.orgId);
      if (!mounted || _selectedOrganization?.orgId != org.orgId) return;
      setState(() {
        _organizationMembers = members;
        _organizationMemberCount = members.length;
        _screen = 'organization';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _screen = 'organizationError');
      _notice('Не удалось загрузить состав организации: ${_toFailure(error).message}');
    }
  }

  Future<void> _loadSelectedOrganizationCover(InOneOrganization organization) async {
    try {
      final bytes = await _loadProtectedImage(organization.coverAssetId);
      if (!mounted || _selectedOrganization?.orgId != organization.orgId) return;
      setState(() => _organizationCoverBytes = bytes);
    } catch (_) {
      if (mounted && _selectedOrganization?.orgId == organization.orgId) {
        setState(() => _organizationCoverBytes = null);
      }
    }
  }

  Future<void> _chooseOrganization() async {
    if (!mounted) return;
    setState(() => _screen = 'organizations');
  }

  void _selectOrganizationFromPicker(InOneOrganization organization) {
    setState(() {
      _selectedOrganization = organization;
      _organizationCoverBytes = null;
      _organizationMemberCount = null;
      _organizationMembers = const [];
      _screen = 'workspace';
    });
    unawaited(_refreshOrganizationMemberCount(organization));
    unawaited(_loadSelectedOrganizationCover(organization));
  }

  Future<void> _leaveOrganization() async {
    final organization = _selectedOrganization;
    if (organization == null) return;
    if (!_organizationPurgeReady) {
      _notice('Выход временно недоступен до подключения полной очистки данных организации на всех устройствах.');
      return;
    }
    try {
      _session.requireNativeMlsSessionForOrganizationPurge();
    } catch (_) {
      _notice('Выход временно недоступен: защищённая локальная MLS-сессия не готова.');
      return;
    }
    try {
      await _repositories.leaveOrganization(organization.orgId);
    } catch (error) {
      if (error is ApiException && error.statusCode == 401) {
        await _handleUnauthorizedSession(
          _documentOwnerId ?? _session.userId ?? _profile?.userId,
        );
      }
      rethrow;
    }
    if (!mounted) return;

    final previousCover = _organizationCoverBytes;
    setState(() {
      // Hide every organization-scoped view before attempting any local work.
      // A failed purge must leave the deny barrier active, not restore stale UI.
      _organizationPurgeBlocked = true;
      _organizations = List<InOneOrganization>.unmodifiable(
        _organizations.where((item) => item.orgId != organization.orgId),
      );
      _selectedOrganization = null;
      _organizationMemberCount = null;
      _organizationMembers = const [];
      _selectedAdminRequest = null;
      _adminRequests = const [];
      _adminDocuments = const [];
      _organizationCoverBytes = null;
      _activeProject = null;
      _selectedBeta1Project = null;
      _activeMlsRoomId = null;
      _activeMlsRoomName = '';
      _activeMlsThread = const [];
      _mlsChats = const [];
      _messagesLoading = false;
      _messagesError = 'Очистка данных организации выполняется. Доступ временно заблокирован.';
      _screen = 'loadError';
    });

    Object? coverEvictionFailure;
    if (previousCover != null) {
      try {
        await MemoryImage(previousCover).evict();
      } catch (error) {
        coverEvictionFailure = error;
      } finally {
        previousCover.fillRange(0, previousCover.length, 0);
      }
    }

    // The server leave is already durable. Run the same serialized MLS and
    // target-device cleanup barrier immediately; never report success if this
    // process cannot complete the local phase.
    await _runOrganizationLifecycleBarrier(
      requireNativeMlsSession: true,
      forceFresh: true,
    );
    if (!mounted) return;
    if (coverEvictionFailure != null) {
      setState(() {
        _organizationPurgeBlocked = true;
        _messagesError = 'Локальная очистка организации не подтверждена. Доступ остаётся заблокирован.';
        _screen = 'loadError';
      });
      throw StateError('Organization cover cache eviction could not be verified');
    }

    setState(() {
      _organizations = List<InOneOrganization>.unmodifiable(
        _organizations.where((item) => item.orgId != organization.orgId),
      );
      _selectedOrganization = null;
      _organizationMemberCount = null;
      _organizationMembers = const [];
      _activeProject = null;
      _selectedBeta1Project = null;
      _organizationPurgeBlocked = false;
      _messagesLoading = false;
      _messagesError = null;
      _screen = 'organizations';
    });
    // Refresh only the server-authorized room directory. Do not sync or flush
    // pending MLS messages after server-side organization access is removed.
    await _loadMlsRooms(synchronize: false);
    _notice('Вы вышли из организации. Локальная очистка этого устройства подтверждена; состояние остальных устройств контролируется сервером.');

  }

  Future<void> _showDeviceManagement() async {
    List<InOneDevice> devices;
    try {
      devices = await _repositories.myDevices();
    } catch (error) {
      _notice('Не удалось загрузить устройства аккаунта: ${_toFailure(error).message}');
      return;
    }
    if (!mounted) return;
    final currentDeviceId = _session.deviceId;
    final revoking = <String>{};
    String? errorMessage;
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) {
          Future<void> revoke(InOneDevice device) async {
            final confirmed = await showDialog<bool>(
              context: dialogContext,
              builder: (confirmContext) => AlertDialog(
                title: const Text('Отозвать устройство?'),
                content: Text('Устройство «${device.label?.isNotEmpty == true ? device.label : device.deviceId}» потеряет доступ к аккаунту, push и MLS-ключам.'),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.of(confirmContext).pop(false),
                    child: const Text('Отмена'),
                  ),
                  FilledButton(
                    onPressed: () => Navigator.of(confirmContext).pop(true),
                    child: const Text('Отозвать'),
                  ),
                ],
              ),
            );
            if (confirmed != true || !dialogContext.mounted) return;
            setDialogState(() {
              revoking.add(device.deviceId);
              errorMessage = null;
            });
            try {
              await _repositories.revokeDevice(device.deviceId);
              final updated = await _repositories.myDevices();
              if (!dialogContext.mounted) return;
              setDialogState(() => devices = updated);
            } catch (error) {
              if (dialogContext.mounted) {
                setDialogState(() => errorMessage = _toFailure(error).message);
              }
            } finally {
              if (dialogContext.mounted) {
                setDialogState(() => revoking.remove(device.deviceId));
              }
            }
          }

          return AlertDialog(
            title: const Text('Устройства аккаунта'),
            content: SizedBox(
              width: 460,
              height: 340,
              child: Column(
                children: [
                  Expanded(
                    child: devices.isEmpty
                        ? const Center(child: Text('Устройства не найдены.'))
                        : ListView(
                            children: [
                              for (final device in devices)
                                ListTile(
                                  contentPadding: EdgeInsets.zero,
                                  title: Text(
                                    device.label?.isNotEmpty == true ? device.label! : device.deviceId,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  subtitle: Text([
                                    if (device.deviceId == currentDeviceId) 'Это устройство',
                                    if (device.revoked) 'Доступ отозван',
                                    if (!device.revoked && device.pushRegistered) 'Push включён',
                                    if (!device.revoked && !device.pushRegistered) 'Push не зарегистрирован',
                                  ].join(' · ')),
                                  trailing: device.revoked
                                      ? const Text('Отозвано')
                                      : device.deviceId == currentDeviceId
                                          ? const Text('Текущее')
                                          : TextButton(
                                              onPressed: revoking.contains(device.deviceId)
                                                  ? null
                                                  : () => unawaited(revoke(device)),
                                              child: revoking.contains(device.deviceId)
                                                  ? const SizedBox(
                                                      width: 16,
                                                      height: 16,
                                                      child: CircularProgressIndicator(strokeWidth: 2),
                                                    )
                                                  : const Text('Отозвать'),
                                            ),
                                ),
                            ],
                          ),
                  ),
                  if (errorMessage != null)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Text(errorMessage!, style: const TextStyle(color: Colors.red)),
                    ),
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                child: const Text('Закрыть'),
              ),
            ],
          );
        },
      ),
    );
  }

  Future<void> _chooseLocale() async {
    final selected = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Язык приложения'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            RadioGroup<String>(
              groupValue: _session.locale,
              onChanged: (value) => Navigator.of(dialogContext).pop(value),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (final option in const [
                    ('hy', 'Հայերեն'),
                    ('ru', 'Русский'),
                    ('en', 'English'),
                  ])
                    RadioListTile<String>(
                      value: option.$1,
                      title: Text(option.$2),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
    if (selected == null || selected == _session.locale) return;
    try {
      await _repositories.updateLocale(selected);
      if (!mounted) return;
      setState(() {});
      _notice('Язык приложения сохранён в профиле аккаунта.');
    } catch (_) {
      _notice('Не удалось сохранить язык приложения. Проверьте соединение и повторите попытку.');
    }
  }


  Future<void> _openBeta1Activity() async {
    setState(() {
      _screen = 'beta1Activity';
      _beta1Activity = const [];
      _beta1ActivityCursor = null;
      _beta1ActivityLoading = true;
    });
    await _loadBeta1Activity();
  }

  Future<void> _loadBeta1Activity({bool append = false}) async {
    if (_beta1ActivityLoading && append) return;
    setState(() => _beta1ActivityLoading = true);
    try {
      final page = await _repositories.activity(
        cursor: append ? _beta1ActivityCursor : null,
        limit: 20,
      );
      if (!mounted) return;
      setState(() {
        _beta1Activity = append
            ? List<InOneActivityEvent>.unmodifiable([..._beta1Activity, ...page.items])
            : page.items;
        _beta1ActivityCursor = page.nextCursor;
        _beta1ActivityLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _beta1ActivityLoading = false);
      _notice('Не удалось загрузить активность. Проверьте соединение и повторите попытку.');
    }
  }

  Future<void> _openBeta1ActivityTarget(InOneActivityEvent event) async {
    if (event.targetType != 'project' || event.targetId == null) return;
    setState(() {
      _screenBeforeBeta1Project = 'beta1Activity';
      _screen = 'beta1ProjectLoading';
      _selectedBeta1Project = null;
    });
    try {
      final project = await _repositories.project(event.targetId!);
      if (!mounted) return;
      setState(() {
        _selectedBeta1Project = project;
        _screen = 'beta1ProjectOverview';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _screen = 'beta1Activity');
      _notice('Не удалось открыть проект. Возможно, у вас больше нет доступа к нему.');
    }
  }

  void _selectTab(InOneTab tab) {
    switch (tab) {
      case InOneTab.feed:
        setState(() => _screen = 'feed');
        return;
      case InOneTab.messages:
        setState(() => _screen = 'messages');
        return;
      case InOneTab.profile:
        setState(() => _screen = 'profile');
        return;
      case InOneTab.calls:
        setState(() => _screen = 'calls');
        return;
    }
  }

  Widget _buildScreen() {
    if (_initializing) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    switch (_screen) {
      case 'contactCardPreview':
      case 'organizationContactCardPreview':
        if (!_contactCardEnabled) return InOneLoadingErrorScreen(onRetry: () => setState(() => _screen = 'profile'));
        final isOrganizationCard = _screen == 'organizationContactCardPreview';
        final organization = isOrganizationCard ? _selectedOrganization : null;
        if (isOrganizationCard && organization == null) {
          return InOneLoadingErrorScreen(onRetry: () => setState(() => _screen = 'profile'));
        }
        return InOneMyContactCardScreen(
          repository: _contactCardRepository,
          cardStrings: _contactCardViewStrings,
          screenStrings: _myContactCardScreenStrings,
          iconBuilder: _contactCardIconBuilder,
          avatarBuilder: _contactCardAvatarBuilder,
          cardContext: isOrganizationCard ? ContactCardContext.organization : ContactCardContext.personal,
          organizationId: organization?.orgId,
          onClose: () => setState(() => _screen = isOrganizationCard ? 'organization' : 'profile'),
        );
      case 'contactCardSettings':
        if (!_contactCardEnabled) return InOneLoadingErrorScreen(onRetry: () => setState(() => _screen = 'profile'));
        return InOneContactCardSettingsScreen(
          repository: _contactCardSettingsRepository,
          strings: _contactCardStrings,
          onClose: () => setState(() => _screen = 'profile'),
        );
      case 'organizationContactCardSettings':
        if (!_contactCardEnabled) return InOneLoadingErrorScreen(onRetry: () => setState(() => _screen = 'profile'));
        final organization = _selectedOrganization;
        if (organization == null) {
          return InOneLoadingErrorScreen(onRetry: () => setState(() => _screen = 'profile'));
        }
        return InOneOrganizationContactCardSettingsScreen(
          organizationId: organization.orgId,
          repository: _contactCardSettingsRepository,
          strings: _contactCardStrings,
          onClose: () => setState(() => _screen = 'organization'),
        );
      case 'login':
        return InOneLoginScreen(
          onSubmit: _login,
          onProvider: _providerLogin,
          providerModeLabel: kDebugMode ? 'TEST STUB' : null,
          onProviderSuccess: _afterProviderLogin,
          onRegister: () => setState(() => _screen = 'registerEmail'),
          onForgotPassword: () => setState(() => _screen = 'recoveryStart'),
          onSuccess: _afterLogin,
        );
      case 'providerNickname':
        return InOneProviderNicknameScreen(
          providerWarning: _providerStubWarning,
          onSubmit: _registerProviderNickname,
          onBack: () {
            _session.cancelPendingProviderRegistration();
            setState(() {
              _providerRegistrationEmail = null;
              _providerStubWarning = null;
              _screen = 'login';
            });
          },
          onDone: () {
            _providerRegistrationEmail = null;
            _afterLogin();
          },
        );
      case 'loginWaiting':
        return InOneLoginWaitingScreen(
          activateAt: _waitingActivateAt,
          onRecheck: _recheckWaitingLogin,
          onNotMe: () => setState(() => _screen = 'notYou'),
          onDone: _afterLogin,
        );
      case 'recoveryStart':
        return InOneRecoveryStartScreen(
          onSubmit: _startRecovery,
          onBack: () => setState(() => _screen = 'login'),
          onEnterCode: () => setState(() => _screen = 'recoveryPassword'),
        );
      case 'recoveryPassword':
        return InOneNewPasswordScreen(
          onSubmit: _completeRecovery,
          onDone: _finishRecovery,
        );
      case 'notYou':
        return InOneNotYouScreen(
          onSubmit: _cancelRecoveryByCode,
          onBack: () => setState(() => _screen = 'login'),
          onDone: _finishRecoveryCancellation,
        );
      case 'registerEmail':
        return InOneRegisterEmailScreen(
          onSubmit: _startEmailRegistration,
          onBack: () => setState(() => _screen = 'login'),
          onHaveAccount: () => setState(() => _screen = 'login'),
          onDone: () => setState(() => _screen = 'emailCode'),
        );
      case 'emailCode':
        return InOneEmailCodeScreen(
          onConfirm: _confirmEmailRegistration,
          onResend: () => _startEmailRegistration(_registrationEmail),
          onBack: () => setState(() => _screen = 'registerEmail'),
          onDone: () => setState(() => _screen = 'createAccount'),
        );
      case 'createAccount':
        return InOneCreateAccountScreen(
          onSubmit: _createAccount,
          onBack: () => setState(() => _screen = 'emailCode'),
          onDone: () {
            _registrationEmail = '';
            // registerAccount authenticates through the normal session flow.
            _afterLogin();
          },
        );
      case 'logout':
        return InOneLogoutScreen(
          onLogout: _logout,
          onCancel: () => setState(() => _screen = 'profile'),
          onDone: _finishLogout,
        );
      case 'providerAdmin':
        if (!(_profile?.canViewPlatformRequests ?? false)) {
          return InOneLoadingErrorScreen(onRetry: () => unawaited(_loadAuthenticatedData()));
        }
        return InOneProviderAdminScreen(
          isDebugBuild: kDebugMode,
          repository: InOneProviderAdminRepository(_session),
          onBack: () => setState(() => _screen = 'profile'),
          onOpenDetails: (provider) => _notice('Provider detail is unavailable. Please retry.'),
        );
      case 'adminRequestsLoading':
      case 'adminRequestLoading':
      case 'loading':
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      case 'loadError':
        return InOneLoadingErrorScreen(onRetry: () => unawaited(_loadAuthenticatedData()));
      case 'adminRequestsError':
        return InOneLoadingErrorScreen(onRetry: () => unawaited(_openAdminRequests()));
      case 'adminRequests':
        return InOneRequestsAdminScreen(
          requests: _adminRequests,
          onOpen: (request) => unawaited(_openAdminRequest(request)),
          onMenu: () => setState(() => _screen = 'profile'),
        );
      case 'adminRequestDetails':
        if (_selectedAdminRequest == null) {
          return InOneLoadingErrorScreen(onRetry: () => unawaited(_openAdminRequests()));
        }
        return InOneRequestAdminDetailsScreen(
          request: _selectedAdminRequest!,
          documents: _adminDocuments,
          isOwner: _profile?.canDecidePlatformRequests ?? false,
          onOpen: _openAdminDocument,
          onDecide: () => setState(() => _screen = 'adminRequestDecision'),
          onBack: () => unawaited(_openAdminRequests()),
          onMenu: () => setState(() => _screen = 'profile'),
        );
      case 'adminRequestDecision':
        if (_selectedAdminRequest == null || !(_profile?.canDecidePlatformRequests ?? false)) {
          return InOneLoadingErrorScreen(onRetry: () => unawaited(_openAdminRequests()));
        }
        return InOneRequestDecisionScreen(
          request: _selectedAdminRequest!,
          onDecision: _decideAdminRequest,
          onBack: () => setState(() => _screen = 'adminRequestDetails'),
          onMenu: () => setState(() => _screen = 'profile'),
          onDone: () {
            _notice('Решение по заявке сохранено.');
            unawaited(_openAdminRequests());
          },
        );
      case 'organizations':
        return InOneMyOrganizationsScreen(
          organizations: _organizations,
          selectedOrganizationId: _selectedOrganization?.orgId,
          locale: _session.locale,
          onSelect: _selectOrganizationFromPicker,
          onBack: () => setState(() => _screen = 'workspace'),
          onTab: _selectTab,
        );
      case 'leaveOrganization':
        final organization = _selectedOrganization;
        if (organization == null) {
          return InOneLoadingErrorScreen(
            onRetry: () => setState(() => _screen = 'organizations'),
          );
        }
        return InOneLeaveOrganizationScreen(
          organizationName: organization.name,
          locale: _session.locale,
          onBack: () => setState(() => _screen = 'organization'),
          onTab: _selectTab,
          onLeave: _leaveOrganization,
          purgeReady: _organizationPurgeReady,
        );
      case 'peopleSearch':
        return InOnePeopleSearchScreen(
          repository: _repositories,
          onBack: () => setState(() => _screen = 'workspace'),
          onOpenChat: _session.hasNativeMlsSession
              ? (userId) => unawaited(_createMlsRoomAndInviteUser(userId))
              : null,
        );
      case 'beta1Activity':
        return InOneActivityScreen(
          items: _beta1Activity,
          loading: _beta1ActivityLoading,
          hasMore: _beta1ActivityCursor != null,
          onBack: () => setState(() => _screen = 'workspace'),
          onLoadMore: () => unawaited(_loadBeta1Activity(append: true)),
          onTab: _selectTab,
          onOpenEvent: (event) => unawaited(_openBeta1ActivityTarget(event)),
        );
      case 'beta1ProjectLoading':
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      case 'beta1ProjectOverview':
        final project = _selectedBeta1Project;
        if (project == null) {
          return InOneLoadingErrorScreen(onRetry: () => setState(() => _screen = _screenBeforeBeta1Project));
        }
        return InOneProjectOverviewScreen(
          project: project,
          onBack: () => setState(() => _screen = _screenBeforeBeta1Project),
        );
      case 'workspace':
        return InOneWorkspaceScreen(
          summary: _workspaceSummary,
          modules: _workspaceModuleTiles,
          activity: _workspaceActivityItems,
          onSwitchWorkspace: _chooseOrganization,
          onNotifications: () => unawaited(_openNotifications()),
          onCustomize: _customizeWorkspace,
          onSeeAll: () => unawaited(_openBeta1Activity()),
          onTab: _selectTab,
          onAdd: _createMlsRoomAction,
        );
      case 'approvedOrgJournal':
        final organization = _selectedOrganization;
        if (organization == null ||
            (organization.role != 'owner' && organization.role != 'admin')) {
          return InOneLoadingErrorScreen(
            onRetry: () => setState(() => _screen = 'organization'),
          );
        }
        return ApprovedOrgJournalScreenAdapter(
          loadActions: () => _repositories.organizationAdminLog(organization.orgId),
          onBack: () => setState(() => _screen = 'organization'),
        );
      case 'organizationLoading':
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      case 'organizationError':
        return InOneLoadingErrorScreen(onRetry: () => unawaited(_openOrganization()));
      case 'organization':
        if (_selectedOrganization == null) {
          return InOneLoadingErrorScreen(onRetry: () => unawaited(_loadAuthenticatedData()));
        }
        return InOneOrgProfileScreen(
          profile: _organizationProfile,
          onBack: () => setState(() => _screen = 'workspace'),
          onMore: () => unawaited(_showOrganizationSettings()),
          onEditCover: (_selectedOrganization?.role == 'owner' || _selectedOrganization?.role == 'admin') ? _editOrganizationCover : null,
          onTab: _selectTab,
          onAdd: _createMlsRoomAction,
          onAddMember: _organizationProfile.canAddMembers ? _addOrganizationMember : null,
          onChangeMemberRole: _organizationProfile.canChangeMemberRoles
              ? _changeOrganizationMemberRole
              : null,
          onRemoveMember: _organizationProfile.removableMemberIds.isEmpty
              ? null
              : _removeOrganizationMember,
          onOpenOrganizationContactCard: _contactCardEnabled
              ? () => setState(() => _screen = 'organizationContactCardPreview')
              : null,
        );
      case 'systemStatusLoading':
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      case 'systemStatusError':
        return InOneLoadingErrorScreen(onRetry: () => unawaited(_loadSystemStatus()));
      case 'systemStatus':
        if (_systemStatus == null) {
          return InOneLoadingErrorScreen(onRetry: () => unawaited(_loadSystemStatus()));
        }
        return InOneSystemStatusScreen(
          status: _systemStatus!,
          onMenu: () => setState(() => _screen = 'workspace'),
        );
      case 'bannersStates':
        return InOneBannersStatesScreen(
          onMenu: () => setState(() => _screen = 'workspace'),
        );
      case 'notificationsLoading':
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      case 'notificationsError':
        return InOneLoadingErrorScreen(onRetry: () => unawaited(_openNotifications()));
      case 'notifications':
        return InOneNotificationsScreen(
          items: _notificationItems,
          onOpen: (item) => unawaited(_openNotification(item)),
          onSettings: () => unawaited(_openPushSettings()),
          onTab: _selectTab,
          onAdd: _createMlsRoomAction,
          onLoadMore: () => unawaited(_loadMoreNotifications()),
          onFilterChanged: (index) => unawaited(_changeNotificationFilter(index)),
          filterLoading: _notificationsFilterLoading,
          hasMore: _notificationCursor != null,
          loadingMore: _notificationsLoadingMore,
        );
      case 'pushSettingsLoading':
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      case 'pushSettingsError':
        return InOneLoadingErrorScreen(onRetry: () => unawaited(_openPushSettings()));
      case 'pushSettings':
        return InOneNotificationsSettingsScreen(
          initiallyEnabled: _pushSettingsEnabled,
          registrationStatusText: _pushSettingsRegistered == null
              ? 'Статус регистрации этого устройства пока не определён.'
              : _pushSettingsRegistered!
                  ? 'Это устройство зарегистрировано для push-уведомлений.'
                  : 'Это устройство не зарегистрировано для push-уведомлений.',
          onEnable: _enablePushNotifications,
          onDisable: _disablePushNotifications,
          onMenu: () => setState(() => _screen = 'workspace'),
        );
      case 'feed':
        return InOneFeedHostScreen(
          repository: _repositories,
          onOpenPost: (post) => setState(() {
            _selectedFeedPost = post;
            _screen = 'feedPost';
          }),
          onNotifications: () => setState(() => _screen = 'notifications'),
          onTab: _selectTab,
        );
      case 'feedPost':
        final post = _selectedFeedPost;
        if (post == null) {
          return InOneLoadingErrorScreen(onRetry: () => setState(() => _screen = 'feed'));
        }
        return InOneFeedPostDetailScreen(
          repository: _repositories,
          initialPost: post,
          onBack: () => setState(() => _screen = 'feed'),
          onTab: _selectTab,
        );
      case 'messages':
        if (_messagesLoading) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        if (_messagesError != null) {
          return InOneLoadingErrorScreen(onRetry: () => unawaited(_loadMlsRooms()));
        }
        return InOneMessagesScreen(
          chats: _mlsChats,
          unreadCountsAvailable: false,
          onOpenChat: _openMlsChat,
          onSearch: () => unawaited(_discoverPublicRooms()),
          onTab: _selectTab,
          onAdd: _createMlsRoomAction,
        );
      case 'calls':
        return Scaffold(
          body: SafeArea(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.call_outlined, size: 42),
                    const SizedBox(height: 16),
                    Text('Звонки', style: Theme.of(context).textTheme.headlineSmall),
                    const SizedBox(height: 12),
                    const Text(
                      'Серверная сигнализация и WebRTC-клиент присутствуют, '
                      'но запуск медиасессии заблокирован до реализации и проверки '
                      'криптографической привязки DTLS fingerprint к отдельной '
                      'идентичности устройства. До этого момента звук и видео не запускаются.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 16),
                    OutlinedButton.icon(
                      onPressed: _pollIncomingCalls,
                      icon: const Icon(Icons.refresh),
                      label: const Text('Проверить входящие вызовы'),
                    ),
                  ],
                ),
              ),
            ),
          ),
          bottomNavigationBar: InOneBottomNav(
            selected: InOneTab.calls,
            onSelected: _selectTab,
            availableTabs: const {
              InOneTab.feed, InOneTab.calls, InOneTab.messages, InOneTab.profile,
            },
          ),
        );
      case 'call':
        return InOneAudioCallScreen(
          repositories: _repositories,
          roomId: _activeMlsRoomId ?? '',
          outgoing: _outgoingCall,
          initialCall: _activeCall,
          onBack: _finishAudioCall,
        );
      case 'chatThread':
        return InOneChatThreadScreen(
          header: InOneThreadHeader(
            name: _activeMlsRoomName,
            statusLabel: 'Сквозное шифрование · MLS',
            online: false,
            projectTitle: _activeProject?.title,
            projectSubtitle: _activeProject?.status,
          ),
          items: _activeMlsThread,
          onSend: _sendMlsMessage,
          onBack: () => setState(() => _screen = 'messages'),
          onMore: () => unawaited(_showMlsRoomDetails()),
          onAttach: () => unawaited(_pickAndSendMlsAttachment()),
          onDownloadAttachment: (fileId) => unawaited(_downloadMlsAttachment(fileId)),
          onCall: _startAudioCall,
          onViewProject: _activeProject == null ? null : _openLinkedProject,
        );
      case 'profile':
        if (_profile == null) {
          return InOneLoadingErrorScreen(onRetry: () => unawaited(_loadAuthenticatedData()));
        }
        return InOneProfileScreen(
          profile: _userProfile,
          menu: [
            InOneProfileMenuItem(
              label: 'Рабочее пространство',
              icon: Icons.workspaces_outline,
              onTap: () => setState(() => _screen = 'workspace'),
            ),
            InOneProfileMenuItem(
              label: 'Организация',
              icon: Icons.business_outlined,
              onTap: _openOrganization,
            ),
            if (_contactCardEnabled && _selectedOrganization != null)
              InOneProfileMenuItem(
                label: 'Карточка организации',
                icon: Icons.contact_page_outlined,
                onTap: () => setState(() => _screen = 'organizationContactCardPreview'),
              ),
            if (_contactCardEnabled && _selectedOrganization != null)
              InOneProfileMenuItem(
                label: 'Настройки карточки организации',
                icon: Icons.contact_page_outlined,
                onTap: () => setState(() => _screen = 'organizationContactCardSettings'),
              ),
            if (_profile?.canViewPlatformRequests == true)
              InOneProfileMenuItem(
                label: 'Authentication providers',
                icon: Icons.verified_user_outlined,
                onTap: () => setState(() => _screen = 'providerAdmin'),
              ),
            if (_profile?.canViewPlatformRequests == true)
              InOneProfileMenuItem(
                label: 'Заявки платформы',
                icon: Icons.admin_panel_settings_outlined,
                onTap: () => unawaited(_openAdminRequests()),
              ),
            if (_pushLifecycle != null)
              InOneProfileMenuItem(
                label: 'Настройки уведомлений',
                icon: Icons.notifications_outlined,
                onTap: () => unawaited(_openPushSettings()),
              ),
            InOneProfileMenuItem(
              label: 'Язык приложения · ${_session.locale.toUpperCase()}',
              icon: Icons.language,
              onTap: () => unawaited(_chooseLocale()),
            ),
            InOneProfileMenuItem(
              label: 'Устройства и безопасность',
              icon: Icons.devices_other_outlined,
              onTap: () => unawaited(_showDeviceManagement()),
            ),
            InOneProfileMenuItem(
              label: 'Состояние системы',
              icon: Icons.settings_outlined,
              onTap: () => unawaited(_loadSystemStatus()),
            ),
            InOneProfileMenuItem(
              label: 'Выйти из аккаунта',
              icon: Icons.logout,
              destructive: true,
              onTap: () => setState(() => _screen = 'logout'),
            ),
          ],
          onToggleTheme: () => setState(() => _darkMode = !_darkMode),
          onEditAvatar: _editProfileAvatar,
          onTab: _selectTab,
          onAdd: _createMlsRoomAction,
          onOpenMyContactCard: _contactCardEnabled
              ? () => setState(() => _screen = 'contactCardPreview')
              : null,
          onOpenContactCardSettings: _contactCardEnabled
              ? () => setState(() => _screen = 'contactCardSettings')
              : null,
        );
      default:
        return InOneLoginScreen(
          onSubmit: _login,
          onProvider: (provider) async => const InOneFailure(InOneScreenState.error),
          onRegister: () => setState(() => _screen = 'registerEmail'),
          onForgotPassword: () => _notice('Восстановление пароля пока недоступно.'),
          onSuccess: _afterLogin,
        );
    }
  }


  @override
  Future<bool> didPushRoute(String route) => _handleRecoveryRoute(route);

  @override
  Future<bool> didPushRouteInformation(RouteInformation routeInformation) =>
      _handleRecoveryRoute(routeInformation.uri.toString());

  Future<bool> _handleRecoveryRoute(String rawRoute) async {
    final payload = RecoveryDeepLink.parse(rawRoute);
    if (payload == null) return false;
    await _initializationComplete.future;
    if (!mounted) return true;

    final fingerprint = Object.hash(payload.userId, payload.token);
    if (_handledRecoveryLinkFingerprints.contains(fingerprint)) return true;
    if (_recoveryLinkInFlight) return true;

    _recoveryLinkInFlight = true;
    try {
      await _session.confirmRecoveryLink(
        userId: payload.userId,
        token: payload.token,
      );
      if (!mounted) return true;
      _handledRecoveryLinkFingerprints.add(fingerprint);
      _recoveryEmail = '';
      _recoveryUserId = payload.userId;
      setState(() => _screen = 'recoveryPassword');
      final message = switch (payload.locale) {
        'ru' => 'Ссылка подтверждена. Введите код восстановления и новый пароль.',
        'en' => 'The link is confirmed. Enter your recovery code and new password.',
        _ => 'Հղումը հաստատված է։ Մուտքագրեք վերականգնման կոդը և նոր գաղտնաբառը։',
      };
      _notice(message);
    } on ApiException catch (error) {
      if (!mounted) return true;
      if (!error.retryable) _handledRecoveryLinkFingerprints.add(fingerprint);
      final message = switch (payload.locale) {
        'ru' => error.code == 'recovery expired'
            ? 'Ссылка восстановления истекла. Запросите новую.'
            : 'Не удалось подтвердить ссылку восстановления. Проверьте ссылку и повторите попытку.',
        'en' => error.code == 'recovery_expired'
            ? 'The recovery link expired. Request a new one.'
            : 'Could not confirm the recovery link. Check it and try again.',
        _ => error.code == 'recovery_expired'
            ? 'Վերականգնման հղումը ժամկետանց է։ Խնդրեք նորը։'
            : 'Չհաջողվեց հաստատել վերականգնման հղումը։ Ստուգեք այն և կրկին փորձեք։',
      };
      _notice(message);
    } catch (_) {
      if (mounted) {
        final message = switch (payload.locale) {
          'ru' => 'Нет соединения. Не удалось подтвердить восстановление.',
          'en' => 'Connection unavailable. Recovery could not be confirmed.',
          _ => 'Կապ չկա։ Չհաջողվեց հաստատել վերականգնումը։',
        };
        _notice(message);
      }
    } finally {
      _recoveryLinkInFlight = false;
    }
    return true;
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      scaffoldMessengerKey: _messengerKey,
      title: 'InOne',
      debugShowCheckedModeBanner: false,
      theme: InOneTheme.light(),
      darkTheme: InOneTheme.dark(),
      themeMode: _darkMode ? ThemeMode.dark : ThemeMode.light,
      home: InOneStatusScope(
        state: InOneScreenState.idle,
        child: _buildScreen(),
      ),
    );
  }
}
