import 'dart:async';

import 'package:flutter/material.dart';

import '../../../approved_ui/inone/models/inone_social_models.dart' as approved_models;
import '../../../approved_ui/inone/screens/feed/inone_feed_screen.dart' as approved_feed;
import '../../../approved_ui/inone/theme/inone_theme.dart' as approved_theme;
import '../../../approved_ui/inone/widgets/inone_bottom_nav.dart' as approved_nav;
import '../../widgets/inone_bottom_nav.dart' as host_nav;
import '../../../approved_ui/inone/widgets/inone_post_card.dart' show InOnePostCallbacks;
import '../../../core/data/inone_repositories.dart';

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
  final ValueChanged<host_nav.InOneTab> onTab;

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
        onTab: (tab) => widget.onTab(switch (tab) {
          approved_nav.InOneTab.feed => host_nav.InOneTab.feed,
          approved_nav.InOneTab.calls => host_nav.InOneTab.calls,
          approved_nav.InOneTab.messages => host_nav.InOneTab.messages,
          approved_nav.InOneTab.profile => host_nav.InOneTab.profile,
        }),
        onAdd: () => _notice('Հրապարակումների ստեղծումը կմիանա production media pipeline-ի ընդունումից հետո։'),
        showFilters: false,
        showSearch: false,
        availableTabs: const {
          approved_nav.InOneTab.feed,
          approved_nav.InOneTab.calls,
          approved_nav.InOneTab.messages,
          approved_nav.InOneTab.profile,
        },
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
