import 'package:flutter/foundation.dart';

import '../widgets/inone_screen_kit.dart' show InOneChipTone;

/// Модели экранов настроек.

@immutable
class InOneAccountSummary {
  const InOneAccountSummary({
    required this.name,
    required this.nickname,
    required this.initials,
    this.verified = false,
    this.tone = InOneChipTone.green,
    this.deviceCount = 1,
  });

  final String name;
  final String nickname;
  final String initials;
  final bool verified;
  final InOneChipTone tone;
  final int deviceCount;
}

@immutable
class InOneProfileEditData {
  const InOneProfileEditData({
    required this.name,
    required this.nickname,
    required this.bio,
    required this.organizationLine,
    required this.initials,
    this.tone = InOneChipTone.green,
  });

  final String name;
  final String nickname;
  final String bio;

  /// Нередактируемая строка («InOne Organization · Սեփականատեր»).
  final String organizationLine;
  final String initials;
  final InOneChipTone tone;
}

@immutable
class InOneProfileSave {
  const InOneProfileSave({required this.name, required this.bio});
  final String name;
  final String bio;
}

@immutable
class InOneContactInfo {
  const InOneContactInfo({
    required this.email,
    required this.emailVerified,
    required this.phoneVerified,
    this.backupEmail,
    this.phoneMasked,
  });

  final String email;
  final bool emailVerified;
  final String? backupEmail;
  final String? phoneMasked;
  final bool phoneVerified;
}

enum InOneProvider { google, apple }

@immutable
class InOneLinkedAccount {
  const InOneLinkedAccount({required this.provider, required this.linked, this.accountLabel});
  final InOneProvider provider;
  final bool linked;
  final String? accountLabel;
}

@immutable
class InOneDevice {
  const InOneDevice({required this.id, required this.name, required this.subtitle, this.isCurrent = false, this.isDesktop = false});
  final String id;
  final String name;
  final String subtitle;
  final bool isCurrent;
  final bool isDesktop;
}

enum InOneAutoLock { min1, min5, min15, never }

@immutable
class InOneSecuritySettings {
  const InOneSecuritySettings({required this.pinEnabled, required this.biometricsEnabled, required this.autoLock});
  final bool pinEnabled;
  final bool biometricsEnabled;
  final InOneAutoLock autoLock;
}

enum InOneVisibility { everyone, contacts, nobody }

@immutable
class InOnePrivacySettings {
  const InOnePrivacySettings({
    required this.findByNickname,
    required this.phoneVisibility,
    required this.lastSeen,
    required this.addToGroups,
    required this.readReceipts,
    required this.blockedCount,
  });

  final InOneVisibility findByNickname;
  final InOneVisibility phoneVisibility;
  final InOneVisibility lastSeen;
  final InOneVisibility addToGroups;
  final bool readReceipts;
  final int blockedCount;

  InOnePrivacySettings copyWith({
    InOneVisibility? findByNickname,
    InOneVisibility? phoneVisibility,
    InOneVisibility? lastSeen,
    InOneVisibility? addToGroups,
    bool? readReceipts,
  }) =>
      InOnePrivacySettings(
        findByNickname: findByNickname ?? this.findByNickname,
        phoneVisibility: phoneVisibility ?? this.phoneVisibility,
        lastSeen: lastSeen ?? this.lastSeen,
        addToGroups: addToGroups ?? this.addToGroups,
        readReceipts: readReceipts ?? this.readReceipts,
        blockedCount: blockedCount,
      );
}

@immutable
class InOneNotificationPrefs {
  const InOneNotificationPrefs({
    required this.messages,
    required this.groups,
    required this.calls,
    required this.calendar,
    required this.feed,
    required this.showText,
    required this.quietHours,
    required this.soundLabel,
    required this.quietRangeLabel,
  });

  final bool messages;
  final bool groups;
  final bool calls;
  final bool calendar;
  final bool feed;
  final bool showText;
  final bool quietHours;
  final String soundLabel;
  final String quietRangeLabel;

  InOneNotificationPrefs copyWith({
    bool? messages,
    bool? groups,
    bool? calls,
    bool? calendar,
    bool? feed,
    bool? showText,
    bool? quietHours,
  }) =>
      InOneNotificationPrefs(
        messages: messages ?? this.messages,
        groups: groups ?? this.groups,
        calls: calls ?? this.calls,
        calendar: calendar ?? this.calendar,
        feed: feed ?? this.feed,
        showText: showText ?? this.showText,
        quietHours: quietHours ?? this.quietHours,
        soundLabel: soundLabel,
        quietRangeLabel: quietRangeLabel,
      );
}

enum InOneAppLanguage { hy, ru, en }

enum InOneThemeChoice { light, dark, system }

enum InOnePermissionScope { everyone, admins, owner }

@immutable
class InOneGroupSettingsData {
  const InOneGroupSettingsData({
    required this.name,
    required this.memberCount,
    required this.descriptionPreview,
    required this.accessLabel,
    required this.requestsLabel,
    required this.adminsCount,
    required this.membersCanInvite,
    required this.notificationsOn,
  });

  final String name;
  final int memberCount;
  final String descriptionPreview;
  final String accessLabel;
  final String requestsLabel;
  final int adminsCount;
  final bool membersCanInvite;
  final bool notificationsOn;
}

enum InOnePermissionKey { sendMessages, sendFiles, addMembers, deleteMessages, changeSettings }

@immutable
class InOneStorageData {
  const InOneStorageData({
    required this.totalLabel,
    required this.photosGb,
    required this.filesGb,
    required this.cacheGb,
    required this.photosLabel,
    required this.filesLabel,
    required this.cacheLabel,
    required this.autoPhotos,
    required this.autoVideos,
    required this.autoFiles,
    required this.dataSaver,
  });

  final String totalLabel;
  final double photosGb;
  final double filesGb;
  final double cacheGb;
  final String photosLabel;
  final String filesLabel;
  final String cacheLabel;
  final bool autoPhotos;
  final bool autoVideos;
  final bool autoFiles;
  final bool dataSaver;
}
