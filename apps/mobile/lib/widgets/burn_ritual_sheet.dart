import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/edo_theme.dart';

/// Impermanence Burn-to-Ash Catharsis Ritual sheet: hold to burn a leaf into glowing embers & ash.
class BurnRitualSheet extends StatefulWidget {
  final String entryTitle;
  final InkFontSpec fontSpec;
  final Future<void> Function() onConfirmBurn;

  const BurnRitualSheet({
    super.key,
    required this.entryTitle,
    required this.fontSpec,
    required this.onConfirmBurn,
  });

  @override
  State<BurnRitualSheet> createState() => _BurnRitualSheetState();
}

class _BurnRitualSheetState extends State<BurnRitualSheet>
    with SingleTickerProviderStateMixin {
  late final AnimationController _burnCtrl;
  bool _completed = false;

  @override
  void initState() {
    super.initState();
    _burnCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    )..addStatusListener((status) async {
        if (status == AnimationStatus.completed && !_completed) {
          _completed = true;
          HapticFeedback.heavyImpact();
          await widget.onConfirmBurn();
          if (mounted) Navigator.of(context).pop(true);
        }
      });
  }

  @override
  void dispose() {
    _burnCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: EdoColors.sumi,
            border: Border.all(color: EdoColors.vermilion, width: 1.8),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    width: 28,
                    height: 28,
                    alignment: Alignment.center,
                    color: EdoColors.vermilion,
                    child: Text(
                      '火',
                      style: TextStyle(
                        fontFamily: widget.fontSpec.displayFamily,
                        color: EdoColors.washi,
                        fontSize: 16,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Impermanence Burn Ritual',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.displayFamily,
                            color: EdoColors.washi,
                            fontSize: 17,
                          ),
                        ),
                        Text(
                          'LET GO · HARD-WIPES TEXT, ATTACHMENTS & SEARCH',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.uiFamily,
                            color: EdoColors.lanternAmber,
                            fontSize: 8.5,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(false),
                    icon: const Icon(Icons.close, color: EdoColors.washi),
                  ),
                ],
              ),
              const SizedBox(height: 10),

              // Animated Ember-Front Paper Canvas
              SizedBox(
                height: 150,
                child: AnimatedBuilder(
                  animation: _burnCtrl,
                  builder: (context, _) {
                    return CustomPaint(
                      painter: _EmberBurnPainter(
                        progress: _burnCtrl.value,
                        title: widget.entryTitle.isEmpty
                            ? 'Untitled Leaf'
                            : widget.entryTitle,
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(height: 12),

              GestureDetector(
                key: const Key('burn_hold_btn'),
                onTapDown: (_) {
                  HapticFeedback.selectionClick();
                  _burnCtrl.forward();
                },
                onTapUp: (_) {
                  if (!_completed) _burnCtrl.reverse();
                },
                onTapCancel: () {
                  if (!_completed) _burnCtrl.reverse();
                },
                child: AnimatedBuilder(
                  animation: _burnCtrl,
                  builder: (context, _) {
                    final pct = (_burnCtrl.value * 100).round();
                    return Container(
                      height: 44,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: EdoColors.vermilion,
                        border: Border.all(color: EdoColors.lanternAmber),
                      ),
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          FractionallySizedBox(
                            alignment: Alignment.centerLeft,
                            widthFactor: _burnCtrl.value,
                            child: Container(
                              color: EdoColors.lanternAmber
                                  .withValues(alpha: 0.35),
                            ),
                          ),
                          Center(
                            child: Text(
                              pct > 0
                                  ? 'Burning to ash... $pct%'
                                  : '火 Hold to Burn Leaf to Ash',
                              style: TextStyle(
                                fontFamily: widget.fontSpec.displayFamily,
                                color: EdoColors.washi,
                                fontSize: 15,
                              ),
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _EmberBurnPainter extends CustomPainter {
  final double progress;
  final String title;

  const _EmberBurnPainter({
    required this.progress,
    required this.title,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // Dark ash void
    canvas.drawRect(
      Offset.zero & size,
      Paint()..color = const Color(0xFF141110),
    );

    final burnY = size.height * (1.0 - progress);

    // Remaining paper above the ember front
    if (burnY > 1) {
      final path = Path()..moveTo(0, 0)..lineTo(size.width, 0);
      for (var x = size.width; x >= 0; x -= 8) {
        final wave = math.sin(x * 0.08 + progress * 12) * 5.0 * (progress > 0 ? 1 : 0);
        path.lineTo(x, (burnY + wave).clamp(0, size.height));
      }
      path.close();
      canvas.drawPath(path, Paint()..color = EdoColors.washi);

      // Glowing orange-red ember seam
      if (progress > 0.01 && progress < 0.99) {
        final emberPaint = Paint()
          ..color = const Color(0xFFFF6B2B)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 4.0;
        final seam = Path();
        for (var x = 0.0; x <= size.width; x += 8) {
          final wave = math.sin(x * 0.08 + progress * 12) * 5.0;
          final y = (burnY + wave).clamp(0.0, size.height);
          if (x == 0) {
            seam.moveTo(x, y);
          } else {
            seam.lineTo(x, y);
          }
        }
        canvas.drawPath(seam, emberPaint);

        // Rising ember sparks
        final sparkPaint = Paint()..color = EdoColors.lanternAmber;
        for (var i = 0; i < 16; i++) {
          final sx = ((i * 53.0 + progress * 120) % size.width);
          final sy = (burnY - ((i * 19.0 + progress * 90) % 55)).clamp(4.0, size.height - 4);
          canvas.drawRect(Rect.fromLTWH(sx, sy, 3, 3), sparkPaint);
        }
      }
    }

    // Subtle paper title text clipped by remaining paper
    if (progress < 0.72) {
      final tp = TextPainter(
        text: TextSpan(
          text: title,
          style: TextStyle(
            color: EdoColors.sumi.withValues(alpha: (1.0 - progress).clamp(0.0, 1.0)),
            fontSize: 15,
            fontWeight: FontWeight.w600,
          ),
        ),
        maxLines: 1,
        ellipsis: '…',
        textDirection: TextDirection.ltr,
      )..layout(maxWidth: size.width - 28);
      tp.paint(canvas, const Offset(14, 18));
    }
  }

  @override
  bool shouldRepaint(covariant _EmberBurnPainter oldDelegate) {
    return oldDelegate.progress != progress;
  }
}
