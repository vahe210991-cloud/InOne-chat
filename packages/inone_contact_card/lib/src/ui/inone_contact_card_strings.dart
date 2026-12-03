import '../domain/contact_card.dart';

class InOneContactCardStrings {
  const InOneContactCardStrings({
    required this.addToContacts, required this.openProfile, required this.openWebsite,
    required this.saveToDeviceContacts, required this.organization, required this.phone,
    required this.workPhone, required this.email, required this.workEmail, required this.website,
    required this.address, required this.telegram, required this.moreTemplate, required this.noContactData,
    required this.modeView, required this.modeExchange, required this.receivedTemplate,
    required this.channelQr, required this.channelNfc, required this.channelLink,
    required this.channelBluetooth, required this.showQr,
  });
  final String addToContacts, openProfile, openWebsite, saveToDeviceContacts, organization;
  final String phone, workPhone, email, workEmail, website, address, telegram;
  final String moreTemplate, noContactData, modeView, modeExchange, receivedTemplate;
  final String channelQr, channelNfc, channelLink, channelBluetooth, showQr;
  String more(int n) => moreTemplate.replaceAll('{n}', '$n');
  String channelName(ContactCardChannel c) => switch (c) {
    ContactCardChannel.qr => channelQr,
    ContactCardChannel.nfc => channelNfc,
    ContactCardChannel.link => channelLink,
    ContactCardChannel.bluetooth => channelBluetooth,
  };
  String receivedVia(ContactCardChannel c) => receivedTemplate.replaceAll('{channel}', channelName(c));
  String labelFor(ContactMethod m) {
    final work = m.label == ContactMethodLabel.work;
    return switch (m.type) {
      ContactMethodType.phone => work ? workPhone : phone,
      ContactMethodType.email => work ? workEmail : email,
      ContactMethodType.website => website,
      ContactMethodType.telegram => telegram,
      ContactMethodType.address => address,
    };
  }
}
