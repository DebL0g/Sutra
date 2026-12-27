import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../bridge/sutra_bridge.dart';
import '../models/journal_models.dart';
import '../services/biometric_vault_service.dart';
import '../theme/edo_theme.dart';

/// Zero-Knowledge End-to-End Encrypted Sync & Vault Passphrase modal sheet.
class VaultSyncSheet extends StatefulWidget {
  final SutraBridge bridge;
  final VaultSyncStatus initialStatus;
  final InkFontSpec fontSpec;
  final ValueChanged<VaultSyncStatus> onStatusChanged;
  final VoidCallback onSyncedDataChanged;

  const VaultSyncSheet({
    super.key,
    required this.bridge,
    required this.initialStatus,
    required this.fontSpec,
    required this.onStatusChanged,
    required this.onSyncedDataChanged,
  });

  @override
  State<VaultSyncSheet> createState() => _VaultSyncSheetState();
}

class _VaultSyncSheetState extends State<VaultSyncSheet> {
  late VaultSyncStatus _status;
  int _tab = 0; // 0 = Sync, 1 = Vault Passphrase
  String _mode = 'register'; // 'register' | 'login'
  bool _busy = false;
  String? _error;
  String? _info;
  String? _recoveryKey;
  final BiometricVaultService _biometrics = BiometricVaultService();
  bool _biometricSupported = false;
  bool _biometricEnabled = false;
  String? _sessionPassphrase;

