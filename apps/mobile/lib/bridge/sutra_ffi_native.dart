import 'dart:async';
import 'dart:convert';
import 'dart:ffi';
import 'dart:io';
import 'dart:isolate';

import 'package:ffi/ffi.dart';
import 'package:path_provider/path_provider.dart';

typedef _SutraOpenNative = Pointer<Void> Function(Pointer<Utf8> dbPath);
typedef _SutraOpenDart = Pointer<Void> Function(Pointer<Utf8> dbPath);

typedef _SutraCallNative = Pointer<Utf8> Function(
  Pointer<Void> handle,
  Pointer<Utf8> method,
  Pointer<Utf8> payload,
);
typedef _SutraCallDart = Pointer<Utf8> Function(
  Pointer<Void> handle,
  Pointer<Utf8> method,
  Pointer<Utf8> payload,
);

typedef _SutraFreeStringNative = Void Function(Pointer<Utf8> ptr);
typedef _SutraFreeStringDart = void Function(Pointer<Utf8> ptr);

typedef _SutraCloseNative = Void Function(Pointer<Void> handle);
typedef _SutraCloseDart = void Function(Pointer<Void> handle);

class _WorkerInitArgs {
  final SendPort replyPort;
  final String dbPath;

  const _WorkerInitArgs(this.replyPort, this.dbPath);
}

DynamicLibrary _loadNativeLibrary() {
  if (Platform.isAndroid || Platform.isLinux) {
    return DynamicLibrary.open('libsutra_ffi.so');
  }
  if (Platform.isWindows) {
    return DynamicLibrary.open('sutra_ffi.dll');
  }
  if (Platform.isIOS || Platform.isMacOS) {
    return DynamicLibrary.process();
  }
  throw UnsupportedError('Unsupported native platform');
}

/// Worker isolate entry point that owns the `SutraHandle` pointer so Argon2id KDF
/// and 20-second HTTP sync calls never block Flutter's UI thread or trigger Android ANRs.
void _ffiWorkerEntry(_WorkerInitArgs args) {
  final commandPort = ReceivePort();
  DynamicLibrary lib;
  Pointer<Void> handle;
  _SutraCallDart callFn;
  _SutraFreeStringDart freeFn;
  _SutraCloseDart closeFn;

  try {
    lib = _loadNativeLibrary();
    final openFn = lib.lookupFunction<_SutraOpenNative, _SutraOpenDart>('sutra_open');
    callFn = lib.lookupFunction<_SutraCallNative, _SutraCallDart>('sutra_call');
    freeFn = lib.lookupFunction<_SutraFreeStringNative, _SutraFreeStringDart>(
      'sutra_free_string',
    );
    closeFn = lib.lookupFunction<_SutraCloseNative, _SutraCloseDart>('sutra_close');

    final pathPtr = args.dbPath.toNativeUtf8();
    try {
      handle = openFn(pathPtr);
    } finally {
      calloc.free(pathPtr);
    }

    if (handle == nullptr) {
      args.replyPort.send({'initOk': false, 'error': 'sutra_open returned null for ${args.dbPath}'});
      commandPort.close();
      return;
    }
  } catch (e) {
    args.replyPort.send({'initOk': false, 'error': e.toString()});
    commandPort.close();
    return;
  }

  args.replyPort.send({'initOk': true, 'port': commandPort.sendPort});

  commandPort.listen((dynamic message) {
    if (message is! Map) return;
    final op = message['op'] as String?;
    if (op == 'close') {
      closeFn(handle);
      assert(lib.providesSymbol('sutra_close'));
      commandPort.close();
      return;
    }

    final reqId = message['id'] as int;
    final method = message['method'] as String;
    final encodedPayload = message['payloadJson'] as String;

    final methodPtr = method.toNativeUtf8();
    final payloadPtr = encodedPayload.toNativeUtf8();
    try {
      final rawPtr = callFn(handle, methodPtr, payloadPtr);
      if (rawPtr == nullptr) {
        args.replyPort.send({'id': reqId, 'ok': false, 'error': 'sutra_call returned null'});
        return;
      }
      try {
        final rawJson = rawPtr.toDartString();
        args.replyPort.send({'id': reqId, 'ok': true, 'rawJson': rawJson});
      } finally {
        freeFn(rawPtr);
      }
    } catch (e) {
      args.replyPort.send({'id': reqId, 'ok': false, 'error': e.toString()});
    } finally {
      calloc.free(methodPtr);
      calloc.free(payloadPtr);
    }
  });
}

