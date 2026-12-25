import 'package:material_ui/material_ui.dart';

import '../data/edo_art_catalog.dart';
import '../models/journal_models.dart';
import '../theme/edo_theme.dart';

/// Interactive 3D tilt-on-drag physical thread-bound Edo book cover for Android touch.
class EdoCoverView extends StatefulWidget {
  final SutraBook book;
  final EdoArtwork artwork;
  final int entryCount;
  final InkFontSpec fontSpec;
  final VaultSyncStatus vaultStatus;
  final VoidCallback onOpenBook;
  final VoidCallback onOpenShelf;
  final VoidCallback onOpenSync;
  final ValueChanged<EdoArtwork> onSelectArtwork;

  const EdoCoverView({
    super.key,
    required this.book,
    required this.artwork,
    required this.entryCount,
    required this.fontSpec,
    required this.vaultStatus,
    required this.onOpenBook,
    required this.onOpenShelf,
    required this.onOpenSync,
    required this.onSelectArtwork,
  });

  @override
  State<EdoCoverView> createState() => _EdoCoverViewState();
}

class _EdoCoverViewState extends State<EdoCoverView> {
  double _tiltX = 0;
  double _tiltY = 0;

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
            height: MediaQuery.of(ctx).size.height * 0.72,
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
                              '15 SHIORI HIGH-RENDER COLORED ASCII WORKS',
                              style: TextStyle(
                                fontFamily: widget.fontSpec.uiFamily,
                                color: EdoColors.sumiMuted,
                                fontSize: 9,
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
                      childAspectRatio: 0.74,
                    ),
                    itemCount: kEdoArtworks.length,
                    itemBuilder: (context, index) {
                      final art = kEdoArtworks[index];
                      final selected = art.id == widget.artwork.id;
                      return GestureDetector(
                        onTap: () {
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
                              Expanded(
                                child: Image.asset(
                                  art.thumbAsset,
                                  fit: BoxFit.cover,
                                  filterQuality: FilterQuality.medium,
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
                                    fontSize: 10,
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
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 14),
        child: Column(
          children: [
            // Subtle top brand bar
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
            const SizedBox(height: 12),

            // 3D Tilt-on-Drag Physical Edo Book Cover
            Expanded(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 360),
                  child: GestureDetector(
                    onPanUpdate: (details) {
                      setState(() {
                        _tiltY = (_tiltY + details.delta.dx * 0.004)
                            .clamp(-0.18, 0.18);
                        _tiltX = (_tiltX - details.delta.dy * 0.004)
                            .clamp(-0.14, 0.14);
                      });
                    },
                    onPanEnd: (_) {
                      setState(() {
                        _tiltX = 0;
                        _tiltY = 0;
                      });
                    },
                    onTap: widget.onOpenBook,
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      curve: Curves.easeOut,
                      transformAlignment: Alignment.center,
                      transform: Matrix4.identity()
                        ..setEntry(3, 2, 0.0014)
                        ..rotateX(_tiltX)
                        ..rotateY(_tiltY),
                      child: _buildPhysicalBookCover(isLocked),
                    ),
                  ),
                ),
              ),
            ),

            const SizedBox(height: 14),

            // Floating Woodblock Action Dock
            Container(
              padding: const EdgeInsets.all(6),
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
                    label: '書架 Shelf',
                    fontFamily: widget.fontSpec.bodyFamily,
                    onTap: widget.onOpenShelf,
                  ),
                  const SizedBox(width: 6),
                  _DockButton(
                    label: '波 Art',
                    fontFamily: widget.fontSpec.bodyFamily,
                    onTap: () => _openArtPicker(context),
                  ),
                  const SizedBox(width: 6),
                  _DockButton(
                    label: isLocked ? '鎖 Unlock' : '雲 Sync',
                    fontFamily: widget.fontSpec.bodyFamily,
                    highlight: isLocked || widget.vaultStatus.syncConnected,
                    onTap: widget.onOpenSync,
                  ),
                  const SizedBox(width: 6),
                  Expanded(
                    child: InkWell(
                      key: const Key('cover_open_btn'),
                      onTap: widget.onOpenBook,
                      child: Container(
                        height: 38,
                        alignment: Alignment.center,
                        color: EdoColors.sumi,
                        child: Text(
                          isLocked ? '鎖 Open' : 'Open →',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.displayFamily,
                            color: EdoColors.washi,
                            fontSize: 15,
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
      aspectRatio: 0.72,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          // Page block edge on the right & bottom for 3D thickness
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
          // Main Fabric Cover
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
                  width: 34,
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
                    padding: const EdgeInsets.fromLTRB(10, 10, 10, 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // Daisen Title Slip + Vermilion Kanji Chop
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Container(
                                padding: const EdgeInsets.fromLTRB(
                                  10,
                                  7,
                                  10,
                                  7,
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
                                        fontSize: 8.5,
                                        letterSpacing: 1.0,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      widget.book.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontFamily:
                                            widget.fontSpec.displayFamily,
                                        color: EdoColors.sumi,
                                        fontSize: 18,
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
                                        fontSize: 10.5,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Column(
                              children: [
                                Container(
                                  width: 34,
                                  height: 34,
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
                                      fontSize: 18,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 5),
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
                                      fontSize: 9,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),

                        // High-Render Colored ASCII Masterpiece Inset
                        Expanded(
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
                                  fit: BoxFit.cover,
                                  filterQuality: FilterQuality.medium,
                                ),
                                Positioned(
                                  left: 0,
                                  right: 0,
                                  bottom: 0,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 6,
                                    ),
                                    color: EdoColors.sumi.withValues(alpha: 0.86),
                                    child: Row(
                                      children: [
                                        Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 5,
                                            vertical: 1,
                                          ),
                                          color: EdoColors.vermilion,
                                          child: Text(
                                            widget.artwork.kanji,
                                            style: TextStyle(
                                              fontFamily:
                                                  widget.fontSpec.displayFamily,
                                              color: EdoColors.washi,
                                              fontSize: 10,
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
                                              fontFamily:
                                                  widget.fontSpec.bodyFamily,
                                              color: EdoColors.washi,
                                              fontSize: 11,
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
                        const SizedBox(height: 8),
                        Center(
                          child: Text(
                            isLocked
                                ? 'Vault locked · Tap to enter passphrase'
                                : 'Tap cover or tilt to unfold leaf',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.bodyFamily,
                              color: EdoColors.washi.withValues(alpha: 0.75),
                              fontSize: 10.5,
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
          // Brass corner guards & clasp
          Positioned(
            top: 0,
            right: 0,
            child: Container(width: 14, height: 14, color: EdoColors.brass),
          ),
          Positioned(
            bottom: 0,
            right: 0,
            child: Container(width: 14, height: 14, color: EdoColors.brass),
          ),
          Positioned(
            right: -4,
            top: 0,
            bottom: 0,
            child: Center(
              child: Container(
                width: 10,
                height: 36,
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
        height: 38,
        padding: const EdgeInsets.symmetric(horizontal: 8),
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
            fontSize: 11.5,
          ),
        ),
      ),
    );
  }
}
