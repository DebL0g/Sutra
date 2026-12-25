import 'package:material_ui/material_ui.dart';

import '../data/edo_art_catalog.dart';
import '../models/journal_models.dart';
import '../theme/edo_theme.dart';

/// Mobile tactile page-turn journal: swipe horizontally (with 3D page-curl perspective)
/// between Page 1 ("昼 The Day") and Page 2 ("心 How Today Felt").
class EdoJournalView extends StatefulWidget {
  final SutraBook book;
  final List<SpreadBundle> entries;
  final int activeIndex;
  final EdoArtwork entryArtwork;
  final InkFontSpec fontSpec;
  final VaultSyncStatus vaultStatus;
  final VoidCallback onCloseBook;
  final VoidCallback onOpenShelf;
  final VoidCallback onOpenSync;
  final ValueChanged<InkFontPreset> onChangeFont;
  final ValueChanged<EdoArtwork> onChangeEntryArt;
  final ValueChanged<int> onSelectEntryIndex;
  final VoidCallback onCreateEntry;
  final ValueChanged<SpreadEntry> onSaveEntry;
  final ValueChanged<String> onAddNoteSlip;
  final ValueChanged<String> onDeleteAttachment;

  const EdoJournalView({
    super.key,
    required this.book,
    required this.entries,
    required this.activeIndex,
    required this.entryArtwork,
    required this.fontSpec,
    required this.vaultStatus,
    required this.onCloseBook,
    required this.onOpenShelf,
    required this.onOpenSync,
    required this.onChangeFont,
    required this.onChangeEntryArt,
    required this.onSelectEntryIndex,
    required this.onCreateEntry,
    required this.onSaveEntry,
    required this.onAddNoteSlip,
    required this.onDeleteAttachment,
  });

  @override
  State<EdoJournalView> createState() => _EdoJournalViewState();
}

class _EdoJournalViewState extends State<EdoJournalView> {
  late final PageController _pageController;
  late TextEditingController _titleCtrl;
  late TextEditingController _dayCtrl;
  late TextEditingController _truthCtrl;
  double _pageOffset = 0.0;
  int _activeSide = 0; // 0 = The Day, 1 = How Today Felt
  bool _savedBadge = true;

  SpreadBundle? get _bundle =>
      widget.entries.isEmpty ? null : widget.entries[widget.activeIndex];

  @override
  void initState() {
    super.initState();
    _pageController = PageController()
      ..addListener(() {
        if (!mounted) return;
        setState(() {
          _pageOffset = _pageController.page ?? 0.0;
        });
      });
    _titleCtrl = TextEditingController(text: _bundle?.entry.title ?? '');
    _dayCtrl = TextEditingController(text: _bundle?.entry.dayNarrative ?? '');
    _truthCtrl =
        TextEditingController(text: _bundle?.entry.truthNarrative ?? '');
  }

  @override
  void didUpdateWidget(covariant EdoJournalView oldWidget) {
    super.didUpdateWidget(oldWidget);
    final oldId = oldWidget.entries.isEmpty
        ? null
        : oldWidget.entries[oldWidget.activeIndex].entry.id;
    final newId = _bundle?.entry.id;
    if (oldId != newId) {
      _titleCtrl.text = _bundle?.entry.title ?? '';
      _dayCtrl.text = _bundle?.entry.dayNarrative ?? '';
      _truthCtrl.text = _bundle?.entry.truthNarrative ?? '';
      _savedBadge = true;
    }
  }

  @override
  void dispose() {
    _pageController.dispose();
    _titleCtrl.dispose();
    _dayCtrl.dispose();
    _truthCtrl.dispose();
    super.dispose();
  }

  void _commitEdits({
    List<EmotionWeight>? emotions,
    List<String>? tags,
  }) {
    final current = _bundle?.entry;
    if (current == null) return;
    final updated = current.copyWith(
      title: _titleCtrl.text,
      dayNarrative: _dayCtrl.text,
      truthNarrative: _truthCtrl.text,
      emotions: emotions,
      tags: tags,
    );
    setState(() => _savedBadge = true);
    widget.onSaveEntry(updated);
  }

  void _jumpToSide(int side) {
    setState(() => _activeSide = side);
    _pageController.animateToPage(
      side,
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOutCubic,
    );
  }

