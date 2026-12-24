import 'package:flutter/widgets.dart' hide Semantics, Text;
import 'package:flutter/widgets.dart' as w show Semantics, Text;

import '../l10n/inone_l10n.dart';

/// Локализующий заменитель `Text`: строка из кода переводится на язык интерфейса
/// ([InOneL10nScope]); если перевода нет (например, имя из данных) — показывается как есть.
/// В файлах пакета: `import 'package:flutter/material.dart' hide Text, Semantics;`.
class Text extends StatelessWidget {
  const Text(
    this.data, {
    super.key,
    this.style,
    this.textAlign,
    this.maxLines,
    this.overflow,
    this.softWrap,
  }) : textSpan = null;

  /// Текст из спанов не переводится (спаны переводит вызывающий код).
  const Text.rich(
    this.textSpan, {
    super.key,
    this.style,
    this.textAlign,
    this.maxLines,
    this.overflow,
    this.softWrap,
  }) : data = null;

  final String? data;
  final InlineSpan? textSpan;
  final TextStyle? style;
  final TextAlign? textAlign;
  final int? maxLines;
  final TextOverflow? overflow;
  final bool? softWrap;

  @override
  Widget build(BuildContext context) {
    if (textSpan != null) {
      return w.Text.rich(
        textSpan!,
        style: style,
        textAlign: textAlign,
        maxLines: maxLines,
        overflow: overflow,
        softWrap: softWrap,
      );
    }
    return w.Text(
      context.tr(data!),
      style: style,
      textAlign: textAlign,
      maxLines: maxLines,
      overflow: overflow,
      softWrap: softWrap,
    );
  }
}

/// `Semantics` с переводом подписи (`label`) на язык интерфейса.
class Semantics extends StatelessWidget {
  const Semantics({
    super.key,
    this.child,
    this.label,
    this.button,
    this.selected,
    this.header,
    this.liveRegion,
    this.container,
    this.toggled,
    this.enabled,
    this.inMutuallyExclusiveGroup,
    this.onTap,
  });

  final Widget? child;
  final String? label;
  final bool? button;
  final bool? selected;
  final bool? header;
  final bool? liveRegion;
  final bool? container;
  final bool? toggled;
  final bool? enabled;
  final bool? inMutuallyExclusiveGroup;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return w.Semantics(
      label: label == null ? null : context.tr(label!),
      button: button,
      selected: selected,
      header: header,
      liveRegion: liveRegion,
      container: container ?? false,
      toggled: toggled,
      enabled: enabled,
      inMutuallyExclusiveGroup: inMutuallyExclusiveGroup,
      onTap: onTap,
      child: child,
    );
  }
}
