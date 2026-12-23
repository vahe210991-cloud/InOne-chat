import 'package:flutter/material.dart' hide Semantics, Text;

import '../models/inone_social_models.dart';
import '../theme/inone_theme.dart';
import 'inone_text.dart';
import 'inone_icons.dart';
import 'inone_screen_kit.dart';

/// Обработчики карточки публикации (все необязательные).
class InOnePostCallbacks {
  const InOnePostCallbacks({this.onLike, this.onComments, this.onShare, this.onSave, this.onMore, this.onOpenAuthor});
  final ValueChanged<InOnePost>? onLike;
  final ValueChanged<InOnePost>? onComments;
  final ValueChanged<InOnePost>? onShare;
  final ValueChanged<InOnePost>? onSave;
  final ValueChanged<InOnePost>? onMore;
  final ValueChanged<InOnePost>? onOpenAuthor;
}

/// Карточка публикации. Фото показывается в соотношении 3:4.
class InOnePostCard extends StatelessWidget {
  const InOnePostCard({
    super.key,
    required this.post,
    this.callbacks = const InOnePostCallbacks(),
    this.showAuthor = true,
  });

  final InOnePost post;
  final InOnePostCallbacks callbacks;

  /// `false` — компактный вид для профиля (без блока автора, только время).
  final bool showAuthor;

  static const double photoAspect = 3 / 4;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final more = callbacks.onMore == null
        ? const SizedBox(width: 32, height: 32)
        : GestureDetector(
            onTap: () => callbacks.onMore!(post),
            child: SizedBox(width: 32, height: 32, child: Icon(InOneIcons.more, size: 20, color: c.muted)),
          );
    final Widget head;
    if (showAuthor) {
      head = Row(
        children: [
          GestureDetector(
            onTap: callbacks.onOpenAuthor == null ? null : () => callbacks.onOpenAuthor!(post),
            child: InOneToneAvatar(initials: post.authorInitials, tone: post.authorTone, size: 40, fontSize: 13),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(post.authorName, style: InOneText.style(14, FontWeight.w700, c.text)),
                const SizedBox(height: 1),
                Text(post.meta, style: InOneText.style(12, FontWeight.w400, c.muted)),
              ],
            ),
          ),
          more,
        ],
      );
    } else {
      head = Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [Text(post.meta, style: InOneText.style(12, FontWeight.w400, c.muted)), more],
      );
    }
    return Container(
      padding: EdgeInsets.fromLTRB(20, showAuthor ? 14 : 12, 20, showAuthor ? 12 : 12),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: c.rowLine))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          head,
          SizedBox(height: showAuthor ? 10 : 6),
          Text(post.text, style: InOneText.style(13.5, FontWeight.w400, c.text, height: 1.55)),
          if (post.hasPhoto) ...[
            const SizedBox(height: 10),
            InOnePhoto(aspectRatio: photoAspect, image: post.photo, label: post.photoLabel),
          ],
          SizedBox(height: showAuthor ? 12 : 10),
          Row(
            children: [
              _Action(
                icon: post.liked ? InOneIcons.heartFilled : InOneIcons.heart,
                color: post.liked ? c.dangerText : c.sub,
                label: '${post.likes}',
                semantic: 'Հավանել',
                onTap: callbacks.onLike == null ? null : () => callbacks.onLike!(post),
              ),
              const SizedBox(width: 22),
              _Action(
                icon: InOneIcons.chat,
                color: c.sub,
                label: '${post.comments}',
                semantic: 'Մեկնաբանություններ',
                onTap: callbacks.onComments == null ? null : () => callbacks.onComments!(post),
              ),
              const SizedBox(width: 22),
              if (callbacks.onShare != null)
                _Action(
                  icon: InOneIcons.share,
                  color: c.sub,
                  semantic: 'Կիսվել',
                  onTap: () => callbacks.onShare!(post),
                ),
              const Spacer(),
              if (showAuthor && callbacks.onSave != null)
                _Action(
                  icon: post.saved ? InOneIcons.bookmarkFilled : InOneIcons.bookmark,
                  color: post.saved ? c.link : c.sub,
                  semantic: 'Պահպանել',
                  onTap: callbacks.onSave == null ? null : () => callbacks.onSave!(post),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Action extends StatelessWidget {
  const _Action({required this.icon, required this.color, required this.semantic, this.label, this.onTap});
  final IconData icon;
  final Color color;
  final String? label;
  final String semantic;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      button: true,
      label: semantic,
      onTap: onTap,
      enabled: onTap != null,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: Row(
          children: [
            Icon(icon, size: 20, color: color),
            if (label != null) ...[
              const SizedBox(width: 6),
              Text(label!, style: InOneText.style(12, FontWeight.w600, color)),
            ],
          ],
        ),
      ),
    );
  }
}
