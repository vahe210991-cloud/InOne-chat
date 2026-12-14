import 'package:flutter/material.dart';

import '../../widgets/inone_widgets.dart';

/// Personal protected-group creation. Organization-scoped creation is not exposed
/// because the current native create-room contract is personal-only.
class InOneGroupCreateScreen extends StatefulWidget {
  const InOneGroupCreateScreen({
    super.key,
    required this.onBack,
    required this.onCreate,
    this.errorMessage,
  });

  final VoidCallback onBack;
  final Future<bool> Function(String inviteeUserId) onCreate;
  final String Function(Object error)? errorMessage;

  @override
  State<InOneGroupCreateScreen> createState() => _InOneGroupCreateScreenState();
}

class _InOneGroupCreateScreenState extends State<InOneGroupCreateScreen> {
  final InOneFormController _form = InOneFormController(
    required: const {'invitee'},
    minLength: const {'invitee': 1},
  );
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _form.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    final invitee = _form.value('invitee').trim();
    if (invitee.isEmpty || invitee.length > 255) {
      setState(() => _error = 'Введите корректный ID участника (до 255 символов).');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final created = await widget.onCreate(invitee);
      if (created && mounted) Navigator.of(context).pop();
    } catch (error) {
      if (mounted) {
        setState(() => _error = widget.errorMessage?.call(error) ??
            'Не удалось создать защищённую группу. Повторите попытку.');
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return InOneScreen.bar(
      title: 'Создать защищённую группу',
      onBack: widget.onBack,
      top: [
        const InOneNote(
          'Создаётся личная группа через нативный MLS-сеанс. Создание групп организации этим сценарием не поддерживается.',
        ),
        InOneField(
          form: _form,
          name: 'invitee',
          label: 'ID первого участника',
          maxLength: 255,
          textInputAction: TextInputAction.done,
          onSubmitted: _create,
        ),
        if (_error != null) InOneBanner.error(_error!),
      ],
      dock: [
        InOneButton(
          label: 'Создать группу и пригласить',
          onPressed: _submitting ? null : _create,
          loading: _submitting,
          loadingLabel: 'Создаём защищённую группу…',
        ),
      ],
    );
  }
}
