import 'package:flutter/material.dart' hide Text;

import '../../models/inone_social_models.dart';
import '../../theme/inone_theme.dart';
import '../../widgets/inone_bottom_nav.dart';
import '../../widgets/inone_ds_widgets.dart';
import '../../widgets/inone_icons.dart';
import '../../widgets/inone_post_card.dart';
import '../../widgets/inone_text.dart';

enum InOneFeedFilter { all, organization, groups, saved }

/// Screen 100 / D100 · Лента («Լրահոս»): публикации с фильтром; фото 3:4.
class InOneFeedScreen extends StatefulWidget {
  const InOneFeedScreen({
    super.key,
    required this.posts,
    required this.onFilterChanged,
    required this.onSearch,
    required this.onNotifications,
    required this.onTab,
    required this.onAdd,
    this.callbacks = const InOnePostCallbacks(),
    this.initialFilter = InOneFeedFilter.all,
    this.onLoadMore,
    this.hasMore = false,
    this.showFilters = true,
    this.showSearch = true,
    this.availableTabs = const {InOneTab.feed, InOneTab.calls, InOneTab.messages, InOneTab.profile},
    this.loading = false,
    this.error,
    this.onRetry,
    this.onRefresh,
  });

  final List<InOnePost> posts;

  /// Смена фильтра: вызывающий код загружает нужные публикации.
  final ValueChanged<InOneFeedFilter> onFilterChanged;
  final VoidCallback onSearch;
  final VoidCallback onNotifications;
  final ValueChanged<InOneTab> onTab;
  final VoidCallback onAdd;
  final InOnePostCallbacks callbacks;
  final InOneFeedFilter initialFilter;

  /// Подгрузка следующей страницы (вызывается один раз, когда список близок к концу).
  final VoidCallback? onLoadMore;
  final bool hasMore;
  final bool showFilters;
  final bool showSearch;
  final Set<InOneTab> availableTabs;
  final bool loading;
  final String? error;
  final VoidCallback? onRetry;
  final Future<void> Function()? onRefresh;

  @override
  State<InOneFeedScreen> createState() => _InOneFeedScreenState();
}

class _InOneFeedScreenState extends State<InOneFeedScreen> {
  late InOneFeedFilter _filter = widget.initialFilter;
  final ScrollController _scroll = ScrollController();
  int _requestedAtCount = -1;

  @override
  void initState() {
    super.initState();
    _scroll.addListener(_maybeLoadMore);
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _maybeLoadMore() {
    if (!widget.hasMore || widget.onLoadMore == null || !_scroll.hasClients) return;
    final nearEnd = _scroll.position.pixels > _scroll.position.maxScrollExtent - 400;
    if (nearEnd && _requestedAtCount != widget.posts.length) {
      _requestedAtCount = widget.posts.length;
      widget.onLoadMore!();
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.inone;
    const labels = ['Բոլորը', 'Կազմակերպություն', 'Խմբեր', 'Պահպանված'];
    return InOneShell(
      nav: InOneBottomNav(selected: InOneTab.feed, onSelected: widget.onTab, onAdd: widget.onAdd, availableTabs: widget.availableTabs),
      body: RefreshIndicator(
        onRefresh: widget.onRefresh ?? () async {},
        child: ListView.builder(
          physics: const AlwaysScrollableScrollPhysics(),
          controller: _scroll,
        itemCount: widget.posts.length + 1 + (widget.posts.isEmpty ? 1 : 0),
        itemBuilder: (context, i) {
          if (i == 0) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 6, 20, 0),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text('Լրահոս', style: InOneText.style(24, FontWeight.w600, c.text, letterSpacing: -0.48)),
                      ),
                      if (widget.showSearch)
                        InOneIconAction(icon: InOneIcons.search, semanticLabel: 'Որոնում', onTap: widget.onSearch),
                      InOneIconAction(icon: InOneIcons.bell, semanticLabel: 'Ծանուցումներ', onTap: widget.onNotifications),
                    ],
                  ),
                ),
                if (widget.showFilters) ...[
                  const SizedBox(height: 12),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    child: InOneFilterChips(
                      labels: labels,
                      selectedIndex: _filter.index,
                      horizontalPadding: 13,
                      fontSize: 12,
                      onChanged: (index) {
                        setState(() => _filter = InOneFeedFilter.values[index]);
                        widget.onFilterChanged(_filter);
                      },
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
              ],
            );
          }
          if (widget.posts.isEmpty) {
            if (widget.loading) {
              return const Padding(
                padding: EdgeInsets.only(top: 72),
                child: Center(child: CircularProgressIndicator()),
              );
            }
            if (widget.error != null) {
              return Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  children: [
                    Text(widget.error!, textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    TextButton(onPressed: widget.onRetry, child: const Text('Կրկին փորձել')),
                  ],
                ),
              );
            }
            return const Padding(
              padding: EdgeInsets.only(top: 72),
              child: Center(child: Text('Դեռ հրապարակումներ չկան։')),
            );
          }
          return InOnePostCard(post: widget.posts[i - 1], callbacks: widget.callbacks);
          },
        ),
      ),
    );
  }
}
