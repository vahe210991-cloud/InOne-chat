import 'package:flutter/material.dart' hide Semantics, Text;

import '../l10n/inone_l10n.dart';
import '../theme/inone_colors.dart';
import '../theme/inone_theme.dart';
import 'inone_text.dart';
import 'inone_bottom_nav.dart';
import 'inone_ds_widgets.dart';
import 'inone_icons.dart';
import 'inone_widgets.dart';

/// Тон плитки/аватара/метки: зелёный, синий, фиолетовый, жёлтый, красный, нейтральный.
enum InOneChipTone { green, blue, purple, warn, red, neutral }

(Color, Color) inOneToneOf(InOneColors c, InOneChipTone tone) {
  switch (tone) {
    case InOneChipTone.green:
      return (c.soft, c.link);
    case InOneChipTone.blue:
      return (c.blueTint, c.blue);
    case InOneChipTone.purple:
      return (c.purpleTint, c.purple);
    case InOneChipTone.warn:
      return (c.warnTint, c.warn);
    case InOneChipTone.red:
      return (c.dangerTint, c.dangerText);
    case InOneChipTone.neutral:
      return (c.fill, c.sub);
  }
}

/// Каркас экранов лент/списков/настроек: шапка, прокручиваемое тело, панель действий внизу.
class InOneKitScreen extends StatelessWidget {
  const InOneKitScreen({
    super.key,
    required this.children,
    this.title,
    this.bigTitle,
    this.onBack,
    this.onClose,
    this.actions = const <Widget>[],
    this.header,
    this.dock,
    this.banner,
    this.nav,
    this.bottomAligned = false,
    this.footer,
    this.backLabel = 'Հետ',
    this.closeLabel = 'Փակել',
  });

  /// Заголовок 18 w700 рядом с кнопкой «назад/закрыть».
  final String? title;

  /// Крупный заголовок 24 w600 (экраны-разделы).
  final String? bigTitle;
  final VoidCallback? onBack;
  final VoidCallback? onClose;
  final List<Widget> actions;

  /// Своя шапка (заменяет стандартную).
  final Widget? header;
  final List<Widget> children;

  /// Панель действий внизу (кнопки).
  final Widget? dock;

  /// Закреплённый блок над панелью действий (например, поле ввода/панель инструментов).
  final Widget? footer;
  final String? banner;
  final InOneBottomNav? nav;

  /// Содержимое прижато к низу экрана (формы).
  final bool bottomAligned;
  final String backLabel;
  final String closeLabel;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    Widget head;
    if (header != null) {
      head = header!;
    } else if (bigTitle != null) {
      head = Padding(
        padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
        child: Row(
          children: [
            Expanded(
              child: Text(bigTitle!, style: InOneText.style(24, FontWeight.w600, c.text, letterSpacing: -0.48)),
            ),
            ...actions,
          ],
        ),
      );
    } else {
      head = Padding(
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
        child: Row(
          children: [
            if (onBack != null || onClose != null)
              Transform.translate(
                offset: const Offset(-10, 0),
                child: InOneIconAction(
                  icon: onClose != null ? InOneIcons.close : InOneIcons.back,
                  semanticLabel: onClose != null ? closeLabel : backLabel,
                  onTap: onClose ?? onBack,
                  size: onClose != null ? 24 : 28,
                ),
              ),
            if (onBack != null || onClose != null) const SizedBox(width: 6),
            Expanded(
              child: Text(
                title ?? '',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: InOneText.style(18, FontWeight.w700, c.text, letterSpacing: -0.18),
              ),
            ),
            ...actions,
          ],
        ),
      );
    }
    final body = bottomAligned
        ? LayoutBuilder(
            builder: (context, box) => SingleChildScrollView(
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: box.maxHeight),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.end,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: children,
                  ),
                ),
              ),
            ),
          )
        : SingleChildScrollView(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
          );
    return InOneShell(
      nav: nav,
      body: Column(
        children: [
          head,
          Expanded(child: body),
          if (footer != null) footer!,
          if (dock != null || banner != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (banner != null) InOneBanner.error(banner!),
                  if (dock != null) dock!,
                ],
              ),
            ),
        ],
      ),
    );
  }
}

