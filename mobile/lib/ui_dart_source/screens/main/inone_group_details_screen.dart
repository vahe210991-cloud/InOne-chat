import 'package:flutter/material.dart';

import '../../../core/data/inone_room.dart';
import '../../widgets/inone_widgets.dart';

/// Server-authoritative group settings, membership and capability controls.
class InOneGroupDetailsScreen extends StatefulWidget {
  const InOneGroupDetailsScreen({
    super.key,
    required this.details,
    required this.currentUserId,
    required this.onBack,
    required this.onReload,
    required this.onSaveSettings,
    required this.onChangeRole,
    required this.onEditCapabilities,
    required this.onRemoveMember,
    required this.onInviteMember,
    required this.onJoinRequests,
    required this.nativeMlsAvailable,
    this.errorMessage,
  });

  final InOneRoomDetails details;
  final String? currentUserId;
  final VoidCallback onBack;
  final Future<InOneRoomDetails> Function() onReload;
  final Future<void> Function(String? name, String? visibility, String? joinPolicy) onSaveSettings;
  final Future<void> Function(String memberId, String role) onChangeRole;
  final Future<void> Function(String memberId, List<String> capabilities) onEditCapabilities;
  final Future<void> Function(String memberId) onRemoveMember;
  final Future<void> Function() onInviteMember;
  final Future<void> Function() onJoinRequests;
  final bool nativeMlsAvailable;
  final String Function(Object error)? errorMessage;

  @override
  State<InOneGroupDetailsScreen> createState() => _InOneGroupDetailsScreenState();
}

class _InOneGroupDetailsScreenState extends State<InOneGroupDetailsScreen> {
  late InOneRoomDetails _details;
  late final TextEditingController _nameController;
  late String _visibility;
  late String _joinPolicy;
  bool _saving = false;
  String _busyMemberId = '';
  String? _error;

  @override
  void initState() {
    super.initState();
    _details = widget.details;
    _nameController = TextEditingController(text: _details.name ?? '');
    _visibility = _details.visibility;
    _joinPolicy = _details.joinPolicy;
  }

  @override
  void dispose() {
    _nameController.dispose();
    super.dispose();
  }

  bool get _isOwner => widget.currentUserId != null &&
      widget.currentUserId == _details.owner;

  List<String> get _myCapabilities =>
      _details.capabilities[widget.currentUserId] ?? const [];

  bool get _canEditSettings => _myCapabilities.contains('edit_group_settings');
  bool get _canRename => _myCapabilities.contains('edit_group_name');
  bool get _canInvite => _myCapabilities.contains('invite_members');

  Future<void> _reload() async {
    final details = await widget.onReload();
    if (!mounted) return;
    setState(() {
      _details = details;
      _nameController.text = details.name ?? '';
      _visibility = details.visibility;
      _joinPolicy = details.joinPolicy;
    });
  }

  String? _failure(Object error) =>
      widget.errorMessage?.call(error) ?? 'Не удалось выполнить действие. Повторите попытку.';

