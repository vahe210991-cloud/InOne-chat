import 'package:flutter/material.dart';

import '../../../core/data/inone_repositories.dart';
import '../../../core/data/inone_user_search.dart';
import '../../../core/network/api_exception.dart';

/// SR-01 · People search. Uses only the approved nickname-search contract.
class InOnePeopleSearchScreen extends StatefulWidget {
  const InOnePeopleSearchScreen({
    super.key,
    required this.repository,
    required this.onBack,
    this.onOpenChat,
  });

  final InOneRepositories repository;
  final VoidCallback onBack;
  final ValueChanged<String>? onOpenChat;

  @override
  State<InOnePeopleSearchScreen> createState() => _InOnePeopleSearchScreenState();
}

class _InOnePeopleSearchScreenState extends State<InOnePeopleSearchScreen> {
  final _nicknameController = TextEditingController();
  InOneUserSearchResult? _result;
  bool _loading = false;
  bool _notFound = false;
  String? _errorMessage;

  @override
  void dispose() {
    _nicknameController.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    final nickname = _nicknameController.text.trim();
    if (!RegExp(r'^[a-zA-Z][a-zA-Z0-9._]{2,19}$').hasMatch(nickname) ||
        nickname.contains('..') ||
        nickname.endsWith('.') ||
        nickname.endsWith('_')) {
      setState(() {
        _result = null;
        _notFound = false;
        _errorMessage = 'Проверьте ник: от 3 до 20 символов, латинские буквы, цифры, точка или подчёркивание.';
      });
      return;
    }

    setState(() {
      _loading = true;
      _result = null;
      _notFound = false;
      _errorMessage = null;
    });

    try {
      final result = await widget.repository.searchUsers(nickname);
      if (!mounted) return;
      setState(() {
        _result = result;
        _loading = false;
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _notFound = error.statusCode == 404;
        _errorMessage = switch (error.statusCode) {
          404 => null,
          429 => 'Слишком много запросов. Подождите и попробуйте снова',
          400 => 'Проверьте формат ника.',
          _ when error.code == 'network_unavailable' ||
              error.code == 'request_timeout' => 'Нет связи с сервером',
          _ => 'Сервис временно недоступен',
        };
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _errorMessage = 'Сервис временно недоступен';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Меню',
          onPressed: widget.onBack,
          icon: const Icon(Icons.menu),
        ),
        title: const Text('Поиск людей'),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
          children: [
            TextField(
              controller: _nicknameController,
              autofocus: false,
              autocorrect: false,
              enableSuggestions: false,
              textCapitalization: TextCapitalization.none,
              textInputAction: TextInputAction.search,
              maxLength: 20,
              decoration: const InputDecoration(
                labelText: 'Ник',
                border: OutlineInputBorder(),
                counterText: '',
              ),
              onSubmitted: (_) => _search(),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: _loading ? null : _search,
              child: const Text('Найти'),
            ),
            if (_loading) ...[
              const SizedBox(height: 24),
              const Center(child: CircularProgressIndicator()),
            ],
            if (_notFound) ...[
              const SizedBox(height: 20),
              const Text('Пользователь не найден'),
            ],
            if (_errorMessage != null) ...[
              const SizedBox(height: 20),
              Text(
                _errorMessage!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
            if (_result case final result?) ...[
              const SizedBox(height: 20),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        result.nickname,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 6),
                      Text('Уровень подтверждения ${result.verificationLevel}'),
                      const SizedBox(height: 14),
                      FilledButton(
                        onPressed: widget.onOpenChat == null
                            ? null
                            : () => widget.onOpenChat!(result.userId),
                        child: const Text('Написать'),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
