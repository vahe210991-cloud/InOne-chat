import 'package:flutter/material.dart';

import '../../models/inone_contact_card_models.dart';
import '../../widgets/inone_contact_card.dart';
import '../../widgets/inone_screen_kit.dart';

/// Визитка InOne на экране: шапка «Վիզիտկա», карточка и выбор способа обмена.
/// Экран показывает утверждённые макеты Visit-*: личная, деловая, организационная, обмен.
class InOneContactCardScreen extends StatefulWidget {
  const InOneContactCardScreen({
    super.key,
    required this.data,
    required this.onBack,
    this.onAddContact,
    this.onShare,
    this.onShowQr,
    this.onMethodChosen,
  });

  final InOneContactCardData data;
  final VoidCallback onBack;

  /// «Ավելացնել կոնտակտներում».
  final VoidCallback? onAddContact;

  /// «Կիսվել» (только личная карточка).
  final VoidCallback? onShare;

  /// «Ցույց տալ QR» в режиме обмена.
  final VoidCallback? onShowQr;

  /// Выбор способа обмена (QR, NFC, Bluetooth, ссылка).
  final ValueChanged<InOneCardMethod>? onMethodChosen;

  @override
  State<InOneContactCardScreen> createState() => _InOneContactCardScreenState();
}

class _InOneContactCardScreenState extends State<InOneContactCardScreen> {
  InOneCardMethod _method = InOneCardMethod.qr;

  @override
  Widget build(BuildContext context) {
    final exchange = widget.data.mode == InOneCardMode.exchange;
    return InOneKitScreen(
      title: 'Վիզիտկա',
      onBack: widget.onBack,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 20),
          child: InOneContactCard(
            data: widget.data,
            selectedMethod: _method,
            onMethod: (m) {
              setState(() => _method = m);
              widget.onMethodChosen?.call(m);
            },
            onPrimary: exchange ? widget.onShowQr : widget.onAddContact,
            onShare: widget.onShare,
          ),
        ),
      ],
    );
  }
}
