import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'contact_card_profile_settings.dart';

class ContactCardSettingsStrings {
  const ContactCardSettingsStrings({
    required this.title, required this.loading, required this.loadFailed,
    required this.retry, required this.save, required this.saved,
    required this.publicId, required this.copy, required this.displayName,
    required this.shareDisplayName, required this.shareInoneId,
    required this.headline, required this.shareHeadline,
    required this.organizationName, required this.shareOrganizationName,
    required this.description, required this.shareDescription,
    required this.methods, required this.addMethod, required this.noMethods,
    required this.phone, required this.email, required this.website,
    required this.telegram, required this.address, required this.work,
    required this.general, required this.personal, required this.methodValue,
    required this.methodLabel, required this.publishMethod, required this.add,
    required this.cancel, required this.delete, required this.privateLabel,
    required this.publishedLabel, required this.saveFailed,
  });

  final String title, loading, loadFailed, retry, save, saved, publicId, copy;
  final String displayName, shareDisplayName, shareInoneId;
  final String headline, shareHeadline, organizationName, shareOrganizationName;
  final String description, shareDescription, methods, addMethod, noMethods;
  final String phone, email, website, telegram, address;
  final String work, general, personal, methodValue, methodLabel, publishMethod;
  final String add, cancel, delete, privateLabel, publishedLabel, saveFailed;

  String typeLabel(ContactCardMethodType type) => switch (type) {
    ContactCardMethodType.phone => phone,
    ContactCardMethodType.email => email,
    ContactCardMethodType.website => website,
    ContactCardMethodType.telegram => telegram,
    ContactCardMethodType.address => address,
  };

  String? labelText(ContactCardMethodLabel? label) => switch (label) {
    ContactCardMethodLabel.work => work,
    ContactCardMethodLabel.general => general,
    ContactCardMethodLabel.personal => personal,
    null => null,
  };
}

class InOneContactCardSettingsScreen extends StatefulWidget {
  const InOneContactCardSettingsScreen({
    super.key,
    required this.repository,
    required this.strings,
    this.onClose,
  });

  final ContactCardProfileSettingsRepository repository;
  final ContactCardSettingsStrings strings;
  final VoidCallback? onClose;

  @override
  State<InOneContactCardSettingsScreen> createState() => _InOneContactCardSettingsScreenState();
}

