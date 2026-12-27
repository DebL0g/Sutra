import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../data/edo_art_catalog.dart';
import '../models/journal_models.dart';
import '../theme/edo_theme.dart';

/// Living Chigaidana Study Shelf: exact 0.84 ASCII easel, swaying glass Furin wind chime,
/// softly flickering Andon lantern, Golden Dusk ↔ Moonlit Shoji toggle, Search & Koyomi triggers.
class ChigaidanaShelfView extends StatefulWidget {
  final List<SutraBook> books;
  final String activeBookId;
  final Map<String, EdoArtwork> bookArtMap;
  final InkFontSpec fontSpec;
  final bool moonlit;
  final bool animate;
  final VaultSyncStatus vaultStatus;
  final VoidCallback onToggleMoonlit;
  final VoidCallback onOpenSearch;
  final VoidCallback onOpenKoyomi;
  final VoidCallback onOpenSync;
  final VoidCallback onBackToBook;
  final ValueChanged<SutraBook> onOpenBook;
  final Future<void> Function(String title, String subtitle, String seal)
      onBindNewVolume;

  const ChigaidanaShelfView({
    super.key,
    required this.books,
    required this.activeBookId,
    required this.bookArtMap,
    required this.fontSpec,
    required this.moonlit,
    this.animate = true,
    required this.vaultStatus,
    required this.onToggleMoonlit,
    required this.onOpenSearch,
    required this.onOpenKoyomi,
    required this.onOpenSync,
    required this.onBackToBook,
    required this.onOpenBook,
    required this.onBindNewVolume,
  });

  @override
  State<ChigaidanaShelfView> createState() => _ChigaidanaShelfViewState();
}

