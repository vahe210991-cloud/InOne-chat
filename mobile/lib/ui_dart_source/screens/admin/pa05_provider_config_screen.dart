import 'package:flutter/material.dart';

import '../../../core/data/inone_provider_admin.dart';

class InOneProviderConfigScreen extends StatefulWidget {
  const InOneProviderConfigScreen({
    super.key,
    required this.provider,
    required this.repository,
    required this.isDebugBuild,
  });

  final String provider;
  final InOneProviderAdminRepository repository;
  final bool isDebugBuild;

  @override
  State<InOneProviderConfigScreen> createState() => _InOneProviderConfigScreenState();
}

class _InOneProviderConfigScreenState extends State<InOneProviderConfigScreen> {
  final _androidClientId = TextEditingController();
  final _iosClientId = TextEditingController();
  final _googleServerClientId = TextEditingController();
  final _googleSecret = TextEditingController();
  final _appleTeamId = TextEditingController();
  final _appleKeyId = TextEditingController();
  final _applePrivateKey = TextEditingController();
  final _password = TextEditingController();
  final _emailCode = TextEditingController();

  InOneProviderAdminProvider? _config;
  List<InOneProviderAdminAuditEvent> _audit = const [];
  bool _encryptionReady = false;
  bool _testStubEnabled = false;
  bool _loading = true;
  bool _busy = false;
  String? _stepupToken;
  String? _message;
  String? _error;

