/// Web / non-FFI stub transport (returns null so `SutraBridge` runs in preview/test mode).
class NativeSutraTransport {
  static bool get requiresPersistentStorage => false;

  static Future<NativeSutraTransport?> tryOpen() async => null;

  Future<dynamic> call(String method, Map<String, dynamic> payload) async {
    throw UnsupportedError('FFI is not available on Flutter Web');
  }

  void close() {}
}
