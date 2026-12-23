import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../../approved_ui/inone/models/inone_social_models.dart' as approved_models;
import '../../../approved_ui/inone/screens/feed/inone_feed_screen.dart' as approved_feed;
import '../../../approved_ui/inone/theme/inone_theme.dart' as approved_theme;
import '../../../approved_ui/inone/widgets/inone_post_card.dart' show InOnePostCallbacks;
import '../../../core/data/inone_feed_posts.dart';
import '../../../core/data/inone_repositories.dart';
import '../../models/inone_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';

class InOneFeedHostScreen extends StatefulWidget {
  const InOneFeedHostScreen({
    super.key,
    required this.repository,
    required this.onOpenPost,
    required this.onNotifications,
    required this.onTab,
  });

  final InOneRepositories repository;
  final ValueChanged<InOneFeedPost> onOpenPost;
  final VoidCallback onNotifications;
  final ValueChanged<InOneTab> onTab;

  @override
  State<InOneFeedHostScreen> createState() => _InOneFeedHostScreenState();
}

class _InOneFeedHostScreenState extends State<InOneFeedHostScreen> {
  List<InOneFeedPost> _posts = const [];
  String? _cursor;
  String? _error;
  bool _loading = true;
  bool _loadingMore = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool append = false}) async {
    if (_loadingMore || (append && _cursor == null)) return;
    if (append) {
      setState(() => _loadingMore = true);
    } else {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final page = await widget.repository.feed(cursor: append ? _cursor : null);
      if (!mounted) return;
      setState(() {
        if (append) {
          final known = _posts.map((post) => post.postId).toSet();
          _posts = [
            ..._posts,
            ...page.posts.where((post) => !known.contains(post.postId)),
          ];
        } else {
          _posts = page.posts;
        }
        _cursor = page.nextCursor;
        _loading = false;
        _loadingMore = false;
        _error = null;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _loadingMore = false;
        _error = 'Չհաջողվեց բեռնել հրապարակումները։ Ստուգեք կապը և կրկին փորձեք։';
      });
    }
  }

  Future<void> _toggleLike(approved_models.InOnePost card) async {
    final index = _posts.indexWhere((post) => post.postId == card.id);
    if (index < 0) return;
    final post = _posts[index];
    try {
      final state = post.likedByMe
          ? await widget.repository.unlikeFeedPost(post.postId)
          : await widget.repository.likeFeedPost(post.postId);
      if (!mounted) return;
      setState(() {
        _posts = _posts.map((item) => item.postId == post.postId
            ? item.copyWith(
                likedByMe: state.likedByMe,
                likesCount: state.likesCount,
              )
            : item).toList(growable: false);
      });
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Չհաջողվեց փոխել հավանման նշումը։')),
      );
    }
  }

  String _audienceLabel(String audience) => switch (audience) {
        'ALL' => 'Բոլորի համար',
        'CONTACTS' => 'Կոնտակտներ',
        'ORGANIZATION' => 'Կազմակերպություն',
        'GROUP' => 'Խումբ',
        _ => 'Միայն ես',
      };

  approved_models.InOnePost _toApprovedPost(InOneFeedPost post) {
    final created = post.createdAt.toLocal().toString();
    final date = created.length >= 16 ? created.substring(0, 16) : created;
    final first = String.fromCharCode(post.authorNickname.runes.first).toUpperCase();
    final mediaKinds = post.media.map((media) => media.kind).toSet();
    final mediaLabel = post.media.length > 1
        ? 'Մեդիաֆայլեր՝ ${post.media.length} · նախադիտումը հասանելի չէ'
        : mediaKinds.contains('video')
            ? 'Տեսանյութ · նախադիտումը հասանելի չէ'
            : 'Նկար · նախադիտումը հասանելի չէ';
    return approved_models.InOnePost(
      id: post.postId,
      authorName: post.authorNickname,
      authorInitials: first,
      meta: '$date · ${_audienceLabel(post.audience)}',
      text: post.caption,
      hasPhoto: post.media.isNotEmpty,
      photoLabel: mediaLabel,
      likes: post.likesCount,
      comments: post.commentsCount,
      liked: post.likedByMe,
    );
  }

  void _notice(String message) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final cards = _posts.map(_toApprovedPost).toList(growable: false);
    final theme = Theme.of(context).brightness == Brightness.dark
        ? approved_theme.InOneTheme.dark()
        : approved_theme.InOneTheme.light();
    return Theme(
      data: theme,
      child: approved_feed.InOneFeedScreen(
      posts: cards,
      callbacks: InOnePostCallbacks(
        onLike: (post) => unawaited(_toggleLike(post)),
        onComments: (post) {
          final selected = _posts.where((item) => item.postId == post.id);
          if (selected.isNotEmpty) widget.onOpenPost(selected.first);
        },
      ),
      onFilterChanged: (_) {},
      onSearch: () => _notice('Որոնումը դեռ հասանելի չէ։'),
      onNotifications: widget.onNotifications,
      onTab: widget.onTab,
      onAdd: () => _notice('Հրապարակումների ստեղծումը կմիանա production media pipeline-ի ընդունումից հետո։'),
      showFilters: false,
      showSearch: false,
      availableTabs: const {InOneTab.feed, InOneTab.messages, InOneTab.profile},
      onLoadMore: _loadingMore ? null : () => _load(append: true),
      hasMore: _cursor != null,
      loading: _loading,
      error: _error,
      onRetry: () => _load(),
      onRefresh: () => _load(),
      ),
    );
  }
}

