import 'package:flutter/material.dart';

/// PA-04/PA-05 · Provider authentication administration.
///
/// This screen intentionally does not accept or persist credentials yet. The
/// backend currently has environment-based audiences and a development-only
/// TEST_STUB endpoint; until the server-side secret store and admin API land,
/// presenting editable fields here would falsely imply that Save is durable.
class InOneProviderAdminScreen extends StatelessWidget {
  const InOneProviderAdminScreen({
    super.key,
    required this.isDebugBuild,
    required this.onBack,
    required this.onOpenDetails,
  });

  final bool isDebugBuild;
  final VoidCallback onBack;
  final ValueChanged<String> onOpenDetails;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Back',
          onPressed: onBack,
          icon: const Icon(Icons.arrow_back),
        ),
        title: const Text('Authentication providers'),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(
            'Google and Apple',
            style: theme.textTheme.headlineSmall,
          ),
          const SizedBox(height: 8),
          const Text(
            'Provider credentials must be managed on the InOne Admin Panel. '
            'They must never be stored in the mobile application or committed to source code.',
          ),
          const SizedBox(height: 20),
          _ProviderCard(
            name: 'Google',
            icon: Icons.g_mobiledata,
            status: 'Admin API available · PA-05 UI pending',
            onTap: () => onOpenDetails('google'),
          ),
          const SizedBox(height: 12),
          _ProviderCard(
            name: 'Sign in with Apple',
            icon: Icons.apple,
            status: 'Admin API available · PA-05 UI pending',
            onTap: () => onOpenDetails('apple'),
          ),
          const SizedBox(height: 20),
          if (isDebugBuild)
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
            title: 'Configuration is not yet editable here',
            body: 'This screen is the physical PA-04 entry point. PA-05 fields, '
                'secret write-only storage, validation, enable/disable controls and '
                'immutable audit history will be activated only after the protected '
                'server-side configuration API is implemented. No credentials are '
                'accepted or saved by this screen today.',
            warning: false,
          ),
        ],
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
