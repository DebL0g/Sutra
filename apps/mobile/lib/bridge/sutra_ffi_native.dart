import 'dart:convert';
import 'dart:ffi';
import 'dart:io';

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

/// Native `dart:ffi` binding to Rust `crates/sutra-ffi` (`libsutra_ffi.so` / `sutra_ffi.dll`).
class NativeSutraTransport {
  final DynamicLibrary _lib;
  final Pointer<Void> _handle;
  final _SutraCallDart _call;
  final _SutraFreeStringDart _freeString;
  final _SutraCloseDart _close;
  bool _closed = false;

  NativeSutraTransport._(
    this._lib,
    this._handle,
    this._call,
    this._freeString,
    this._close,
  );

  static Future<NativeSutraTransport?> tryOpen() async {
    try {
      final lib = _loadLibrary();
      final openFn = lib.lookupFunction<_SutraOpenNative, _SutraOpenDart>('sutra_open');
      final callFn = lib.lookupFunction<_SutraCallNative, _SutraCallDart>('sutra_call');
      final freeFn = lib.lookupFunction<_SutraFreeStringNative, _SutraFreeStringDart>(
        'sutra_free_string',
      );
      final closeFn = lib.lookupFunction<_SutraCloseNative, _SutraCloseDart>('sutra_close');

      String dbPath = ':memory:';
      try {
        final dir = await getApplicationDocumentsDirectory();
        dbPath = '${dir.path}${Platform.pathSeparator}sutra.db';
      } catch (_) {
        dbPath = ':memory:';
      }

      final pathPtr = dbPath.toNativeUtf8();
      final handle = openFn(pathPtr);
      calloc.free(pathPtr);
      if (handle == nullptr) {
        return null;
      }
      return NativeSutraTransport._(lib, handle, callFn, freeFn, closeFn);
    } catch (_) {
      return null;
    }
  }

  static DynamicLibrary _loadLibrary() {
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

  dynamic call(String method, Map<String, dynamic> payload) {
    if (_closed) {
      throw StateError('Sutra FFI handle already closed');
    }
    final methodPtr = method.toNativeUtf8();
    final payloadPtr = jsonEncode(payload).toNativeUtf8();
    try {
      final rawPtr = _call(_handle, methodPtr, payloadPtr);
      if (rawPtr == nullptr) {
        throw StateError('sutra_call returned null');
      }
      try {
        final decoded = jsonDecode(rawPtr.toDartString()) as Map<String, dynamic>;
        if (decoded['ok'] == true) {
          return decoded['data'];
        }
        throw Exception(decoded['error']?.toString() ?? 'Unknown Rust FFI error');
      } finally {
        _freeString(rawPtr);
      }
    } finally {
      calloc.free(methodPtr);
      calloc.free(payloadPtr);
    }
  }

  void close() {
    if (!_closed) {
      _closed = true;
      _close(_handle);
      // Keep _lib referenced for lifetime of transport.
      assert(_lib.providesSymbol('sutra_close'));
    }
  }
}
