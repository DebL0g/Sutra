import 'dart:async';

import 'package:web_socket_channel/web_socket_channel.dart';

/// Live WebSocket auto-sync watcher for SUTRA Mobile.
/// Subscribes to `sutra-server`'s `/v1/sync/ws?token=...` channel and invokes
/// [onRemoteDelta] whenever another device pushes new encrypted envelopes.
class LiveSyncService {
  final VoidCallback onRemoteDelta;
  final void Function(bool connected)? onConnectionChanged;

  WebSocketChannel? _channel;
  StreamSubscription<dynamic>? _sub;
  Timer? _reconnectTimer;
  String? _url;
  int _backoffSec = 2;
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
    if (_url == wsUrl && _channel != null) return;
    disconnect();
    _url = wsUrl;
    _open();
  }

  void _open() {
    if (_disposed || _url == null) return;
    try {
      final channel = WebSocketChannel.connect(Uri.parse(_url!));
      _channel = channel;
      _backoffSec = 2;
      onConnectionChanged?.call(true);

      _sub = channel.stream.listen(
        (_) => onRemoteDelta(),
        onError: (_) => _scheduleReconnect(),
        onDone: _scheduleReconnect,
        cancelOnError: true,
      );
    } catch (_) {
      _scheduleReconnect();
    }
  }

  void _scheduleReconnect() {
    _sub?.cancel();
    _sub = null;
    _channel = null;
    onConnectionChanged?.call(false);
    if (_disposed || _url == null) return;
    final delay = Duration(seconds: _backoffSec);
    _backoffSec = (_backoffSec * 2).clamp(2, 20);
    _reconnectTimer?.cancel();
    _reconnectTimer = Timer(delay, _open);
  }

  void disconnect() {
    _url = null;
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
