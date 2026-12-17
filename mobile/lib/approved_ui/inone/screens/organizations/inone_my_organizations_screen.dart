import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_crm_org_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';
import '../../widgets/inone_widgets.dart';

/// Screen 190 / D190 · Կազմակերպություններ: список моих организаций с ролью.
class InOneMyOrganizationsScreen extends StatelessWidget {
  const InOneMyOrganizationsScreen({
    super.key,
    required this.organizations,
    required this.onOpen,
    required this.onNew,
    required this.onSearch,
  });

  final List<InOneOrgSummary> organizations;
  final ValueChanged<InOneOrgSummary> onOpen;
  final VoidCallback onNew;
  final VoidCallback onSearch;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneKitScreen(
      bigTitle: 'Կազմակերպություններ',
      actions: [InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: onSearch)],
      children: [
        for (final o in organizations) _card(context, o),
        const SizedBox(height: 12),
      ],
      dock: InOneButton(
        label: 'Նոր կազմակերպություն',
        leading: Icon(InOneIcons.plus, size: 20, color: c.onAccent),
        onPressed: onNew,
      ),
    );
  }

  Widget _card(BuildContext context, InOneOrgSummary o) {
    final c = context.inone;
    final meta =
        '${context.trn('{0} անդամ', o.memberCount)} · ${context.trn('{0} նախագիծ', o.projectCount)}';
    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
      child: Material(
        color: c.bg,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: c.border)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => onOpen(o),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                InOneStripeBox(width: 48, height: 48, circle: true, borderColor: c.stripeB),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(o.name, style: InOneText.style(14, FontWeight.w700, c.text)),
                      const SizedBox(height: 2),
                      Text(meta, style: InOneText.style(12, FontWeight.w400, c.muted)),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                InOneStatusChip(inOneOrgRoleKey(o.role), tone: inOneOrgRoleTone(o.role)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
