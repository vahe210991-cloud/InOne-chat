import 'package:flutter/material.dart';

class InOneContactCardStyle extends ThemeExtension<InOneContactCardStyle> {
  const InOneContactCardStyle({required this.bg, required this.fill, required this.border, required this.line, required this.rowline, required this.text, required this.textSoft, required this.sub, required this.muted, required this.link, required this.accent, required this.onAccent, required this.soft, required this.shadow});
  final Color bg, fill, border, line, rowline, text, textSoft, sub, muted, link, accent, onAccent, soft, shadow;
  static InOneContactCardStyle of(BuildContext context) {
    final s = Theme.of(context).extension<InOneContactCardStyle>();
    if (s == null) throw FlutterError('InOneContactCardStyle is not registered. Add it to ThemeData.extensions from InOne design tokens or pass style:.');
    return s;
  }
  @override
  InOneContactCardStyle copyWith({Color? bg, Color? fill, Color? border, Color? line, Color? rowline, Color? text, Color? textSoft, Color? sub, Color? muted, Color? link, Color? accent, Color? onAccent, Color? soft, Color? shadow}) =>
    InOneContactCardStyle(bg:bg??this.bg, fill:fill??this.fill, border:border??this.border, line:line??this.line, rowline:rowline??this.rowline, text:text??this.text, textSoft:textSoft??this.textSoft, sub:sub??this.sub, muted:muted??this.muted, link:link??this.link, accent:accent??this.accent, onAccent:onAccent??this.onAccent, soft:soft??this.soft, shadow:shadow??this.shadow);
  @override
  InOneContactCardStyle lerp(InOneContactCardStyle? other, double t) {
    if (other == null) return this;
    return InOneContactCardStyle(bg:Color.lerp(bg,other.bg,t)!, fill:Color.lerp(fill,other.fill,t)!, border:Color.lerp(border,other.border,t)!, line:Color.lerp(line,other.line,t)!, rowline:Color.lerp(rowline,other.rowline,t)!, text:Color.lerp(text,other.text,t)!, textSoft:Color.lerp(textSoft,other.textSoft,t)!, sub:Color.lerp(sub,other.sub,t)!, muted:Color.lerp(muted,other.muted,t)!, link:Color.lerp(link,other.link,t)!, accent:Color.lerp(accent,other.accent,t)!, onAccent:Color.lerp(onAccent,other.onAccent,t)!, soft:Color.lerp(soft,other.soft,t)!, shadow:Color.lerp(shadow,other.shadow,t)!);
  }
  static const double cardRadius=20, cardPadding=20, avatarSize=72, logoRadius=16, buttonHeight=48, buttonRadius=14, tileSize=36, tileRadius=11, iconSize=19, pillHeight=26;
  TextStyle _t(double size, FontWeight weight, Color color, {double? height, double? letterSpacing}) => TextStyle(fontSize:size,fontWeight:weight,color:color,height:height,letterSpacing:letterSpacing,fontFamilyFallback:const ['Noto Sans Armenian']);
  TextStyle get name => _t(18,FontWeight.w700,text,height:1.25);
  TextStyle get caption => _t(13,FontWeight.w400,textSoft);
  TextStyle get meta => _t(12,FontWeight.w400,muted);
  TextStyle get initials => _t(26,FontWeight.w700,link);
  TextStyle get pill => _t(11.5,FontWeight.w600,textSoft);
  TextStyle get pillBold => _t(11.5,FontWeight.w700,textSoft,letterSpacing:0.46);
  TextStyle get description => _t(13,FontWeight.w400,textSoft,height:1.5);
  TextStyle get label => _t(11.5,FontWeight.w400,muted);
  TextStyle get value => _t(15,FontWeight.w600,text);
  TextStyle get more => _t(12.5,FontWeight.w700,link);
  TextStyle get noData => _t(13,FontWeight.w400,sub,height:1.5);
  TextStyle get chip => _t(11.5,FontWeight.w700,link);
  TextStyle buttonText(Color color) => _t(14,FontWeight.w700,color);
  TextStyle tileLabel(Color color) => _t(12,FontWeight.w600,color);
}
