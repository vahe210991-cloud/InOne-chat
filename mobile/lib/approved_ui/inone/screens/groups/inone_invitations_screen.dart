import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../state/inone_state.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_calendar_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 74 / D74 · Приглашения и заявки на вступление, ссылка-приглашение.
class InOneInvitationsScreen extends StatefulWidget {
  const InOneInvitationsScreen({
    super.key,
    required this.inviteLink,
    required this.requests,
    required this.invitations,
    required this.onAccept,
    required this.onDecline,
    required this.onCopyLink,
    required this.onAddMember,
    required this.onBack,
    this.initialTab = 1,
  });

  /// Ссылка-приглашение в сокращённом виде («inone.am/join/x7Kq…»).
  final String inviteLink;

  /// Заявки на вступление.
  final List<InOneJoinRequest> requests;

  /// Отправленные приглашения (без действий).
  final List<InOneJoinRequest> invitations;

  /// Принять/отклонить заявку. `null` — успех.
  final Future<InOneFailure?> Function(InOneJoinRequest request) onAccept;
  final Future<InOneFailure?> Function(InOneJoinRequest request) onDecline;
  final VoidCallback onCopyLink;
  final VoidCallback onAddMember;
  final VoidCallback onBack;

  /// 0 — «Հրավերներ», 1 — «Հայտեր».
  final int initialTab;

  @override
  State<InOneInvitationsScreen> createState() => _InOneInvitationsScreenState();
}

class _InOneInvitationsScreenState extends State<InOneInvitationsScreen> with InOneActionState<InOneInvitationsScreen> {
  late int _tab = widget.initialTab;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final showRequests = _tab == 1;
    final list = showRequests ? widget.requests : widget.invitations;
    return InOneKitScreen(
      title: 'Հրավերներ և հայտեր',
      onBack: widget.onBack,
      banner: bannerText,
      children: [
        InOneTabsBar(
          labels: [context.trf('Հրավերներ · {0}', [widget.invitations.length]), context.trf('Հայտեր · {0}', [widget.requests.length])],
          selected: _tab,
          onChanged: (i) => setState(() => _tab = i),
        ),
        InOneCardBox(
          margin: const EdgeInsets.fromLTRB(20, 14, 20, 4),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Հրավերի հղում', style: InOneText.style(13, FontWeight.w700, c.text)),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: Container(
                      height: 44,
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      decoration: BoxDecoration(
                        border: Border.all(color: c.line),
                        borderRadius: BorderRadius.circular(InOneRadius.field),
                      ),
                      child: Row(
                        children: [
                          Icon(InOneIcons.link, size: 18, color: c.sub),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              widget.inviteLink,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: InOneText.style(13, FontWeight.w400, c.sub),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  InOneSmallButton(label: 'Պատճենել', icon: InOneIcons.copy, onTap: widget.onCopyLink),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                'Հղումը գործում է 7 օր։ Նոր հղում ստանալիս հինը չի աշխատի։',
                style: InOneText.style(12, FontWeight.w400, c.muted),
              ),
            ],
          ),
        ),
        InOneSectionTitle(showRequests ? 'Միանալու հայտեր' : 'Ուղարկված հրավերներ', top: 16),
        for (final r in list)
          InOneRow(
            leading: InOneToneAvatar(initials: r.initials, tone: r.tone, size: 40),
            title: r.name,
            subtitle: showRequests ? context.trf('Խնդրել է միանալ · {0}', [r.whenLabel]) : context.trf('Ուղարկվել է · {0}', [r.whenLabel]),
            trailing: showRequests
                ? Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      InOneSmallButton(
                        label: 'Մերժել',
                        loading: isBusy('d${r.id}'),
                        onTap: blocked ? null : () => run('d${r.id}', () => widget.onDecline(r)),
                      ),
                      const SizedBox(width: 8),
                      InOneSmallButton(
                        label: 'Ընդունել',
                        primary: true,
                        loading: isBusy('a${r.id}'),
                        onTap: blocked ? null : () => run('a${r.id}', () => widget.onAccept(r)),
                      ),
                    ],
                  )
                : null,
          ),
      ],
      dock: InOneButton(
        label: 'Ավելացնել անդամ',
        leading: Icon(InOneIcons.userAdd, size: 20, color: c.onAccent),
        onPressed: widget.onAddMember,
      ),
    );
  }
}