class _ChigaidanaShelfViewState extends State<ChigaidanaShelfView>
    with SingleTickerProviderStateMixin {
  late String _focusedBookId;
  late final AnimationController _ambientCtrl;

  @override
  void initState() {
    super.initState();
    _focusedBookId = widget.activeBookId;
    _ambientCtrl = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 5),
    );
    if (widget.animate) {
      _ambientCtrl.repeat();
    } else {
      _ambientCtrl.value = 0.25;
    }
  }

  @override
  void dispose() {
    _ambientCtrl.dispose();
    super.dispose();
  }

  SutraBook? get _focusedBook {
    if (widget.books.isEmpty) return null;
    for (final b in widget.books) {
      if (b.id == _focusedBookId) return b;
    }
    return widget.books.first;
  }

  void _openBindDialog() {
    final titleCtrl = TextEditingController();
    final subCtrl = TextEditingController();
    final sealCtrl = TextEditingController(text: '旅');

    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: EdoColors.washi,
        shape: const RoundedRectangleBorder(
          side: BorderSide(color: EdoColors.sumi, width: 1.6),
        ),
        title: Text(
          'Bind New Volume',
          style: TextStyle(
            fontFamily: widget.fontSpec.displayFamily,
            color: EdoColors.sumi,
          ),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              autofocus: true,
              decoration: const InputDecoration(
                labelText: 'Volume Title',
                hintText: 'Pocket Train Haiku',
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: subCtrl,
              decoration: const InputDecoration(
                labelText: 'Subtitle',
                hintText: 'Quiet sketches on the move',
              ),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: sealCtrl,
              maxLength: 2,
              decoration: const InputDecoration(
                labelText: 'Hanko Kanji Seal',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
            onPressed: () async {
              final title = titleCtrl.text.trim();
              final subtitle = subCtrl.text.trim();
              final seal = sealCtrl.text.trim();
              if (title.isEmpty) return;
              Navigator.of(ctx).pop();
              await widget.onBindNewVolume(title, subtitle, seal);
            },
            child: const Text('Bind Volume'),
          ),
        ],
      ),
    ).whenComplete(() {
      titleCtrl.dispose();
      subCtrl.dispose();
      sealCtrl.dispose();
    });
  }

  @override
  Widget build(BuildContext context) {
    final focused = _focusedBook;
    if (focused == null) {
      return SafeArea(
        child: Center(
          child: Container(
            margin: const EdgeInsets.all(20),
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: EdoColors.washi,
              border: Border.all(color: EdoColors.sumi, width: 1.5),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'No bound volumes on the shelf yet.',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.displayFamily,
                    color: EdoColors.sumi,
                    fontSize: 16,
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
                  onPressed: _openBindDialog,
                  child: const Text('+ Bind First Volume'),
                ),
              ],
            ),
          ),
        ),
      );
    }
    final art = widget.bookArtMap[focused.id] ??
        defaultArtworkForBook(focused.sortOrder);

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header
            Row(
              children: [
                Expanded(
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                    decoration: BoxDecoration(
                      color: EdoColors.washi,
                      border: Border.all(color: EdoColors.sumi, width: 1.4),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 22,
                          height: 22,
                          alignment: Alignment.center,
                          color: EdoColors.vermilion,
                          child: Text(
                            '書',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.displayFamily,
                              color: EdoColors.washi,
                              fontSize: 12,
                            ),
                          ),
                        ),
                        const SizedBox(width: 7),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'SUTRA Library',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontFamily: widget.fontSpec.displayFamily,
                                  color: EdoColors.sumi,
                                  fontSize: 14,
                                ),
                              ),
                              Text(
                                'Chigaidana Study',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontFamily: widget.fontSpec.bodyFamily,
                                  color: EdoColors.sumiMuted,
                                  fontSize: 9,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 5),
                InkWell(
                  key: const Key('shelf_ambiance_toggle'),
                  onTap: widget.onToggleMoonlit,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 8),
                    decoration: BoxDecoration(
                      color: widget.moonlit
                          ? const Color(0xFF1F2D49)
                          : const Color(0xFF472F1E),
                      border: Border.all(color: EdoColors.brass),
                    ),
                    child: Text(
                      widget.moonlit ? '☾' : '☀',
                      style: const TextStyle(
                        color: EdoColors.washi,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 4),
                InkWell(
                  key: const Key('shelf_koyomi_btn'),
                  onTap: widget.onOpenKoyomi,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 8),
                    decoration: BoxDecoration(
                      color: EdoColors.washi,
                      border: Border.all(color: EdoColors.sumi),
                    ),
                    child: Text(
                      '暦',
                      style: TextStyle(
                        fontFamily: widget.fontSpec.displayFamily,
                        color: EdoColors.sumi,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 4),
                InkWell(
                  key: const Key('shelf_search_btn'),
                  onTap: widget.onOpenSearch,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 8),
                    decoration: BoxDecoration(
                      color: EdoColors.washi,
                      border: Border.all(color: EdoColors.sumi),
                    ),
                    child: const Text('🔍', style: TextStyle(fontSize: 11)),
                  ),
                ),
                const SizedBox(width: 4),
                InkWell(
                  key: const Key('shelf_sync_btn'),
                  onTap: widget.onOpenSync,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 7, vertical: 8),
                    decoration: BoxDecoration(
                      color: EdoColors.washi,
                      border: Border.all(color: EdoColors.sumi),
                    ),
                    child: Text(
                      '雲 Sync',
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        color: EdoColors.sumi,
                        fontSize: 10.5,
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),

            // Upper Alcove: Exact 0.84 ASCII Easel + Animated Furin Wind Chime & Flickering Andon Lantern
            Expanded(
              flex: 5,
              child: Container(
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: widget.moonlit
                      ? const Color(0xFF162238)
                      : const Color(0xFF281C15),
                  border: Border.all(color: EdoColors.woodLight, width: 2),
                ),
                child: Row(
                  children: [
                    // Exact 0.84 Uncropped Framed ASCII Easel
                    Expanded(
                      child: Center(
                        child: AspectRatio(
                          aspectRatio: kCoverAspectRatio,
                          child: GestureDetector(
                            onTap: () => widget.onOpenBook(focused),
                            child: Container(
                              decoration: BoxDecoration(
                                color: EdoColors.sumi,
                                border: Border.all(
                                  color: EdoColors.brass,
                                  width: 1.6,
                                ),
                              ),
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  AnimatedSwitcher(
                                    duration: const Duration(milliseconds: 260),
                                    child: Image.asset(
                                      art.coverAsset,
                                      key: ValueKey(art.id),
                                      fit: BoxFit.contain,
                                      filterQuality: FilterQuality.medium,
                                    ),
                                  ),
                                  Positioned(
                                    top: 6,
                                    right: 6,
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 5,
                                        vertical: 2,
                                      ),
                                      color: EdoColors.vermilion,
                                      child: Text(
                                        art.kanji,
                                        style: TextStyle(
                                          fontFamily:
                                              widget.fontSpec.displayFamily,
                                          color: EdoColors.washi,
                                          fontSize: 10.5,
                                        ),
                                      ),
                                    ),
                                  ),
                                  Positioned(
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    child: Container(
                                      padding: const EdgeInsets.all(7),
                                      color:
                                          EdoColors.sumi.withValues(alpha: 0.86),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            focused.title,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontFamily:
                                                  widget.fontSpec.displayFamily,
                                              color: EdoColors.washi,
                                              fontSize: 14,
                                            ),
                                          ),
                                          Text(
                                            '${art.title} · ${art.artist}',
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontFamily:
                                                  widget.fontSpec.bodyFamily,
                                              color: EdoColors.washiWarm
                                                  .withValues(alpha: 0.78),
                                              fontSize: 9.5,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),

                    // Swaying Furin Wind Chime + Flickering Andon Lantern + Open CTA
                    SizedBox(
                      width: 84,
                      child: AnimatedBuilder(
                        animation: _ambientCtrl,
                        builder: (context, _) {
                          final phase = _ambientCtrl.value * math.pi * 2;
                          final sway = math.sin(phase) * 0.11;
                          final flicker =
                              0.38 + 0.18 * (0.5 + 0.5 * math.sin(phase * 3));
                          return Column(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              // Swaying glass Furin wind chime
                              Transform.rotate(
                                angle: sway,
                                alignment: Alignment.topCenter,
                                child: Column(
                                  children: [
                                    Container(
                                      width: 1.5,
                                      height: 8,
                                      color: EdoColors.washiWarm,
                                    ),
                                    Container(
                                      width: 22,
                                      height: 15,
                                      decoration: BoxDecoration(
                                        color: const Color(0xFFB4D9F7)
                                            .withValues(alpha: 0.8),
                                        borderRadius:
                                            const BorderRadius.vertical(
                                          top: Radius.circular(12),
                                        ),
                                        border: Border.all(
                                          color: EdoColors.washi,
                                          width: 1.1,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Container(
                                      width: 13,
                                      height: 26,
                                      alignment: Alignment.center,
                                      color: EdoColors.vermilion,
                                      child: Text(
                                        '風',
                                        style: TextStyle(
                                          fontFamily:
                                              widget.fontSpec.displayFamily,
                                          color: EdoColors.washi,
                                          fontSize: 8.5,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),

                              // Flickering Andon Lantern
                              Container(
                                width: 64,
                                height: 84,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  gradient: RadialGradient(
                                    colors: [
                                      EdoColors.lanternAmber
                                          .withValues(alpha: 0.96),
                                      const Color(0xFFB57B36),
                                    ],
                                  ),
                                  border: Border.all(
                                    color: EdoColors.woodDark,
                                    width: 3.5,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: EdoColors.lanternAmber
                                          .withValues(alpha: flicker),
                                      blurRadius: 24,
                                      spreadRadius: 3,
                                    ),
                                  ],
                                ),
                                child: Text(
                                  '灯',
                                  style: TextStyle(
                                    fontFamily: widget.fontSpec.displayFamily,
                                    color: EdoColors.sumi,
                                    fontSize: 22,
                                  ),
                                ),
                              ),

                              InkWell(
                                key: const Key('shelf_open_focused_btn'),
                                onTap: () => widget.onOpenBook(focused),
                                child: Container(
                                  width: double.infinity,
                                  padding:
                                      const EdgeInsets.symmetric(vertical: 7),
                                  alignment: Alignment.center,
                                  color: EdoColors.washi,
                                  child: Text(
                                    'Open →',
                                    style: TextStyle(
                                      fontFamily: widget.fontSpec.displayFamily,
                                      color: EdoColors.sumi,
                                      fontSize: 13,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          );
                        },
                      ),
                    ),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 10),

            // Lower Shelf Tier: Pullable Vertical Book Spines
            Expanded(
              flex: 5,
              child: Container(
                padding: const EdgeInsets.fromLTRB(12, 12, 12, 0),
                decoration: BoxDecoration(
                  color: EdoColors.woodDark,
                  border: Border.all(color: EdoColors.woodLight, width: 2),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Expanded(
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        children: [
                          ...widget.books.asMap().entries.map((entry) {
                            final idx = entry.key;
                            final book = entry.value;
                            final selected = book.id == focused.id;
                            return Padding(
                              padding: const EdgeInsets.only(right: 12),
                              child: GestureDetector(
                                onTap: () {
                                  HapticFeedback.selectionClick();
                                  setState(() => _focusedBookId = book.id);
                                },
                                onDoubleTap: () => widget.onOpenBook(book),
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 220),
                                  curve: Curves.easeOutBack,
                                  width: 76,
                                  margin: EdgeInsets.only(
                                    top: selected ? 0 : 14,
                                  ),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 6,
                                    vertical: 8,
                                  ),
                                  decoration: BoxDecoration(
                                    color: idx % 3 == 2
                                        ? const Color(0xFF4F2220)
                                        : (idx % 3 == 1
                                            ? const Color(0xFF3E3026)
                                            : const Color(0xFF1F2B38)),
                                    border: Border.all(
                                      color: selected
                                          ? EdoColors.lanternAmber
                                          : EdoColors.sumi,
                                      width: selected ? 2 : 1.4,
                                    ),
                                  ),
                                  child: Column(
                                    children: [
                                      Text(
                                        'VOL.${idx + 1}',
                                        style: TextStyle(
                                          fontFamily: widget.fontSpec.uiFamily,
                                          color: EdoColors.washiWarm
                                              .withValues(alpha: 0.72),
                                          fontSize: 8.5,
                                        ),
                                      ),
                                      const SizedBox(height: 6),
                                      Expanded(
                                        child: Container(
                                          width: 34,
                                          alignment: Alignment.center,
                                          color: EdoColors.washi,
                                          padding: const EdgeInsets.symmetric(
                                            vertical: 6,
                                          ),
                                          child: RotatedBox(
                                            quarterTurns: 1,
                                            child: Text(
                                              book.title,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: TextStyle(
                                                fontFamily: widget
                                                    .fontSpec.displayFamily,
                                                color: EdoColors.sumi,
                                                fontSize: 12,
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                      const SizedBox(height: 8),
                                      Container(
                                        width: 24,
                                        height: 24,
                                        alignment: Alignment.center,
                                        color: EdoColors.vermilion,
                                        child: Text(
                                          book.sealInscription,
                                          style: TextStyle(
                                            fontFamily:
                                                widget.fontSpec.displayFamily,
                                            color: EdoColors.washi,
                                            fontSize: 12,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          }),
                          GestureDetector(
                            key: const Key('shelf_bind_new_btn'),
                            onTap: _openBindDialog,
                            child: Container(
                              width: 70,
                              margin: const EdgeInsets.only(top: 14),
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                border: Border.all(
                                  color:
                                      EdoColors.washi.withValues(alpha: 0.45),
                                  width: 1.4,
                                ),
                              ),
                              child: Text(
                                '+\nNew',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontFamily: widget.fontSpec.bodyFamily,
                                  color: EdoColors.washiWarm,
                                  fontSize: 12,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(height: 12, color: EdoColors.woodLight),
                  ],
                ),
              ),
            ),

            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  backgroundColor: EdoColors.washi,
                  foregroundColor: EdoColors.sumi,
                  side: const BorderSide(color: EdoColors.sumi),
                  shape: const RoundedRectangleBorder(),
                ),
                onPressed: widget.onBackToBook,
                child: Text(
                  'Back to Book',
                  style: TextStyle(fontFamily: widget.fontSpec.bodyFamily),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
