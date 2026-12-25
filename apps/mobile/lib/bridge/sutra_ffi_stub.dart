/// Web / non-FFI stub transport (returns null so `SutraBridge` seamlessly runs in preview/test mode).
class NativeSutraTransport {
  static Future<NativeSutraTransport?> tryOpen() async => null;

  dynamic call(String method, Map<String, dynamic> payload) {
    throw UnsupportedError('FFI is not available on Flutter Web');
  }

  void close() {}
}