  late final TextEditingController _serverCtrl;
  final _handleCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _passphraseCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _status = widget.initialStatus;
    _serverCtrl = TextEditingController(
      text: _status.serverUrl ?? 'https://sutra-sync.sutra-sync-worker.workers.dev',
    );
    if (_status.vaultInitialized && !_status.vaultUnlocked) {
      _tab = 1;
    }
    _checkBiometrics();
  }

  Future<void> _checkBiometrics() async {
    final supported = await _biometrics.isSupported();
    final enabled = await _biometrics.isEnabled();
    if (!mounted) return;
    setState(() {
      _biometricSupported = supported;
      _biometricEnabled = enabled;
    });
  }

  Future<void> _unlockWithBiometrics() async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final saved = await _biometrics.authenticateAndReadPassphrase();
      if (!mounted) return;
      if (saved == null) {
        setState(() => _error = 'Biometric authentication cancelled.');
        return;
      }
      final next = await widget.bridge.unlockVault(saved);
      if (!mounted) return;
      setState(() {
        _status = next;
        _sessionPassphrase = saved;
        _info = 'Vault unlocked via Android Biometrics.';
      });
      widget.onStatusChanged(_status);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void dispose() {
    _sessionPassphrase = null;
    _serverCtrl.dispose();
    _handleCtrl.dispose();
    _passwordCtrl.dispose();
    _passphraseCtrl.dispose();
    super.dispose();
  }

  Future<void> _connectSync() async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final usedPass = _passphraseCtrl.text;
      final res = await widget.bridge.connectSyncAccount(
        serverUrl: _serverCtrl.text,
        accountHandle: _handleCtrl.text,
        accountPassword: _passwordCtrl.text,
        vaultPassphrase: usedPass,
        mode: _mode,
      );
      if (!mounted) return;
      _passwordCtrl.clear();
      _passphraseCtrl.clear();
      setState(() {
        _status = res.status;
        _sessionPassphrase = usedPass;
        _recoveryKey = res.recoveryKey ?? _recoveryKey;
        _info =
            'Encrypted sync linked · Pushed ${res.pushed} · Pulled ${res.applied}';
      });
      widget.onStatusChanged(_status);
      widget.onSyncedDataChanged();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _syncNow() async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final res = await widget.bridge.syncNow();
      if (!mounted) return;
      setState(() {
        _status = res.status;
        _info =
            'Synced · Pushed ${res.pushed} · Applied ${res.applied} (seq #${res.latestSeq})';
      });
      widget.onStatusChanged(_status);
      widget.onSyncedDataChanged();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _setupVault() async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final usedPass = _passphraseCtrl.text;
      final res = await widget.bridge.setupVaultPassphrase(usedPass);
      if (!mounted) return;
      _passphraseCtrl.clear();
      setState(() {
        _status = res.status;
        _sessionPassphrase = usedPass;
        _recoveryKey = res.recoveryKey;
        _info = 'Vault initialized with Argon2id + XChaCha20-Poly1305.';
      });
      widget.onStatusChanged(_status);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _unlockVault({bool useRecoveryKey = false}) async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final usedPass = _passphraseCtrl.text;
      final next = await widget.bridge.unlockVault(
        usedPass,
        useRecoveryKey: useRecoveryKey,
      );
      if (!mounted) return;
      _passphraseCtrl.clear();
      setState(() {
        _status = next;
        _sessionPassphrase = useRecoveryKey ? null : usedPass;
        _info = 'Vault unlocked.';
      });
      widget.onStatusChanged(_status);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _lockVault() async {
    setState(() {
      _busy = true;
      _error = null;
      _info = null;
    });
    try {
      final next = await widget.bridge.lockVault();
      if (!mounted) return;
      _sessionPassphrase = null;
      _passwordCtrl.clear();
      _passphraseCtrl.clear();
      setState(() {
        _status = next;
        _recoveryKey = null;
        _info = 'Vault locked in RAM.';
      });
      widget.onStatusChanged(_status);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<String?> _promptPassphraseForBiometrics() async {
    final ctrl = TextEditingController();
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: EdoColors.washi,
        title: const Text('Confirm Vault Passphrase'),
        content: TextField(
          controller: ctrl,
          obscureText: true,
          autofocus: true,
          decoration: const InputDecoration(
            labelText: 'Vault Passphrase',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
            onPressed: () => Navigator.of(ctx).pop(ctrl.text),
            child: const Text('Confirm'),
          ),
        ],
      ),
    ).whenComplete(ctrl.dispose);
    return result;
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(14, 14, 14, 14 + bottomInset),
        child: SingleChildScrollView(
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: EdoColors.washi,
              border: Border.all(color: EdoColors.sumi, width: 1.8),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Header
                Row(
                  children: [
                    Container(
                      width: 30,
                      height: 30,
                      alignment: Alignment.center,
                      color: EdoColors.vermilion,
                      child: Text(
                        '鎖',
                        style: TextStyle(
                          fontFamily: widget.fontSpec.displayFamily,
                          color: EdoColors.washi,
                          fontSize: 16,
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Encrypted Sync & Vault Lock',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.displayFamily,
                              color: EdoColors.sumi,
                              fontSize: 17,
                            ),
                          ),
                          Text(
                            'ZERO-KNOWLEDGE ARGON2ID + XCHACHA20-POLY1305',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.uiFamily,
                              color: EdoColors.sumiMuted,
                              fontSize: 8.5,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(context).pop(),
                      icon: const Icon(Icons.close, color: EdoColors.sumi),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // Two Tabs
                Row(
                  children: [
                    Expanded(
                      child: _TabPill(
                        label: '雲 Multi-Device Sync',
                        active: _tab == 0,
                        fontFamily: widget.fontSpec.bodyFamily,
                        onTap: () => setState(() => _tab = 0),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _TabPill(
                        label: '鎖 Vault Passphrase',
                        active: _tab == 1,
                        fontFamily: widget.fontSpec.bodyFamily,
                        onTap: () => setState(() => _tab = 1),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                if (_error != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFDE8E6),
                      border: Border.all(color: EdoColors.vermilion),
                    ),
                    child: Text(
                      _error!,
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        color: EdoColors.vermilion,
                        fontSize: 12,
                      ),
                    ),
                  ),

                if (_info != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: EdoColors.washiNote,
                      border: Border.all(color: EdoColors.sumi),
                    ),
                    child: Text(
                      _info!,
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        color: EdoColors.sumi,
                        fontSize: 12,
                      ),
                    ),
                  ),

                if (_recoveryKey != null)
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: EdoColors.sumi,
                      border: Border.all(color: EdoColors.brass),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'ONE-TIME RECOVERY KEY (SAVE OFFLINE)',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.uiFamily,
                            color: EdoColors.lanternAmber,
                            fontSize: 9,
                          ),
                        ),
                        const SizedBox(height: 4),
                        SelectableText(
                          _recoveryKey!,
                          style: TextStyle(
                            fontFamily: widget.fontSpec.uiFamily,
                            color: EdoColors.washi,
                            fontSize: 11,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Align(
                          alignment: Alignment.centerRight,
                          child: OutlinedButton(
                            style: OutlinedButton.styleFrom(
                              foregroundColor: EdoColors.washi,
                              side: const BorderSide(color: EdoColors.brass),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 4,
                              ),
                            ),
                            onPressed: () {
                              Clipboard.setData(
                                ClipboardData(text: _recoveryKey!),
                              );
                            },
                            child: const Text('Copy Key'),
                          ),
                        ),
                      ],
                    ),
                  ),

                if (_tab == 0) _buildSyncTab() else _buildVaultTab(),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildSyncTab() {
    if (_status.syncConnected) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: EdoColors.washiWarm,
              border: Border.all(color: EdoColors.sumi),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Account: ${_status.accountHandle ?? "Linked"}',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.bodyFamily,
                    color: EdoColors.sumi,
                    fontSize: 13,
                  ),
                ),
                Text(
                  'Server: ${_status.serverUrl ?? ""}',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.bodyFamily,
                    color: EdoColors.sumiSoft,
                    fontSize: 11.5,
                  ),
                ),
                Text(
                  'Pending encrypted ops: ${_status.pendingOps} · Cursor #${_status.cursorSeq}',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.bodyFamily,
                    color: EdoColors.sumiSoft,
                    fontSize: 11.5,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: EdoColors.sumi,
                    shape: const RoundedRectangleBorder(),
                  ),
                  onPressed: _busy ? null : _syncNow,
                  child: Text(
                    _busy ? 'Syncing...' : 'Sync Now',
                    style: TextStyle(fontFamily: widget.fontSpec.bodyFamily),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton(
                style: OutlinedButton.styleFrom(
                  foregroundColor: EdoColors.vermilion,
                  side: const BorderSide(color: EdoColors.vermilion),
                  shape: const RoundedRectangleBorder(),
                ),
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() {
                          _busy = true;
                          _error = null;
                        });
                        try {
                          final next = await widget.bridge.disconnectSync();
                          if (!mounted) return;
                          setState(() => _status = next);
                          widget.onStatusChanged(next);
                        } catch (e) {
                          if (!mounted) return;
                          setState(() => _error =
                              e.toString().replaceFirst('Exception: ', ''));
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                child: const Text('Disconnect'),
              ),
            ],
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: _ModeBtn(
                label: 'Create Sync Account',
                active: _mode == 'register',
                fontFamily: widget.fontSpec.bodyFamily,
                onTap: () => setState(() => _mode = 'register'),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              child: _ModeBtn(
                label: 'Sign In (Existing)',
                active: _mode == 'login',
                fontFamily: widget.fontSpec.bodyFamily,
                onTap: () => setState(() => _mode = 'login'),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        _LabeledInput(
          label: 'SUTRA Sync Server URL (10.0.2.2 = PC localhost on emulator)',
          controller: _serverCtrl,
          fontFamily: widget.fontSpec.bodyFamily,
        ),
        const SizedBox(height: 8),
        _LabeledInput(
          label: 'Account Handle / Email',
          controller: _handleCtrl,
          hint: 'you@sutra.ink',
          fontFamily: widget.fontSpec.bodyFamily,
        ),
        const SizedBox(height: 8),
        _LabeledInput(
          label: 'Account Login Password',
          controller: _passwordCtrl,
          hint: '8+ characters',
          obscure: true,
          fontFamily: widget.fontSpec.bodyFamily,
        ),
        const SizedBox(height: 8),
        _LabeledInput(
          label: 'End-to-End Vault Passphrase (Never Sent to Server)',
          controller: _passphraseCtrl,
          hint: 'Encrypts all books, moods & photos on-device',
          obscure: true,
          fontFamily: widget.fontSpec.bodyFamily,
        ),
        const SizedBox(height: 12),
        FilledButton(
          key: const Key('sync_submit_btn'),
          style: FilledButton.styleFrom(
            backgroundColor: EdoColors.sumi,
            padding: const EdgeInsets.symmetric(vertical: 12),
            shape: const RoundedRectangleBorder(),
          ),
          onPressed: _busy ? null : _connectSync,
          child: Text(
            _busy
                ? 'Encrypting & Linking...'
                : (_mode == 'register'
                    ? 'Register & Start Encrypted Sync'
                    : 'Sign In & Pull Encrypted Books'),
            style: TextStyle(fontFamily: widget.fontSpec.bodyFamily),
          ),
        ),
      ],
    );
  }

  Widget _buildVaultTab() {
    if (_status.vaultInitialized && _status.vaultUnlocked) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Your encrypted vault key is unlocked in RAM and automatically zeroized when locked.',
            style: TextStyle(
              fontFamily: widget.fontSpec.bodyFamily,
              color: EdoColors.sumiSoft,
              fontSize: 12.5,
            ),
          ),
          if (_biometricSupported) ...[
            const SizedBox(height: 10),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: EdoColors.washiWarm,
                border: Border.all(color: EdoColors.sumi),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      '指紋 Biometric Quick Unlock (Fingerprint / Face)',
                      style: TextStyle(
                        fontFamily: widget.fontSpec.bodyFamily,
                        color: EdoColors.sumi,
                        fontSize: 12,
                      ),
                    ),
                  ),
                  Switch(
                    value: _biometricEnabled,
                    onChanged: (val) async {
                      if (val) {
                        var secret = _sessionPassphrase ?? _passphraseCtrl.text;
                        if (secret.trim().isEmpty) {
                          final entered = await _promptPassphraseForBiometrics();
                          if (!mounted || entered == null || entered.trim().isEmpty) {
                            return;
                          }
                          try {
                            await widget.bridge.unlockVault(entered);
                            secret = entered;
                          } catch (e) {
                            if (mounted) {
                              setState(() => _error =
                                  e.toString().replaceFirst('Exception: ', ''));
                            }
                            return;
                          }
                        }
                        final ok = await _biometrics.enableWithPassphrase(secret);
                        if (mounted) {
                          setState(() {
                            _biometricEnabled = ok;
                            if (ok) _info = 'Biometric quick unlock enabled.';
                          });
                        }
                      } else {
                        await _biometrics.disable();
                        if (mounted) {
                          setState(() {
                            _biometricEnabled = false;
                            _info = 'Biometric quick unlock disabled.';
                          });
                        }
                      }
                    },
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          FilledButton(
            key: const Key('vault_lock_now_btn'),
            style: FilledButton.styleFrom(
              backgroundColor: EdoColors.vermilion,
              shape: const RoundedRectangleBorder(),
            ),
            onPressed: _lockVault,
            child: const Text('鎖 Lock Vault Now'),
          ),
        ],
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_status.vaultInitialized && _biometricEnabled) ...[
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: EdoColors.indigoSilk,
              padding: const EdgeInsets.symmetric(vertical: 12),
              shape: const RoundedRectangleBorder(),
            ),
            onPressed: _busy ? null : _unlockWithBiometrics,
            child: Text(
              '指紋 Unlock with Fingerprint / Face',
              style: TextStyle(fontFamily: widget.fontSpec.bodyFamily),
            ),
          ),
          const SizedBox(height: 10),
        ],
        _LabeledInput(
          label: _status.vaultInitialized
              ? 'Enter Vault Passphrase to Unlock'
              : 'Create Local Vault Passphrase (8+ chars)',
          controller: _passphraseCtrl,
          obscure: true,
          fontFamily: widget.fontSpec.bodyFamily,
        ),
        const SizedBox(height: 12),
        FilledButton(
          key: const Key('vault_submit_btn'),
          style: FilledButton.styleFrom(
            backgroundColor: EdoColors.sumi,
            padding: const EdgeInsets.symmetric(vertical: 12),
            shape: const RoundedRectangleBorder(),
          ),
          onPressed: _busy
              ? null
              : (_status.vaultInitialized ? _unlockVault : _setupVault),
          child: Text(
            _status.vaultInitialized
                ? 'Unlock Vault'
                : 'Initialize Passphrase Vault',
            style: TextStyle(fontFamily: widget.fontSpec.bodyFamily),
          ),
        ),
      ],
    );
  }
}

