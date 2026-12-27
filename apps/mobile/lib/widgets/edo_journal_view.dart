import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../data/edo_art_catalog.dart';
import '../models/journal_models.dart';
import '../services/photo_picker_service.dart';
import '../services/voice_audio_service.dart';
import '../theme/edo_theme.dart';

/// Mobile tactile page-turn journal:
/// - Exact 2.24 banner framing + per-artwork focal point + tap-to-view full 0.84 print lightbox
/// - 3D paper-turn perspective + spine crease shadow + haptic feedback
/// - Tilted Photo Memory Polaroid/ASCII cards, Voice Memo Scroll Slips with animated waveform,
///   Margin Note Slips, Hanko Mood Stamp press animation, and Burn-to-Ash trigger.
class EdoJournalView extends StatefulWidget {
  final SutraBook book;
  final List<SpreadBundle> entries;
  final int activeIndex;
  final EdoArtwork entryArtwork;
  final InkFontSpec fontSpec;
  final VaultSyncStatus vaultStatus;
  final VoidCallback onCloseBook;
  final VoidCallback onOpenShelf;
  final VoidCallback onOpenKoyomi;
  final VoidCallback onOpenSync;
  final ValueChanged<InkFontPreset> onChangeFont;
  final ValueChanged<EdoArtwork> onChangeEntryArt;
  final ValueChanged<int> onSelectEntryIndex;
  final VoidCallback onCreateEntry;
  final ValueChanged<SpreadEntry> onSaveEntry;
  final ValueChanged<String> onAddNoteSlip;
  final Future<void> Function(
    String caption,
    String blobRef,
    String? base64ForAscii,
    String style,
  ) onAddPhoto;
  final void Function(String title, int durationMs, String? audioDataUri)
      onAddVoiceMemo;
  final ValueChanged<String> onDeleteAttachment;
  final VoidCallback onOpenBurnRitual;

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
    required this.onOpenKoyomi,
    required this.onOpenSync,
    required this.onChangeFont,
    required this.onChangeEntryArt,
    required this.onSelectEntryIndex,
    required this.onCreateEntry,
    required this.onSaveEntry,
    required this.onAddNoteSlip,
    required this.onAddPhoto,
    required this.onAddVoiceMemo,
    required this.onDeleteAttachment,
    required this.onOpenBurnRitual,
  });

  @override
  State<EdoJournalView> createState() => _EdoJournalViewState();
}

