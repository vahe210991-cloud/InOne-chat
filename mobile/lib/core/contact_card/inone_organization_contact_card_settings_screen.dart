import 'package:flutter/material.dart';

import 'contact_card_profile_settings.dart';
import 'inone_contact_card_settings_screen.dart';

class InOneOrganizationContactCardSettingsScreen extends StatefulWidget {
  const InOneOrganizationContactCardSettingsScreen({
    super.key,
    required this.organizationId,
    required this.repository,
    required this.strings,
    this.onClose,
  });

  final String organizationId;
  final ContactCardProfileSettingsRepository repository;
  final ContactCardSettingsStrings strings;
  final VoidCallback? onClose;

  @override
  State<InOneOrganizationContactCardSettingsScreen> createState() =>
      _InOneOrganizationContactCardSettingsScreenState();
}

class _InOneOrganizationContactCardSettingsScreenState
    extends State<InOneOrganizationContactCardSettingsScreen> {
  final _headline = TextEditingController();
  final _description = TextEditingController();
  ContactCardOrganizationSettings? _settings;
  List<ContactCardMethodSettings> _methods = const [];
  bool _published = false;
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
    _description.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _failed = false; });
    try {
      final results = await Future.wait<Object>([
        widget.repository.getOrganizationSettings(widget.organizationId),
        widget.repository.listOrganizationMethods(widget.organizationId),
      ]);
      final settings = results[0] as ContactCardOrganizationSettings;
      final methods = results[1] as List<ContactCardMethodSettings>;
      if (!mounted) return;
      setState(() {
        _settings = settings;
        _methods = methods;
        _headline.text = settings.headline ?? '';
        _description.text = settings.description ?? '';
        _published = settings.isPublished;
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
      final settings = await widget.repository.updateOrganizationSettings(
        widget.organizationId,
        {
          'headline': _headline.text.trim().isEmpty ? null : _headline.text.trim(),
          'description': _description.text.trim().isEmpty ? null : _description.text.trim(),
          'publish': _published,
        },
      );
      if (!mounted) return;
      setState(() { _settings = settings; _saving = false; });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(widget.strings.saved)),
      );
    } catch (_) {
      if (!mounted) return;
      setState(() => _saving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(widget.strings.saveFailed)),
      );
    }
  }

  Future<void> _toggleMethod(ContactCardMethodSettings method, bool value) async {
    try {
      final updated = await widget.repository.updateOrganizationMethod(
        widget.organizationId,
        method.id,
        {
          'type': method.type.name,
          'value': method.value,
          if (method.label != null) 'label': method.label!.name,
          'isPublished': value,
          'sortOrder': method.sortOrder,
        },
      );
      if (!mounted) return;
      setState(() {
        _methods = [
          for (final item in _methods) item.id == updated.id ? updated : item,
        ];
      });
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(widget.strings.saveFailed)),
      );
    }
  }

  Future<void> _deleteMethod(ContactCardMethodSettings method) async {
    try {
      await widget.repository.deleteOrganizationMethod(widget.organizationId, method.id);
      if (mounted) {
        setState(() {
          _methods = _methods.where((item) => item.id != method.id).toList(growable: false);
        });
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(widget.strings.saveFailed)),
        );
      }
    }
  }

  Future<void> _addMethod() async {
    final draft = await showDialog<Map<String, Object?>>(
      context: context,
      builder: (context) => _OrganizationAddMethodDialog(strings: widget.strings),
    );
    if (draft == null) return;
    try {
      final method = await widget.repository.createOrganizationMethod(widget.organizationId, draft);
      if (mounted) setState(() => _methods = [..._methods, method]);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(widget.strings.saveFailed)),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final strings = widget.strings;
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        title: Text(strings.organizationName),
        leading: IconButton(
          tooltip: MaterialLocalizations.of(context).backButtonTooltip,
          onPressed: widget.onClose ?? () {
            if (Navigator.of(context).canPop()) Navigator.of(context).pop();
          },
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      body: SafeArea(
        child: _loading
            ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                const CircularProgressIndicator(),
                const SizedBox(height: 12),
                Text(strings.loading),
              ]))
            : _failed
                ? Center(child: Column(mainAxisSize: MainAxisSize.min, children: [
                    Text(strings.loadFailed),
                    const SizedBox(height: 12),
                    FilledButton(onPressed: _load, child: Text(strings.retry)),
                  ]))
                : ListView(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
                    children: [
                      if (_settings != null)
                        Card(
                          child: ListTile(
                            title: Text(strings.publicId),
                            subtitle: SelectableText(_settings!.publicId),
                          ),
                        ),
                      TextField(
                        controller: _headline,
                        decoration: InputDecoration(labelText: strings.headline, filled: true),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _description,
                        maxLines: 3,
                        decoration: InputDecoration(labelText: strings.description, filled: true),
                      ),
                      SwitchListTile(
                        value: _published,
                        onChanged: (value) => setState(() => _published = value),
                        title: Text(strings.publishedLabel),
                        subtitle: Text(strings.privateLabel),
                      ),
                      FilledButton(
                        onPressed: _saving ? null : _save,
                        child: _saving
                            ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                            : Text(strings.save),
                      ),
                      const SizedBox(height: 24),
                      Row(
                        children: [
                          Expanded(child: Text(strings.methods, style: Theme.of(context).textTheme.titleMedium)),
                          TextButton.icon(
                            onPressed: _addMethod,
                            icon: const Icon(Icons.add),
                            label: Text(strings.addMethod),
                          ),
                        ],
                      ),
                      if (_methods.isEmpty)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 18),
                          child: Text(strings.noMethods, style: TextStyle(color: colors.onSurfaceVariant)),
                        ),
                      for (final method in _methods)
                        Card(
                          key: ValueKey('organization-method-${method.id}'),
                          child: ListTile(
                            title: Text(strings.typeLabel(method.type)),
                            subtitle: Text(
                              '${method.value}${strings.labelText(method.label) == null ? '' : ' · ${strings.labelText(method.label)}'}',
                            ),
                            trailing: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Switch(
                                  value: method.isPublished,
                                  onChanged: (value) => _toggleMethod(method, value),
                                ),
                                IconButton(
                                  onPressed: () => _deleteMethod(method),
                                  icon: const Icon(Icons.delete_outline),
                                ),
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
      ),
    );
  }
}

