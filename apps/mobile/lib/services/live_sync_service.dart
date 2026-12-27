import 'dart:async';

import 'package:web_socket_channel/web_socket_channel.dart';

/// Live auto-sync watcher for SUTRA Mobile.
///
/// Subscribes to `sutra-server`'s `/v1/sync/ws?token=...` WebSocket for instant
/// push wake-ups, and seamlessly falls back to gentle 15-second background HTTP
/// polling when connected to a serverless Cloudflare Worker + D1 relay.
class LiveSyncService {
  final VoidCallback onRemoteDelta;
  final void Function(bool connected)? onConnectionChanged;

  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _sub;
  Timer? _reconnectTimer;
  Timer? _pollTimer;
  String? _url;
  int _backoffSec = 2;
  bool _wsEverOpened = false;
  int _wsFailures = 0;
  bool _disposed = false;

  LiveSyncService({
    required this.onRemoteDelta,
    this.onConnectionChanged,
  });

  void connect(String? wsUrl) {
    if (_disposed) return;
    if (wsUrl == null || wsUrl.isEmpty) {
      disconnect();
      return;
    }
    if (_url == wsUrl && (_channel != null || _pollTimer != null)) return;
    disconnect();
    _url = wsUrl;
    _wsEverOpened = false;
    _wsFailures = 0;
    _open();
  }

  void _startPollingFallback() {
    if (_disposed || _url == null || _pollTimer != null) return;
    onConnectionChanged?.call(true);
    _pollTimer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (!_disposed && _url != null) {
        onRemoteDelta();
      }
    });
  }

  void _stopPollingFallback() {
    _pollTimer?.cancel();
    _pollTimer = null;
  }

  void _open() {
    if (_disposed || _url == null) return;
    try {
      final channel = WebSocketChannel.connect(Uri.parse(_url!));
      _channel = channel;

      channel.ready.then((_) {
        if (_disposed || _channel != channel) return;
        _wsEverOpened = true;
        _wsFailures = 0;
        _backoffSec = 2;
        _stopPollingFallback();
        onConnectionChanged?.call(true);
      }).catchError((_) {
        // Error is also surfaced via stream onError/onDone.
      });

      _sub = channel.stream.listen(
        (_) => onRemoteDelta(),
        onError: (_) => _handleDrop(),
        onDone: _handleDrop,
        cancelOnError: true,
      );
    } catch (_) {
      _handleDrop();
    }
  }

  void _handleDrop() {
    _sub?.cancel();
    _sub = null;
    _channel = null;
    if (_disposed || _url == null) {
      onConnectionChanged?.call(false);
      return;
    }

    if (!_wsEverOpened) {
      _wsFailures += 1;
      if (_wsFailures >= 2) {
        // Serverless HTTP-only relay (e.g., Cloudflare Workers + D1): switch cleanly to 15s polling.
        _startPollingFallback();
        return;
      }
    } else {
      onConnectionChanged?.call(false);
    }

    final delay = Duration(seconds: _backoffSec);
    _backoffSec = (_backoffSec * 2).clamp(2, 20);
    _reconnectTimer?.cancel();
    _reconnectTimer = Timer(delay, _open);
  }

  void disconnect() {
    _url = null;
    _wsEverOpened = false;
    _wsFailures = 0;
    _stopPollingFallback();
    _reconnectTimer?.cancel();
    _reconnectTimer = null;
    _sub?.cancel();
    _sub = null;
    try {
      _channel?.sink.close();
    } catch (_) {
      // Ignore close errors.
    }
    _channel = null;
    onConnectionChanged?.call(false);
  }

  void dispose() {
    _disposed = true;
    disconnect();
  }
}

typedef VoidCallback = void Function();
