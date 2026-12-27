import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';

/// Hardware-backed biometric quick-unlock for SUTRA's Argon2id vault on Android.
/// Stores the user's vault passphrase in Android Keystore via [FlutterSecureStorage]
/// only when the user explicitly opts in, gated by [LocalAuthentication].
class BiometricVaultService {
  static const _keyPassphrase = 'sutra_biometric_vault_passphrase_v1';
  static const _keyEnabled = 'sutra_biometric_vault_enabled_v1';

  final LocalAuthentication _auth = LocalAuthentication();
  final FlutterSecureStorage _storage = const FlutterSecureStorage();

  Future<bool> isSupported() async {
    if (kIsWeb) return false;
    try {
      final supported = await _auth.isDeviceSupported();
      final canCheck = await _auth.canCheckBiometrics;
      if (!supported || !canCheck) return false;
      final enrolled = await _auth.getAvailableBiometrics();
      return enrolled.isNotEmpty;
    } catch (_) {
      return false;
    }
  }

  Future<bool> isEnabled() async {
    if (kIsWeb) return false;
    try {
      final flag = await _storage.read(key: _keyEnabled);
      final saved = await _storage.read(key: _keyPassphrase);
      return flag == 'true' && saved != null && saved.isNotEmpty;
    } catch (_) {
      return false;
    }
  }

  Future<bool> enableWithPassphrase(String passphrase) async {
    if (kIsWeb || passphrase.trim().isEmpty) return false;
    try {
      final ok = await _auth.authenticate(
        localizedReason: 'Confirm biometrics to enable quick SUTRA vault unlock',
        options: const AuthenticationOptions(biometricOnly: true),
      );
      if (!ok) return false;
      await _storage.write(key: _keyPassphrase, value: passphrase);
      await _storage.write(key: _keyEnabled, value: 'true');
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> disable() async {
    if (kIsWeb) return;
    try {
      await _storage.delete(key: _keyPassphrase);
      await _storage.delete(key: _keyEnabled);
    } catch (_) {
      // Ignore missing plugin on web/tests.
    }
  }

  Future<String?> authenticateAndReadPassphrase() async {
    if (kIsWeb) return null;
    try {
      final ok = await _auth.authenticate(
        localizedReason: 'Unlock your encrypted SUTRA journal vault',
        options: const AuthenticationOptions(biometricOnly: true),
      );
      if (!ok) return null;
      return await _storage.read(key: _keyPassphrase);
    } catch (_) {
      return null;
    }
  }
}
