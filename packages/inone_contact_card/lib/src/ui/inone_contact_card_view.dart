import 'package:flutter/material.dart';
import '../domain/contact_card.dart';
import '../presentation/contact_card_view_model.dart';
import 'inone_contact_card.dart';
import 'inone_contact_card_strings.dart';
import 'inone_contact_card_style.dart';

class InOneContactCardView extends StatelessWidget {
  const InOneContactCardView({super.key, required this.card, required this.strings, required this.iconBuilder, required this.avatarBuilder, this.mode=InOneContactCardMode.interactive, this.receivedVia, this.metaLine, this.style, this.selectedChannel=ContactCardChannel.qr, this.onChannelSelected, this.onShowQr, this.onAddToContacts, this.onOpenProfile, this.onOpenWebsite, this.onSaveToDeviceContacts, this.onContactTap});
  final ContactCard card;
  final InOneContactCardStrings strings;
  final InOneCardIconBuilder iconBuilder;
  final InOneCardAvatarBuilder avatarBuilder;
  final InOneContactCardMode mode;
  final ContactCardChannel? receivedVia;
  final String? metaLine;
  final InOneContactCardStyle? style;
  final ContactCardChannel selectedChannel;
  final ValueChanged<ContactCardChannel>? onChannelSelected;
  final VoidCallback? onShowQr, onAddToContacts, onOpenProfile, onOpenWebsite, onSaveToDeviceContacts;
  final ValueChanged<ContactMethod>? onContactTap;

  String? _chipText() => switch (mode) {
    InOneContactCardMode.interactive => receivedVia == null ? null : strings.receivedVia(receivedVia!),
    InOneContactCardMode.preview => strings.modeView,
    InOneContactCardMode.exchange => strings.modeExchange,
  };

  @override
  Widget build(BuildContext context) {
    final s = style ?? InOneContactCardStyle.of(context);
    final chip = _chipText();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      if (chip != null) ...[Align(alignment: AlignmentDirectional.centerEnd, child: DecoratedBox(decoration: BoxDecoration(color:s.soft,borderRadius:BorderRadius.circular(999)),child:Padding(padding:const EdgeInsets.symmetric(horizontal:10,vertical:5),child:Text(chip,style:s.chip)))), const SizedBox(height:10)],
      InOneContactCard(card:card,strings:strings,iconBuilder:iconBuilder,avatarBuilder:avatarBuilder,mode:mode,style:s,metaLine:metaLine,onAddToContacts:onAddToContacts,onOpenProfile:onOpenProfile,onOpenWebsite:onOpenWebsite,onSaveToDeviceContacts:onSaveToDeviceContacts,onContactTap:onContactTap),
      if (mode == InOneContactCardMode.exchange) ...[
        const SizedBox(height:10),
        Row(children:[
          for (final channel in [ContactCardChannel.qr,ContactCardChannel.nfc,ContactCardChannel.bluetooth,ContactCardChannel.link])
            Expanded(child:Padding(padding:const EdgeInsets.symmetric(horizontal:2),child:OutlinedButton(onPressed:onChannelSelected==null?null:()=>onChannelSelected!(channel),child:Text(strings.channelName(channel))))),
        ]),
        if (selectedChannel==ContactCardChannel.qr && onShowQr!=null) Padding(padding:const EdgeInsets.only(top:8),child:FilledButton(onPressed:onShowQr,child:Text(strings.showQr))),
      ],
    ]);
  }
}