class _EdoJournalViewState extends State<EdoJournalView>
    with SingleTickerProviderStateMixin {
  late final PageController _pageController;
  late TextEditingController _titleCtrl;
  late TextEditingController _dayCtrl;
  late TextEditingController _truthCtrl;
  late final AnimationController _stampCtrl;
  final PhotoPickerService _photoPicker = PhotoPickerService();
  final VoiceAudioService _voiceAudio = VoiceAudioService();
  final Map<String, Uint8List?> _decodedPhotoCache = {};
  Timer? _saveDebounce;

  double _pageOffset = 0.0;
  int _activeSide = 0;
  bool _savedBadge = true;
  String? _justStampedMood;
  String? _playingVoiceId;
  Timer? _voicePlayTimer;
  int _voiceTick = 0;

  SpreadBundle? get _bundle => widget.entries.isEmpty
      ? null
      : widget.entries[widget.activeIndex.clamp(0, widget.entries.length - 1)];

  bool get _isEntryReadOnly {
    final e = _bundle?.entry;
    return e == null || e.isSealedCapsule || e.burnedAt != null;
  }

  static String _formatSeconds(int totalSeconds) {
    final safe = totalSeconds < 0 ? 0 : totalSeconds;
    final mins = safe ~/ 60;
    final rem = safe % 60;
    return '$mins:${rem.toString().padLeft(2, '0')}';
  }

  Uint8List? _decodePhotoBytes(String attachmentId, String dataUri) {
    if (_decodedPhotoCache.containsKey(attachmentId)) {
      return _decodedPhotoCache[attachmentId];
    }
    try {
      final commaIdx = dataUri.indexOf(',');
      if (commaIdx < 0) {
        _decodedPhotoCache[attachmentId] = null;
        return null;
      }
      final bytes = base64Decode(dataUri.substring(commaIdx + 1));
      _decodedPhotoCache[attachmentId] = bytes;
      return bytes;
    } catch (_) {
      _decodedPhotoCache[attachmentId] = null;
      return null;
    }
  }

  @override
  void initState() {
    super.initState();
    _stampCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 340),
    );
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
        : oldWidget.entries[
                oldWidget.activeIndex.clamp(0, oldWidget.entries.length - 1)]
            .entry
            .id;
    final newId = _bundle?.entry.id;
    if (oldId != newId) {
      if (_saveDebounce != null) {
        _saveDebounce?.cancel();
        _saveDebounce = null;
      }
      _titleCtrl.text = _bundle?.entry.title ?? '';
      _dayCtrl.text = _bundle?.entry.dayNarrative ?? '';
      _truthCtrl.text = _bundle?.entry.truthNarrative ?? '';
      _savedBadge = true;
    }
  }

  @override
  void dispose() {
    if (_saveDebounce != null) {
      _saveDebounce?.cancel();
      _saveDebounce = null;
      _commitEditsNow();
    }
    _voicePlayTimer?.cancel();
    _voiceAudio.dispose();
    _stampCtrl.dispose();
    _pageController.dispose();
    _titleCtrl.dispose();
    _dayCtrl.dispose();
    _truthCtrl.dispose();
    super.dispose();
  }

  void _scheduleCommitEdits() {
    if (_isEntryReadOnly) return;
    if (_savedBadge) {
      setState(() => _savedBadge = false);
    }
    _saveDebounce?.cancel();
    _saveDebounce = Timer(const Duration(milliseconds: 350), () {
      _saveDebounce = null;
      _commitEditsNow();
    });
  }

  void _commitEditsNow({
    List<EmotionWeight>? emotions,
    List<String>? tags,
  }) {
    final current = _bundle?.entry;
    if (current == null || current.isSealedCapsule || current.burnedAt != null) {
      return;
    }
    final updated = current.copyWith(
      title: _titleCtrl.text,
      dayNarrative: _dayCtrl.text,
      truthNarrative: _truthCtrl.text,
      emotions: emotions,
      tags: tags,
    );
    if (mounted) {
      setState(() => _savedBadge = true);
    }
    widget.onSaveEntry(updated);
  }

  void _commitEdits({
    List<EmotionWeight>? emotions,
    List<String>? tags,
  }) {
    _saveDebounce?.cancel();
    _saveDebounce = null;
    _commitEditsNow(emotions: emotions, tags: tags);
  }

  void _jumpToSide(int side) {
    HapticFeedback.selectionClick();
    setState(() => _activeSide = side);
    _pageController.animateToPage(
      side,
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOutCubic,
    );
  }

  void _stampMood(MoodChopSpec chop) {
    if (_isEntryReadOnly) return;
    HapticFeedback.mediumImpact();
    setState(() => _justStampedMood = chop.emotionKind);
    _stampCtrl.forward(from: 0);
    _commitEdits(
      emotions: [
        EmotionWeight(
          kind: chop.emotionKind,
          intensity: 80,
          label: chop.label,
        ),
      ],
    );
  }

  void _toggleVoicePlayback(SutraAttachment voice) {
    HapticFeedback.selectionClick();
    if (_playingVoiceId == voice.id) {
      _voicePlayTimer?.cancel();
      _voiceAudio.stopPlayback();
      setState(() => _playingVoiceId = null);
      return;
    }
    _voicePlayTimer?.cancel();
    setState(() {
      _playingVoiceId = voice.id;
      _voiceTick = 0;
    });
    final hasRealAudio =
        voice.blobRef != null && voice.blobRef!.startsWith('data:audio');
    if (hasRealAudio) {
      _voiceAudio.playDataUri(
        voice.blobRef!,
        onComplete: () {
          if (mounted && _playingVoiceId == voice.id) {
            _voicePlayTimer?.cancel();
            setState(() => _playingVoiceId = null);
          }
        },
      );
    }
    _voicePlayTimer = Timer.periodic(const Duration(milliseconds: 220), (t) {
      if (!mounted) {
        t.cancel();
        return;
      }
      setState(() {
        _voiceTick++;
        if (!hasRealAudio && _voiceTick >= 28) {
          _playingVoiceId = null;
          _voiceAudio.stopPlayback();
          t.cancel();
        }
      });
    });
  }

  void _openFullPlateLightbox() {
    showDialog<void>(
      context: context,
      barrierColor: const Color(0xDD0D0B0A),
      builder: (ctx) => Dialog(
        backgroundColor: Colors.transparent,
        insetPadding: const EdgeInsets.all(18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AspectRatio(
              aspectRatio: kCoverAspectRatio,
              child: Container(
                decoration: BoxDecoration(
                  color: EdoColors.sumi,
                  border: Border.all(color: EdoColors.brass, width: 2),
                ),
                child: Image.asset(
                  widget.entryArtwork.coverAsset,
                  fit: BoxFit.contain,
                ),
              ),
            ),
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: EdoColors.washi,
                border: Border.all(color: EdoColors.sumi),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${widget.entryArtwork.kanji} · ${widget.entryArtwork.title}',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.displayFamily,
                            color: EdoColors.sumi,
                            fontSize: 15,
                          ),
                        ),
                        Text(
                          '${widget.entryArtwork.artist} · ${widget.entryArtwork.year}',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.bodyFamily,
                            color: EdoColors.sumiSoft,
                            fontSize: 11,
                          ),
                        ),
                      ],
                    ),
                  ),
                  TextButton(
                    onPressed: () => Navigator.of(ctx).pop(),
                    child: const Text('Close'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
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

  void _promptAddPhotoMemory() {
    final capCtrl = TextEditingController(text: 'Quiet evening moment');
    var selectedArt = kEdoArtworks[1].id;
    var style = 'polaroid';
    String? pickedDataUri;
    String? pickedBase64;
    String? pickedName;

    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          backgroundColor: EdoColors.washi,
          shape: const RoundedRectangleBorder(
            side: BorderSide(color: EdoColors.sumi, width: 1.5),
          ),
          title: Text(
            'Pin Photo Memory',
            style: TextStyle(
              fontFamily: widget.fontSpec.displayFamily,
              color: EdoColors.sumi,
            ),
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Real Android Camera & Gallery buttons
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: EdoColors.sumi,
                          side: const BorderSide(color: EdoColors.sumi),
                          shape: const RoundedRectangleBorder(),
                        ),
                        onPressed: () async {
                          final picked =
                              await _photoPicker.pickPhoto(fromCamera: true);
                          if (picked != null && ctx.mounted) {
                            setModalState(() {
                              pickedDataUri = picked.dataUri;
                              pickedBase64 = picked.base64Raw;
                              pickedName = picked.filename;
                            });
                          }
                        },
                        child: const Text('📷 Camera'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: EdoColors.sumi,
                          side: const BorderSide(color: EdoColors.sumi),
                          shape: const RoundedRectangleBorder(),
                        ),
                        onPressed: () async {
                          final picked =
                              await _photoPicker.pickPhoto(fromCamera: false);
                          if (picked != null && ctx.mounted) {
                            setModalState(() {
                              pickedDataUri = picked.dataUri;
                              pickedBase64 = picked.base64Raw;
                              pickedName = picked.filename;
                            });
                          }
                        },
                        child: const Text('🖼 Gallery'),
                      ),
                    ),
                  ],
                ),
                if (pickedName != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(
                      'Selected photo: $pickedName (renders via Rust ASCII engine)',
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        color: EdoColors.vermilion,
                        fontSize: 11,
                      ),
                    ),
                  ),
                const SizedBox(height: 8),
                TextField(
                  controller: capCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Memory Caption',
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  children: const ['polaroid', 'ascii', 'ink_wash'].map((s) {
                    return ChoiceChip(
                      label:
                          Text(s == 'ink_wash' ? 'Ink Wash' : s.toUpperCase()),
                      selected: style == s,
                      onSelected: (_) => setModalState(() => style = s),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 10),
                Text(
                  'Or pick from Edo Film Roll:',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.bodyFamily,
                    color: EdoColors.sumiMuted,
                    fontSize: 11,
                  ),
                ),
                const SizedBox(height: 6),
                SizedBox(
                  height: 76,
                  width: 280,
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: kEdoArtworks.take(8).map((art) {
                        final active =
                            pickedDataUri == null && art.id == selectedArt;
                        return GestureDetector(
                          onTap: () => setModalState(() {
                            pickedDataUri = null;
                            pickedBase64 = null;
                            pickedName = null;
                            selectedArt = art.id;
                          }),
                          child: Container(
                            width: 90,
                            margin: const EdgeInsets.only(right: 6),
                            decoration: BoxDecoration(
                              border: Border.all(
                                color: active
                                    ? EdoColors.vermilion
                                    : EdoColors.sumi,
                                width: active ? 2.2 : 1,
                              ),
                            ),
                            child:
                                Image.asset(art.thumbAsset, fit: BoxFit.cover),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Cancel'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
              onPressed: () async {
                Navigator.of(ctx).pop();
                await widget.onAddPhoto(
                  capCtrl.text.trim().isEmpty
                      ? 'Photo memory'
                      : capCtrl.text.trim(),
                  pickedDataUri ?? selectedArt,
                  pickedBase64,
                  style,
                );
              },
              child: const Text('Pin Photo'),
            ),
          ],
        ),
      ),
    );
  }

  void _promptAddVoiceMemo() {
    if (_isEntryReadOnly) return;
    final titleCtrl =
        TextEditingController(text: 'Late night voice reflection');
    var seconds = 18;
    var recording = false;
    String? recordedAudioUri;
    String? micErr;
    Timer? recTimer;

    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          backgroundColor: EdoColors.washi,
          shape: const RoundedRectangleBorder(
            side: BorderSide(color: EdoColors.sumi, width: 1.5),
          ),
          title: Text(
            'Pin Voice Memo Slip',
            style: TextStyle(
              fontFamily: widget.fontSpec.displayFamily,
              color: EdoColors.sumi,
            ),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                controller: titleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Voice Slip Label',
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  FilledButton(
                    style: FilledButton.styleFrom(
                      backgroundColor:
                          recording ? EdoColors.vermilion : EdoColors.sumi,
                    ),
                    onPressed: () async {
                      if (recording) {
                        recTimer?.cancel();
                        final uri = await _voiceAudio.stopRecordingAsDataUri();
                        if (ctx.mounted) {
                          setModalState(() {
                            recording = false;
                            recordedAudioUri = uri;
                          });
                        }
                      } else {
                        final started = await _voiceAudio.startRecording();
                        if (!ctx.mounted) return;
                        if (!started) {
                          setModalState(() {
                            micErr = 'Microphone permission denied or unavailable.';
                          });
                          return;
                        }
                        setModalState(() {
                          micErr = null;
                          recording = true;
                          recordedAudioUri = null;
                          seconds = 1;
                        });
                        recTimer =
                            Timer.periodic(const Duration(seconds: 1), (_) {
                          if (!ctx.mounted) {
                            recTimer?.cancel();
                            return;
                          }
                          setModalState(() => seconds++);
                        });
                      }
                    },
                    child: Text(recording ? '■ Stop Mic' : '● Record Mic'),
                  ),
                  const SizedBox(width: 12),
                  Text(
                    '${recordedAudioUri != null ? 'Ready · ' : ''}${_formatSeconds(seconds)}',
                    style: TextStyle(
                      fontFamily: widget.fontSpec.uiFamily,
                      color: EdoColors.sumi,
                      fontSize: 12,
                    ),
                  ),
                ],
              ),
              if (micErr != null) ...[
                const SizedBox(height: 8),
                Text(
                  micErr!,
                  style: TextStyle(
                    fontFamily: widget.fontSpec.bodyFamily,
                    color: EdoColors.vermilion,
                    fontSize: 11.5,
                  ),
                ),
              ],
            ],
          ),
          actions: [
            TextButton(
              onPressed: () async {
                recTimer?.cancel();
                if (recording) {
                  recording = false;
                  await _voiceAudio.stopRecordingAsDataUri();
                }
                if (ctx.mounted) Navigator.of(ctx).pop();
              },
              child: const Text('Cancel'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
              onPressed: () async {
                recTimer?.cancel();
                if (recording) {
                  recording = false;
                  recordedAudioUri = await _voiceAudio.stopRecordingAsDataUri();
                }
                widget.onAddVoiceMemo(
                  titleCtrl.text.trim().isEmpty
                      ? 'Voice reflection'
                      : titleCtrl.text.trim(),
                  seconds * 1000,
                  recordedAudioUri,
                );
                if (ctx.mounted) Navigator.of(ctx).pop();
              },
              child: const Text('Pin Voice Slip'),
            ),
          ],
        ),
      ),
    ).whenComplete(() async {
      recTimer?.cancel();
      if (recording) {
        recording = false;
        await _voiceAudio.stopRecordingAsDataUri();
      }
      titleCtrl.dispose();
    });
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
                      HapticFeedback.selectionClick();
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
                            'Plum blossoms',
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
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 7),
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
                    const SizedBox(width: 4),
                    _MiniBarBtn(
                      label: 'Cover',
                      fontFamily: widget.fontSpec.bodyFamily,
                      onTap: widget.onCloseBook,
                    ),
                    const SizedBox(width: 4),
                    _MiniBarBtn(
                      key: const Key('journal_koyomi_btn'),
                      label: '暦',
                      fontFamily: widget.fontSpec.displayFamily,
                      onTap: widget.onOpenKoyomi,
                    ),
                    const Spacer(),
                    if (_savedBadge)
                      Padding(
                        padding: const EdgeInsets.only(right: 4),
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
                    const SizedBox(width: 4),
                    _MiniBarBtn(
                      label: widget.vaultStatus.syncConnected ? '雲' : '鎖',
                      fontFamily: widget.fontSpec.displayFamily,
                      accent: widget.vaultStatus.syncConnected,
                      onTap: widget.onOpenSync,
                    ),
                  ],
                ),
              ),

              // Two-Page Spread Tab Indicator
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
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

              // Swipeable 3D Paper-Turn Content with Subtle Left Spine Shadow
              Expanded(
                child: Stack(
                  children: [
                    PageView(
                      controller: _pageController,
                      onPageChanged: (idx) {
                        HapticFeedback.selectionClick();
                        setState(() => _activeSide = idx);
                      },
                      children: [
                        _wrapPageCurl(0, _buildTheDayPage(bundle)),
                        _wrapPageCurl(1, _buildHowFeltPage(bundle)),
                      ],
                    ),
                    // Subtle physical Watoji spine crease vignette on left edge
                    Positioned(
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: 12,
                      child: IgnorePointer(
                        child: Container(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              colors: [
                                EdoColors.sumi.withValues(alpha: 0.14),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              // Bottom Action & Leaf Navigation Ribbon
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
                decoration: const BoxDecoration(
                  color: EdoColors.washiWarm,
                  border: Border(
                    top: BorderSide(color: EdoColors.washiLine),
                  ),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // Multi-modal tool row: Photo, Voice, Note, Burn, New Leaf
                    Row(
                      children: [
                        _MiniBarBtn(
                          label: '+ Photo',
                          fontFamily: widget.fontSpec.bodyFamily,
                          onTap: _promptAddPhotoMemory,
                        ),
                        const SizedBox(width: 4),
                        _MiniBarBtn(
                          label: '+ Voice',
                          fontFamily: widget.fontSpec.bodyFamily,
                          onTap: _promptAddVoiceMemo,
                        ),
                        const SizedBox(width: 4),
                        _MiniBarBtn(
                          label: '+ Note',
                          fontFamily: widget.fontSpec.bodyFamily,
                          onTap: _promptAddNoteSlip,
                        ),
                        const Spacer(),
                        _MiniBarBtn(
                          key: const Key('journal_burn_btn'),
                          label: '火 Burn',
                          fontFamily: widget.fontSpec.bodyFamily,
                          danger: true,
                          onTap: widget.onOpenBurnRitual,
                        ),
                      ],
                    ),
                    const SizedBox(height: 5),
                    // Leaf pagination row
                    Row(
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
                        const SizedBox(width: 4),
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
    final shadowAlpha = (delta.abs() * 0.22).clamp(0.0, 0.22);
    return Transform(
      alignment: delta >= 0 ? Alignment.centerLeft : Alignment.centerRight,
      transform: Matrix4.identity()
        ..setEntry(3, 2, 0.0013)
        ..rotateY(delta * -0.26),
      child: Stack(
        fit: StackFit.expand,
        children: [
          child,
          if (shadowAlpha > 0.01)
            IgnorePointer(
              child: Container(
                color: EdoColors.sumi.withValues(alpha: shadowAlpha),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildTheDayPage(SpreadBundle bundle) {
    final photos = bundle.attachments
        .where((a) => a.kind == 'photo_ascii_polaroid')
        .toList();
    final voices =
        bundle.attachments.where((a) => a.kind == 'voice_memo').toList();
    final notes = bundle.attachments
        .where((a) => a.kind == 'margin_note' || a.kind == 'sticky_note')
        .toList();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 14, 18),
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
            const SizedBox(width: 7),
            Text(
              bundle.entry.entryDate,
              style: TextStyle(
                fontFamily: widget.fontSpec.uiFamily,
                color: EdoColors.sumi,
                fontSize: 10.5,
              ),
            ),
            const SizedBox(width: 6),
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

        // Exact 2.24 Shiori High-Render Banner + Focal Alignment + Tap-to-Expand Full Print
        GestureDetector(
          onTap: _openFullPlateLightbox,
          child: AspectRatio(
            aspectRatio: kBannerAspectRatio,
            child: Container(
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
                    alignment: widget.entryArtwork.bannerAlignment,
                    filterQuality: FilterQuality.medium,
                  ),
                  Positioned(
                    right: 6,
                    bottom: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 6,
                        vertical: 2,
                      ),
                      color: EdoColors.sumi.withValues(alpha: 0.82),
                      child: Text(
                        '${widget.entryArtwork.artist} · Tap to expand ⤢',
                        style: TextStyle(
                          fontFamily: widget.fontSpec.bodyFamily,
                          color: EdoColors.washi,
                          fontSize: 9,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),

        if (bundle.entry.isSealedCapsule || bundle.entry.burnedAt != null)
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: EdoColors.sumi,
              border: Border.all(color: EdoColors.brass, width: 1.5),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  bundle.entry.burnedAt != null
                      ? '火 Leaf Released to Ash'
                      : '封 Sealed Time Capsule',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.displayFamily,
                    color: EdoColors.lanternAmber,
                    fontSize: 18,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  bundle.entry.burnedAt != null
                      ? 'This entry was released in the Impermanence Burn Ritual.'
                      : '${bundle.entry.title.isEmpty ? "Sealed Future Letter" : bundle.entry.title}\nUnlocks on ${(bundle.entry.timeCapsuleUnlockAt ?? "").split("T").first}.',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.bodyFamily,
                    color: EdoColors.washi,
                    fontSize: 13,
                    height: 1.5,
                  ),
                ),
              ],
            ),
          )
        else ...[
          // Entry Title
          TextField(
            controller: _titleCtrl,
            onChanged: (_) => _scheduleCommitEdits(),
            style: TextStyle(
              fontFamily: widget.fontSpec.displayFamily,
              color: EdoColors.sumi,
              fontSize: 21,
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
          const SizedBox(height: 8),

          // Narrative Body on Warm Washi
          TextField(
            controller: _dayCtrl,
            onChanged: (_) => _scheduleCommitEdits(),
            maxLines: null,
            minLines: 4,
            style: TextStyle(
              fontFamily: widget.fontSpec.bodyFamily,
              color: EdoColors.sumi,
              fontSize: 14.5,
              height: 1.6,
            ),
            decoration: InputDecoration(
              hintText:
                  'What happened today? Write slowly, like ink drying on paper...',
              hintStyle: TextStyle(
                fontFamily: widget.fontSpec.bodyFamily,
                color: EdoColors.sumiMuted,
              ),
              border: InputBorder.none,
            ),
          ),
        ],

        // Photo Memory Polaroid Cards
        if (photos.isNotEmpty &&
            !bundle.entry.isSealedCapsule &&
            bundle.entry.burnedAt == null) ...[
          const SizedBox(height: 8),
          Wrap(
            spacing: 10,
            runSpacing: 10,
            children: photos.map((photo) {
              final isRealPhoto =
                  photo.blobRef != null && photo.blobRef!.startsWith('data:image');
              final isRenderedAscii =
                  photo.asciiPayload != null && photo.asciiPayload!.contains('\n');
              final isInkWash = photo.asciiPayload == 'ink_wash';
              final art = artworkById(photo.blobRef ?? 'crimson_cat');
              Widget photoFace;
              if (isRenderedAscii) {
                photoFace = Container(
                  color: EdoColors.sumi,
                  padding: const EdgeInsets.all(3),
                  child: FittedBox(
                    fit: BoxFit.contain,
                    child: Text(
                      photo.asciiPayload!,
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        color: EdoColors.washi,
                        fontSize: 5,
                        height: 1.0,
                      ),
                    ),
                  ),
                );
              } else if (isRealPhoto) {
                final decodedBytes = _decodePhotoBytes(photo.id, photo.blobRef!);
                photoFace = decodedBytes != null
                    ? Image.memory(decodedBytes, fit: BoxFit.cover)
                    : const Center(
                        child: Icon(Icons.broken_image_outlined,
                            color: EdoColors.sumiMuted),
                      );
              } else {
                photoFace = Image.asset(
                  art.thumbAsset,
                  fit: BoxFit.cover,
                );
              }
              if (isInkWash) {
                photoFace = ColorFiltered(
                  colorFilter: const ColorFilter.matrix([
                    0.33, 0.59, 0.11, 0, 0,
                    0.33, 0.59, 0.11, 0, 0,
                    0.33, 0.59, 0.11, 0, 0,
                    0, 0, 0, 0.92, 0,
                  ]),
                  child: photoFace,
                );
              }
              return Transform.rotate(
                angle: -0.02,
                child: Container(
                  width: 158,
                  padding: const EdgeInsets.fromLTRB(5, 5, 5, 7),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFFDF8),
                    border: Border.all(color: EdoColors.sumi, width: 1.2),
                    boxShadow: const [
                      BoxShadow(
                        color: Color(0x28000000),
                        blurRadius: 8,
                        offset: Offset(0, 3),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      AspectRatio(
                        aspectRatio: kThumbAspectRatio,
                        child: Container(
                          decoration: BoxDecoration(
                            border: Border.all(color: EdoColors.sumi),
                          ),
                          child: photoFace,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              photo.title,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontFamily: widget.fontSpec.bodyFamily,
                                color: EdoColors.sumiSoft,
                                fontSize: 10,
                              ),
                            ),
                          ),
                          InkWell(
                            onTap: () => widget.onDeleteAttachment(photo.id),
                            child: const Icon(
                              Icons.close,
                              size: 13,
                              color: EdoColors.sumiMuted,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            }).toList(),
          ),
        ],

        // Voice Memo Scroll Slips
        if (voices.isNotEmpty) ...[
          const SizedBox(height: 10),
          ...voices.map((voice) {
            final playing = _playingVoiceId == voice.id;
            final secs = ((voice.durationMs ?? 24000) / 1000).round();
            final durStr = _formatSeconds(secs);
            return Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.fromLTRB(9, 7, 6, 7),
              decoration: const BoxDecoration(
                color: Color(0xFFECE3CF),
                border: Border(
                  left: BorderSide(color: EdoColors.indigoSilk, width: 3),
                  top: BorderSide(color: EdoColors.sumi),
                  right: BorderSide(color: EdoColors.sumi),
                  bottom: BorderSide(color: EdoColors.sumi),
                ),
              ),
              child: Row(
                children: [
                  InkWell(
                    onTap: () => _toggleVoicePlayback(voice),
                    child: Container(
                      width: 24,
                      height: 24,
                      alignment: Alignment.center,
                      color: EdoColors.indigoSilk,
                      child: Text(
                        playing ? '■' : '▶',
                        style: const TextStyle(
                          color: EdoColors.washi,
                          fontSize: 10,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          voice.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: widget.fontSpec.bodyFamily,
                            color: EdoColors.sumi,
                            fontSize: 11.5,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Row(
                          children: List.generate(14, (i) {
                            final h = playing
                                ? 4.0 +
                                    10.0 *
                                        (0.5 +
                                            0.5 *
                                                math.sin(
                                                  (_voiceTick + i) * 0.9,
                                                ))
                                : 4.0 + ((i * 5) % 9);
                            return Container(
                              width: 3,
                              height: h,
                              margin: const EdgeInsets.only(right: 2.5),
                              color: playing
                                  ? EdoColors.vermilion
                                  : EdoColors.indigoSilk,
                            );
                          }),
                        ),
                      ],
                    ),
                  ),
                  Text(
                    durStr,
                    style: TextStyle(
                      fontFamily: widget.fontSpec.uiFamily,
                      color: EdoColors.sumiSoft,
                      fontSize: 9.5,
                    ),
                  ),
                  const SizedBox(width: 4),
                  InkWell(
                    onTap: () => widget.onDeleteAttachment(voice.id),
                    child: const Icon(
                      Icons.close,
                      size: 14,
                      color: EdoColors.sumiSoft,
                    ),
                  ),
                ],
              ),
            );
          }),
        ],

        // Margin Note Slips
        if (notes.isNotEmpty) ...[
          const SizedBox(height: 6),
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
                      (note.asciiPayload != null &&
                              note.asciiPayload!.trim().isNotEmpty)
                          ? note.asciiPayload!
                          : note.title,
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        color: EdoColors.sumi,
                        fontSize: 12,
                      ),
                    ),
                  ),
                  InkWell(
                    onTap: () => widget.onDeleteAttachment(note.id),
                    child: const Padding(
                      padding: EdgeInsets.all(4),
                      child: Icon(
                        Icons.close,
                        size: 15,
                        color: EdoColors.sumiSoft,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildHowFeltPage(SpreadBundle bundle) {
    final activeMood = moodChopFromKinds(
      bundle.entry.emotions.map((e) => (kind: e.kind, intensity: e.intensity)),
    );
    final activeMoodKind = activeMood.emotionKind;

    if (bundle.entry.isSealedCapsule || bundle.entry.burnedAt != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Text(
            bundle.entry.burnedAt != null
                ? '火 Released to Ash'
                : '封 Sealed until ${(bundle.entry.timeCapsuleUnlockAt ?? "").split("T").first}',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontFamily: widget.fontSpec.displayFamily,
              color: EdoColors.sumiSoft,
              fontSize: 16,
            ),
          ),
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 12, 14, 18),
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

        // 7 Hand-Inked Edo Kanji Mood Chops with Hanko Stamp Press Spring Bounce!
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
            final isStamping = _justStampedMood == chop.emotionKind;
            return InkWell(
              key: Key('mood_${chop.emotionKind}'),
              onTap: () => _stampMood(chop),
              child: AnimatedBuilder(
                animation: _stampCtrl,
                builder: (context, child) {
                  double scale = 1.0;
                  if (isStamping && _stampCtrl.isAnimating) {
                    final t = _stampCtrl.value;
                    scale = t < 0.45
                        ? 1.0 + 0.16 * (t / 0.45)
                        : 1.16 - 0.16 * ((t - 0.45) / 0.55);
                  }
                  return Transform.scale(scale: scale, child: child);
                },
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  decoration: BoxDecoration(
                    color: selected ? EdoColors.sumi : EdoColors.washiWarm,
                    border: Border.all(
                      color: selected ? EdoColors.vermilion : EdoColors.washiLine,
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
                HapticFeedback.selectionClick();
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
          onChanged: (_) => _scheduleCommitEdits(),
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
            fontSize: 12,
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
  final bool danger;
  final VoidCallback? onTap;

  const _MiniBarBtn({
    super.key,
    required this.label,
    required this.fontFamily,
    this.accent = false,
    this.danger = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final disabled = onTap == null;
    final borderColor = disabled
        ? EdoColors.washiLine
        : (danger ? EdoColors.vermilion : EdoColors.sumi);
    final textColor = disabled
        ? EdoColors.sumiMuted
        : (accent
            ? EdoColors.washi
            : (danger ? EdoColors.vermilion : EdoColors.sumi));

    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
        decoration: BoxDecoration(
          color: accent ? EdoColors.sumi : EdoColors.washi,
          border: Border.all(color: borderColor),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontFamily: fontFamily,
            fontSize: 10.5,
            color: textColor,
          ),
        ),
      ),
    );
  }
}