  Future<void> _saveSettings() async {
    final name = _nameController.text.trim();
    final nameChanged = _canRename && name != (_details.name ?? '');
    final visibilityChanged = _canEditSettings && _visibility != _details.visibility;
    final joinPolicyChanged = _canEditSettings && _joinPolicy != _details.joinPolicy;
    if (nameChanged && (name.isEmpty || name.length > 100)) {
      setState(() => _error = 'Название должно содержать от 1 до 100 символов.');
      return;
    }
    if (!nameChanged && !visibilityChanged && !joinPolicyChanged) {
      setState(() => _error = 'Изменений нет.');
      return;
    }
    if (visibilityChanged) {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(_visibility == 'private'
              ? 'Сделать группу приватной?'
              : 'Сделать группу публичной?'),
          content: Text(_visibility == 'private'
              ? 'Сервер удалит ожидающие заявки на вступление.'
              : 'Группа станет доступна в публичном поиске.'),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: const Text('Отмена'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: const Text('Продолжить'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await widget.onSaveSettings(
        nameChanged ? name : null,
        visibilityChanged ? _visibility : null,
        joinPolicyChanged ? _joinPolicy : null,
      );
      await _reload();
    } catch (error) {
      if (mounted) setState(() => _error = _failure(error));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _memberAction(String memberId, Future<void> Function() action) async {
    setState(() {
      _busyMemberId = memberId;
      _error = null;
    });
    try {
      await action();
      await _reload();
    } catch (error) {
      if (mounted) setState(() => _error = _failure(error));
    } finally {
      if (mounted) setState(() => _busyMemberId = '');
    }
  }

  String _roleLabel(String memberId) => memberId == _details.owner
      ? 'Владелец'
      : _details.admins.contains(memberId)
          ? 'Администратор'
          : 'Участник';

  bool _canRemove(String memberId) {
    if (!widget.nativeMlsAvailable ||
        memberId == _details.owner ||
        memberId == widget.currentUserId) return false;
    return _isOwner ||
        (_myCapabilities.contains('remove_members') &&
            !_details.admins.contains(memberId));
  }

  @override
  Widget build(BuildContext context) {
    return InOneScreen.bar(
      title: _details.name?.isNotEmpty == true ? _details.name! : 'Параметры группы',
      onBack: widget.onBack,
      top: [
        const InOneNote(
          'Права и членство проверяются сервером. Изменения участников защищённой группы выполняются через MLS.',
        ),
        if (_error != null) InOneBanner.error(_error!),
        Expanded(
          child: ListView(
            children: [
              if (_canRename) ...[
                InOneLabel('Название группы'),
                TextField(
                  key: const ValueKey('group-name'),
                  controller: _nameController,
                  enabled: !_saving,
                  maxLength: 100,
                  decoration: const InputDecoration(
                    hintText: 'Название группы',
                    counterText: '',
                  ),
                ),
              ],
              if (_canEditSettings) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  key: const ValueKey('group-visibility'),
                  initialValue: _visibility,
                  decoration: const InputDecoration(labelText: 'Видимость'),
                  items: const [
                    DropdownMenuItem(value: 'public', child: Text('Публичная')),
                    DropdownMenuItem(value: 'private', child: Text('Приватная')),
                  ],
                  onChanged: _saving ? null : (value) {
                    if (value != null) setState(() => _visibility = value);
                  },
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  key: const ValueKey('group-join-policy'),
                  initialValue: _joinPolicy,
                  decoration: const InputDecoration(labelText: 'Правило вступления'),
                  items: const [
                    DropdownMenuItem(value: 'open', child: Text('Свободное')),
                    DropdownMenuItem(value: 'approval', child: Text('По заявке')),
                  ],
                  onChanged: _saving ? null : (value) {
                    if (value != null) setState(() => _joinPolicy = value);
                  },
                ),
              ] else ...[
                Text('Видимость: ${_details.visibility == 'public' ? 'публичная' : 'приватная'}'),
                Text('Вступление: ${_details.joinPolicy == 'open' ? 'свободное' : 'по заявке'}'),
              ],
              const SizedBox(height: 18),
              Text('Участники (${_details.members.length})',
                  style: const TextStyle(fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              for (final memberId in _details.members)
                ListTile(
                  key: ValueKey('group-member-$memberId'),
                  contentPadding: EdgeInsets.zero,
                  title: Text(memberId, maxLines: 1, overflow: TextOverflow.ellipsis),
                  subtitle: Text(
                    '${_roleLabel(memberId)} · ${_details.readUpTo[memberId] == null ? 'Нет отметки прочтения' : 'Прочитано до ${_details.readUpTo[memberId]}'}',
                  ),
                  trailing: _busyMemberId == memberId
                      ? const SizedBox(width: 24, height: 24, child: CircularProgressIndicator(strokeWidth: 2))
                      : Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (_isOwner && memberId != _details.owner)
                              PopupMenuButton<String>(
                                tooltip: 'Изменить роль',
                                enabled: !_saving,
                                onSelected: (role) => _memberAction(
                                  memberId,
                                  () => widget.onChangeRole(memberId, role),
                                ),
                                itemBuilder: (_) => const [
                                  PopupMenuItem(value: 'member', child: Text('Участник')),
                                  PopupMenuItem(value: 'admin', child: Text('Администратор')),
                                ],
                              ),
                            if (_isOwner && memberId != _details.owner)
                              IconButton(
                                tooltip: 'Изменить права участника',
                                icon: const Icon(Icons.tune),
                                onPressed: _saving ? null : () => _memberAction(
                                  memberId,
                                  () => widget.onEditCapabilities(
                                    memberId,
                                    _details.capabilities[memberId] ?? const [],
                                  ),
                                ),
                              ),
                            if (_canRemove(memberId))
                              IconButton(
                                tooltip: 'Удалить участника из MLS-группы',
                                icon: const Icon(Icons.person_remove_alt_1),
                                onPressed: _saving ? null : () => _memberAction(
                                  memberId,
                                  () => widget.onRemoveMember(memberId),
                                ),
                              ),
                          ],
                        ),
                ),
            ],
          ),
        ),
      ],
      dock: [
        if (_canInvite && widget.nativeMlsAvailable)
          InOneButton(
            label: 'Пригласить участника',
            kind: InOneButtonKind.outline,
            onPressed: _saving ? null : () async {
              setState(() => _saving = true);
              try {
                await widget.onInviteMember();
                await _reload();
              } catch (error) {
                if (mounted) setState(() => _error = _failure(error));
              } finally {
                if (mounted) setState(() => _saving = false);
              }
            },
          ),
        if (_canInvite)
          InOneButton(
            label: 'Заявки на вступление',
            kind: InOneButtonKind.outline,
            onPressed: _saving ? null : () async {
              setState(() => _saving = true);
              try {
                await widget.onJoinRequests();
                await _reload();
              } catch (error) {
                if (mounted) setState(() => _error = _failure(error));
              } finally {
                if (mounted) setState(() => _saving = false);
              }
            },
          ),
        if (_canRename || _canEditSettings)
          InOneButton(
            label: 'Сохранить изменения',
            onPressed: _saving ? null : _saveSettings,
            loading: _saving,
          ),
      ],
    );
  }
}