class _TabPill extends StatelessWidget {
  final String label;
  final bool active;
  final String fontFamily;
  final VoidCallback onTap;

  const _TabPill({
    required this.label,
    required this.active,
    required this.fontFamily,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: active ? EdoColors.sumi : EdoColors.washi,
          border: Border.all(color: EdoColors.sumi),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontFamily: fontFamily,
            color: active ? EdoColors.washi : EdoColors.sumi,
            fontSize: 12,
          ),
        ),
      ),
    );
  }
}

class _ModeBtn extends StatelessWidget {
  final String label;
  final bool active;
  final String fontFamily;
  final VoidCallback onTap;

  const _ModeBtn({
    required this.label,
    required this.active,
    required this.fontFamily,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 7),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: active ? const Color(0xFFF5E6E1) : EdoColors.washiWarm,
          border: Border.all(
            color: active ? EdoColors.vermilion : EdoColors.washiLine,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontFamily: fontFamily,
            color: active ? EdoColors.vermilion : EdoColors.sumiSoft,
            fontSize: 11.5,
          ),
        ),
      ),
    );
  }
}

class _LabeledInput extends StatelessWidget {
  final String label;
  final TextEditingController controller;
  final String? hint;
  final bool obscure;
  final String fontFamily;

  const _LabeledInput({
    required this.label,
    required this.controller,
    this.hint,
    this.obscure = false,
    required this.fontFamily,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            fontFamily: fontFamily,
            color: EdoColors.sumiSoft,
            fontSize: 11,
          ),
        ),
        const SizedBox(height: 4),
        TextField(
          controller: controller,
          obscureText: obscure,
          style: TextStyle(
            fontFamily: fontFamily,
            color: EdoColors.sumi,
            fontSize: 13,
          ),
          decoration: InputDecoration(
            hintText: hint,
            isDense: true,
            filled: true,
            fillColor: Colors.white,
            contentPadding:
                const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
            border: const OutlineInputBorder(
              borderRadius: BorderRadius.zero,
              borderSide: BorderSide(color: EdoColors.sumi),
            ),
          ),
        ),
      ],
    );
  }
}