/// Кнопки панели действий в ряд (поровну по ширине).
Widget inOneDockRow(List<Widget> buttons) {
  return Row(
    children: [
      for (var i = 0; i < buttons.length; i++) ...[
        if (i > 0) const SizedBox(width: 10),
        Expanded(child: buttons[i]),
      ],
    ],
  );
}

/// Плитка с иконкой в тоне (круг или скруглённый квадрат).
class InOneToneTile extends StatelessWidget {
  const InOneToneTile({
    super.key,
    required this.icon,
    this.tone = InOneChipTone.green,
    this.size = 40,
    this.circle = false,
    this.iconSize = 20,
  });

  final IconData icon;
  final InOneChipTone tone;
  final double size;
  final bool circle;
  final double iconSize;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = inOneToneOf(context.inone, tone);
    return InOneIconTile(
      icon: icon,
      background: bg,
      foreground: fg,
      size: size,
      radius: 12,
      circle: circle,
      iconSize: iconSize,
    );
  }
}

/// Аватар с инициалами в тоне.
class InOneToneAvatar extends StatelessWidget {
  const InOneToneAvatar({super.key, required this.initials, this.tone = InOneChipTone.green, this.size = 40, this.fontSize = 13});
  final String initials;
  final InOneChipTone tone;
  final double size;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = inOneToneOf(context.inone, tone);
    return InOneAvatar(initials: initials, background: bg, foreground: fg, size: size, fontSize: fontSize);
  }
}

/// Универсальная строка списка (`.li`): слева виджет, заголовок, подпись, справа виджет.
class InOneRow extends StatelessWidget {
  const InOneRow({
    super.key,
    required this.title,
    this.leading,
    this.subtitle,
    this.subtitleWidget,
    this.trailing,
    this.onTap,
    this.titleColor,
    this.divider = true,
  });

  final String title;
  final Widget? leading;
  final String? subtitle;
  final Widget? subtitleWidget;
  final Widget? trailing;
  final VoidCallback? onTap;
  final Color? titleColor;
  final bool divider;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final row = Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 13),
      decoration: BoxDecoration(border: divider ? Border(bottom: BorderSide(color: c.rowLine)) : null),
      child: Row(
        children: [
          if (leading != null) ...[leading!, const SizedBox(width: 12)],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: InOneText.style(14, FontWeight.w700, titleColor ?? c.text)),
                if (subtitleWidget != null) ...[const SizedBox(height: 3), subtitleWidget!]
                else if (subtitle != null) ...[
                  const SizedBox(height: 3),
                  Text(
                    subtitle!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: InOneText.style(12, FontWeight.w400, c.muted),
                  ),
                ],
              ],
            ),
          ),
          if (trailing != null) ...[const SizedBox(width: 12), trailing!],
        ],
      ),
    );
    if (onTap == null) return row;
    return InkWell(onTap: onTap, child: row);
  }
}

class InOneChevron extends StatelessWidget {
  const InOneChevron({super.key, this.size = 20});
  final double size;

  @override
  Widget build(BuildContext context) => Icon(InOneIcons.chevronRight, size: size, color: context.inone.muted);
}

/// Значение справа со стрелкой («Բոլորը ›»).
class InOneValueChevron extends StatelessWidget {
  const InOneValueChevron(this.value, {super.key});
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(value, style: InOneText.style(12.5, FontWeight.w400, c.sub)),
        const SizedBox(width: 4),
        Icon(InOneIcons.chevronRight, size: 18, color: c.muted),
      ],
    );
  }
}

/// Строка настроек: плитка с иконкой, заголовок, подпись, значение/стрелка.
class InOneSettingsRow extends StatelessWidget {
  const InOneSettingsRow({
    super.key,
    required this.icon,
    required this.title,
    this.tone = InOneChipTone.green,
    this.subtitle,
    this.value,
    this.showChevron = true,
    this.danger = false,
    this.onTap,
  });

