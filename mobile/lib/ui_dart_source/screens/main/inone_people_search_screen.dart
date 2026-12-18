import 'package:flutter/material.dart';

import '../../../core/data/inone_repositories.dart';
import '../../../core/data/inone_user_search.dart';
import '../../../core/network/api_exception.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_widgets.dart';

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
  final _form = InOneFormController(
    required: const ['nickname'],
    minLength: const {'nickname': 3},
  );
  InOneUserSearchResult? _result;
  bool _loading = false;
  bool _notFound = false;
  String? _errorMessage;

  @override
  void dispose() {
    _form.dispose();
    super.dispose();
  }

  Future<void> _search() async {
    final nickname = _form.value('nickname').trim();
    final valid = _form.validate() &&
        RegExp(r'^[a-zA-Z][a-zA-Z0-9._]{2,19}$').hasMatch(nickname) &&
        !nickname.contains('..') &&
        !nickname.endsWith('.') &&
        !nickname.endsWith('_');
    if (!valid) {
      setState(() {
        _result = null;
        _notFound = false;
        _errorMessage =
            'Проверьте ник: от 3 до 20 символов, латинские буквы, цифры, точка или подчёркивание.';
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
    final c = context.inone;
    final result = _result;
    return InOneScreen.bar(
      title: 'Поиск людей',
      onMenu: widget.onBack,
      banner: _errorMessage,
      top: [
        InOneField(
          form: _form,
          name: 'nickname',
          label: 'Ник',
          maxLength: 20,
          textInputAction: TextInputAction.search,
          onSubmitted: _search,
        ),
        if (_notFound) const InOneNote('Пользователь не найден'),
        if (result != null) ...[
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: c.surface,
              border: Border.all(color: c.line),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  result.nickname,
                  style: InOneText.style(16, FontWeight.w700, c.text),
                ),
                const SizedBox(height: 6),
                Text(
                  'Уровень подтверждения ${result.verificationLevel}',
                  style: InOneText.style(13, FontWeight.w400, c.text2),
                ),
                const SizedBox(height: 14),
                InOneButton(
                  label: 'Написать',
                  onPressed: widget.onOpenChat == null
                      ? null
                      : () => widget.onOpenChat!(result.userId),
                ),
              ],
            ),
          ),
        ],
      ],
      dock: [
        InOneButton(
          label: 'Найти',
          loading: _loading,
          onPressed: _loading ? null : _search,
        ),
      ],
    );
  }
}
