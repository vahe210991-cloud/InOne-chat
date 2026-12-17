import 'package:flutter/widgets.dart';

import '../models/inone_settings_models.dart' show InOneAppLanguage;
import 'inone_translations.dart';

/// Язык интерфейса. Хост (приложение) оборачивает корень в [InOneL10nScope]
/// и меняет [language] при выборе языка в настройках (Screen 129).
class InOneL10nScope extends InheritedWidget {
  const InOneL10nScope({super.key, required this.language, required super.child});

  final InOneAppLanguage language;

  /// Текущий язык; без [InOneL10nScope] — армянский (основной).
  static InOneAppLanguage of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<InOneL10nScope>()?.language ?? InOneAppLanguage.hy;

  @override
  bool updateShouldNotify(InOneL10nScope oldWidget) => language != oldWidget.language;
}

/// Переводит исходную строку (ключ из кода) на [language]. Нет перевода — возвращает исходную.
String inOneTranslate(String source, InOneAppLanguage language) {
  final entry = inOneTranslations[source];
  if (entry == null) return source;
  return entry[language.index];
}

/// Подставляет аргументы в шаблон: `{0}`, `{1}`, …
String inOneFormat(String template, List<Object?> args) {
  var result = template;
  for (var i = 0; i < args.length; i++) {
    result = result.replaceAll('{$i}', '${args[i]}');
  }
  return result;
}

/// Выбирает форму множественного числа и подставляет [count] вместо `{0}`.
String inOnePluralize(String key, int count, InOneAppLanguage language) {
  final forms = inOnePlurals[key];
  if (forms == null) return inOneFormat(key, [count]);
  final list = forms[language.index];
  int index;
  switch (language) {
    case InOneAppLanguage.hy:
      index = 0;
    case InOneAppLanguage.ru:
      final mod10 = count % 10;
      final mod100 = count % 100;
      if (mod10 == 1 && mod100 != 11) {
        index = 0;
      } else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
        index = 1;
      } else {
        index = 2;
      }
    case InOneAppLanguage.en:
      index = count == 1 ? 0 : 1;
  }
  if (index >= list.length) index = list.length - 1;
  return inOneFormat(list[index], [count]);
}

extension InOneL10nX on BuildContext {
  InOneAppLanguage get inoneLanguage => InOneL10nScope.of(this);

  /// Перевод строки по её исходному тексту.
  String tr(String source) => inOneTranslate(source, inoneLanguage);

  /// Перевод шаблона с подстановками `{0}`, `{1}`.
  String trf(String template, List<Object?> args) => inOneFormat(tr(template), args);

  /// Перевод с учётом множественного числа (`{0} անդամ`).
  String trn(String key, int count) => inOnePluralize(key, count, inoneLanguage);
}