  bool get _isGoogle => widget.provider == 'google';
  String get _providerName => _isGoogle ? 'Google' : 'Sign in with Apple';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _androidClientId.dispose();
    _iosClientId.dispose();
    _googleServerClientId.dispose();
    _googleSecret.dispose();
    _appleTeamId.dispose();
    _appleKeyId.dispose();
    _applePrivateKey.dispose();
    _password.dispose();
    _emailCode.dispose();
    _stepupToken = null;
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait<dynamic>([
        widget.repository.provider(widget.provider),
        widget.repository.overview(),
        widget.repository.audit(widget.provider),
      ]);
      if (!mounted) return;
      final overview = results[1] as InOneProviderAdminOverview;
      setState(() {
        _config = results[0] as InOneProviderAdminProvider?;
        _encryptionReady = overview.encryptionReady;
        _testStubEnabled = overview.testStubEnabled;
        _audit = results[2] as List<InOneProviderAdminAuditEvent>;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString();
        _loading = false;
      });
    }
  }

  Map<String, String> _secretPayload() {
    if (_isGoogle) return {'clientSecret': _googleSecret.text};
    return {
      'teamId': _appleTeamId.text.trim(),
      'keyId': _appleKeyId.text.trim(),
      'privateKey': _applePrivateKey.text,
    };
  }

  Future<void> _runMutation(Future<void> Function() operation) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _message = null;
      _error = null;
    });
    try {
      await operation();
      if (!mounted) return;
      setState(() {
        _password.clear();
        _stepupToken = null;
        _emailCode.clear();
      });
      await _load();
    } catch (error) {
      if (!mounted) return;
      final failure = error.toString();
      await _load();
      if (mounted) setState(() => _error = failure);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _save() => _runMutation(() async {
    if (!_encryptionReady) throw StateError('Provider encryption key ring is not configured on the backend infrastructure.');
    final androidId = _androidClientId.text.trim();
    final iosId = _iosClientId.text.trim();
    final serverId = _googleServerClientId.text.trim();
    if (androidId.isEmpty || iosId.isEmpty || (_isGoogle && serverId.isEmpty)) {
      throw ArgumentError(_isGoogle ? 'Enter the Android, iOS and Google Web server client IDs separately.' : 'Enter the Apple Android Services ID and iOS App ID separately.');
    }
    if (_password.text.isEmpty && (_stepupToken == null || _stepupToken!.isEmpty)) {
      throw StateError('Confirm this action with your password or an email step-up token.');
    }
    final stepupToken = _stepupToken;
    _stepupToken = null;
    final saved = await widget.repository.save(
      provider: widget.provider,
      clientIdsByPlatform: {
        'android': [androidId],
        'ios': [iosId],
        if (_isGoogle) 'server': [serverId],
      },
      secrets: _secretPayload(),
      password: _password.text,
      stepupToken: stepupToken,
    );
    if (!mounted) return;
    _googleSecret.clear();
    _googleServerClientId.clear();
    _appleTeamId.clear();
    _appleKeyId.clear();
    _applePrivateKey.clear();
    setState(() {
      _config = saved;
      _message = 'Configuration saved and encrypted. Provider remains disabled until native sign-in is complete.';
    });
  });

  Future<void> _validate() => _runMutation(() async {
    if (_password.text.isEmpty && (_stepupToken == null || _stepupToken!.isEmpty)) {
      throw StateError('Confirm this action with your password or an email step-up token.');
    }
    final stepupToken = _stepupToken;
    _stepupToken = null;
    final result = await widget.repository.validate(
      provider: widget.provider,
      password: _password.text,
      stepupToken: stepupToken,
    );
    if (!mounted) return;
    setState(() {
      _message = result['note'] is String
          ? result['note'] as String
          : (result['ok'] == true ? 'Provider metadata validated.' : 'Validation failed: ${result['code'] ?? 'unknown'}');
    });
  });

  Future<void> _disable() => _runMutation(() async {
    if (_password.text.isEmpty && (_stepupToken == null || _stepupToken!.isEmpty)) {
      throw StateError('Confirm this action with your password or an email step-up token.');
    }
    final stepupToken = _stepupToken;
    _stepupToken = null;
    final result = await widget.repository.disable(
      provider: widget.provider,
      password: _password.text,
      stepupToken: stepupToken,
    );
    if (!mounted) return;
    setState(() {
      _config = result;
      _message = 'Provider disabled.';
    });
  });

  Future<void> _sendEmailCode() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _message = null;
      _error = null;
    });
    try {
      await widget.repository.startEmailStepUp();
      if (!mounted) return;
      setState(() => _message = 'A confirmation code was sent to the account email.');
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmEmailCode() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _message = null;
      _error = null;
    });
    try {
      final token = await widget.repository.confirmEmailStepUp(_emailCode.text.trim());
      if (!mounted) return;
      setState(() {
        _stepupToken = token;
        _emailCode.clear();
        _message = 'One-use confirmation received. It will be consumed by the next administrative action.';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _date(int? timestamp) {
    if (timestamp == null) return 'Not yet';
    return DateTime.fromMillisecondsSinceEpoch(timestamp).toLocal().toString();
  }

  String _statusLabel() {
    final config = _config;
    if (config == null) return 'Not configured';
    return switch (config.status) {
      'configuration_error' => 'Configuration error',
      'validated' => 'Validated, disabled',
      'enabled' => 'Enabled',
      _ => 'Saved, not validated',
    };
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text('$_providerName configuration'),
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.arrow_back),
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _busy ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                if (_error != null) _MessagePanel(text: _error!, error: true),
                if (_message != null) _MessagePanel(text: _message!, error: false),
                if (!_encryptionReady)
                  const _MessagePanel(
                    text: 'Provider encryption key ring is not configured in backend infrastructure. Configure INONE_PROVIDER_CONFIG_KEYRING_JSON and INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID before saving credentials. Never put these keys in the mobile app or Git.',
                    error: true,
                  ),
                if (widget.isDebugBuild || _testStubEnabled)
                  const _MessagePanel(
                    text: 'TEST STUB · temporary development/test mode only. Replace with real Google/Apple credentials in the InOne Admin Panel before production.',
                    error: true,
                  ),
                Text('Current status: ${_statusLabel()}', style: theme.textTheme.titleMedium),
                const SizedBox(height: 8),
                if (_config != null) ...[
                  Text('Android client ID (masked): ${_config!.clientIdsByPlatform['android']?.join(', ') ?? 'not configured'}'),
                  Text('iOS client ID (masked): ${_config!.clientIdsByPlatform['ios']?.join(', ') ?? 'not configured'}'),
                  if (_isGoogle) Text('Google server client ID (masked): ${_config!.clientIdsByPlatform['server']?.join(', ') ?? 'not configured'}'),
                  Text('Saved: ${_date(_config!.savedAt)}'),
                  Text('Last validation: ${_date(_config!.validatedAt)}'),
                  Text('Validation: ${_config!.validationResult ?? 'not run'}'),
                  if (_config!.validationScope != null) Text('Scope: ${_config!.validationScope}'),
                  Text('Encryption key ID: ${_config!.keyId ?? 'unknown'}'),
                ],
                const SizedBox(height: 20),
                Text('Provider credentials', style: theme.textTheme.titleLarge),
                const SizedBox(height: 8),
                TextField(
                  controller: _androidClientId,
                  decoration: InputDecoration(
                    labelText: _isGoogle ? 'Google Android OAuth client ID' : 'Apple Android Services ID',
                    helperText: 'Public identifier registered for the Android app. Re-enter the full value when replacing a configuration.',
                    border: const OutlineInputBorder(),
                  ),
                  textInputAction: TextInputAction.next,
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _iosClientId,
                  decoration: InputDecoration(
                    labelText: _isGoogle ? 'Google iOS OAuth client ID' : 'Apple iOS App ID (Bundle ID)',
                    helperText: 'Public identifier registered for the iOS app. Never enter a client secret here.',
                  ),
                  textInputAction: TextInputAction.next,
                ),
                const SizedBox(height: 12),
                if (_isGoogle) ...[
                  TextField(
                    controller: _googleServerClientId,
                    decoration: const InputDecoration(
                      labelText: 'Google Web server client ID',
                      helperText: 'Shared audience for Google ID tokens on Android and iOS. This is a public client ID, not the OAuth client secret.',
                      border: OutlineInputBorder(),
                    ),
                    textInputAction: TextInputAction.next,
                  ),
                  const SizedBox(height: 12),
                ],
                if (_isGoogle)
                  TextField(
                    controller: _googleSecret,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Google OAuth client secret',
                      helperText: 'Write-only. It is cleared from this form after a successful save.',
                      border: OutlineInputBorder(),
                    ),
                  )
                else ...[
                  TextField(
                    controller: _appleTeamId,
                    decoration: const InputDecoration(labelText: 'Apple Team ID', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _appleKeyId,
                    decoration: const InputDecoration(labelText: 'Apple Key ID', border: OutlineInputBorder()),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _applePrivateKey,
                    minLines: 4,
                    maxLines: 7,
                    decoration: const InputDecoration(
                      labelText: 'Apple private key PEM',
                      helperText: 'Write-only. It is cleared from this form after a successful save.',
                      border: OutlineInputBorder(),
                    ),
                  ),
                ],
                const SizedBox(height: 20),
                Text('Step-up confirmation', style: theme.textTheme.titleLarge),
                const SizedBox(height: 8),
                TextField(
                  controller: _password,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Account password (if password sign-in is active)',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(child: OutlinedButton(
                      onPressed: _busy ? null : _sendEmailCode,
                      child: const Text('Send email code'),
                    )),
                    const SizedBox(width: 8),
                    Expanded(child: TextField(
                      controller: _emailCode,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Email code', border: OutlineInputBorder()),
                    )),
                    IconButton(
                      tooltip: 'Confirm email code',
                      onPressed: _busy ? null : _confirmEmailCode,
                      icon: const Icon(Icons.verified_user_outlined),
                    ),
                  ],
                ),
                if (_stepupToken != null)
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: Text('Email step-up token ready for one administrative action.'),
                  ),
                const SizedBox(height: 16),
                FilledButton.icon(
                  onPressed: _busy || !_encryptionReady ? null : _save,
                  icon: const Icon(Icons.save_outlined),
                  label: const Text('Save encrypted configuration'),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: _busy || _config == null ? null : _validate,
                  icon: const Icon(Icons.verified_outlined),
                  label: const Text('Validate provider metadata'),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: _busy || _config == null ? null : _disable,
                  icon: const Icon(Icons.block_outlined),
                  label: const Text('Disable provider'),
                ),
                const SizedBox(height: 8),
                const _MessagePanel(
                  text: 'Enable remains intentionally unavailable until exact-SHA CI and real-device acceptance pass. Google Android/iOS and Apple iOS/Android callback paths are implemented, but metadata validation does not prove that the configured OAuth credentials complete a real provider exchange. Replace TEST STUB values with real credentials in this InOne Admin Panel before production.',
                  error: true,
                ),
                const SizedBox(height: 24),
                Text('Immutable audit history', style: theme.textTheme.titleLarge),
                const SizedBox(height: 8),
                if (_audit.isEmpty)
                  const Text('No provider configuration events yet.')
                else
                  ..._audit.map((event) => Card(
                    child: ListTile(
                      title: Text('${event.action} · ${event.outcome}'),
                      subtitle: Text('${event.actor}\n${event.detail}\n${_date(event.at)}'),
                      isThreeLine: true,
                    ),
                  )),
              ],
            ),
    );
  }
}

class _MessagePanel extends StatelessWidget {
  const _MessagePanel({required this.text, required this.error});

  final String text;
  final bool error;

  @override
  Widget build(BuildContext context) {
    final color = error ? Theme.of(context).colorScheme.errorContainer : Theme.of(context).colorScheme.surfaceContainerHighest;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(10)),
      child: Text(text),
    );
  }
}