class _InOneContactCardSettingsScreenState extends State<InOneContactCardSettingsScreen> {
  final _headline = TextEditingController();
  final _organizationName = TextEditingController();
  final _description = TextEditingController();
  ContactCardProfileSettings? _settings;
  List<ContactCardMethodSettings> _methods = const [];
  bool _shareDisplayName = false;
  bool _shareInoneId = false;
  bool _shareHeadline = false;
  bool _shareOrganizationName = false;
  bool _shareDescription = false;
  bool _loading = true;
  bool _saving = false;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _headline.dispose();
    _organizationName.dispose();
    _description.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _failed = false; });
    try {
      final results = await Future.wait<Object>([
        widget.repository.getMySettings(),
        widget.repository.listMyMethods(),
      ]);
      final settings = results[0] as ContactCardProfileSettings;
      final methods = results[1] as List<ContactCardMethodSettings>;
      if (!mounted) return;
      setState(() {
        _settings = settings;
        _methods = methods;
        _headline.text = settings.headline ?? '';
        _organizationName.text = settings.organizationName ?? '';
        _description.text = settings.description ?? '';
        _shareDisplayName = settings.shareDisplayName;
        _shareInoneId = settings.shareInoneId;
        _shareHeadline = settings.shareHeadline;
        _shareOrganizationName = settings.shareOrganizationName;
        _shareDescription = settings.shareDescription;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() { _loading = false; _failed = true; });
    }
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      final settings = await widget.repository.updateMySettings({
        'shareDisplayName': _shareDisplayName,
        'shareInoneId': _shareInoneId,
        'headline': _headline.text.trim().isEmpty ? null : _headline.text.trim(),
        'shareHeadline': _shareHeadline,
        'organizationName': _organizationName.text.trim().isEmpty ? null : _organizationName.text.trim(),
        'shareOrganizationName': _shareOrganizationName,
        'description': _description.text.trim().isEmpty ? null : _description.text.trim(),
        'shareDescription': _shareDescription,
      });
      if (!mounted) return;
      setState(() { _settings = settings; _saving = false; });
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.strings.saved)));
    } catch (_) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.strings.saveFailed)));
    }
  }

  Future<void> _toggleMethod(ContactCardMethodSettings method, bool value) async {
    try {
      final updated = await widget.repository.updateMyMethod(method.id, {
        'type': method.type.name,
        'value': method.value,
        if (method.label != null) 'label': method.label!.name,
        'isPublished': value,
        'sortOrder': method.sortOrder,
      });
      if (!mounted) return;
      setState(() {
        _methods = [for (final item in _methods) if (item.id == updated.id) updated else item];
      });
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.strings.saveFailed)));
    }
  }

  Future<void> _deleteMethod(ContactCardMethodSettings method) async {
    try {
      await widget.repository.deleteMyMethod(method.id);
      if (mounted) setState(() => _methods = _methods.where((item) => item.id != method.id).toList(growable: false));
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.strings.saveFailed)));
    }
  }

  Future<void> _addMethod() async {
    final draft = await showDialog<Map<String, Object?>>(
      context: context,
      builder: (context) => _AddMethodDialog(strings: widget.strings),
    );
    if (draft == null) return;
    try {
      final method = await widget.repository.createMyMethod(draft);
      if (mounted) setState(() => _methods = [..._methods, method]);
    } catch (_) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(widget.strings.saveFailed)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final strings = widget.strings;
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        title: Text(strings.title),
        leading: IconButton(
          tooltip: MaterialLocalizations.of(context).backButtonTooltip,
          onPressed: widget.onClose ?? () { if (Navigator.of(context).canPop()) Navigator.of(context).pop(); },
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      body: SafeArea(
        child: _loading
            ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [const CircularProgressIndicator(), const SizedBox(height: 12), Text(strings.loading)]))
            : _failed
                ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [Text(strings.loadFailed), const SizedBox(height: 12), FilledButton(onPressed: _load, child: Text(strings.retry))]))
                : ListView(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
                    children: [
                      if (_settings != null) Card(
                        child: ListTile(
                          title: Text(strings.publicId),
                          subtitle: SelectableText(_settings!.publicId),
                          trailing: IconButton(
                            tooltip: strings.copy,
                            onPressed: () => Clipboard.setData(ClipboardData(text: _settings!.publicId)),
                            icon: const Icon(Icons.copy),
                          ),
                        ),
                      ),
                      SwitchListTile(
                        value: _shareDisplayName,
                        onChanged: (value) => setState(() => _shareDisplayName = value),
                        title: Text(strings.displayName),
                        subtitle: Text(strings.shareDisplayName),
                      ),
                      SwitchListTile(
                        value: _shareInoneId,
                        onChanged: (value) => setState(() => _shareInoneId = value),
                        title: Text(strings.publicId),
                        subtitle: Text(strings.shareInoneId),
                      ),
                      _textField(strings.headline, _headline),
                      SwitchListTile(value: _shareHeadline, onChanged: (v) => setState(() => _shareHeadline = v), title: Text(strings.shareHeadline)),
                      _textField(strings.organizationName, _organizationName),
                      SwitchListTile(value: _shareOrganizationName, onChanged: (v) => setState(() => _shareOrganizationName = v), title: Text(strings.shareOrganizationName)),
                      _textField(strings.description, _description, maxLines: 3),
                      SwitchListTile(value: _shareDescription, onChanged: (v) => setState(() => _shareDescription = v), title: Text(strings.shareDescription)),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: _saving ? null : _save,
                        child: _saving ? const SizedBox(width:18,height:18,child:CircularProgressIndicator(strokeWidth:2)) : Text(strings.save),
                      ),
                      const SizedBox(height: 24),
                      Row(
                        children: [
                          Expanded(child: Text(strings.methods, style: Theme.of(context).textTheme.titleMedium)),
                          TextButton.icon(onPressed: _addMethod, icon: const Icon(Icons.add), label: Text(strings.addMethod)),
                        ],
                      ),
                      if (_methods.isEmpty) Padding(
                        padding: const EdgeInsets.symmetric(vertical: 18),
                        child: Text(strings.noMethods, style: TextStyle(color: colors.onSurfaceVariant)),
                      ),
                      for (final method in _methods)
                        Card(
                          key: ValueKey('method-${method.id}'),
                          child: ListTile(
                            title: Text(strings.typeLabel(method.type)),
                            subtitle: Text('${method.value}${strings.labelText(method.label) == null ? '' : ' · ${strings.labelText(method.label)}'}'),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Switch(
                                  value: method.isPublished,
                                  onChanged: (value) => _toggleMethod(method, value),
                                ),
                                IconButton(onPressed: () => _deleteMethod(method), icon: const Icon(Icons.delete_outline)),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
      ),
    );
  }

  Widget _textField(String label, TextEditingController controller, {int maxLines = 1}) =>
      Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: TextField(
          controller: controller,
          maxLines: maxLines,
          decoration: InputDecoration(labelText: label, filled: true),
        ),
      );
}

class _AddMethodDialog extends StatefulWidget {
  const _AddMethodDialog({required this.strings});
  final ContactCardSettingsStrings strings;

  @override
  State<_AddMethodDialog> createState() => _AddMethodDialogState();
}

class _AddMethodDialogState extends State<_AddMethodDialog> {
  final _value = TextEditingController();
  ContactCardMethodType _type = ContactCardMethodType.phone;
  ContactCardMethodLabel? _label;
  bool _publish = false;

  @override
  void dispose() { _value.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final strings = widget.strings;
    return AlertDialog(
      title: Text(strings.addMethod),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            DropdownButtonFormField<ContactCardMethodType>(
              initialValue: _type,
              items: [for (final type in ContactCardMethodType.values) DropdownMenuItem(value:type,child:Text(strings.typeLabel(type)))],
              onChanged: (value) { if (value != null) setState(() => _type = value); },
            ),
            TextField(controller:_value,decoration:InputDecoration(labelText:strings.methodValue),onChanged:(_)=>setState((){})),
            DropdownButtonFormField<ContactCardMethodLabel?>(
              initialValue:_label,
              items:[
                DropdownMenuItem<ContactCardMethodLabel?>(value:null,child:Text(strings.methodLabel)),
                for(final label in ContactCardMethodLabel.values)
                  DropdownMenuItem<ContactCardMethodLabel?>(value:label,child:Text(strings.labelText(label)!)),
              ],
              onChanged:(value)=>setState(()=>_label=value),
            ),
            CheckboxListTile(
              value:_publish,
              onChanged:(value)=>setState(()=>_publish=value??false),
              title:Text(strings.publishMethod),
              contentPadding:EdgeInsets.zero,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed:()=>Navigator.of(context).pop(),child:Text(strings.cancel)),
        FilledButton(
          onPressed:_value.text.trim().isEmpty?null:()=>Navigator.of(context).pop({
            'type':_type.name,
            'value':_value.text.trim(),
            if(_label!=null)'label':_label!.name,
            'isPublished':_publish,
            'sortOrder':0,
          }),
          child:Text(strings.add),
        ),
      ],
    );
  }
}
