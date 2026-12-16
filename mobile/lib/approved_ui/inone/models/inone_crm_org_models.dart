import 'package:flutter/widgets.dart';

import '../widgets/inone_screen_kit.dart' show InOneChipTone;

/// Источник лида (Screen 180).
enum InOneLeadSource { website, referral, ads, coldCall }

/// Напоминание к заметке (Screen 183).
enum InOneNoteReminder { none, tomorrow, nextWeek }

/// Роль в организации (Screen 190–192).
enum InOneOrgRole { owner, admin, member }

/// Категория записи журнала (Screen 193). Порядок совпадает с фильтрами.
enum InOneJournalCategory { all, members, roles, projects }

/// Текст роли (ключ для перевода).
String inOneOrgRoleKey(InOneOrgRole role) {
  switch (role) {
    case InOneOrgRole.owner:
      return 'Սեփականատեր';
    case InOneOrgRole.admin:
      return 'Ադմին';
    case InOneOrgRole.member:
      return 'Անդամ';
  }
}

/// Тон метки роли.
InOneChipTone inOneOrgRoleTone(InOneOrgRole role) {
  switch (role) {
    case InOneOrgRole.owner:
      return InOneChipTone.green;
    case InOneOrgRole.admin:
      return InOneChipTone.blue;
    case InOneOrgRole.member:
      return InOneChipTone.neutral;
  }
}

@immutable
class InOneLeadDraft {
  const InOneLeadDraft({
    required this.name,
    required this.company,
    required this.phone,
    required this.email,
    required this.source,
    required this.note,
  });

  final String name;
  final String company;
  final String phone;
  final String email;
  final InOneLeadSource source;
  final String note;
}

@immutable
class InOneTimelineItem {
  const InOneTimelineItem({required this.title, required this.subtitle, this.tone = InOneChipTone.green});
  final String title;
  final String subtitle;
  final InOneChipTone tone;
}

@immutable
class InOneLeadCardData {
  const InOneLeadCardData({
    required this.name,
    required this.initials,
    required this.tone,
    required this.statusLabel,
    required this.statusTone,
    required this.company,
    required this.email,
    required this.phone,
    required this.responsible,
    required this.timeline,
  });

  final String name;
  final String initials;
  final InOneChipTone tone;
  final String statusLabel;
  final InOneChipTone statusTone;
  final String company;
  final String email;
  final String phone;
  final String responsible;
  final List<InOneTimelineItem> timeline;
}

@immutable
class InOneNoteContext {
  const InOneNoteContext({required this.title, required this.subtitle, required this.initials, this.tone = InOneChipTone.blue});
  final String title;
  final String subtitle;
  final String initials;
  final InOneChipTone tone;
}

@immutable
class InOneNoteDraft {
  const InOneNoteDraft({required this.text, required this.reminder});
  final String text;
  final InOneNoteReminder reminder;
}

@immutable
class InOneOrgSummary {
  const InOneOrgSummary({
    required this.id,
    required this.name,
    required this.role,
    required this.memberCount,
    required this.projectCount,
  });

  final String id;
  final String name;
  final InOneOrgRole role;
  final int memberCount;
  final int projectCount;
}

@immutable
class InOneOrgMember {
  const InOneOrgMember({
    required this.id,
    required this.name,
    required this.initials,
    required this.email,
    required this.role,
    this.tone = InOneChipTone.green,
    this.invited = false,
  });

  final String id;
  final String name;
  final String initials;
  final String email;
  final InOneOrgRole role;
  final InOneChipTone tone;

  /// Приглашение, ещё не принятое человеком.
  final bool invited;
}

@immutable
class InOneOrgSettingsData {
  const InOneOrgSettingsData({
    required this.name,
    required this.memberCount,
    required this.description,
    required this.visibilityLabel,
    required this.linksLabel,
    required this.membersCanInvite,
    required this.notificationsOn,
  });

  final String name;
  final int memberCount;
  final String description;
  final String visibilityLabel;
  final String linksLabel;
  final bool membersCanInvite;
  final bool notificationsOn;
}

@immutable
class InOneJournalEntry {
  const InOneJournalEntry({
    required this.id,
    required this.actorName,
    required this.actorInitials,
    required this.actorTone,
    required this.text,
    required this.timeLabel,
    required this.category,
  });

  final String id;
  final String actorName;
  final String actorInitials;
  final InOneChipTone actorTone;
  final String text;
  final String timeLabel;
  final InOneJournalCategory category;
}

@immutable
class InOneOrgLink {
  const InOneOrgLink({required this.id, required this.name, required this.subtitle, this.pending = false});
  final String id;
  final String name;
  final String subtitle;

  /// Входящий запрос, ожидающий решения.
  final bool pending;
}
