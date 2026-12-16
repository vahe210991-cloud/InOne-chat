import 'dart:math' as math;

import 'package:flutter/material.dart' hide Text;

import '../models/inone_contact_card_models.dart';
import '../theme/inone_theme.dart';
import 'inone_icons.dart';
import 'inone_text.dart';

/// Визитка InOne: шапка на `heroBg` с монограммой и «сигнальными» дугами,
/// тело с плитками контактов, кнопки внизу. Варианты: личная, деловая,
/// организационная и режим обмена (утверждённые макеты Visit-*).
class InOneContactCard extends StatelessWidget {
  const InOneContactCard({
    super.key,
    required this.data,
    this.selectedMethod = InOneCardMethod.qr,
    this.onMethod,
    this.onPrimary,
    this.onShare,
  });

  final InOneContactCardData data;

  /// Выбранный способ обмена (только в режиме обмена).
  final InOneCardMethod selectedMethod;
  final ValueChanged<InOneCardMethod>? onMethod;

  /// Основная кнопка: «Ավելացնել կոնտակտներում» или «Ցույց տալ QR» в режиме обмена.
  final VoidCallback? onPrimary;

  /// Вторичная кнопка «Կիսվել» (только личная карточка в режиме просмотра).
  final VoidCallback? onShare;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Container(
      decoration: BoxDecoration(
        color: c.bg,
        border: Border.all(color: c.border),
        borderRadius: BorderRadius.circular(16),
        boxShadow: [BoxShadow(color: c.avatarShadow, blurRadius: 14, offset: const Offset(0, 4))],
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [_hero(context), _body(context)],
        ),
      ),
    );
  }

  Widget _hero(BuildContext context) {
    final c = context.inone;
    final d = data;
    final exchange = d.mode == InOneCardMode.exchange;
    return Container(
      color: c.heroBg,
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 22),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(width: 7, height: 7, decoration: BoxDecoration(color: c.heroPillFg, shape: BoxShape.circle)),
              const SizedBox(width: 7),
              Expanded(
                child: Text(
                  d.brand,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: InOneText.style(13, FontWeight.w700, c.heroFg),
                ),
              ),
              const SizedBox(width: 10),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                decoration: BoxDecoration(color: c.heroPillBg, borderRadius: BorderRadius.circular(999)),
                child: Text(d.modeLabel, maxLines: 1, style: InOneText.style(11, FontWeight.w700, c.heroPillFg)),
              ),
            ],
          ),
          const SizedBox(height: 20),
          _Monogram(data: d),
          const SizedBox(height: 18),
          Text(
            d.name,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: InOneText.style(28, FontWeight.w700, c.heroFg, height: 1.1, letterSpacing: -0.56),
          ),
          const SizedBox(height: 6),
          Text(d.role, maxLines: 2, overflow: TextOverflow.ellipsis, style: InOneText.style(13, FontWeight.w500, c.heroMuted)),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
            decoration: BoxDecoration(color: c.heroPillBg, borderRadius: BorderRadius.circular(999)),
            child: Text(
              d.identifier,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: InOneText.style(11, FontWeight.w600, c.heroPillFg, letterSpacing: 0.66),
            ),
          ),
          if (exchange) ...[
            const SizedBox(height: 18),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                Expanded(
                  child: Text(
                    d.exchangeHint ?? '',
                    style: InOneText.style(13, FontWeight.w500, c.heroMuted, height: 1.45),
                  ),
                ),
                const SizedBox(width: 12),
                const _QrPlaceholder(),
              ],
            ),
          ],
        ],
      ),
    );
  }

  Widget _body(BuildContext context) {
    final c = context.inone;
    final d = data;
    final exchange = d.mode == InOneCardMode.exchange;
    final isPersonal = d.kind == InOneCardKind.personal;
    final children = <Widget>[];
    if (d.bio != null) {
      children.add(Text(d.bio!, style: InOneText.style(15, FontWeight.w500, c.textSoft, height: 1.45)));
    }
    if (d.stats.isNotEmpty) {
      children.add(Padding(padding: const EdgeInsets.only(top: 16), child: _StatsRow(stats: d.stats)));
    }
    if (exchange) {
      children.add(Padding(
        padding: const EdgeInsets.only(top: 16),
        child: _MethodsRow(selected: selectedMethod, onSelect: onMethod),
      ));
    } else {
      children.add(Padding(
        padding: const EdgeInsets.only(top: 16),
        child: _ContactGrid(contacts: d.contacts),
      ));
    }
    children.add(Padding(
      padding: const EdgeInsets.only(top: 18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _CardButton(
            primary: true,
            icon: exchange ? InOneIcons.qrCode : InOneIcons.userAdd,
            label: exchange ? 'Ցույց տալ QR' : 'Ավելացնել կոնտակտներում',
            onTap: onPrimary,
          ),
          if (!exchange && isPersonal) ...[
            const SizedBox(height: 10),
            _CardButton(primary: false, icon: InOneIcons.share, label: 'Կիսվել', onTap: onShare),
          ],
        ],
      ),
    ));
    if (exchange) {
      children.add(const Padding(
        padding: EdgeInsets.only(top: 12),
        child: _Caption('Նույն քարտը բոլոր եղանակներով՝ QR, NFC, Bluetooth, հղում։'),
      ));
    }
    return Padding(
      padding: const EdgeInsets.all(20),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
    );
  }
}