  void _promptAddNoteSlip() {
    final noteCtrl = TextEditingController();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: EdoColors.washi,
        shape: const RoundedRectangleBorder(
          side: BorderSide(color: EdoColors.sumi, width: 1.5),
        ),
        title: Text(
          'Pin a Margin Note Slip',
          style: TextStyle(
            fontFamily: widget.fontSpec.displayFamily,
            color: EdoColors.sumi,
          ),
        ),
        content: TextField(
          controller: noteCtrl,
          autofocus: true,
          maxLines: 3,
          style: TextStyle(
            fontFamily: widget.fontSpec.bodyFamily,
            color: EdoColors.sumi,
          ),
          decoration: const InputDecoration(
            hintText: 'Note to self...',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
            onPressed: () {
              final text = noteCtrl.text.trim();
              if (text.isNotEmpty) {
                widget.onAddNoteSlip(text);
              }
              Navigator.of(ctx).pop();
            },
            child: const Text('Pin Note'),
          ),
        ],
      ),
    );
  }

  void _showFontPicker() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: EdoColors.washi,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(6)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Ink Typography · 書体',
                style: TextStyle(
                  fontFamily: widget.fontSpec.displayFamily,
                  color: EdoColors.sumi,
                  fontSize: 18,
                ),
              ),
              const SizedBox(height: 12),
              ...kInkFonts.values.map((spec) {
                final active = spec.preset == widget.fontSpec.preset;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: InkWell(
                    onTap: () {
                      widget.onChangeFont(spec.preset);
                      Navigator.of(ctx).pop();
                    },
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: active ? EdoColors.sumi : EdoColors.washiWarm,
                        border: Border.all(color: EdoColors.sumi),
                      ),
                      child: Row(
                        children: [
                          Text(
                            spec.kanji,
                            style: TextStyle(
                              fontFamily: spec.displayFamily,
                              fontSize: 18,
                              color: active
                                  ? EdoColors.lanternAmber
                                  : EdoColors.vermilion,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              spec.label,
                              style: TextStyle(
                                fontFamily: spec.displayFamily,
                                fontSize: 16,
                                color: active ? EdoColors.washi : EdoColors.sumi,
                              ),
                            ),
                          ),
                          Text(
                            'Plum blossoms at dusk',
                            style: TextStyle(
                              fontFamily: spec.bodyFamily,
                              fontSize: 12,
                              color: active
                                  ? EdoColors.washiWarm
                                  : EdoColors.sumiSoft,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                );
              }),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bundle = _bundle;
    if (bundle == null) {
      return Center(
        child: FilledButton(
          onPressed: widget.onCreateEntry,
          child: const Text('Begin First Leaf'),
        ),
      );
    }

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
        child: Container(
          decoration: BoxDecoration(
            color: EdoColors.washi,
            border: Border.all(color: EdoColors.sumi, width: 2),
            boxShadow: const [
              BoxShadow(
                color: Color(0xAA000000),
                blurRadius: 24,
                offset: Offset(0, 10),
              ),
            ],
          ),
          child: Column(
            children: [
              // Top Washi Spread Header
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                decoration: const BoxDecoration(
                  color: EdoColors.washiWarm,
                  border: Border(
                    bottom: BorderSide(color: EdoColors.washiLine),
                  ),
                ),
                child: Row(
                  children: [
                    _MiniBarBtn(
                      label: '← Shelf',
                      fontFamily: widget.fontSpec.bodyFamily,
                      onTap: widget.onOpenShelf,
                    ),
                    const SizedBox(width: 5),
                    _MiniBarBtn(
                      label: 'Cover',
                      fontFamily: widget.fontSpec.bodyFamily,
                      onTap: widget.onCloseBook,
                    ),
                    const Spacer(),
                    if (_savedBadge)
                      Padding(
                        padding: const EdgeInsets.only(right: 5),
                        child: Text(
                          '✓',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.bodyFamily,
                            color: EdoColors.sumiMuted,
                            fontSize: 11,
                          ),
                        ),
                      ),
                    _MiniBarBtn(
                      label: '${widget.fontSpec.kanji} Font',
                      fontFamily: widget.fontSpec.bodyFamily,
                      onTap: _showFontPicker,
                    ),
                    const SizedBox(width: 5),
                    _MiniBarBtn(
                      label: widget.vaultStatus.syncConnected ? '雲' : '鎖',
                      fontFamily: widget.fontSpec.displayFamily,
                      accent: widget.vaultStatus.syncConnected,
                      onTap: widget.onOpenSync,
                    ),
                  ],
                ),
              ),

              // Two-Page Spread Tab Indicator (swipe OR tap)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: const BoxDecoration(
                  color: EdoColors.washi,
                  border: Border(
                    bottom: BorderSide(color: EdoColors.washiLine),
                  ),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: _SideTab(
                        key: const Key('tab_the_day'),
                        kanji: '昼',
                        label: 'The Day',
                        active: _activeSide == 0,
                        fontSpec: widget.fontSpec,
                        onTap: () => _jumpToSide(0),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _SideTab(
                        key: const Key('tab_how_felt'),
                        kanji: '心',
                        label: 'How Today Felt',
                        active: _activeSide == 1,
                        fontSpec: widget.fontSpec,
                        onTap: () => _jumpToSide(1),
                      ),
                    ),
                  ],
                ),
              ),

              // Swipeable 3D Page-Turn Content
              Expanded(
                child: PageView(
                  controller: _pageController,
                  onPageChanged: (idx) => setState(() => _activeSide = idx),
                  children: [
                    _wrapPageCurl(0, _buildTheDayPage(bundle)),
                    _wrapPageCurl(1, _buildHowFeltPage(bundle)),
                  ],
                ),
              ),

              // Bottom Leaf Navigation Ribbon
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                decoration: const BoxDecoration(
                  color: EdoColors.washiWarm,
                  border: Border(
                    top: BorderSide(color: EdoColors.washiLine),
                  ),
                ),
                child: Row(
                  children: [
                    _MiniBarBtn(
                      label: '← Prev',
                      fontFamily: widget.fontSpec.bodyFamily,
                      onTap: widget.activeIndex > 0
                          ? () => widget.onSelectEntryIndex(
                                widget.activeIndex - 1,
                              )
                          : null,
                    ),
                    Expanded(
                      child: Center(
                        child: Text(
                          '${widget.activeIndex + 1} / ${widget.entries.length}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: widget.fontSpec.uiFamily,
                            color: EdoColors.sumiSoft,
                            fontSize: 10,
                          ),
                        ),
                      ),
                    ),
                    _MiniBarBtn(
                      label: '+ Leaf',
                      fontFamily: widget.fontSpec.bodyFamily,
                      accent: true,
                      onTap: widget.onCreateEntry,
                    ),
                    const SizedBox(width: 5),
                    _MiniBarBtn(
                      label: 'Next →',
                      fontFamily: widget.fontSpec.bodyFamily,
                      onTap: widget.activeIndex < widget.entries.length - 1
                          ? () => widget.onSelectEntryIndex(
                                widget.activeIndex + 1,
                              )
                          : null,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _wrapPageCurl(int index, Widget child) {
    final delta = (index - _pageOffset).clamp(-1.0, 1.0);
    return Transform(
      alignment: delta >= 0 ? Alignment.centerLeft : Alignment.centerRight,
      transform: Matrix4.identity()
        ..setEntry(3, 2, 0.0012)
        ..rotateY(delta * -0.22),
      child: child,
    );
  }

  Widget _buildTheDayPage(SpreadBundle bundle) {
    final notes =
        bundle.attachments.where((a) => a.kind == 'sticky_note').toList();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 18),
      children: [
        // Date & Artwork switcher row
        Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
              decoration: BoxDecoration(
                border: Border.all(color: EdoColors.sumi),
              ),
              child: Text(
                '昼',
                style: TextStyle(
                  fontFamily: widget.fontSpec.displayFamily,
                  color: EdoColors.sumi,
                  fontSize: 13,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Text(
              bundle.entry.entryDate,
              style: TextStyle(
                fontFamily: widget.fontSpec.uiFamily,
                color: EdoColors.sumi,
                fontSize: 11,
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Align(
                alignment: Alignment.centerRight,
                child: PopupMenuButton<EdoArtwork>(
                  color: EdoColors.washi,
                  onSelected: widget.onChangeEntryArt,
                  itemBuilder: (_) => kEdoArtworks
                      .map(
                        (a) => PopupMenuItem<EdoArtwork>(
                          value: a,
                          child: Text(
                            '${a.kanji} · ${a.title}',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.bodyFamily,
                              fontSize: 12.5,
                            ),
                          ),
                        ),
                      )
                      .toList(),
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
                    decoration: BoxDecoration(
                      color: EdoColors.washiWarm,
                      border: Border.all(color: EdoColors.washiLine),
                    ),
                    child: Text(
                      '${widget.entryArtwork.kanji} · ${widget.entryArtwork.title} ▾',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        color: EdoColors.sumiSoft,
                        fontSize: 10.5,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),

        // Shiori High-Render Edo ASCII Banner
        Container(
          height: 128,
          decoration: BoxDecoration(
            color: EdoColors.sumi,
            border: Border.all(color: EdoColors.sumi, width: 1.5),
          ),
          child: Stack(
            fit: StackFit.expand,
            children: [
              Image.asset(
                widget.entryArtwork.bannerAsset,
                fit: BoxFit.cover,
                filterQuality: FilterQuality.medium,
              ),
              Positioned(
                right: 6,
                bottom: 6,
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  color: EdoColors.sumi.withValues(alpha: 0.8),
                  child: Text(
                    '${widget.entryArtwork.artist} · ${widget.entryArtwork.year}',
                    style: TextStyle(
                      fontFamily: widget.fontSpec.bodyFamily,
                      color: EdoColors.washi,
                      fontSize: 9.5,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),

        // Entry Title
        TextField(
          controller: _titleCtrl,
          onChanged: (_) => _commitEdits(),
          style: TextStyle(
            fontFamily: widget.fontSpec.displayFamily,
            color: EdoColors.sumi,
            fontSize: 22,
          ),
          decoration: InputDecoration(
            hintText: 'Title this leaf...',
            hintStyle: TextStyle(
              fontFamily: widget.fontSpec.displayFamily,
              color: EdoColors.sumiMuted,
            ),
            isDense: true,
            border: const UnderlineInputBorder(
              borderSide: BorderSide(color: EdoColors.washiLine),
            ),
          ),
        ),
        const SizedBox(height: 10),

        // Narrative Body on Warm Washi
        TextField(
          controller: _dayCtrl,
          onChanged: (_) => _commitEdits(),
          maxLines: null,
          minLines: 6,
          style: TextStyle(
            fontFamily: widget.fontSpec.bodyFamily,
            color: EdoColors.sumi,
            fontSize: 15,
            height: 1.65,
          ),
          decoration: InputDecoration(
            hintText: 'What happened today? Write slowly, like ink drying on paper...',
            hintStyle: TextStyle(
              fontFamily: widget.fontSpec.bodyFamily,
              color: EdoColors.sumiMuted,
            ),
            border: InputBorder.none,
          ),
        ),
        const SizedBox(height: 8),

        // Margin Note Slips
        ...notes.map(
          (note) => Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.fromLTRB(10, 8, 6, 8),
            decoration: const BoxDecoration(
              color: EdoColors.washiNote,
              border: Border(
                left: BorderSide(color: EdoColors.vermilion, width: 3),
                top: BorderSide(color: EdoColors.sumi),
                right: BorderSide(color: EdoColors.sumi),
                bottom: BorderSide(color: EdoColors.sumi),
              ),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    note.title,
                    style: TextStyle(
                      fontFamily: widget.fontSpec.bodyFamily,
                      color: EdoColors.sumi,
                      fontSize: 12.5,
                    ),
                  ),
                ),
                InkWell(
                  onTap: () => widget.onDeleteAttachment(note.id),
                  child: const Padding(
                    padding: EdgeInsets.all(4),
                    child: Icon(Icons.close, size: 15, color: EdoColors.sumiSoft),
                  ),
                ),
              ],
            ),
          ),
        ),

        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton(
            style: OutlinedButton.styleFrom(
              foregroundColor: EdoColors.sumi,
              side: const BorderSide(color: EdoColors.sumi),
              shape: const RoundedRectangleBorder(),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            ),
            onPressed: _promptAddNoteSlip,
            child: Text(
              '+ Pin Note Slip',
              style: TextStyle(
                fontFamily: widget.fontSpec.bodyFamily,
                fontSize: 12,
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildHowFeltPage(SpreadBundle bundle) {
    final activeMoodKind = bundle.entry.emotions.isNotEmpty
        ? bundle.entry.emotions.first.kind
        : 'quiet_hope';
    final activeMood = kMoodChops.firstWhere(
      (m) => m.emotionKind == activeMoodKind,
      orElse: () => kMoodChops[3],
    );

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 18),
      children: [
        Row(
          children: [
            Container(
              width: 26,
              height: 26,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                border: Border.all(color: EdoColors.vermilion, width: 1.4),
              ),
              child: Text(
                '心',
                style: TextStyle(
                  fontFamily: widget.fontSpec.displayFamily,
                  color: EdoColors.vermilion,
                  fontSize: 14,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'How Today Felt',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: widget.fontSpec.displayFamily,
                      color: EdoColors.sumi,
                      fontSize: 19,
                    ),
                  ),
                  Text(
                    '${activeMood.label} · ${activeMood.subtitle}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: widget.fontSpec.bodyFamily,
                      color: EdoColors.sumiMuted,
                      fontSize: 11,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),

        // 7 Hand-Inked Edo Kanji Mood Chops
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: kMoodChops.length,
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 4,
            mainAxisSpacing: 8,
            crossAxisSpacing: 8,
            childAspectRatio: 0.92,
          ),
          itemBuilder: (context, idx) {
            final chop = kMoodChops[idx];
            final selected = chop.emotionKind == activeMoodKind;
            return InkWell(
              key: Key('mood_${chop.emotionKind}'),
              onTap: () {
                _commitEdits(
                  emotions: [
                    EmotionWeight(kind: chop.emotionKind, intensity: 80),
                  ],
                );
              },
              child: Container(
                decoration: BoxDecoration(
                  color: selected ? EdoColors.sumi : EdoColors.washiWarm,
                  border: Border.all(
                    color: selected ? EdoColors.sumi : EdoColors.washiLine,
                    width: selected ? 1.8 : 1.1,
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      width: 30,
                      height: 30,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        border: Border.all(
                          color: selected ? EdoColors.washi : chop.inkColor,
                          width: 1.2,
                        ),
                      ),
                      child: Text(
                        chop.kanji,
                        style: TextStyle(
                          fontFamily: widget.fontSpec.displayFamily,
                          fontSize: 16,
                          color: selected ? EdoColors.washi : chop.inkColor,
                        ),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      chop.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        fontSize: 10.5,
                        color: selected ? EdoColors.washi : EdoColors.sumi,
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
        const SizedBox(height: 12),

        // Mood Hashtag Chips
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: kMoodTags.map((tag) {
            final active = bundle.entry.tags.contains(tag);
            return InkWell(
              onTap: () {
                final next = List<String>.from(bundle.entry.tags);
                if (active) {
                  next.remove(tag);
                } else {
                  next.add(tag);
                }
                _commitEdits(tags: next);
              },
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: active ? EdoColors.sumi : EdoColors.washiWarm,
                  border: Border.all(
                    color: active ? EdoColors.sumi : EdoColors.washiLine,
                  ),
                ),
                child: Text(
                  '#$tag',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.bodyFamily,
                    fontSize: 11,
                    color: active ? EdoColors.washi : EdoColors.sumiSoft,
                  ),
                ),
              ),
            );
          }).toList(),
        ),
        const SizedBox(height: 12),

        // Honest Reflection Editor
        TextField(
          controller: _truthCtrl,
          onChanged: (_) => _commitEdits(),
          maxLines: null,
          minLines: 7,
          style: TextStyle(
            fontFamily: widget.fontSpec.bodyFamily,
            color: EdoColors.sumi,
            fontSize: 15,
            height: 1.65,
          ),
          decoration: InputDecoration(
            hintText: 'Beneath the surface, how did today really feel?',
            hintStyle: TextStyle(
              fontFamily: widget.fontSpec.bodyFamily,
              color: EdoColors.sumiMuted,
            ),
            border: InputBorder.none,
          ),
        ),
      ],
    );
  }
}

class _SideTab extends StatelessWidget {
  final String kanji;
  final String label;
  final bool active;
  final InkFontSpec fontSpec;
  final VoidCallback onTap;

  const _SideTab({
    super.key,
    required this.kanji,
    required this.label,
    required this.active,
    required this.fontSpec,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 6),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: active ? EdoColors.sumi : EdoColors.washiWarm,
          border: Border.all(color: EdoColors.sumi),
        ),
        child: Text(
          '$kanji  $label',
          style: TextStyle(
            fontFamily: fontSpec.bodyFamily,
            color: active ? EdoColors.washi : EdoColors.sumi,
            fontSize: 12.5,
          ),
        ),
      ),
    );
  }
}

class _MiniBarBtn extends StatelessWidget {
  final String label;
  final String fontFamily;
  final bool accent;
  final VoidCallback? onTap;

  const _MiniBarBtn({
    required this.label,
    required this.fontFamily,
    this.accent = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final disabled = onTap == null;
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
        decoration: BoxDecoration(
          color: accent ? EdoColors.sumi : EdoColors.washi,
          border: Border.all(
            color: disabled ? EdoColors.washiLine : EdoColors.sumi,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontFamily: fontFamily,
            fontSize: 11,
            color: disabled
                ? EdoColors.sumiMuted
                : (accent ? EdoColors.washi : EdoColors.sumi),
          ),
        ),
      ),
    );
  }
}
