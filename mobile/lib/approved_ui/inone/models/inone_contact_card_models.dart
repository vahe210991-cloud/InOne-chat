import 'package:flutter/widgets.dart';

/// Тип карточки (варианты утверждённого макета Visit-*).
enum InOneCardKind { personal, business, organization }

/// Режим показа: просмотр или обмен (QR, NFC, Bluetooth, ссылка).
enum InOneCardMode { view, exchange }

/// Способ обмена в режиме обмена.
enum InOneCardMethod { qr, nfc, bluetooth, link }

/// Тип контакта: определяет иконку плитки.
enum InOneCardContactKind { phone, email, web, address }

/// Способ связи, показанный плиткой.
@immutable
class InOneCardContact {
  const InOneCardContact({
    required this.kind,
    required this.label,
    required this.value,
    this.wide = false,
  });

  final InOneCardContactKind kind;
  final String label;
  final String value;

  /// Плитка на всю ширину карточки.
  final bool wide;
}

/// Показатель организации (анդամ, նախագիծ, թիմ).
@immutable
class InOneCardStat {
  const InOneCardStat({required this.value, required this.label});
  final String value;
  final String label;
}

/// Данные карточки. Поля, которых нет, в виджете не выводятся.
@immutable
class InOneContactCardData {
  const InOneContactCardData({
    required this.kind,
    required this.brand,
    required this.modeLabel,
    required this.name,
    required this.role,
    required this.identifier,
    required this.monogram,
    required this.contacts,
    this.mode = InOneCardMode.view,
    this.bio,
    this.stats = const <InOneCardStat>[],
    this.exchangeHint,
    this.avatar,
  });

  final InOneCardKind kind;
  final InOneCardMode mode;

  /// Строка бренда в шапке («InOne» или «InOne Organization»).
  final String brand;

  /// Метка режима в правом верхнем углу.
  final String modeLabel;
  final String name;
  final String role;

  /// Строка идентификатора («InOne ID · IN-7K2Q-9F4X»).
  final String identifier;

  /// Инициалы или текст логотипа.
  final String monogram;
  final List<InOneCardContact> contacts;
  final String? bio;
  final List<InOneCardStat> stats;

  /// Пояснение рядом с QR в режиме обмена.
  final String? exchangeHint;

  /// Фото; если нет — показывается монограмма.
  final ImageProvider? avatar;
}
