import 'package:flutter/material.dart';

import '../../../core/data/inone_provider_admin.dart';
import 'pa05_provider_config_screen.dart';

class InOneProviderAdminScreen extends StatefulWidget {
  const InOneProviderAdminScreen({
    super.key,
    required this.isDebugBuild,
    required this.onBack,
    required this.onOpenDetails,
    this.repository,
  });

  final bool isDebugBuild;
  final VoidCallback onBack;
  final ValueChanged<String> onOpenDetails;
  final InOneProviderAdminRepository? repository;

  @override
  State<InOneProviderAdminScreen> createState() => _InOneProviderAdminScreenState();
}

class _InOneProviderAdminScreenState extends State<InOneProviderAdminScreen> {
  late Future<InOneProviderAdminOverview?> _overview;

  @override
  void initState() {
    super.initState();
    _overview = _loadOverview();
  }

  Future<InOneProviderAdminOverview?> _loadOverview() async {
    final repository = widget.repository;
    if (repository == null) return null;
    return repository.overview();
  }

  Future<void> _refresh() async {
    setState(() => _overview = _loadOverview());
    await _overview;
  }

  void _openProvider(String provider) {
    final repository = widget.repository;
    if (repository == null) {
      widget.onOpenDetails(provider);
      return;
    }
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => InOneProviderConfigScreen(
        provider: provider,
        repository: repository,
        isDebugBuild: widget.isDebugBuild,
      ),
    ));
  }

  String _status(InOneProviderAdminOverview? overview, String provider) {
    if (overview == null) return 'Admin API available · PA-05 UI pending';
    final matches = overview.providers.where((item) => item.provider == provider);
    if (matches.isEmpty) return 'Not configured';
    final config = matches.first;
    if (config.enabled) return 'Enabled';
    return switch (config.status) {
      'configuration_error' => 'Configuration error',
      'validated' => 'Validated · disabled',
      _ => 'Saved · not validated',
    };
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Back',
          onPressed: widget.onBack,
          icon: const Icon(Icons.arrow_back),
        ),
        title: const Text('Authentication providers'),
        actions: [
          IconButton(
            tooltip: 'Refresh provider status',
            onPressed: widget.repository == null ? null : _refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<InOneProviderAdminOverview?>(
        future: _overview,
        builder: (context, snapshot) {
          final overview = snapshot.data;
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text('Google and Apple', style: theme.textTheme.headlineSmall),
              const SizedBox(height: 8),
              const Text(
                'Provider credentials are managed by the InOne platform administrator. '
                'Secrets are entered on the detail screen, encrypted by the backend and never read back.',
              ),
              const SizedBox(height: 20),
              _ProviderCard(
                name: 'Google',
                icon: Icons.g_mobiledata,
                status: _status(overview, 'google'),
                onTap: () => _openProvider('google'),
              ),
              const SizedBox(height: 12),
              _ProviderCard(
                name: 'Sign in with Apple',
                icon: Icons.phone_iphone,
                status: _status(overview, 'apple'),
                onTap: () => _openProvider('apple'),
              ),
              if (snapshot.connectionState == ConnectionState.waiting) ...[
                const SizedBox(height: 12),
                const LinearProgressIndicator(),
              ],
              if (snapshot.hasError)
                _WarningPanel(
                  title: 'Provider status unavailable',
                  body: snapshot.error.toString(),
                  warning: true,
                ),
              if (overview != null && !overview.encryptionReady)
                const _WarningPanel(
                  title: 'Server encryption key is not configured',
                  body: 'Set INONE_PROVIDER_CONFIG_KEYRING_JSON and INONE_PROVIDER_CONFIG_ACTIVE_KEY_ID in backend infrastructure before saving provider secrets. Never place these keys in the mobile app or Git.',
                  warning: true,
                ),
              const SizedBox(height: 20),
              if (widget.isDebugBuild || (overview?.testStubEnabled ?? false))
                const _WarningPanel(
                  title: 'TEST STUB · development only',
                  body: 'Temporary test authentication is available only when the '
                      'backend explicitly enables it. Replace it with real Google/Apple '
                      'credentials in the InOne Admin Panel before production.',
                )
              else
                const _WarningPanel(
                  title: 'Production sign-in is not enabled',
                  body: 'Real provider credentials, server-side validation and native '
                      'Google/Apple SDK callbacks are not yet connected end-to-end.',
                ),
              const SizedBox(height: 16),
              const _WarningPanel(
                title: 'Provider activation is blocked',
                body: 'Credentials can be saved and provider metadata can be checked. '
                    'Sign-in cannot be enabled until native Google/Apple SDK callbacks '
                    'and end-to-end token verification are implemented.',
                warning: false,
              ),
            ],
          );
        },
      ),
    );
  }
}

class _ProviderCard extends StatelessWidget {
  const _ProviderCard({
    required this.name,
    required this.icon,
    required this.status,
    required this.onTap,
  });

  final String name;
  final IconData icon;
  final String status;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: ListTile(
        leading: Icon(icon, size: 32),
        title: Text(name),
        subtitle: Text(status),
        trailing: const Icon(Icons.chevron_right),
        onTap: onTap,
      ),
    );
  }
}

class _WarningPanel extends StatelessWidget {
  const _WarningPanel({
    required this.title,
    required this.body,
    this.warning = true,
  });

  final String title;
  final String body;
  final bool warning;

  @override
  Widget build(BuildContext context) {
    final color = warning ? Colors.orange : Theme.of(context).colorScheme.surfaceContainerHighest;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: color.withValues(alpha: warning ? 0.12 : 1),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: warning ? color.withValues(alpha: 0.55) : Theme.of(context).dividerColor),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 6),
          Text(body),
        ],
      ),
    );
  }
}