/// Background-isolate `dart:ffi` binding to Rust `crates/sutra-ffi` (`libsutra_ffi.so` / `sutra_ffi.dll`).
class NativeSutraTransport {
  final Isolate _isolate;
  final ReceivePort _receivePort;
  final SendPort _workerSendPort;
  final Map<int, Completer<dynamic>> _pending = {};
  int _nextId = 1;
  bool _closed = false;

  NativeSutraTransport._(
    this._isolate,
    this._receivePort,
    this._workerSendPort,
  );

  static bool get requiresPersistentStorage =>
      Platform.isAndroid || Platform.isIOS;

  static Future<NativeSutraTransport?> tryOpen() async {
    final dir = await getApplicationDocumentsDirectory();
    final dbPath = '${dir.path}${Platform.pathSeparator}sutra.db';

    final receivePort = ReceivePort();
    final initCompleter = Completer<SendPort?>();
    String? initError;
    NativeSutraTransport? transport;

    final isolate = await Isolate.spawn(
      _ffiWorkerEntry,
      _WorkerInitArgs(receivePort.sendPort, dbPath),
      debugName: 'sutra-ffi-worker',
    );

    receivePort.listen((dynamic msg) {
      if (msg is! Map) return;
      if (msg.containsKey('initOk')) {
        if (msg['initOk'] == true) {
          initCompleter.complete(msg['port'] as SendPort);
        } else {
          initError = msg['error']?.toString() ?? 'Failed to initialize native Sutra engine';
          initCompleter.complete(null);
        }
        return;
      }

      final id = msg['id'] as int?;
      if (id == null || transport == null) return;
      final completer = transport._pending.remove(id);
      if (completer == null || completer.isCompleted) return;

      if (msg['ok'] != true) {
        completer.completeError(Exception(msg['error']?.toString() ?? 'Unknown FFI worker error'));
        return;
      }

      try {
        final decoded = jsonDecode(msg['rawJson'] as String) as Map<String, dynamic>;
        if (decoded['ok'] == true) {
          completer.complete(decoded['data']);
        } else {
          completer.completeError(
            Exception(decoded['error']?.toString() ?? 'Unknown Rust FFI error'),
          );
        }
      } catch (e) {
        completer.completeError(e);
      }
    });

    final sendPort = await initCompleter.future;
    if (sendPort == null) {
      receivePort.close();
      isolate.kill(priority: Isolate.immediate);
      if (requiresPersistentStorage) {
        throw StateError(initError ?? 'Failed to open persistent Sutra SQLite storage');
      }
      return null;
    }

    transport = NativeSutraTransport._(isolate, receivePort, sendPort);
    return transport;
  }

  Future<dynamic> call(String method, Map<String, dynamic> payload) {
    if (_closed) {
      return Future.error(StateError('Sutra FFI handle already closed'));
    }
    // Encode JSON before crossing to the worker isolate so encoding errors never leak native memory.
    final encodedPayload = jsonEncode(payload);
    final id = _nextId++;
    final completer = Completer<dynamic>();
    _pending[id] = completer;
    _workerSendPort.send({
      'op': 'call',
      'id': id,
      'method': method,
      'payloadJson': encodedPayload,
    });
    return completer.future;
  }

  void close() {
    if (!_closed) {
      _closed = true;
      for (final c in _pending.values) {
        if (!c.isCompleted) {
          c.completeError(StateError('Sutra FFI transport closed'));
        }
      }
      _pending.clear();
      _workerSendPort.send({'op': 'close'});
      _receivePort.close();
      _isolate.kill(priority: Isolate.beforeNextEvent);
    }
  }
}
