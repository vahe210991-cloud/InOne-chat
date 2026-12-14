import 'package:flutter/material.dart';

import '../../../core/data/inone_room.dart';
import '../../../core/network/api_exception.dart';
import '../../widgets/inone_widgets.dart';

/// Public group discovery backed by the approved GR-01 search/join contract.
class InOneGroupSearchScreen extends StatefulWidget {
  const InOneGroupSearchScreen({
    super.key,
    required this.onBack,
    required this.onSearch,
    required this.onJoin,
    this.onJoined,
    this.errorMessage,
  });

  final VoidCallback onBack;
  final Future<List<InOnePublicRoom>> Function(String query) onSearch;
  final Future<String> Function(String roomId) onJoin;
  final Future<void> Function()? onJoined;
  final String Function(Object error)? errorMessage;

  @override
  State<InOneGroupSearchScreen> createState() => _InOneGroupSearchScreenState();
}

class _InOneGroupSearchScreenState extends State<InOneGroupSearchScreen> {
  final InOneFormController _form = InOneFormController(
    required: const {'query'},
    minLength: const {'query': 2},
  );
  List<InOnePublicRoom> _rooms = const [];
  final Map<String, String> _statuses = {};
  bool _loading = false;
  String _joiningRoomId = '';
  String? _error;

  @override
  void dispose() {
    _form.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    final query = _form.value('query').trim();
    if (query.length < 2 || query.length > 50) {
      setState(() {
        _error = 'Введите от 2 до 50 символов.';
        _rooms = const [];
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
      _rooms = const [];
      _statuses.clear();
    });
    try {
      final rooms = await widget.onSearch(query);
      if (mounted) setState(() => _rooms = rooms);
    } catch (error) {
      if (mounted) {
        setState(() => _error = widget.errorMessage?.call(error) ??
            'Не удалось выполнить поиск групп. Повторите попытку.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _join(InOnePublicRoom room) async {
    setState(() {
      _joiningRoomId = room.roomId;
      _error = null;
    });
    try {
      final status = await widget.onJoin(room.roomId);
      if (!mounted) return;
      setState(() => _statuses[room.roomId] = status);
      if (status == 'joined') await widget.onJoined?.call();
    } on ApiException catch (error) {
      if (!mounted) return;
      if (error.statusCode == 409) {
        setState(() => _statuses[room.roomId] = 'already_member');
        await widget.onJoined?.call();
      } else {
        setState(() => _error = widget.errorMessage?.call(error) ??
            'Не удалось вступить в группу. Повторите попытку.');
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = widget.errorMessage?.call(error) ??
            'Не удалось вступить в группу. Повторите попытку.');
      }
    } finally {
      if (mounted) setState(() => _joiningRoomId = '');
    }
  }

  String? _statusLabel(String? status) => switch (status) {
        'joined' => 'Вы вступили',
        'requested' => 'Заявка отправлена',
        'already_member' => 'Уже участник',
        _ => null,
      };

  @override
  Widget build(BuildContext context) {
    return InOneScreen.bar(
      title: 'Найти публичную группу',
      onBack: widget.onBack,
      top: [
        const InOneNote(
          'Вступление фиксирует членство на сервере. Зашифрованная история откроется только после получения устройством MLS Welcome.',
        ),
        InOneField(
          form: _form,
          name: 'query',
          label: 'Название группы',
          maxLength: 50,
          textInputAction: TextInputAction.search,
          onSubmitted: _search,
        ),
        if (_error != null) InOneBanner.error(_error!),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _rooms.isEmpty
                  ? const Center(
                      child: InOneNote(
                        'Введите название и выполните поиск публичных групп.',
                      ),
                    )
                  : ListView.separated(
                      itemCount: _rooms.length,
                      separatorBuilder: (_, __) => const Divider(height: 1),
                      itemBuilder: (context, index) {
                        final room = _rooms[index];
                        final status = _statusLabel(_statuses[room.roomId]);
                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(room.name),
                          subtitle: Text(
                            '${room.members} участников · ${room.joinPolicy == 'open' ? 'Свободное вступление' : 'По заявке'}',
                          ),
                          trailing: status != null
                              ? Text(status)
                              : TextButton(
                                  onPressed: _joiningRoomId.isNotEmpty
                                      ? null
                                      : () => _join(room),
                                  child: Text(
                                    _joiningRoomId == room.roomId
                                        ? 'Подождите…'
                                        : room.joinPolicy == 'open'
                                            ? 'Вступить'
                                            : 'Запросить',
                                  ),
                                ),
                        );
                      },
                    ),
        ),
      ],
      dock: [
        InOneButton(
          label: 'Искать',
          onPressed: _loading ? null : _search,
          loading: _loading,
        ),
      ],
    );
  }
}
