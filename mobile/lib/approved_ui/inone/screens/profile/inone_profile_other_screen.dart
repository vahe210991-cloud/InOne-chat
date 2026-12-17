import 'package:flutter/material.dart' hide Text;

import '../../l10n/inone_l10n.dart';
import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_post_card.dart';
import '../../widgets/inone_screen_kit.dart';
import '../../widgets/inone_text.dart';

/// Screen 02b / D02b · Profile look (чужой профиль): те же блоки, что у 02,
/// без редактирования обложки, с кнопками «Հաղորդագրություն / Զանգել / Տեսազանգ».
class InOneProfileOtherScreen extends StatelessWidget {
  const InOneProfileOtherScreen({
    super.key,
    required this.data,
    required this.onBack,
    required this.onMore,
    required this.onMessage,
    required this.onCall,
    required this.onVideo,
    required this.onTab,
    required this.onAdd,
    this.postCallbacks = const InOnePostCallbacks(),
  });

  final InOneProfileLookData data;
  final VoidCallback onBack;
  final VoidCallback onMore;
  final VoidCallback onMessage;
  final VoidCallback onCall;
  final VoidCallback onVideo;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;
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
            InOneActionTiles(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
              actions: [
                InOneTileAction(icon: InOneIcons.chat, label: 'Հաղորդագրություն', onTap: onMessage),
                InOneTileAction(icon: InOneIcons.call, label: 'Զանգել', onTap: onCall),
                InOneTileAction(icon: InOneIcons.video, label: 'Տեսազանգ', onTap: onVideo),
              ],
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
              child: Text(
                context.trf('Հրապարակումներ · {0}', [data.postsCount]),
                style: InOneText.style(14, FontWeight.w700, c.text),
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
        if (data.cover == null)
          Positioned(
            left: 14,
            top: 12,
            child: Text(
              'cover · 4:1 · upload 2400×600, crops to fit',
              style: InOneText.style(10, FontWeight.w400, c.muted),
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
                Text(data.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: InOneText.style(17, FontWeight.w700, c.text)),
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
