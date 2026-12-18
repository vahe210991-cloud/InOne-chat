import 'package:flutter/material.dart' hide Semantics, Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_post_card.dart';
import '../../widgets/inone_text.dart';

/// Screen 02 / D02 · Profile look: универсальная карточка профиля —
/// и для организации, и для личного аккаунта (меняются только данные).
/// Обложка 4:1, логотип/аватар, показатели, «о себе» и блок публикаций.
class InOneProfileLookScreen extends StatelessWidget {
  const InOneProfileLookScreen({
    super.key,
    required this.data,
    required this.onBack,
    required this.onMore,
    required this.onTab,
    required this.onAdd,
    this.onEditCover,
    this.onSeeAllPosts,
    this.postCallbacks = const InOnePostCallbacks(),
  });

  final InOneProfileLookData data;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;

  /// «Խմբագրել շապիկը» (только владельцу профиля).
  final VoidCallback? onEditCover;
  final VoidCallback? onSeeAllPosts;
  final InOnePostCallbacks postCallbacks;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    return InOneShell(
      nav: InOneBottomNav(selected: null, onSelected: onTab, onAdd: onAdd),
      body: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Transform.translate(
                    offset: const Offset(-10, 0),
                    child: InOneIconAction(icon: InOneIcons.back, semanticLabel: 'Հետ', onTap: onBack, size: 28),
                  ),
                  InOneIconAction(icon: InOneIcons.more, semanticLabel: 'Ավելին', onTap: onMore),
                ],
              ),
            ),
            const SizedBox(height: 10),
            LayoutBuilder(
              builder: (context, box) {
                final coverHeight = box.maxWidth / 4;
                return SizedBox(
                  height: coverHeight + 40,
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Positioned(top: 0, left: 0, right: 0, height: coverHeight, child: _cover(context)),
                      Positioned(top: coverHeight - 48, left: 20, right: 20, child: _identity(context)),
                    ],
                  ),
                );
              },
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
              child: Row(
                children: [
                  for (final s in data.stats)
                    Expanded(
                      child: Column(
                        children: [
                          Text(s.value, style: InOneText.style(16, FontWeight.w800, c.text)),
                          const SizedBox(height: 2),
                          Text(s.label, style: InOneText.style(11, FontWeight.w400, c.muted)),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            Container(
              margin: const EdgeInsets.fromLTRB(20, 14, 20, 0),
              padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 14),
              decoration: BoxDecoration(color: c.fill, borderRadius: BorderRadius.circular(14)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(data.aboutTitle, style: InOneText.style(13, FontWeight.w700, c.text)),
                  const SizedBox(height: 6),
                  Text(data.about, style: InOneText.style(11.5, FontWeight.w400, c.sub, height: 1.5)),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 22, 20, 4),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(context.trf('Հրապարակումներ · {0}', [data.postsCount]), style: InOneText.style(14, FontWeight.w700, c.text)),
                  if (onSeeAllPosts != null)
                    GestureDetector(
                      onTap: onSeeAllPosts,
                      child: Text('Տեսնել բոլորը', style: InOneText.style(12, FontWeight.w600, c.link)),
                    ),
                ],
              ),
            ),
            for (final p in data.posts) InOnePostCard(post: p, callbacks: postCallbacks, showAuthor: false),
            const SizedBox(height: 12),
          ],
        ),
      ),
    );
  }

  Widget _cover(BuildContext context) {
    final c = context.inone;
    return Stack(
      fit: StackFit.expand,
      children: [
        if (data.cover != null) Image(image: data.cover!, fit: BoxFit.cover) else const InOneStripeBox(stripe: 6),
        if (data.cover == null)
          Positioned(
            left: 14,
            top: 12,
            child: Text(
              'cover · 4:1 · upload 2400×600, crops to fit',
              style: InOneText.style(10, FontWeight.w400, c.muted),
            ),
          ),
        const Positioned(
          left: 0,
          right: 0,
          bottom: 0,
          height: 56,
          child: DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [Color(0x00171A14), Color(0x47171A14)],
              ),
            ),
          ),
        ),
        if (onEditCover != null)
          Positioned(
            right: 14,
            bottom: 12,
            child: Semantics(
              button: true,
              label: 'Խմբագրել շապիկը',
              child: GestureDetector(
                onTap: onEditCover,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                  decoration: BoxDecoration(
                    color: c.coverPill,
                    borderRadius: BorderRadius.circular(InOneRadius.pill),
                    boxShadow: const [BoxShadow(color: Color(0x29171A14), blurRadius: 8, offset: Offset(0, 2))],
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(InOneIcons.edit, size: 14, color: c.text),
                      const SizedBox(width: 6),
                      Text('Խմբագրել շապիկը', style: InOneText.style(11.5, FontWeight.w700, c.text)),
                    ],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _identity(BuildContext context) {
    final c = context.inone;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Container(
          width: 88,
          height: 88,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            border: Border.all(color: c.bg, width: 4),
            boxShadow: [BoxShadow(color: c.avatarShadow, blurRadius: 14, offset: const Offset(0, 4))],
          ),
          child: ClipOval(
            child: data.logo != null ? Image(image: data.logo!, fit: BoxFit.cover) : const InOneStripeBox(stripe: 6),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.only(bottom: 4),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        data.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: InOneText.style(17, FontWeight.w700, c.text),
                      ),
                    ),
                    if (data.verified) ...[
                      const SizedBox(width: 6),
                      Icon(InOneIcons.verified, size: 16, color: c.brand),
                    ],
                  ],
                ),
                const SizedBox(height: 3),
                Text(data.subtitle, style: InOneText.style(12, FontWeight.w600, c.brand)),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
