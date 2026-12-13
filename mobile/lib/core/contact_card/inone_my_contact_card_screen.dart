import 'package:flutter/material.dart';
import 'package:inone_contact_card/inone_contact_card.dart';

class ContactCardScreenStrings {
  const ContactCardScreenStrings({
    required this.title,
    required this.retry,
    required this.unavailable,
    required this.offline,
    required this.featureDisabled,
    required this.rateLimited,
    required this.unauthorized,
    required this.notConfigured,
    required this.error,
  });

  final String title;
  final String retry;
  final String unavailable;
  final String offline;
  final String featureDisabled;
  final String rateLimited;
  final String unauthorized;
  final String notConfigured;
  final String error;

  String messageFor(ContactCardScreenState state) => switch (state) {
        ContactCardScreenState.unavailable => unavailable,
        ContactCardScreenState.offline => offline,
        ContactCardScreenState.featureDisabled => featureDisabled,
        ContactCardScreenState.rateLimited => rateLimited,
        ContactCardScreenState.unauthorized => unauthorized,
        ContactCardScreenState.notConfigured => notConfigured,
        _ => error,
      };
}

/// Ready-to-route "My Contact Card" screen. Navigation is injected by the
/// host app; the screen itself has no dependency on the app shell or profile
/// route. It intentionally shows a preview only until a real exchange adapter
/// (QR/NFC/Bluetooth/deep link) is wired.
class InOneMyContactCardScreen extends StatefulWidget {
  const InOneMyContactCardScreen({
    super.key,
    required this.repository,
    required this.cardStrings,
    required this.screenStrings,
    required this.iconBuilder,
    required this.avatarBuilder,
    this.cardContext = ContactCardContext.personal,
    this.organizationId,
    this.onClose,
    this.onContactTap,
  });

  final ContactCardRepository repository;
  final InOneContactCardStrings cardStrings;
  final ContactCardScreenStrings screenStrings;
  final InOneCardIconBuilder iconBuilder;
  final InOneCardAvatarBuilder avatarBuilder;
  final ContactCardContext cardContext;
  final String? organizationId;
  final VoidCallback? onClose;
  final ValueChanged<ContactMethod>? onContactTap;

  @override
  State<InOneMyContactCardScreen> createState() => _InOneMyContactCardScreenState();
}

class _InOneMyContactCardScreenState extends State<InOneMyContactCardScreen> {
  ContactCard? _card;
  ContactCardScreenState _state = ContactCardScreenState.loading;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant InOneMyContactCardScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.cardContext != widget.cardContext ||
        oldWidget.organizationId != widget.organizationId) {
      _load();
    }
  }

  Future<void> _load() async {
    if (mounted) setState(() => _state = ContactCardScreenState.loading);
    try {
      final card = await widget.repository.getMyCard(
        context: widget.cardContext,
        organizationId: widget.organizationId,
      );
      if (!mounted) return;
      setState(() {
        _card = card;
        _state = ContactCardScreenState.content;
      });
    } catch (failure) {
      if (!mounted) return;
      setState(() {
        _card = null;
        _state = screenStateForFailure(failure);
      });
    }
  }

  void _close(BuildContext context) {
    if (widget.onClose != null) {
      widget.onClose!();
    } else if (Navigator.of(context).canPop()) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: theme.scaffoldBackgroundColor,
      appBar: AppBar(
        title: Text(widget.screenStrings.title),
        leading: IconButton(
          tooltip: MaterialLocalizations.of(context).backButtonTooltip,
          onPressed: () => _close(context),
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
            children: [
              if (_state == ContactCardScreenState.loading)
                const Padding(
                  padding: EdgeInsets.only(top: 72),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_state == ContactCardScreenState.content && _card != null)
                InOneContactCardView(
                  card: _card!,
                  strings: widget.cardStrings,
                  iconBuilder: widget.iconBuilder,
                  avatarBuilder: widget.avatarBuilder,
                  mode: InOneContactCardMode.preview,
                  metaLine: widget.cardContext == ContactCardContext.organization
                      ? widget.organizationId
                      : null,
                  onContactTap: widget.onContactTap,
                )
              else
                _ErrorState(
                  message: widget.screenStrings.messageFor(_state),
                  retryLabel: widget.screenStrings.retry,
                  onRetry: _load,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ErrorState extends StatelessWidget {
  const _ErrorState({
    required this.message,
    required this.retryLabel,
    required this.onRetry,
  });

  final String message;
  final String retryLabel;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(top: 64),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.contact_page_outlined, size: 42, color: colors.onSurfaceVariant),
          const SizedBox(height: 16),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 16),
          FilledButton(onPressed: onRetry, child: Text(retryLabel)),
        ],
      ),
    );
  }
}