/// Монограмма (круг) или логотип (квадрат) с дугами «сигнала» от центра.
class _Monogram extends StatelessWidget {
  const _Monogram({required this.data});

  final InOneContactCardData data;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final d = data;
    final isOrg = d.kind == InOneCardKind.organization;
    final Widget core;
    if (isOrg) {
      core = Container(
        width: 96,
        height: 96,
        alignment: Alignment.center,
        decoration: BoxDecoration(color: c.heroPillFg, borderRadius: BorderRadius.circular(24)),
        child: Text(d.monogram, style: InOneText.style(30, FontWeight.w800, c.heroBg, letterSpacing: -0.6)),
      );
    } else {
      core = Container(
        width: 96,
        height: 96,
        alignment: Alignment.center,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: c.heroPillBg,
          shape: BoxShape.circle,
          border: Border.all(color: c.heroDivider),
          image: d.avatar == null ? null : DecorationImage(image: d.avatar!, fit: BoxFit.cover),
        ),
        child: d.avatar == null
            ? Text(d.monogram, style: InOneText.style(28, FontWeight.w700, c.heroPillFg, letterSpacing: -0.28))
            : null,
      );
    }
    return SizedBox(
      width: 96,
      height: 96,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned(left: -87, top: -87, child: _SignalArcs(color: c.heroPillFg)),
          core,
        ],
      ),
    );
  }
}

class _SignalArcs extends StatelessWidget {
  const _SignalArcs({required this.color});

  final Color color;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 270,
      height: 270,
      child: CustomPaint(painter: _ArcsPainter(color: color)),
    );
  }
}

class _ArcsPainter extends CustomPainter {
  _ArcsPainter({required this.color});

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final center = size.center(Offset.zero);
    void ring(double r, double opacity) {
      final p = Paint()
        ..color = color.withValues(alpha: opacity)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1;
      canvas.drawCircle(center, r, p);
    }

    ring(46, 0.35);
    ring(80, 0.22);
    ring(114, 0.12);
    final arc = Paint()
      ..color = color.withValues(alpha: 0.9)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(Rect.fromCircle(center: center, radius: 46), -math.pi / 2, math.pi / 2, false, arc);
  }

  @override
  bool shouldRepaint(_ArcsPainter old) => old.color != color;
}

/// Плейсхолдер QR в штриховке: настоящий QR генерируется приложением из ID.
class _QrPlaceholder extends StatelessWidget {
  const _QrPlaceholder();

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Container(
      width: 124,
      height: 124,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: c.heroDivider),
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        alignment: Alignment.center,
        children: [
          CustomPaint(size: const Size(124, 124), painter: _StripePainter(a: c.stripeA, b: c.stripeB)),
          Text('QR', style: InOneText.style(12, FontWeight.w700, c.text, letterSpacing: 0.72)),
        ],
      ),
    );
  }
}

class _StripePainter extends CustomPainter {
  _StripePainter({required this.a, required this.b});

  final Color a;
  final Color b;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = a);
    final band = Paint()..color = b;
    for (double x = -size.height; x < size.width; x += 12) {
      final path = Path()
        ..moveTo(x, 0)
        ..lineTo(x + 6, 0)
        ..lineTo(x + 6 + size.height, size.height)
        ..lineTo(x + size.height, size.height)
        ..close();
      canvas.drawPath(path, band);
    }
  }

  @override
  bool shouldRepaint(_StripePainter old) => old.a != a || old.b != b;
}

class _Tile extends StatelessWidget {
  const _Tile({required this.contact});

