import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../data/edo_art_catalog.dart';
import '../models/journal_models.dart';
import '../theme/edo_theme.dart';

/// Interactive 3D tilt-on-drag + 3D hinge-unfold physical thread-bound Edo book cover.
class EdoCoverView extends StatefulWidget {
  final SutraBook book;
  final EdoArtwork artwork;
  final int entryCount;
  final InkFontSpec fontSpec;
  final VaultSyncStatus vaultStatus;
  final bool animate;
  final VoidCallback onOpenBook;
  final VoidCallback onOpenShelf;
  final VoidCallback onOpenKoyomi;
  final VoidCallback onOpenSync;
  final ValueChanged<EdoArtwork> onSelectArtwork;

  const EdoCoverView({
    super.key,
    required this.book,
    required this.artwork,
    required this.entryCount,
    required this.fontSpec,
    required this.vaultStatus,
    this.animate = true,
    required this.onOpenBook,
    required this.onOpenShelf,
    required this.onOpenKoyomi,
    required this.onOpenSync,
    required this.onSelectArtwork,
  });

  @override
  State<EdoCoverView> createState() => _EdoCoverViewState();
}

class _EdoCoverViewState extends State<EdoCoverView>
    with SingleTickerProviderStateMixin {
  double _tiltX = 0;
  double _tiltY = 0;
  late final AnimationController _unfoldCtrl;
  bool _unfolding = false;

  @override
  void initState() {
    super.initState();
    _unfoldCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 340),
    );
  }

  @override
  void dispose() {
    _unfoldCtrl.dispose();
    super.dispose();
  }

  Future<void> _triggerUnfoldOpen() async {
    if (_unfolding) return;
    HapticFeedback.lightImpact();
    if (!widget.animate) {
      widget.onOpenBook();
      return;
    }
    setState(() => _unfolding = true);
    await _unfoldCtrl.forward(from: 0);
    if (!mounted) return;
    widget.onOpenBook();
    _unfoldCtrl.reset();
    if (mounted) setState(() => _unfolding = false);
  }

  Color get _fabricColor {
    switch (widget.book.coverFabric) {
      case 'raw_hemp':
        return EdoColors.rawHemp;
      case 'vermilion_brocade':
        return const Color(0xFF5D2322);
      default:
        return EdoColors.indigoSilk;
    }
  }

  void _openArtPicker(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: EdoColors.washi,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(6)),
      ),
      builder: (ctx) {
        return SafeArea(
          child: SizedBox(
            height: MediaQuery.of(ctx).size.height * 0.76,
            child: Column(
              children: [
                Container(
                  padding: const EdgeInsets.fromLTRB(16, 14, 12, 12),
                  decoration: const BoxDecoration(
                    border: Border(
                      bottom: BorderSide(color: EdoColors.washiLine),
                    ),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 28,
                        height: 28,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: EdoColors.vermilion,
                          border: Border.all(color: EdoColors.sumi),
                        ),
                        child: Text(
                          '波',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.displayFamily,
                            color: EdoColors.washi,
                            fontSize: 15,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Edo ASCII Cover Gallery',
                              style: TextStyle(
                                fontFamily: widget.fontSpec.displayFamily,
                                color: EdoColors.sumi,
                                fontSize: 18,
                              ),
                            ),
                            Text(
                              '15 UNCROPPED 0.84 SHIORI ASCII PLATES',
                              style: TextStyle(
                                fontFamily: widget.fontSpec.uiFamily,
                                color: EdoColors.sumiMuted,
                                fontSize: 8.5,
                              ),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        onPressed: () => Navigator.of(ctx).pop(),
                        icon: const Icon(Icons.close, color: EdoColors.sumi),
                      ),
                    ],
                  ),
                ),
                Expanded(
                  child: GridView.builder(
                    padding: const EdgeInsets.all(14),
                    gridDelegate:
                        const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 3,
                      mainAxisSpacing: 10,
                      crossAxisSpacing: 10,
                      childAspectRatio: 0.72,
                    ),
                    itemCount: kEdoArtworks.length,
                    itemBuilder: (context, index) {
                      final art = kEdoArtworks[index];
                      final selected = art.id == widget.artwork.id;
                      return GestureDetector(
                        onTap: () {
                          HapticFeedback.selectionClick();
                          widget.onSelectArtwork(art);
                          Navigator.of(ctx).pop();
                        },
                        child: Container(
                          decoration: BoxDecoration(
                            color: EdoColors.sumi,
                            border: Border.all(
                              color: selected
                                  ? EdoColors.vermilion
                                  : EdoColors.sumi,
                              width: selected ? 2.2 : 1.2,
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              // Exact 0.84 full cover print (zero left/right slicing!)
                              Expanded(
                                child: AspectRatio(
                                  aspectRatio: kCoverAspectRatio,
                                  child: Image.asset(
                                    art.coverAsset,
                                    fit: BoxFit.contain,
                                    filterQuality: FilterQuality.medium,
                                  ),
                                ),
                              ),
                              Container(
                                color: EdoColors.sumi,
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 5,
                                  vertical: 4,
                                ),
                                child: Text(
                                  art.title,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontFamily: widget.fontSpec.bodyFamily,
                                    color: EdoColors.washi,
                                    fontSize: 9.5,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final isLocked =
        widget.vaultStatus.vaultInitialized && !widget.vaultStatus.vaultUnlocked;

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
        child: Column(
          children: [
            Row(
              children: [
                Text(
                  'SUTRA · 経',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.uiFamily,
                    color: EdoColors.washi.withValues(alpha: 0.72),
                    fontSize: 11,
                    letterSpacing: 1.4,
                  ),
                ),
                const Spacer(),
                if (widget.vaultStatus.syncConnected)
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: EdoColors.sumi.withValues(alpha: 0.75),
                      border: Border.all(
                        color: EdoColors.brass.withValues(alpha: 0.7),
                      ),
                    ),
                    child: Text(
                      'E2EE SYNCED',
                      style: TextStyle(
                        fontFamily: widget.fontSpec.uiFamily,
                        color: EdoColors.lanternAmber,
                        fontSize: 9,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 10),

            // 3D Tilt-on-Drag + 3D Hinge-Unfold Physical Edo Book Cover
            Expanded(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 356),
                  child: GestureDetector(
                    onPanUpdate: (details) {
                      setState(() {
                        _tiltY = (_tiltY + details.delta.dx * 0.004)
                            .clamp(-0.18, 0.18);
                        _tiltX = (_tiltX - details.delta.dy * 0.004)
                            .clamp(-0.14, 0.14);
                      });
                    },
                    onPanEnd: (details) {
                      final vx = details.velocity.pixelsPerSecond.dx;
                      setState(() {
                        _tiltX = 0;
                        _tiltY = 0;
                      });
                      if (vx < -320) {
                        _triggerUnfoldOpen();
                      }
                    },
                    onTap: _triggerUnfoldOpen,
                    child: AnimatedBuilder(
                      animation: _unfoldCtrl,
                      builder: (context, child) {
                        final hingeAngle =
                            Curves.easeInOutCubic.transform(_unfoldCtrl.value) *
                                -1.25;
                        return AnimatedContainer(
                          duration: const Duration(milliseconds: 160),
                          curve: Curves.easeOut,
                          transformAlignment: _unfolding
                              ? Alignment.centerLeft
                              : Alignment.center,
                          transform: Matrix4.identity()
                            ..setEntry(3, 2, 0.0014)
                            ..rotateX(_unfolding ? 0 : _tiltX)
                            ..rotateY(_unfolding ? hingeAngle : _tiltY),
                          child: child,
                        );
                      },
                      child: _buildPhysicalBookCover(isLocked),
                    ),
                  ),
                ),
              ),
            ),

            const SizedBox(height: 12),

            // Floating Woodblock Action Dock (responsive across narrow phones)
            Container(
              padding: const EdgeInsets.all(5),
              decoration: BoxDecoration(
                color: EdoColors.washi,
                border: Border.all(color: EdoColors.sumi, width: 1.5),
                boxShadow: const [
                  BoxShadow(
                    color: Color(0x88000000),
                    blurRadius: 18,
                    offset: Offset(0, 8),
                  ),
                ],
              ),
              child: Row(
                children: [
                  _DockButton(
                    key: const Key('cover_shelf_btn'),
                    label: '書架',
                    fontFamily: widget.fontSpec.bodyFamily,
                    onTap: widget.onOpenShelf,
                  ),
                  const SizedBox(width: 5),
                  _DockButton(
                    key: const Key('cover_koyomi_btn'),
                    label: '暦 Cal',
                    fontFamily: widget.fontSpec.bodyFamily,
                    onTap: widget.onOpenKoyomi,
                  ),
                  const SizedBox(width: 5),
                  _DockButton(
                    label: '波 Art',
                    fontFamily: widget.fontSpec.bodyFamily,
                    onTap: () => _openArtPicker(context),
                  ),
                  const SizedBox(width: 5),
                  _DockButton(
                    label: isLocked ? '鎖' : '雲 Sync',
                    fontFamily: widget.fontSpec.bodyFamily,
                    highlight: isLocked || widget.vaultStatus.syncConnected,
                    onTap: widget.onOpenSync,
                  ),
                  const SizedBox(width: 5),
                  Expanded(
                    child: InkWell(
                      key: const Key('cover_open_btn'),
                      onTap: _triggerUnfoldOpen,
                      child: Container(
                        height: 36,
                        alignment: Alignment.center,
                        color: EdoColors.sumi,
                        child: Text(
                          isLocked ? '鎖 Open' : 'Open →',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: widget.fontSpec.displayFamily,
                            color: EdoColors.washi,
                            fontSize: 14,
                          ),
                        ),
                      ),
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

  Widget _buildPhysicalBookCover(bool isLocked) {
    return AspectRatio(
      aspectRatio: 0.70,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Positioned(
            top: 8,
            right: -8,
            bottom: 4,
            width: 10,
            child: Container(
              decoration: BoxDecoration(
                color: EdoColors.washiWarm,
                border: Border.all(color: EdoColors.sumi, width: 1.2),
              ),
            ),
          ),
          Positioned(
            left: 10,
            right: -6,
            bottom: -7,
            height: 8,
            child: Container(
              decoration: BoxDecoration(
                color: EdoColors.washiLine,
                border: Border.all(color: EdoColors.sumi, width: 1.2),
              ),
            ),
          ),
          Container(
            decoration: BoxDecoration(
              color: _fabricColor,
              border: Border.all(color: EdoColors.sumi, width: 2.2),
              boxShadow: const [
                BoxShadow(
                  color: Color(0xBB000000),
                  blurRadius: 28,
                  offset: Offset(0, 14),
                ),
              ],
            ),
            child: Row(
              children: [
                // Watoji 4-hole stitched spine
                Container(
                  width: 30,
                  decoration: const BoxDecoration(
                    color: Color(0xFF3E291C),
                    border: Border(
                      right: BorderSide(color: EdoColors.sumi, width: 1.6),
                    ),
                  ),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: List.generate(
                      4,
                      (_) => Row(
                        children: [
                          Expanded(
                            child: Container(
                              height: 1.5,
                              color: EdoColors.washiWarm,
                            ),
                          ),
                          Container(
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(
                              color: EdoColors.sumi,
                              border: Border.all(color: EdoColors.washiWarm),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
                // Cover face content
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(9, 9, 9, 9),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Container(
                                padding: const EdgeInsets.fromLTRB(
                                  9,
                                  6,
                                  9,
                                  6,
                                ),
                                decoration: BoxDecoration(
                                  color: EdoColors.washi,
                                  border: Border.all(
                                    color: EdoColors.sumi,
                                    width: 1.4,
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'SUTRA · ${widget.book.sealInscription}',
                                      style: TextStyle(
                                        fontFamily: widget.fontSpec.uiFamily,
                                        color: EdoColors.vermilion,
                                        fontSize: 8,
                                        letterSpacing: 1.0,
                                      ),
                                    ),
                                    Text(
                                      widget.book.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontFamily:
                                            widget.fontSpec.displayFamily,
                                        color: EdoColors.sumi,
                                        fontSize: 17,
                                        height: 1.15,
                                      ),
                                    ),
                                    Text(
                                      widget.book.subtitle,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontFamily: widget.fontSpec.bodyFamily,
                                        color: EdoColors.sumiSoft,
                                        fontSize: 10,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 7),
                            Column(
                              children: [
                                Container(
                                  width: 32,
                                  height: 32,
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    color: EdoColors.indigoDeep,
                                    border: Border.all(
                                      color: EdoColors.vermilion,
                                      width: 1.8,
                                    ),
                                  ),
                                  child: Text(
                                    widget.book.sealInscription,
                                    style: TextStyle(
                                      fontFamily: widget.fontSpec.displayFamily,
                                      color: EdoColors.vermilion,
                                      fontSize: 17,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 4),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 5,
                                    vertical: 2,
                                  ),
                                  color: EdoColors.sumi.withValues(alpha: 0.72),
                                  child: Text(
                                    '${widget.entryCount} leaves',
                                    style: TextStyle(
                                      fontFamily: widget.fontSpec.bodyFamily,
                                      color: EdoColors.washi,
                                      fontSize: 8.5,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),

                        // Exact 0.84 Shiori High-Render Colored ASCII Frame (zero clipping!)
                        Expanded(
                          child: Center(
                            child: AspectRatio(
                              aspectRatio: kCoverAspectRatio,
                              child: Container(
                                decoration: BoxDecoration(
                                  color: EdoColors.sumi,
                                  border: Border.all(
                                    color: EdoColors.sumi,
                                    width: 1.6,
                                  ),
                                ),
                                child: Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    Image.asset(
                                      widget.artwork.coverAsset,
                                      fit: BoxFit.contain,
                                      filterQuality: FilterQuality.medium,
                                    ),
                                    Positioned(
                                      left: 0,
                                      right: 0,
                                      bottom: 0,
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 7,
                                          vertical: 5,
                                        ),
                                        color: EdoColors.sumi
                                            .withValues(alpha: 0.86),
                                        child: Row(
                                          children: [
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 5,
                                                vertical: 1,
                                              ),
                                              color: EdoColors.vermilion,
                                              child: Text(
                                                widget.artwork.kanji,
                                                style: TextStyle(
                                                  fontFamily: widget
                                                      .fontSpec.displayFamily,
                                                  color: EdoColors.washi,
                                                  fontSize: 9.5,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 6),
                                            Expanded(
                                              child: Text(
                                                widget.artwork.title,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: TextStyle(
                                                  fontFamily: widget
                                                      .fontSpec.bodyFamily,
                                                  color: EdoColors.washi,
                                                  fontSize: 10.5,
                                                ),
                                              ),
                                            ),
                                            Text(
                                              widget.artwork.artist,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: TextStyle(
                                                fontFamily:
                                                    widget.fontSpec.bodyFamily,
                                                color: EdoColors.washiWarm
                                                    .withValues(alpha: 0.72),
                                                fontSize: 9,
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
                        const SizedBox(height: 6),
                        Center(
                          child: Text(
                            isLocked
                                ? 'Vault locked · Tap to enter passphrase'
                                : '← Swipe edge or tap to unfold leaf',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.bodyFamily,
                              color: EdoColors.washi.withValues(alpha: 0.75),
                              fontSize: 10,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          Positioned(
            top: 0,
            right: 0,
            child: Container(width: 13, height: 13, color: EdoColors.brass),
          ),
          Positioned(
            bottom: 0,
            right: 0,
            child: Container(width: 13, height: 13, color: EdoColors.brass),
          ),
          Positioned(
            right: -4,
            top: 0,
            bottom: 0,
            child: Center(
              child: Container(
                width: 9,
                height: 34,
                decoration: BoxDecoration(
                  color: EdoColors.washi,
                  border: Border.all(color: EdoColors.vermilion, width: 1.5),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _DockButton extends StatelessWidget {
  final String label;
  final String fontFamily;
  final bool highlight;
  final VoidCallback onTap;

  const _DockButton({
    super.key,
    required this.label,
    required this.fontFamily,
    this.highlight = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Container(
        height: 36,
        padding: const EdgeInsets.symmetric(horizontal: 7),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: highlight ? EdoColors.washiNote : EdoColors.washi,
          border: Border.all(
            color: highlight ? EdoColors.vermilion : EdoColors.sumi,
            width: 1.2,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontFamily: fontFamily,
            color: EdoColors.sumi,
            fontSize: 11,
          ),
        ),
      ),
    );
  }
}
