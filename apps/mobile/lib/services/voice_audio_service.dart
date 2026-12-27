import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';

/// Real microphone voice recorder & playback service for Voice Memo Scroll Slips.
/// Encodes recorded `.m4a` clips as compact `data:audio/mp4;base64,...` data URIs so they
/// sync end-to-end encrypted inside `attachment.blobRef` between Android and Desktop.
class VoiceAudioService {
  final AudioRecorder _recorder = AudioRecorder();
  final AudioPlayer _player = AudioPlayer();
  StreamSubscription<void>? _completeSub;
  String? _activeRecordingPath;

  Future<bool> startRecording() async {
    if (kIsWeb) return false;
    try {
      final permitted = await _recorder.hasPermission();
      if (!permitted) return false;
      final dir = await getTemporaryDirectory();
      final filePath =
          '${dir.path}${Platform.pathSeparator}sutra_voice_${DateTime.now().millisecondsSinceEpoch}.m4a';
      _activeRecordingPath = filePath;
      await _recorder.start(
        const RecordConfig(
          encoder: AudioEncoder.aacLc,
          bitRate: 64000,
          sampleRate: 22050,
        ),
        path: filePath,
      );
      return true;
    } catch (_) {
      _activeRecordingPath = null;
      return false;
    }
  }

  Future<String?> stopRecordingAsDataUri() async {
    if (kIsWeb) return null;
    try {
      final path = await _recorder.stop() ?? _activeRecordingPath;
      _activeRecordingPath = null;
      if (path == null) return null;
      final file = File(path);
      if (!await file.exists()) return null;
      final bytes = await file.readAsBytes();
      await file.delete().catchError((_) => file);
      if (bytes.isEmpty) return null;
      return 'data:audio/mp4;base64,${base64Encode(bytes)}';
    } catch (_) {
      _activeRecordingPath = null;
      return null;
    }
  }

  Future<void> playDataUri(String dataUri, {VoidCallback? onComplete}) async {
    try {
      await _completeSub?.cancel();
      _completeSub = null;
      await _player.stop();
      final commaIdx = dataUri.indexOf(',');
      if (commaIdx < 0) return;
      final bytes = base64Decode(dataUri.substring(commaIdx + 1));
      if (onComplete != null) {
        _completeSub = _player.onPlayerComplete.listen((_) {
          _completeSub?.cancel();
          _completeSub = null;
          onComplete();
        });
      }
      await _player.play(BytesSource(bytes));
    } catch (_) {
      await _completeSub?.cancel();
      _completeSub = null;
      onComplete?.call();
    }
  }

  Future<void> stopPlayback() async {
    await _completeSub?.cancel();
    _completeSub = null;
    try {
      await _player.stop();
    } catch (_) {
      // Ignore in tests/web.
    }
  }

  Future<void> dispose() async {
    await _completeSub?.cancel();
    _completeSub = null;
    try {
      await _recorder.dispose();
    } catch (_) {}
    try {
      await _player.dispose();
    } catch (_) {}
  }
}
