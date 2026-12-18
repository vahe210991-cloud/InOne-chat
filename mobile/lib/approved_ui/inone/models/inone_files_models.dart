import 'package:flutter/widgets.dart';

import '../widgets/inone_screen_kit.dart' show InOneChipTone;

/// Модели файлов и Sindy AI.

enum InOneFileKind { folder, pdf, spreadsheet, document, image, other }

enum InOneFilesFilter { all, documents, images, spreadsheets }

@immutable
class InOneFileItem {
  const InOneFileItem({required this.id, required this.name, required this.subtitle, required this.kind});
  final String id;
  final String name;

  /// «248 ԿԲ · Այսօր» или «12 ֆայլ · Այսօր».
  final String subtitle;
  final InOneFileKind kind;
}

@immutable
class InOneStorageUsage {
  const InOneStorageUsage({required this.usedLabel, required this.totalLabel, required this.fraction});
  final String usedLabel;
  final String totalLabel;
  final double fraction;
}

@immutable
class InOneFileDetails {
  const InOneFileDetails({
    required this.item,
    required this.typeLabel,
    required this.sizeLabel,
    required this.ownerName,
    required this.modifiedLabel,
    required this.accessLabel,
    required this.previewLabel,
    this.preview,
  });

  final InOneFileItem item;
  final String typeLabel;
  final String sizeLabel;
  final String ownerName;
  final String modifiedLabel;
  final String accessLabel;
  final String previewLabel;
  final ImageProvider? preview;
}

enum InOneUploadState { done, uploading, error }

@immutable
class InOneUploadItem {
  const InOneUploadItem({
    required this.id,
    required this.name,
    required this.sizeLabel,
    required this.kind,
    required this.state,
    this.progress = 0,
    this.errorText,
  });

  final String id;
  final String name;
  final String sizeLabel;
  final InOneFileKind kind;
  final InOneUploadState state;

  /// 0…1 для [InOneUploadState.uploading].
  final double progress;
  final String? errorText;
}

enum InOneFileRole { owner, editor, viewer }

@immutable
class InOneFileAccessEntry {
  const InOneFileAccessEntry({
    required this.id,
    required this.name,
    required this.initials,
    required this.role,
    this.subtitle = '',
    this.tone = InOneChipTone.green,
  });

  final String id;
  final String name;
  final String initials;
  final InOneFileRole role;
  final String subtitle;
  final InOneChipTone tone;
}

// --- Sindy AI

@immutable
class InOneSindyHistoryEntry {
  const InOneSindyHistoryEntry({
    required this.id,
    required this.title,
    required this.preview,
    required this.timeLabel,
    required this.groupLabel,
  });

  final String id;
  final String title;
  final String preview;
  final String timeLabel;

  /// Заголовок группы («Այսօր», «Երեկ», «Այս շաբաթ») — записи с одинаковым значением идут подряд.
  final String groupLabel;
}

@immutable
class InOneSindyAccess {
  const InOneSindyAccess({
    required this.chats,
    required this.files,
    required this.calendar,
    required this.crm,
  });

  final bool chats;
  final bool files;
  final bool calendar;
  final bool crm;

  InOneSindyAccess copyWith({bool? chats, bool? files, bool? calendar, bool? crm}) => InOneSindyAccess(
        chats: chats ?? this.chats,
        files: files ?? this.files,
        calendar: calendar ?? this.calendar,
        crm: crm ?? this.crm,
      );
}
