import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import '../theme/edo_theme.dart';

/// Living HD-2D atmospheric canvas: diagonal Shoji sunbeams, drifting pixel sakura petals,
/// and warm firefly motes supporting Golden Dusk & Moonlit Shoji ambiance.
class Hd2dAtmosphere extends StatefulWidget {
  final bool moonlit;
  final bool animate;
  final Widget child;

  const Hd2dAtmosphere({
    super.key,
    required this.moonlit,
    this.animate = true,
    required this.child,
  });

  @override
  State<Hd2dAtmosphere> createState() => _Hd2dAtmosphereState();
}

class _Hd2dAtmosphereState extends State<Hd2dAtmosphere>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 26),
    );
    if (widget.animate) {
      _controller.repeat();
    } else {
      _controller.value = 0.28;
    }
  }

  @override
  void didUpdateWidget(covariant Hd2dAtmosphere oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.animate && !_controller.isAnimating) {
      _controller.repeat();
    } else if (!widget.animate && _controller.isAnimating) {
      _controller.stop();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        AnimatedContainer(
          duration: const Duration(milliseconds: 450),
          decoration: BoxDecoration(
            gradient: RadialGradient(
              center: const Alignment(0.0, -0.25),
              radius: 1.15,
              colors: widget.moonlit
                  ? const [Color(0xFF1E2B45), EdoColors.moonlitBg]
                  : const [Color(0xFF2D211B), EdoColors.duskBg],
            ),
          ),
        ),
        RepaintBoundary(
          child: AnimatedBuilder(
            animation: _controller,
            builder: (context, _) {
              return CustomPaint(
                painter: _AtmospherePainter(
                  progress: _controller.value,
                  moonlit: widget.moonlit,
                ),
                size: Size.infinite,
              );
            },
          ),
        ),
        widget.child,
      ],
    );
  }
}

class _AtmospherePainter extends CustomPainter {
  final double progress;
  final bool moonlit;

  const _AtmospherePainter({
    required this.progress,
    required this.moonlit,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // Diagonal volumetric Shoji sunbeams
    final beamPaint = Paint()
      ..color = (moonlit
              ? const Color(0xFF8AB4E8)
              : const Color(0xFFEBC388))
          .withValues(alpha: moonlit ? 0.065 : 0.075);

    for (var i = 0; i < 3; i++) {
      final startX = size.width * (0.08 + i * 0.34);
      final beamWidth = size.width * (0.14 + (i % 2) * 0.06);
      final path = Path()
        ..moveTo(startX, 0)
        ..lineTo(startX + beamWidth, 0)
        ..lineTo(startX + beamWidth + size.height * 0.36, size.height)
        ..lineTo(startX + size.height * 0.36, size.height)
        ..close();
      canvas.drawPath(path, beamPaint);
    }

    // Subtle pixel sakura petals & golden firefly motes
    final sakuraColor =
        moonlit ? const Color(0xFFD8C2D8) : const Color(0xFFE6A8A0);
    final moteColor =
        moonlit ? const Color(0xFF9AC8F5) : const Color(0xFFEBC374);

    for (var i = 0; i < 14; i++) {
      final seed = i * 1.6180339;
      final t = (progress + (i * 0.073)) % 1.0;
      final x = ((seed * 197.0) % size.width +
              math.sin(t * math.pi * 2 + seed) * 26.0) %
          size.width;
      final y = (t * (size.height + 60.0)) - 30.0;

      if (i % 3 == 0) {
        // 5-pixel cross sakura blossom
        final p = Paint()..color = sakuraColor.withValues(alpha: 0.42);
        const s = 3.0;
        canvas.drawRect(Rect.fromLTWH(x, y - s, s, s), p);
        canvas.drawRect(Rect.fromLTWH(x - s, y, s, s), p);
        canvas.drawRect(Rect.fromLTWH(x + s, y, s, s), p);
        canvas.drawRect(Rect.fromLTWH(x, y + s, s, s), p);
        canvas.drawRect(
          Rect.fromLTWH(x, y, s, s),
          Paint()..color = const Color(0xFFF6EFE0).withValues(alpha: 0.55),
        );
      } else {
        // Warm glowing HD-2D mote
        final pulse = 0.25 + 0.45 * (0.5 + 0.5 * math.sin(t * math.pi * 4 + i));
        final p = Paint()..color = moteColor.withValues(alpha: pulse);
        canvas.drawRect(Rect.fromLTWH(x, y, 3.0, 3.0), p);
      }
    }
  }

  @override
  bool shouldRepaint(covariant _AtmospherePainter oldDelegate) {
    return oldDelegate.progress != progress || oldDelegate.moonlit != moonlit;
  }
}
