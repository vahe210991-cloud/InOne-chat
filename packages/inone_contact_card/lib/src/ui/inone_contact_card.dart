import 'package:flutter/material.dart';
import '../domain/contact_card.dart';
import '../presentation/contact_card_view_model.dart';
import 'inone_contact_card_strings.dart';
import 'inone_contact_card_style.dart';

enum InOneCardIcon { phone, email, website, telegram, address, qr, nfc, bluetooth, link }
typedef InOneCardIconBuilder = Widget Function(BuildContext context, InOneCardIcon icon, double size, Color color);

class InOneCardAvatarSpec {
  const InOneCardAvatarSpec({required this.card, required this.size, required this.borderRadius, required this.initials, required this.fallback});
  final ContactCard card;
  final double size;
  final BorderRadius borderRadius;
  final String initials;
  final Widget fallback;
}
typedef InOneCardAvatarBuilder = Widget Function(BuildContext context, InOneCardAvatarSpec spec);

InOneCardIcon _iconFor(ContactMethodType t) => switch (t) {
  ContactMethodType.phone => InOneCardIcon.phone,
  ContactMethodType.email => InOneCardIcon.email,
  ContactMethodType.website => InOneCardIcon.website,
  ContactMethodType.telegram => InOneCardIcon.telegram,
  ContactMethodType.address => InOneCardIcon.address,
};

class InOneContactCard extends StatefulWidget {
  const InOneContactCard({super.key, required this.card, required this.strings, required this.iconBuilder, required this.avatarBuilder, this.mode=InOneContactCardMode.interactive, this.style, this.metaLine, this.maxVisibleContacts=4, this.onAddToContacts, this.onOpenProfile, this.onOpenWebsite, this.onSaveToDeviceContacts, this.onContactTap});
  final ContactCard card;
  final InOneContactCardStrings strings;
  final InOneCardIconBuilder iconBuilder;
  final InOneCardAvatarBuilder avatarBuilder;
  final InOneContactCardMode mode;
  final InOneContactCardStyle? style;
  final String? metaLine;
  final int maxVisibleContacts;
  final VoidCallback? onAddToContacts, onOpenProfile, onOpenWebsite, onSaveToDeviceContacts;
  final ValueChanged<ContactMethod>? onContactTap;
  @override
  State<InOneContactCard> createState() => _InOneContactCardState();
}