class InOneFeedPostDetailScreen extends StatefulWidget {
  const InOneFeedPostDetailScreen({
    super.key,
    required this.repository,
    required this.initialPost,
    required this.onBack,
    required this.onTab,
  });

  final InOneRepositories repository;
  final InOneFeedPost initialPost;
  final VoidCallback onBack;
  final ValueChanged<InOneTab> onTab;

  @override
  State<InOneFeedPostDetailScreen> createState() => _InOneFeedPostDetailScreenState();
}

class _InOneFeedPostDetailScreenState extends State<InOneFeedPostDetailScreen> {
  final TextEditingController _commentController = TextEditingController();
  InOneFeedPost? _post;
  List<InOneFeedComment> _comments = const [];
  String? _commentsCursor;
  String? _error;
  bool _loading = true;
  bool _sendingComment = false;
  bool _loadingMoreComments = false;
  bool _likeBusy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _commentController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final values = await Future.wait([
        widget.repository.feedPost(widget.initialPost.postId),
        widget.repository.feedComments(widget.initialPost.postId),
      ]);
      final post = values[0] as InOneFeedPost;
      final comments = values[1] as InOneFeedCommentPage;
      if (!mounted) return;
      setState(() {
        _post = post;
        _comments = comments.items;
        _commentsCursor = comments.nextCursor;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Публикация недоступна или больше не существует.';
      });
    }
  }

  Future<void> _loadMoreComments() async {
    final post = _post;
    final cursor = _commentsCursor;
    if (post == null || cursor == null || _loadingMoreComments) return;
    setState(() => _loadingMoreComments = true);
    try {
      final page = await widget.repository.feedComments(post.postId, cursor: cursor);
      if (!mounted) return;
      setState(() {
        final known = _comments.map((comment) => comment.commentId).toSet();
        _comments = [
          ..._comments,
          ...page.items.where((comment) => !known.contains(comment.commentId)),
        ];
        _commentsCursor = page.nextCursor;
        _loadingMoreComments = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingMoreComments = false);
      _notice('Не удалось загрузить следующие комментарии.');
    }
  }

  Future<void> _toggleLike() async {
    final post = _post;
    if (post == null || _likeBusy) return;
    setState(() => _likeBusy = true);
    try {
      final state = post.likedByMe
          ? await widget.repository.unlikeFeedPost(post.postId)
          : await widget.repository.likeFeedPost(post.postId);
      if (!mounted) return;
      setState(() {
        _post = post.copyWith(
          likedByMe: state.likedByMe,
          likesCount: state.likesCount,
        );
        _likeBusy = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _likeBusy = false);
      _notice('Не удалось изменить отметку «Нравится».');
    }
  }

  String _newIdempotencyKey() {
    final random = math.Random.secure();
    return List<int>.generate(16, (_) => random.nextInt(256))
        .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
        .join();
  }

  Future<void> _sendComment() async {
    final post = _post;
    final body = _commentController.text;
    if (post == null || body.trim().isEmpty || _sendingComment) return;
    setState(() => _sendingComment = true);
    try {
      final comment = await widget.repository.createFeedComment(
        post.postId,
        body: body,
        idempotencyKey: _newIdempotencyKey(),
      );
      if (!mounted) return;
      setState(() {
        _comments = [..._comments, comment];
        _post = post.copyWith(commentsCount: post.commentsCount + 1);
        _commentController.clear();
        _sendingComment = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _sendingComment = false);
      _notice('Не удалось отправить комментарий. Проверьте текст и повторите попытку.');
    }
  }

  Future<void> _editComment(InOneFeedComment comment) async {
    final controller = TextEditingController(text: comment.body);
    final edited = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Изменить комментарий'),
        content: TextField(
          controller: controller,
          autofocus: true,
          maxLines: 4,
          maxLength: 4000,
          decoration: const InputDecoration(hintText: 'Текст комментария'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(),
            child: const Text('Отмена'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(controller.text),
            child: const Text('Сохранить'),
          ),
        ],
      ),
    );
    final body = edited?.trim();
    if (body == null || body.isEmpty || body == comment.body) {
      controller.dispose();
      return;
    }
    try {
      final updated = await widget.repository.updateFeedComment(
        comment.commentId,
        body: body,
        expectedRevision: comment.revision,
      );
      if (!mounted) return;
      setState(() {
        _comments = _comments.map((item) =>
            item.commentId == updated.commentId ? updated : item).toList(growable: false);
      });
    } catch (_) {
      _notice('Комментарий не удалось изменить. Возможно, он уже обновлён.');
    } finally {
      controller.dispose();
    }
  }

  Future<void> _deleteComment(InOneFeedComment comment) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Удалить комментарий?'),
        content: const Text('Это действие нельзя отменить.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Отмена'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Удалить'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await widget.repository.deleteFeedComment(comment.commentId);
      if (!mounted) return;
      setState(() {
        _comments = _comments.where((item) => item.commentId != comment.commentId).toList();
        final post = _post;
        if (post != null) {
          _post = post.copyWith(commentsCount: post.commentsCount > 0 ? post.commentsCount - 1 : 0);
        }
      });
    } catch (_) {
      _notice('Комментарий не удалось удалить.');
    }
  }

  void _notice(String message) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final post = _post;
    return InOneShell(
      nav: InOneBottomNav(
        selected: InOneTab.feed,
        onSelected: widget.onTab,
        availableTabs: const {
          InOneTab.feed,
          InOneTab.messages,
          InOneTab.profile,
        },
      ),
      body: Padding(
        padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                InOneIconAction(
                  icon: InOneIcons.back,
                  semanticLabel: 'Назад к ленте',
                  onTap: widget.onBack,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'Публикация',
                    style: InOneText.style(22, FontWeight.w600, c.text),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null || post == null
                      ? _FeedLoadError(
                          message: _error ?? 'Публикация недоступна.',
                          onRetry: _load,
                        )
                      : Column(
                          children: [
                            Expanded(
                              child: ListView(
                                children: [
                                  _FeedPostCard(post: post, onTap: () {}),
                                  const SizedBox(height: 16),
                                  Row(
                                    children: [
                                      Text(
                                        'Комментарии',
                                        style: InOneText.style(17, FontWeight.w700, c.text),
                                      ),
                                      const SizedBox(width: 8),
                                      Text(
                                        post.commentsCount.toString(),
                                        style: InOneText.style(13, FontWeight.w500, c.muted),
                                      ),
                                      const Spacer(),
                                      TextButton.icon(
                                        onPressed: _likeBusy ? null : _toggleLike,
                                        icon: Icon(
                                          post.likedByMe ? Icons.favorite : Icons.favorite_border,
                                          color: post.likedByMe ? c.danger : c.muted,
                                        ),
                                        label: Text(post.likesCount.toString()),
                                      ),
                                    ],
                                  ),
                                  if (_commentsCursor != null)
                                    Align(
                                      alignment: Alignment.centerLeft,
                                      child: TextButton(
                                        onPressed: _loadingMoreComments ? null : _loadMoreComments,
                                        child: Text(_loadingMoreComments ? 'Загрузка…' : 'Показать следующие комментарии'),
                                      ),
                                    ),
                                  if (_comments.isEmpty)
                                    Padding(
                                      padding: const EdgeInsets.symmetric(vertical: 20),
                                      child: Text(
                                        'Комментариев пока нет.',
                                        style: InOneText.style(13, FontWeight.w400, c.muted),
                                      ),
                                    ),
                                  ..._comments.map((comment) => _FeedCommentTile(
                                        comment: comment,
                                        onEdit: () => _editComment(comment),
                                        onDelete: () => _deleteComment(comment),
                                      )),
                                ],
                              ),
                            ),
                            const SizedBox(height: 8),
                            SafeArea(
                              top: false,
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  Expanded(
                                    child: TextField(
                                      controller: _commentController,
                                      minLines: 1,
                                      maxLines: 4,
                                      maxLength: 4000,
                                      decoration: const InputDecoration(
                                        hintText: 'Написать комментарий…',
                                        counterText: '',
                                        border: OutlineInputBorder(),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  IconButton.filled(
                                    onPressed: _sendingComment ? null : _sendComment,
                                    icon: _sendingComment
                                        ? const SizedBox(
                                            width: 18,
                                            height: 18,
                                            child: CircularProgressIndicator(strokeWidth: 2),
                                          )
                                        : const Icon(Icons.send),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FeedPostCard extends StatelessWidget {
  const _FeedPostCard({required this.post, required this.onTap});

  final InOneFeedPost post;
  final VoidCallback onTap;

  String _audienceLabel() => switch (post.audience) {
        'ALL' => 'Все',
        'CONTACTS' => 'Контакты',
        'ORGANIZATION' => 'Организация',
        'GROUP' => 'Группа',
        _ => 'Только я',
      };

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final created = post.createdAt.toLocal().toString();
    final date = created.length >= 16 ? created.substring(0, 16) : created;
    return Material(
      color: c.bg,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            border: Border.all(color: c.border),
            borderRadius: BorderRadius.circular(16),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CircleAvatar(
                    radius: 18,
                    backgroundColor: c.soft,
                    child: Text(
                      post.authorNickname.substring(0, 1).toUpperCase(),
                      style: InOneText.style(13, FontWeight.w700, c.text),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(post.authorNickname, style: InOneText.style(14, FontWeight.w700, c.text)),
                        const SizedBox(height: 2),
                        Text('$date · ${_audienceLabel()}', style: InOneText.style(11, FontWeight.w400, c.muted)),
                      ],
                    ),
                  ),
                  if (post.isMine)
                    Text('Моя', style: InOneText.style(11, FontWeight.w600, c.brand)),
                ],
              ),
              if (post.caption.trim().isNotEmpty) ...[
                const SizedBox(height: 14),
                Text(post.caption, style: InOneText.style(14, FontWeight.w400, c.text)),
              ],
              if (post.media.isNotEmpty) ...[
                const SizedBox(height: 12),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: c.soft,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    children: [
                      Icon(Icons.perm_media_outlined, color: c.muted),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Медиафайлов: ${post.media.length}. Предпросмотр будет доступен после утверждения production media pipeline.',
                          style: InOneText.style(11, FontWeight.w400, c.muted),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 14),
              Row(
                children: [
                  Icon(Icons.favorite_border, size: 17, color: c.muted),
                  const SizedBox(width: 5),
                  Text(post.likesCount.toString(), style: InOneText.style(12, FontWeight.w500, c.muted)),
                  const SizedBox(width: 16),
                  Icon(Icons.mode_comment_outlined, size: 17, color: c.muted),
                  const SizedBox(width: 5),
                  Text(post.commentsCount.toString(), style: InOneText.style(12, FontWeight.w500, c.muted)),
                  const Spacer(),
                  Text('Открыть', style: InOneText.style(12, FontWeight.w700, c.brand)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FeedCommentTile extends StatelessWidget {
  const _FeedCommentTile({
    required this.comment,
    required this.onEdit,
    required this.onDelete,
  });

  final InOneFeedComment comment;
  final VoidCallback onEdit;
  final VoidCallback onDelete;

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    final date = comment.createdAt.toLocal().toString();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CircleAvatar(
            radius: 15,
            backgroundColor: c.soft,
            child: Text(
              String.fromCharCode(comment.authorNickname.runes.first).toUpperCase(),
              style: InOneText.style(11, FontWeight.w700, c.text),
            ),
          ),
          const SizedBox(width: 9),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(comment.authorNickname, style: InOneText.style(12, FontWeight.w700, c.text)),
                    ),
                    if (comment.isMine) ...[
                      TextButton(onPressed: onEdit, child: const Text('Изменить')),
                      TextButton(onPressed: onDelete, child: const Text('Удалить')),
                    ],
                  ],
                ),
                Text(comment.body, style: InOneText.style(13, FontWeight.w400, c.text)),
                const SizedBox(height: 3),
                Text(date.length >= 16 ? date.substring(0, 16) : date, style: InOneText.style(10, FontWeight.w400, c.muted)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _FeedPublishingNotice extends StatelessWidget {
  const _FeedPublishingNotice({required this.color, required this.background});

  final Color color;
  final Color background;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Text(
          'Создание публикаций пока отключено: production-загрузка медиа не прошла обязательную проверку.',
          style: InOneText.style(11, FontWeight.w500, color),
        ),
      );
}

class _FeedLoadError extends StatelessWidget {
  const _FeedLoadError({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(message, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              FilledButton(onPressed: onRetry, child: const Text('Повторить')),
            ],
          ),
        ),
      );
}