  final IconData icon;
  final String title;
  final InOneChipTone tone;
  final String? subtitle;
  final String? value;
  final bool showChevron;
  final bool danger;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    Widget? trailing;
    if (value != null) {
      trailing = InOneValueChevron(value!);
    } else if (showChevron) {
      trailing = const InOneChevron();
    }
    return InOneRow(
      leading: InOneToneTile(icon: icon, tone: tone),
      title: title,
      subtitle: subtitle,
      trailing: trailing,
      titleColor: danger ? c.dangerText : null,
      onTap: onTap,
    );
  }
}

/// Строка с переключателем.
class InOneSwitchTile extends StatelessWidget {
  const InOneSwitchTile({
    super.key,
    required this.icon,
    required this.title,
    required this.value,
    required this.onChanged,
    this.description,
    this.tone = InOneChipTone.green,
  });

  final IconData icon;
  final String title;
  final String? description;
  final bool value;
  final ValueChanged<bool>? onChanged;
  final InOneChipTone tone;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.rowLine))),
      child: Row(
        children: [
          InOneToneTile(icon: icon, tone: tone),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: InOneText.style(14, FontWeight.w700, c.text)),
                if (description != null) ...[
                  const SizedBox(height: 2),
                  Text(description!, style: InOneText.style(12, FontWeight.w400, c.muted, height: 1.4)),
                ],
              ],
            ),
          ),
          const SizedBox(width: 12),
          InOneSwitch(value: value, onChanged: onChanged, semanticLabel: title),
        ],
      ),
    );
  }
}

/// Строка выбора (радио).
class InOneRadioRow extends StatelessWidget {
  const InOneRadioRow({super.key, required this.title, required this.selected, required this.onTap, this.subtitle});
  final String title;
  final String? subtitle;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Semantics(
      inMutuallyExclusiveGroup: true,
      selected: selected,
      child: InOneRow(
        title: title,
        subtitle: subtitle,
        onTap: onTap,
        trailing: Container(
          width: 22,
          height: 22,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: selected ? c.brand : c.line, width: 2),
          ),
          child: selected
              ? Container(width: 10, height: 10, decoration: BoxDecoration(color: c.brand, shape: BoxShape.circle))
              : null,
        ),
      ),
    );
  }
}

/// Карточка с рамкой (`.card`).
class InOneCardBox extends StatelessWidget {
  const InOneCardBox({
    super.key,
    required this.child,
    this.margin = const EdgeInsets.fromLTRB(20, 14, 20, 0),
    this.padding = const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    this.tinted = false,
  });

  final Widget child;
  final EdgeInsetsGeometry margin;
  final EdgeInsetsGeometry padding;

  /// Зелёная подложка (подсказки, «этот сервис»).
  final bool tinted;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Container(
      margin: margin,
      padding: padding,
      decoration: BoxDecoration(
        color: tinted ? c.soft : null,
        border: Border.all(color: tinted ? c.soft : c.border),
        borderRadius: BorderRadius.circular(16),
      ),
      child: child,
    );
  }
}

/// Информационная подсказка с иконкой.
class InOneInfoNote extends StatelessWidget {
  const InOneInfoNote({super.key, required this.text, this.icon = InOneIcons.help, this.margin = const EdgeInsets.fromLTRB(20, 16, 20, 0)});
  final String text;
  final IconData icon;
  final EdgeInsetsGeometry margin;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneCardBox(
      tinted: true,
      margin: margin,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(padding: const EdgeInsets.only(top: 1), child: Icon(icon, size: 19, color: c.link)),
          const SizedBox(width: 10),
          Expanded(child: Text(text, style: InOneText.style(12, FontWeight.w400, c.textSoft, height: 1.5))),
        ],
      ),
    );
  }
}

/// Поле поиска (ввод).
class InOneSearchInput extends StatelessWidget {
  const InOneSearchInput({
    super.key,
    required this.controller,
    required this.hint,
    this.onChanged,
    this.autofocus = false,
    this.focusedStyle = false,
  });