class _OrganizationAddMethodDialog extends StatefulWidget {
  const _OrganizationAddMethodDialog({required this.strings});
  final ContactCardSettingsStrings strings;

  @override
  State<_OrganizationAddMethodDialog> createState() => _OrganizationAddMethodDialogState();
}

class _OrganizationAddMethodDialogState extends State<_OrganizationAddMethodDialog> {
  final _value = TextEditingController();
  ContactCardMethodType _type = ContactCardMethodType.phone;
  ContactCardMethodLabel? _label;
  bool _publish = false;

  @override
  void dispose() {
    _value.dispose();
    super.dispose();
  }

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
              items: [
                for (final type in ContactCardMethodType.values)
                  DropdownMenuItem(value: type, child: Text(strings.typeLabel(type))),
              ],
              onChanged: (value) {
                if (value != null) setState(() => _type = value);
              },
            ),
            TextField(
              controller: _value,
              decoration: InputDecoration(labelText: strings.methodValue),
              onChanged: (_) => setState(() {}),
            ),
            DropdownButtonFormField<ContactCardMethodLabel?>(
              initialValue: _label,
              items: [
                DropdownMenuItem<ContactCardMethodLabel?>(value: null, child: Text(strings.methodLabel)),
                for (final label in ContactCardMethodLabel.values)
                  DropdownMenuItem(value: label, child: Text(strings.labelText(label)!)),
              ],
              onChanged: (value) => setState(() => _label = value),
            ),
            CheckboxListTile(
              value: _publish,
              onChanged: (value) => setState(() => _publish = value ?? false),
              title: Text(strings.publishMethod),
              contentPadding: EdgeInsets.zero,
            ),
          ],
        ),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.of(context).pop(), child: Text(strings.cancel)),
        FilledButton(
          onPressed: _value.text.trim().isEmpty
              ? null
              : () => Navigator.of(context).pop({
                    'type': _type.name,
                    'value': _value.text.trim(),
                    if (_label != null) 'label': _label!.name,
                    'isPublished': _publish,
                    'sortOrder': 0,
                  }),
          child: Text(strings.add),
        ),
      ],
    );
  }
}