class _InOneContactCardState extends State<InOneContactCard> {
  bool expanded = false;
  @override
  void didUpdateWidget(covariant InOneContactCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.card.subject != widget.card.subject || oldWidget.card.displayName != widget.card.displayName) expanded = false;
  }

  VoidCallback? _callback(CardActionKind a) => switch(a) {
    CardActionKind.addToContacts => widget.onAddToContacts,
    CardActionKind.openProfile => widget.onOpenProfile,
    CardActionKind.openWebsite => widget.onOpenWebsite,
    CardActionKind.saveToDeviceContacts => widget.onSaveToDeviceContacts,
  };
  String _label(CardActionKind a) => switch(a) {
    CardActionKind.addToContacts => widget.strings.addToContacts,
    CardActionKind.openProfile => widget.strings.openProfile,
    CardActionKind.openWebsite => widget.strings.openWebsite,
    CardActionKind.saveToDeviceContacts => widget.strings.saveToDeviceContacts,
  };

  @override
  Widget build(BuildContext context) {
    final s = widget.style ?? InOneContactCardStyle.of(context);
    final vm = ContactCardViewModel(widget.card, expanded:expanded, maxVisibleContacts:widget.maxVisibleContacts);
    final actions = resolveCardActions(widget.card, mode:widget.mode).where((a)=>_callback(a)!=null).toList();
    final card = widget.card;
    return DecoratedBox(
      decoration: BoxDecoration(color:s.bg,borderRadius:BorderRadius.circular(InOneContactCardStyle.cardRadius),border:Border.all(color:s.border),boxShadow:[BoxShadow(color:s.shadow,blurRadius:14,offset:const Offset(0,4))]),
      child: Padding(
        padding:const EdgeInsets.all(InOneContactCardStyle.cardPadding),
        child: Column(crossAxisAlignment:CrossAxisAlignment.stretch,mainAxisSize:MainAxisSize.min,children:[
          Row(children:[
            _avatar(s,vm),
            const SizedBox(width:14),
            Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
              Text(card.displayName,maxLines:2,overflow:TextOverflow.ellipsis,style:s.name),
              if (card.kind==ContactCardKind.organization) Text(widget.strings.organization,style:s.caption)
              else if (vm.caption!=null) Text(vm.caption!,style:s.caption),
              if ((widget.metaLine ?? vm.meta)!=null) Text(widget.metaLine ?? vm.meta!,style:s.meta),
            ])),
          ]),
          if (vm.showsIdentifiers) Padding(padding:const EdgeInsets.only(top:14),child:Wrap(spacing:8,children:[
            if(card.inoneId!=null) _pill('InOne ID · ${card.inoneId}',s),
            if(card.username!=null) _pill('@${card.username}',s),
          ])),
          if (card.description!=null && card.description!.isNotEmpty) Padding(padding:const EdgeInsets.only(top:14),child:Text(card.description!,maxLines:2,overflow:TextOverflow.ellipsis,style:s.description)),
          if (vm.visibleContacts.isNotEmpty) ...[
            Padding(padding:const EdgeInsets.only(top:16,bottom:4),child:Container(height:1,color:s.rowline)),
            for(final method in vm.visibleContacts) _contactRow(method,s),
            if(vm.hiddenContactsCount>0) TextButton(onPressed:()=>setState(()=>expanded=true),style:TextButton.styleFrom(alignment:AlignmentDirectional.centerStart),child:Text(widget.strings.more(vm.hiddenContactsCount),style:s.more)),
          ] else Padding(padding:const EdgeInsets.only(top:16),child:Text(widget.strings.noContactData,style:s.noData)),
          if(actions.isNotEmpty) Padding(padding:const EdgeInsets.only(top:16),child:Column(children:[
            for(var i=0;i<actions.length;i++) Padding(padding:EdgeInsets.only(top:i==0?0:10),child:SizedBox(width:double.infinity,height:InOneContactCardStyle.buttonHeight,child:FilledButton(onPressed:_callback(actions[i]),style:FilledButton.styleFrom(backgroundColor:i==0?s.accent:s.bg,foregroundColor:i==0?s.onAccent:s.text,shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(InOneContactCardStyle.buttonRadius),side:i==0?BorderSide.none:BorderSide(color:s.line))),child:Text(_label(actions[i]),maxLines:1,overflow:TextOverflow.ellipsis)))),
          ])),
        ]),
      ),
    );
  }

  Widget _avatar(InOneContactCardStyle s, ContactCardViewModel vm) {
    const size=InOneContactCardStyle.avatarSize;
    final radius=BorderRadius.circular(widget.card.kind==ContactCardKind.organization?InOneContactCardStyle.logoRadius:size/2);
    final fallback=Container(width:size,height:size,alignment:Alignment.center,decoration:BoxDecoration(color:s.soft,borderRadius:radius),child:Text(vm.initials,style:s.initials));
    return SizedBox(width:size,height:size,child:widget.avatarBuilder(context,InOneCardAvatarSpec(card:widget.card,size:size,borderRadius:radius,initials:vm.initials,fallback:fallback)));
  }

  Widget _pill(String text, InOneContactCardStyle s) => DecoratedBox(decoration:BoxDecoration(color:s.fill,borderRadius:BorderRadius.circular(999),border:Border.all(color:s.line)),child:Padding(padding:const EdgeInsets.symmetric(horizontal:10,vertical:6),child:Text(text,style:s.pill)));
  Widget _contactRow(ContactMethod m, InOneContactCardStyle s) {
    final split=splitForMiddleEllipsis(m);
    final value=split.tail.isEmpty?Text(split.head,maxLines:1,overflow:TextOverflow.ellipsis,style:s.value):Row(children:[Flexible(child:Text(split.head,maxLines:1,overflow:TextOverflow.ellipsis,softWrap:false,style:s.value)),Text(split.tail,maxLines:1,softWrap:false,style:s.value)]);
    final row=Padding(padding:const EdgeInsets.symmetric(vertical:9),child:Row(children:[
      Container(width:InOneContactCardStyle.tileSize,height:InOneContactCardStyle.tileSize,alignment:Alignment.center,decoration:BoxDecoration(color:s.fill,borderRadius:BorderRadius.circular(InOneContactCardStyle.tileRadius)),child:widget.iconBuilder(context,_iconFor(m.type),InOneContactCardStyle.iconSize,s.text)),
      const SizedBox(width:12),
      Expanded(child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[Text(widget.strings.labelFor(m),style:s.label),value])),
    ]));
    return m.launchUri==null||widget.onContactTap==null?row:InkWell(onTap:()=>widget.onContactTap!(m),borderRadius:BorderRadius.circular(12),child:row);
  }
}