  final TextEditingController controller;
  final String hint;
  final ValueChanged<String>? onChanged;
  final bool autofocus;

  /// Рамка в акцентном цвете (поле внизу экрана поиска).
  final bool focusedStyle;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Container(
      height: focusedStyle ? 52 : 44,
      padding: const EdgeInsets.symmetric(horizontal: 14),
      decoration: BoxDecoration(
        color: focusedStyle ? null : c.fill,
        borderRadius: BorderRadius.circular(focusedStyle ? InOneRadius.field : 12),
        border: focusedStyle ? Border.all(color: c.brand) : null,
        boxShadow: focusedStyle ? [BoxShadow(color: c.ring, spreadRadius: 3)] : null,
      ),
      child: Row(
        children: [
          Icon(InOneIcons.search, size: 20, color: c.hint),
          const SizedBox(width: 10),
          Expanded(
            child: TextField(
              controller: controller,
              onChanged: onChanged,
              autofocus: autofocus,
              cursorColor: c.link,
              textInputAction: TextInputAction.search,
              style: InOneText.style(13.5, FontWeight.w500, c.text),
              decoration: InputDecoration(
                isDense: true,
                border: InputBorder.none,
                hintText: context.tr(hint),
                hintStyle: InOneText.style(13.5, FontWeight.w400, c.hint),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Полоса прогресса.
class InOneProgressBar extends StatelessWidget {
  const InOneProgressBar({super.key, required this.value, this.color});
  final double value;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return ClipRRect(
      borderRadius: BorderRadius.circular(3),
      child: LinearProgressIndicator(
        value: value.clamp(0.0, 1.0).toDouble(),
        minHeight: 6,
        backgroundColor: c.border,
        valueColor: AlwaysStoppedAnimation<Color>(color ?? c.brand),
      ),
    );
  }
}

/// Вкладки с подчёркиванием.
class InOneTabsBar extends StatelessWidget {
  const InOneTabsBar({super.key, required this.labels, required this.selected, required this.onChanged});
  final List<String> labels;
  final int selected;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.border))),
      child: Row(
        children: [
          for (var i = 0; i < labels.length; i++)
            Semantics(
              button: true,
              selected: i == selected,
              label: labels[i],
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onChanged(i),
                child: Container(
                  margin: const EdgeInsets.only(right: 22),
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  decoration: BoxDecoration(
                    border: Border(
                      bottom: BorderSide(color: i == selected ? c.brand : Colors.transparent, width: 2),
                    ),
                  ),
                  child: Text(
                    labels[i],
                    style: InOneText.style(13.5, FontWeight.w600, i == selected ? c.text : c.muted),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

/// Метка статуса/роли (`.st`).
class InOneStatusChip extends StatelessWidget {
  const InOneStatusChip(this.label, {super.key, this.tone = InOneChipTone.green});
  final String label;
  final InOneChipTone tone;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = inOneToneOf(context.inone, tone);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(7)),
      child: Text(label, maxLines: 1, style: InOneText.style(10, FontWeight.w700, fg)),
    );
  }
}

/// Малая кнопка в строке (`.sbtn`).
class InOneSmallButton extends StatelessWidget {
  const InOneSmallButton({super.key, required this.label, required this.onTap, this.primary = false, this.icon, this.loading = false});
  final String label;
  final VoidCallback? onTap;
  final bool primary;
  final IconData? icon;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final fg = primary ? c.onAccent : c.text;
    return Opacity(
      opacity: onTap == null ? 0.5 : 1,
      child: Material(
        color: primary ? c.accent : Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: primary ? BorderSide.none : BorderSide(color: c.line),
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: loading ? null : onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (loading)
                  SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2, color: fg))
                else if (icon != null)
                  Icon(icon, size: 16, color: fg),
                if (loading || icon != null) const SizedBox(width: 6),
                Text(label, style: InOneText.style(12.5, FontWeight.w700, fg)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Кнопка-«пилюля» выбора роли/значения (`Խմբագիր ˅`).
class InOneRolePill extends StatelessWidget {
  const InOneRolePill(this.label, {super.key, this.onTap});
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(InOneRadius.pill)),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(label, style: InOneText.style(11.5, FontWeight.w700, c.textSoft)),
            const SizedBox(width: 4),
            Icon(InOneIcons.chevronDown, size: 14, color: c.textSoft),
          ],
        ),
      ),
    );
  }
}

class InOneTileAction {
  const InOneTileAction({required this.icon, required this.label, required this.onTap, this.danger = false});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final bool danger;
}

/// Ряд плиток-действий (иконка над подписью).
class InOneActionTiles extends StatelessWidget {
  const InOneActionTiles({super.key, required this.actions, this.padding = const EdgeInsets.fromLTRB(20, 18, 20, 0)});
  final List<InOneTileAction> actions;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Padding(
      padding: padding,
      child: Row(
        children: [
          for (var i = 0; i < actions.length; i++) ...[
            if (i > 0) const SizedBox(width: 10),
            Expanded(
              child: Semantics(
                button: true,
                label: actions[i].label,
                child: GestureDetector(
                  onTap: actions[i].onTap,
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(4, 13, 4, 11),
                    decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(14)),
                    child: Column(
                      children: [
                        Icon(actions[i].icon, size: 22, color: actions[i].danger ? c.dangerText : c.link),
                        const SizedBox(height: 7),
                        Text(
                          actions[i].label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: InOneText.style(11, FontWeight.w600, actions[i].danger ? c.dangerText : c.textSoft),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

/// Фото/превью с заданным соотношением сторон (заглушка со штриховкой, если изображения нет).
class InOnePhoto extends StatelessWidget {
  const InOnePhoto({super.key, required this.aspectRatio, this.image, this.radius = 14, this.label = ''});
  final double aspectRatio;
  final ImageProvider? image;
  final double radius;
  final String label;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return AspectRatio(
      aspectRatio: aspectRatio,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: image != null
            ? Image(image: image!, fit: BoxFit.cover)
            : InOneStripeBox(
                stripe: 6,
                radius: radius,
                borderColor: c.stripeB,
                child: Center(child: Text(label, style: InOneText.style(12, FontWeight.w600, c.muted))),
              ),
      ),
    );
  }
}

/// Подпись поля формы (`.lbl`).
class InOneFieldLabel extends StatelessWidget {
  const InOneFieldLabel(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(left: 2, bottom: 6),
        child: Text(text, style: InOneText.style(13, FontWeight.w600, context.inone.sub)),
      );
}

/// Поле-блок формы с рамкой (для значений, по которым открывается выбор).
class InOneFormBox extends StatelessWidget {
  const InOneFormBox({super.key, required this.child, this.onTap, this.height = 52, this.filled = false, this.highlight = false});
  final Widget child;
  final VoidCallback? onTap;
  final double height;

  /// Нередактируемое поле (серая подложка).
  final bool filled;

  /// Рамка акцентного цвета (поле в фокусе).
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final box = Container(
      height: height,
      padding: const EdgeInsets.symmetric(horizontal: 16),
      alignment: Alignment.centerLeft,
      decoration: BoxDecoration(
        color: filled ? c.fill : null,
        border: Border.all(color: filled ? c.fill : (highlight ? c.brand : c.line)),
        borderRadius: BorderRadius.circular(InOneRadius.field),
        boxShadow: highlight ? [BoxShadow(color: c.ring, spreadRadius: 3)] : null,
      ),
      child: child,
    );
    if (onTap == null) return box;
    return GestureDetector(behavior: HitTestBehavior.opaque, onTap: onTap, child: box);
  }
}

/// Группа формы: подпись + содержимое + нижний отступ 14.
class InOneFormGroup extends StatelessWidget {
  const InOneFormGroup({super.key, required this.label, required this.child});
  final String label;
  final Widget child;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [InOneFieldLabel(label), child],
        ),
      );
}