  final InOneCardContact contact;

  IconData _icon(InOneCardContactKind k) {
    switch (k) {
      case InOneCardContactKind.phone:
        return InOneIcons.call;
      case InOneCardContactKind.email:
        return InOneIcons.mail;
      case InOneCardContactKind.web:
        return InOneIcons.globe;
      case InOneCardContactKind.address:
        return InOneIcons.pin;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(_icon(contact.kind), size: 18, color: c.link),
          const SizedBox(height: 10),
          Text(
            contact.label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: InOneText.style(11, FontWeight.w600, c.muted, letterSpacing: 0.22),
          ),
          const SizedBox(height: 3),
          Text(
            contact.value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: InOneText.style(13, FontWeight.w600, c.text),
          ),
        ],
      ),
    );
  }
}

/// Сетка контактов: плитки по две в ряд, широкие — на всю ширину.
class _ContactGrid extends StatelessWidget {
  const _ContactGrid({required this.contacts});

  final List<InOneCardContact> contacts;

  @override
  Widget build(BuildContext context) {
    final rows = <Widget>[];
    var pending = <InOneCardContact>[];

    void flush() {
      if (pending.isEmpty) return;
      rows.add(Padding(
        padding: EdgeInsets.only(top: rows.isEmpty ? 0 : 8),
        child: Row(
          children: [
            for (var i = 0; i < pending.length; i++) ...[
              if (i > 0) const SizedBox(width: 8),
              Expanded(child: _Tile(contact: pending[i])),
            ],
          ],
        ),
      ));
      pending = <InOneCardContact>[];
    }

    for (final item in contacts) {
      if (item.wide) {
        flush();
        rows.add(Padding(
          padding: EdgeInsets.only(top: rows.isEmpty ? 0 : 8),
          child: _Tile(contact: item),
        ));
      } else {
        pending.add(item);
        if (pending.length == 2) flush();
      }
    }
    flush();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: rows);
  }
}

class _StatsRow extends StatelessWidget {
  const _StatsRow({required this.stats});

  final List<InOneCardStat> stats;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Row(
      children: [
        for (var i = 0; i < stats.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(
            child: Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(12)),
              child: Column(
                children: [
                  Text(stats[i].value, style: InOneText.style(22, FontWeight.w700, c.text, letterSpacing: -0.22)),
                  const SizedBox(height: 2),
                  Text(stats[i].label, style: InOneText.style(11, FontWeight.w600, c.muted)),
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _MethodsRow extends StatelessWidget {
  const _MethodsRow({required this.selected, required this.onSelect});

  final InOneCardMethod selected;
  final ValueChanged<InOneCardMethod>? onSelect;

  static const _items = <(InOneCardMethod, IconData, String)>[
    (InOneCardMethod.qr, InOneIcons.qrCode, 'QR'),
    (InOneCardMethod.nfc, InOneIcons.nfc, 'NFC'),
    (InOneCardMethod.bluetooth, InOneIcons.bluetooth, 'Bluetooth'),
    (InOneCardMethod.link, InOneIcons.link, 'Հղում'),
  ];

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Row(
      children: [
        for (var i = 0; i < _items.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: onSelect == null ? null : () => onSelect!(_items[i].$1),
              child: Container(
                padding: const EdgeInsets.fromLTRB(4, 12, 4, 10),
                decoration: BoxDecoration(
                  color: _items[i].$1 == selected ? c.heroBg : c.fill,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      _items[i].$2,
                      size: 22,
                      color: _items[i].$1 == selected ? c.heroFg : c.textSoft,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _items[i].$3,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: InOneText.style(
                        11,
                        FontWeight.w600,
                        _items[i].$1 == selected ? c.heroFg : c.textSoft,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _CardButton extends StatelessWidget {
  const _CardButton({required this.primary, required this.icon, required this.label, this.onTap});

  final bool primary;
  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final fg = primary ? c.onAccent : c.text;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Container(
        height: 48,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: primary ? c.accent : c.bg,
          border: primary ? null : Border.all(color: c.line),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 18, color: fg),
            const SizedBox(width: 8),
            Text(label, style: InOneText.style(15, FontWeight.w700, fg)),
          ],
        ),
      ),
    );
  }
}

class _Caption extends StatelessWidget {
  const _Caption(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return Text(
      text,
      textAlign: TextAlign.center,
      style: InOneText.style(12, FontWeight.w500, c.muted, height: 1.4),
    );
  }
}
