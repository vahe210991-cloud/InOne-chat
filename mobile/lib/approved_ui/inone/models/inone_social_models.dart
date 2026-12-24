import 'package:flutter/widgets.dart';

import '../widgets/inone_screen_kit.dart' show InOneChipTone;

/// Модели ленты, групп, звонков и контактов. Без HTTP/хранилища:
/// даты и числа приходят уже подготовленными для показа.

// --- Лента, публикации

@immutable
class InOnePost {
  const InOnePost({
    required this.id,
    required this.authorName,
    required this.authorInitials,
    required this.meta,
    required this.text,
    this.authorTone = InOneChipTone.green,
    this.hasPhoto = false,
    this.photo,
    this.photoLabel = 'նկար',
    this.likes = 0,
    this.comments = 0,
    this.liked = false,
    this.saved = false,
  });

  final String id;
  final String authorName;
  final String authorInitials;
  final InOneChipTone authorTone;

  /// Строка под именем («InOne Organization · 2 ժ առաջ») или время (в профиле).
  final String meta;
  final String text;

  /// Есть вложенное фото (соотношение сторон 3:4); [photo] — само изображение, если уже загружено.
  final bool hasPhoto;
  final ImageProvider? photo;
  final String photoLabel;
  final int likes;
  final int comments;
  final bool liked;
  final bool saved;
}

@immutable
class InOneComment {
  const InOneComment({
    required this.id,
    required this.authorName,
    required this.initials,
    required this.text,
    required this.timeLabel,
    this.tone = InOneChipTone.blue,
    this.likes = 0,
  });

  final String id;
  final String authorName;
  final String initials;
  final String text;
  final String timeLabel;
  final InOneChipTone tone;
  final int likes;
}

enum InOneAudience { organization, group, contacts, onlyMe }

@immutable
class InOneAttachment {
  const InOneAttachment({required this.id, this.label = '', this.image});
  final String id;
  final String label;
  final ImageProvider? image;
}

@immutable
class InOnePostDraft {
  const InOnePostDraft({required this.text, required this.audience, required this.attachments});
  final String text;
  final InOneAudience audience;
  final List<InOneAttachment> attachments;
}

// --- Группы и каналы

enum InOneGroupKind { group, channel }

enum InOneGroupRole { owner, admin, member }

@immutable
class InOneGroupSummary {
  const InOneGroupSummary({
    required this.id,
    required this.name,
    required this.lastMessage,
    required this.time,
    required this.kind,
    this.unread = 0,
  });

  final String id;
  final String name;
  final String lastMessage;
  final String time;
  final InOneGroupKind kind;
  final int unread;
}

@immutable
class InOneGroupMember {
  const InOneGroupMember({
    required this.id,
    required this.name,
    required this.initials,
    required this.role,
    this.tone = InOneChipTone.green,
    this.presence = '',
  });

  final String id;
  final String name;
  final String initials;
  final InOneGroupRole role;
  final InOneChipTone tone;

  /// «Առցանց», «Այցելել է երեկ» и т. п.
  final String presence;
}

@immutable
class InOneJoinRequest {
  const InOneJoinRequest({
    required this.id,
    required this.name,
    required this.initials,
    required this.whenLabel,
    this.tone = InOneChipTone.neutral,
  });

  final String id;
  final String name;
  final String initials;
  final String whenLabel;
  final InOneChipTone tone;
}

@immutable
class InOneGroupInfo {
  const InOneGroupInfo({
    required this.id,
    required this.name,
    required this.kind,
    required this.memberCount,
    required this.description,
    required this.previewMembers,
  });

  final String id;
  final String name;
  final InOneGroupKind kind;
  final int memberCount;
  final String description;
  final List<InOneGroupMember> previewMembers;
}

@immutable
class InOneGroupDraft {
  const InOneGroupDraft({
    required this.name,
    required this.description,
    required this.kind,
    required this.inviteOnly,
    required this.memberCount,
  });

  final String name;
  final String description;
  final InOneGroupKind kind;
  final bool inviteOnly;
  final int memberCount;
}

// --- Звонки

enum InOneCallDirection { incoming, outgoing, missed }

@immutable
class InOneCallEntry {
  const InOneCallEntry({
    required this.id,
    required this.name,
    required this.initials,
    required this.direction,
    required this.timeLabel,
    this.tone = InOneChipTone.blue,
  });

  final String id;
  final String name;
  final String initials;
  final InOneCallDirection direction;
  final String timeLabel;
  final InOneChipTone tone;
}

@immutable
class InOneCallRecord {
  const InOneCallRecord({required this.whenLabel, required this.direction, this.durationLabel});
  final String whenLabel;
  final InOneCallDirection direction;

  /// «4 ր 12 վ»; для пропущенных — `null`.
  final String? durationLabel;
}

@immutable
class InOneCallDetails {
  const InOneCallDetails({
    required this.name,
    required this.initials,
    required this.nickname,
    required this.history,
    this.tone = InOneChipTone.purple,
  });

  final String name;
  final String initials;
  final String nickname;
  final List<InOneCallRecord> history;
  final InOneChipTone tone;
}

@immutable
class InOneCallParty {
  const InOneCallParty({required this.name, required this.initials, this.tone = InOneChipTone.blue});
  final String name;
  final String initials;
  final InOneChipTone tone;
}

// --- Поиск контактов

@immutable
class InOneContactHit {
  const InOneContactHit({
    required this.id,
    required this.name,
    required this.nickname,
    required this.initials,
    this.tone = InOneChipTone.green,
    this.organization,
  });

  final String id;
  final String name;
  final String nickname;
  final String initials;
  final InOneChipTone tone;

  /// Если задано — человек найден в организации (а не среди контактов).
  final String? organization;
}

// --- Универсальная карточка профиля (организация / личный аккаунт)

@immutable
class InOneProfileStat {
  const InOneProfileStat({required this.value, required this.label});
  final String value;
  final String label;
}

@immutable
class InOneProfileLookData {
  const InOneProfileLookData({
    required this.name,
    required this.subtitle,
    required this.stats,
    required this.aboutTitle,
    required this.about,
    required this.postsCount,
    required this.posts,
    this.verified = false,
    this.cover,
    this.logo,
  });

  final String name;
  final String subtitle;
  final bool verified;
  final List<InOneProfileStat> stats;
  final String aboutTitle;
  final String about;

  /// Всего публикаций (в [posts] — только загруженные).
  final int postsCount;
  final List<InOnePost> posts;
  final ImageProvider? cover;
  final ImageProvider? logo;
}
