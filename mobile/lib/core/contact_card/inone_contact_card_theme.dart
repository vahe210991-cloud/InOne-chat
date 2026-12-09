import 'package:flutter/material.dart';
import 'package:inone_contact_card/inone_contact_card.dart';

import '../../ui_dart_source/theme/inone_colors.dart';

/// Maps the approved InOne light/dark design tokens to the package extension.
InOneContactCardStyle contactCardStyleFromInOneColors(InOneColors colors) {
  return InOneContactCardStyle(
    bg: colors.bg,
    fill: colors.fill,
    border: colors.border,
    line: colors.line,
    rowline: colors.rowLine,
    text: colors.text,
    textSoft: colors.textSoft,
    sub: colors.sub,
    muted: colors.muted,
    link: colors.link,
    accent: colors.accent,
    onAccent: colors.onAccent,
    soft: colors.soft,
    shadow: colors.avatarShadow,
  );
}

ThemeExtension<InOneContactCardStyle> contactCardThemeExtension(InOneColors colors) =>
    contactCardStyleFromInOneColors(colors);
