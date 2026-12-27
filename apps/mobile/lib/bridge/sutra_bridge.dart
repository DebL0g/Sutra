import '../models/journal_models.dart';
import 'sutra_ffi_stub.dart'
    if (dart.library.ffi) 'sutra_ffi_native.dart';

/// Unified mobile bridge: calls native Rust `sutra-ffi` (`sutra-core` SQLite + Argon2id + XChaCha20)
/// on Android/Windows, with an instant in-memory fallback for Flutter Web previews & widget tests.
class SutraBridge {
  NativeSutraTransport? _native;
  bool _initialized = false;

  late List<SutraBook> _books;
  late Map<String, List<SpreadBundle>> _entriesByBook;
  String? _mockPassphrase;
  VaultSyncStatus _mockStatus = VaultSyncStatus.empty;
  int _idSeq = 100;

  bool get isNativeRust => _native != null;

  Future<void> init({bool forcePreview = false}) async {
    if (_initialized) return;
    _seedFallbackState();
    if (!forcePreview) {
      _native = await NativeSutraTransport.tryOpen();
    }
    _initialized = true;
  }

  void _seedFallbackState() {
    _books = const [
      SutraBook(
        id: 'book-daily',
        title: 'Daily Chronicle',
        subtitle: 'Ink & Quiet Reflection',
        theme: 'washi_ink',
        coverFabric: 'indigo_cloth',
        sealInscription: '経',
        sortOrder: 0,
      ),
      SutraBook(
        id: 'book-andon',
        title: 'Andon Evening Scroll',
        subtitle: 'Candlelit Nocturnes & Dreams',
        theme: 'midnight_obsidian',
        coverFabric: 'raw_hemp',
        sealInscription: '夢',
        sortOrder: 1,
      ),
      SutraBook(
        id: 'book-unsent',
        title: 'Unsent Letters',
        subtitle: 'Things Spoken Only to Paper',
        theme: 'bamboo_scroll',
        coverFabric: 'vermilion_brocade',
        sealInscription: '心',
        sortOrder: 2,
      ),
    ];

    final now = DateTime.now();
    String dayOffset(int daysAgo) {
      final d = now.subtract(Duration(days: daysAgo));
      final m = d.month.toString().padLeft(2, '0');
      final day = d.day.toString().padLeft(2, '0');
      return '${d.year}-$m-$day';
    }

    final eOlder1 = SpreadEntry(
      id: 'entry-0a',
      bookId: 'book-daily',
      entryDate: dayOffset(5),
      title: 'Cedar Mist on the Morning Walk',
      dayNarrative: 'Cool air, crisp light along the cedar ridge before the city woke up.',
      truthNarrative: 'Felt clear-headed and unhurried for the first time all week.',
      emotions: const [EmotionWeight(kind: 'joy', intensity: 82)],
      tags: const ['grateful', 'inspired'],
      isBookmarked: false,
      rawJson: const {},
    );

    final eOlder2 = SpreadEntry(
      id: 'entry-0b',
      bookId: 'book-daily',
      entryDate: dayOffset(3),
      title: 'Overcast Train Window',
      dayNarrative: 'Watched drizzle streak across the glass while listening to lo-fi koto.',
      truthNarrative: 'Tired in my bones, yet strangely comforted by the rain.',
      emotions: const [EmotionWeight(kind: 'exhaustion', intensity: 74)],
      tags: const ['cozy'],
      isBookmarked: false,
      rawJson: const {},
    );

    final e1 = SpreadEntry(
      id: 'entry-1',
      bookId: 'book-daily',
      entryDate: dayOffset(1),
      title: 'First Rain Against the Paper Screen',
      dayNarrative:
          'Brewed roasted hojicha early in the morning and listened to rain gather along the eaves. Sketched quiet plans for a pocket Edo journal that syncs cleanly across devices.',
      truthNarrative:
          'Beneath the surface calm, I noticed how much lighter my chest felt once I stopped rushing the afternoon. Some days do not need an achievement to matter.',
      emotions: const [
        EmotionWeight(kind: 'serenity', intensity: 76),
        EmotionWeight(kind: 'melancholy', intensity: 42),
      ],
      tags: const ['cozy', 'grateful'],
      isBookmarked: true,
      rawJson: const {},
    );

    final e2 = SpreadEntry(
      id: 'entry-2',
      bookId: 'book-daily',
      entryDate: dayOffset(0),
      title: 'Plum Blossoms at Dusk',
      dayNarrative:
          'Opened a fresh thread-bound volume on mobile today. Walked past the courtyard wall as dusk settled into deep indigo and winter plum buds caught the last warm light.',
      truthNarrative:
          'Honestly? A mix of quiet hope and tired determination. Writing both sides down—what happened and how it actually felt—makes the day feel whole.',
      emotions: const [
        EmotionWeight(kind: 'gratitude', intensity: 80),
        EmotionWeight(kind: 'quiet_hope', intensity: 64),
      ],
      tags: const ['grateful', 'cozy', 'inspired'],
      isBookmarked: false,
      rawJson: const {},
    );

    final dreamEntry = SpreadEntry(
      id: 'entry-3',
      bookId: 'book-andon',
      entryDate: dayOffset(2),
      title: 'Koi Beneath Thin Ice',
      dayNarrative:
          'Dreamed of a silent courtyard pond lit only by red paper lanterns drifting above dark water.',
      truthNarrative:
          'Woke up carrying a strange wonder that lingered for an hour—like remembering a place I have never visited.',
      emotions: const [EmotionWeight(kind: 'serenity', intensity: 84)],
      tags: const ['inspired'],
      isBookmarked: false,
      rawJson: const {},
    );

    final nextYear = now.toUtc().add(const Duration(days: 365)).toIso8601String();
    final capsuleEntry = SpreadEntry(
      id: 'entry-capsule',
      bookId: 'book-unsent',
      entryDate: dayOffset(0),
      title: 'Letter to Next Winter',
      dayNarrative:
          'Sealed until next winter — remember how quietly hopeful tonight felt.',
      truthNarrative:
          'Keep making things with soul and patience.',
      emotions: const [EmotionWeight(kind: 'quiet_hope', intensity: 88)],
      tags: const ['grateful'],
      isBookmarked: true,
      timeCapsuleUnlockAt: nextYear,
      rawJson: const {},
    );

    _entriesByBook = {
      'book-daily': [
        SpreadBundle(entry: eOlder1, attachments: const []),
        SpreadBundle(entry: eOlder2, attachments: const []),
        SpreadBundle(entry: e1, attachments: const []),
        SpreadBundle(
          entry: e2,
          attachments: const [
            SutraAttachment(
              id: 'photo-1',
              entryId: 'entry-2',
              kind: 'photo_ascii_polaroid',
              side: 'left_day',
              title: 'Evening tea · ASCII Photo',
              blobRef: 'crimson_cat',
              asciiPayload: 'polaroid',
            ),
            SutraAttachment(
              id: 'voice-1',
              entryId: 'entry-2',
              kind: 'voice_memo',
              side: 'left_day',
              title: 'Courtyard rain voice memo',
              durationMs: 24000,
            ),
            SutraAttachment(
              id: 'note-1',
              entryId: 'entry-2',
              kind: 'margin_note',
              side: 'left_day',
              title: 'ochre',
              asciiPayload:
                  'Note to self: steep hojicha for only 45 seconds next time.',
            ),
          ],
        ),
      ],
      'book-andon': [
        SpreadBundle(entry: dreamEntry, attachments: const []),
      ],
      'book-unsent': [
        SpreadBundle(entry: capsuleEntry, attachments: const []),
      ],
    };
  }

  Future<List<SutraBook>> listBooks() async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('list_books', {}) as List<dynamic>;
      return raw
          .map((e) => SutraBook.fromJson(e as Map<String, dynamic>))
          .toList();
    }
    return List<SutraBook>.from(_books);
  }

  Future<SutraBook> createBook({
    required String title,
    required String subtitle,
    String theme = 'washi_ink',
    String coverFabric = 'indigo_cloth',
    String seal = '書',
  }) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('create_book', {
        'title': title,
        'subtitle': subtitle,
        'theme': theme,
        'cover_fabric': coverFabric,
        'seal_inscription': seal,
      }) as Map<String, dynamic>;
      return SutraBook.fromJson(raw);
    }
    final book = SutraBook(
      id: 'book-${++_idSeq}',
      title: title.trim().isEmpty ? 'Untitled Volume' : title.trim(),
      subtitle: subtitle.trim(),
      theme: theme,
      coverFabric: coverFabric,
      sealInscription: seal.trim().isEmpty ? '書' : seal.trim(),
      sortOrder: _books.length,
    );
    _books = [..._books, book];
    _entriesByBook[book.id] = [
      SpreadBundle(
        entry: SpreadEntry(
          id: 'entry-${++_idSeq}',
          bookId: book.id,
          entryDate: _todayIso(),
          title: '',
          dayNarrative: '',
          truthNarrative: '',
          emotions: const [EmotionWeight(kind: 'serenity', intensity: 70)],
          tags: const [],
          isBookmarked: false,
          rawJson: const {},
        ),
        attachments: const [],
      ),
    ];
    return book;
  }

  Future<List<SpreadBundle>> listEntries(String bookId) async {
    await init();
    if (_native != null) {
      final raw =
          await _native!.call('list_entries', {'book_id': bookId}) as List<dynamic>;
      return raw
          .map((e) => SpreadBundle.fromJson(e as Map<String, dynamic>))
          .toList();
    }
    return List<SpreadBundle>.from(_entriesByBook[bookId] ?? const []);
  }

  Future<List<CalendarEntryItem>> listAllCalendarEntries() async {
    final books = await listBooks();
    final items = <CalendarEntryItem>[];
    for (final book in books) {
      final entries = await listEntries(book.id);
      for (final bundle in entries) {
        if (bundle.entry.burnedAt == null) {
          items.add(CalendarEntryItem(book: book, bundle: bundle));
        }
      }
    }
    return items;
  }

  Future<SpreadBundle> createEntry(String bookId, {String? entryDate}) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('create_entry', {
        'book_id': bookId,
        'entry_date': ?entryDate,
      }) as Map<String, dynamic>;
      return SpreadBundle.fromJson(raw);
    }
    final bundle = SpreadBundle(
      entry: SpreadEntry(
        id: 'entry-${++_idSeq}',
        bookId: bookId,
        entryDate: entryDate ?? _todayIso(),
        title: '',
        dayNarrative: '',
        truthNarrative: '',
        emotions: const [EmotionWeight(kind: 'serenity', intensity: 70)],
        tags: const [],
        isBookmarked: false,
        rawJson: const {},
      ),
      attachments: const [],
    );
    _entriesByBook[bookId] = [...(_entriesByBook[bookId] ?? const []), bundle];
    return bundle;
  }

  Future<SpreadBundle> createTimeCapsule({
    required String bookId,
    required String title,
    required String body,
    required int daysAhead,
  }) async {
    final created = await createEntry(bookId);
    final unlockAt = DateTime.now()
        .toUtc()
        .add(Duration(days: daysAhead.clamp(1, 3650)))
        .toIso8601String();
    final sealed = created.entry.copyWith(
      title: title.trim().isEmpty ? 'Sealed Future Letter' : title.trim(),
      dayNarrative: body.trim(),
      timeCapsuleUnlockAt: unlockAt,
      isBookmarked: true,
    );
    return saveEntry(sealed);
  }

  Future<SpreadBundle> saveEntry(SpreadEntry entry) async {
    await init();
    if (_native != null) {
      final raw =
          await _native!.call('save_entry', entry.toJson()) as Map<String, dynamic>;
      return SpreadBundle.fromJson(raw);
    }
    final list =
        List<SpreadBundle>.from(_entriesByBook[entry.bookId] ?? const []);
    final idx = list.indexWhere((b) => b.entry.id == entry.id);
    if (idx >= 0) {
      final updated = list[idx].copyWith(entry: entry);
      list[idx] = updated;
      _entriesByBook[entry.bookId] = list;
      return updated;
    }
    final added = SpreadBundle(entry: entry, attachments: const []);
    list.add(added);
    _entriesByBook[entry.bookId] = list;
    return added;
  }

  Future<List<SearchHit>> searchEntries(String query) async {
    await init();
    final q = query.trim();
    if (q.isEmpty) return const [];
    if (_native != null) {
      final raw = await _native!.call('search_entries', {'query': q, 'limit': 25})
          as List<dynamic>;
      return raw
          .map((e) => SearchHit.fromJson(e as Map<String, dynamic>))
          .toList();
    }
    final needle = q.toLowerCase();
    final hits = <SearchHit>[];
    for (final entryList in _entriesByBook.values) {
      for (final b in entryList) {
        if (b.entry.isSealedCapsule || b.entry.burnedAt != null) continue;
        final haystack =
            '${b.entry.title} ${b.entry.dayNarrative} ${b.entry.truthNarrative} ${b.entry.tags.join(' ')}'
                .toLowerCase();
        if (haystack.contains(needle)) {
          final snippet = b.entry.dayNarrative.isNotEmpty
              ? b.entry.dayNarrative
              : b.entry.truthNarrative;
          hits.add(
            SearchHit(
              entryId: b.entry.id,
              bookId: b.entry.bookId,
              entryDate: b.entry.entryDate,
              title: b.entry.title.isEmpty ? 'Untitled Leaf' : b.entry.title,
              snippet: snippet.length > 96
                  ? '${snippet.substring(0, 96)}…'
                  : snippet,
            ),
          );
        }
      }
    }
    return hits;
  }

  Future<bool> burnEntry(String entryId, String bookId,
      {bool hardWipe = true}) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('burn_entry', {
        'entry_id': entryId,
        'hard_wipe': hardWipe,
      }) as Map<String, dynamic>;
      return raw['burned'] == true;
    }
    final list = List<SpreadBundle>.from(_entriesByBook[bookId] ?? const []);
    list.removeWhere((b) => b.entry.id == entryId);
    _entriesByBook[bookId] = list;
    return true;
  }

  Future<SutraAttachment> addNoteSlip(
      String entryId, String bookId, String text) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('add_attachment', {
        'entry_id': entryId,
        'kind': 'margin_note',
        'side': 'left_day',
        'title': 'ochre',
        'ascii_payload': text,
      }) as Map<String, dynamic>;
      return SutraAttachment.fromJson(raw);
    }
    final att = SutraAttachment(
      id: 'note-${++_idSeq}',
      entryId: entryId,
      kind: 'margin_note',
      side: 'left_day',
      title: 'ochre',
      asciiPayload: text,
    );
    _appendFallbackAttachment(bookId, entryId, att);
    return att;
  }

  Future<SutraAttachment> addPhotoMemory({
    required String entryId,
    required String bookId,
    required String caption,
    required String blobRef,
    String? asciiPayload,
  }) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('add_attachment', {
        'entry_id': entryId,
        'kind': 'photo_ascii_polaroid',
        'side': 'left_day',
        'title': caption,
        'blob_ref': blobRef,
        'ascii_payload': ?asciiPayload,
      }) as Map<String, dynamic>;
      return SutraAttachment.fromJson(raw);
    }
    final att = SutraAttachment(
      id: 'photo-${++_idSeq}',
      entryId: entryId,
      kind: 'photo_ascii_polaroid',
      side: 'left_day',
      title: caption,
      blobRef: blobRef,
      asciiPayload: asciiPayload,
    );
    _appendFallbackAttachment(bookId, entryId, att);
    return att;
  }

  Future<String?> renderPhotoAscii(String imageBase64, {int width = 58}) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('render_photo_ascii', {
        'image_base64': imageBase64,
        'width': width,
      }) as Map<String, dynamic>;
      final lines = (raw['lines'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList();
      return lines.isEmpty ? null : lines.join('\n');
    }
    return null;
  }

  Future<SutraAttachment> addVoiceMemo({
    required String entryId,
    required String bookId,
    required String title,
    required int durationMs,
    String? audioDataUri,
  }) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('add_attachment', {
        'entry_id': entryId,
        'kind': 'voice_memo',
        'side': 'left_day',
        'title': title,
        'blob_ref': ?audioDataUri,
        'duration_ms': durationMs,
      }) as Map<String, dynamic>;
      return SutraAttachment.fromJson(raw);
    }
    final att = SutraAttachment(
      id: 'voice-${++_idSeq}',
      entryId: entryId,
      kind: 'voice_memo',
      side: 'left_day',
      title: title,
      blobRef: audioDataUri,
      durationMs: durationMs,
    );
    _appendFallbackAttachment(bookId, entryId, att);
    return att;
  }

  void _appendFallbackAttachment(
      String bookId, String entryId, SutraAttachment att) {
    final list = List<SpreadBundle>.from(_entriesByBook[bookId] ?? const []);
    final idx = list.indexWhere((b) => b.entry.id == entryId);
    if (idx >= 0) {
      list[idx] =
          list[idx].copyWith(attachments: [...list[idx].attachments, att]);
      _entriesByBook[bookId] = list;
    }
  }

  Future<void> deleteAttachment(
      String attachmentId, String entryId, String bookId) async {
    await init();
    if (_native != null) {
      await _native!.call('delete_attachment', {'attachment_id': attachmentId});
      return;
    }
    final list = List<SpreadBundle>.from(_entriesByBook[bookId] ?? const []);
    final idx = list.indexWhere((b) => b.entry.id == entryId);
    if (idx >= 0) {
      list[idx] = list[idx].copyWith(
        attachments:
            list[idx].attachments.where((a) => a.id != attachmentId).toList(),
      );
      _entriesByBook[bookId] = list;
    }
  }

  Future<VaultSyncStatus> getVaultStatus() async {
    await init();
    if (_native != null) {
      final raw =
          await _native!.call('get_vault_and_sync_status', {}) as Map<String, dynamic>;
      return VaultSyncStatus.fromJson(raw);
    }
    return _mockStatus;
  }

  Future<String?> getSyncWsUrl() async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('get_sync_ws_url', {});
      return raw as String?;
    }
    return null;
  }

  Future<({String recoveryKey, VaultSyncStatus status})> setupVaultPassphrase(
    String passphrase,
  ) async {
    await init();
    if (_native != null) {
      final raw = await _native!
              .call('setup_vault_passphrase', {'passphrase': passphrase})
          as Map<String, dynamic>;
      return (
        recoveryKey: raw['recovery_key'] as String,
        status:
            VaultSyncStatus.fromJson(raw['status'] as Map<String, dynamic>),
      );
    }
    if (passphrase.trim().length < 8) {
      throw Exception('Vault passphrase must be at least 8 characters');
    }
    _mockPassphrase = passphrase;
    _mockStatus = VaultSyncStatus(
      vaultInitialized: true,
      vaultUnlocked: true,
      syncConnected: _mockStatus.syncConnected,
      serverUrl: _mockStatus.serverUrl,
      accountHandle: _mockStatus.accountHandle,
      deviceId: _mockStatus.deviceId ?? 'android-preview-01',
      pendingOps: _mockStatus.pendingOps,
      cursorSeq: _mockStatus.cursorSeq,
      lastSyncAt: _mockStatus.lastSyncAt,
    );
    return (
      recoveryKey: 'SUTRA-A7F2-9C4D-E18B-3K6M-5P9Q-2R8T-7W4X',
      status: _mockStatus,
    );
  }

  Future<VaultSyncStatus> unlockVault(
    String passphrase, {
    bool useRecoveryKey = false,
  }) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('unlock_vault', {
        'passphrase': passphrase,
        'use_recovery_key': useRecoveryKey,
      }) as Map<String, dynamic>;
      return VaultSyncStatus.fromJson(raw);
    }
    if (!useRecoveryKey &&
        _mockPassphrase != null &&
        passphrase != _mockPassphrase) {
      throw Exception('Incorrect vault passphrase');
    }
    _mockStatus = VaultSyncStatus(
      vaultInitialized: true,
      vaultUnlocked: true,
      syncConnected: _mockStatus.syncConnected,
      serverUrl: _mockStatus.serverUrl,
      accountHandle: _mockStatus.accountHandle,
      deviceId: _mockStatus.deviceId,
      pendingOps: _mockStatus.pendingOps,
      cursorSeq: _mockStatus.cursorSeq,
      lastSyncAt: _mockStatus.lastSyncAt,
    );
    return _mockStatus;
  }

  Future<VaultSyncStatus> lockVault() async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('lock_vault', {}) as Map<String, dynamic>;
      return VaultSyncStatus.fromJson(raw);
    }
    _mockStatus = VaultSyncStatus(
      vaultInitialized: _mockStatus.vaultInitialized,
      vaultUnlocked: false,
      syncConnected: _mockStatus.syncConnected,
      serverUrl: _mockStatus.serverUrl,
      accountHandle: _mockStatus.accountHandle,
      deviceId: _mockStatus.deviceId,
      pendingOps: _mockStatus.pendingOps,
      cursorSeq: _mockStatus.cursorSeq,
      lastSyncAt: _mockStatus.lastSyncAt,
    );
    return _mockStatus;
  }

  Future<SyncConnectResult> connectSyncAccount({
    required String serverUrl,
    required String accountHandle,
    required String accountPassword,
    required String vaultPassphrase,
    required String mode,
    String deviceName = 'SUTRA Android',
  }) async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('connect_sync_account', {
        'server_url': serverUrl,
        'account_handle': accountHandle,
        'account_password': accountPassword,
        'vault_passphrase': vaultPassphrase,
        'mode': mode,
        'device_name': deviceName,
      }) as Map<String, dynamic>;
      return SyncConnectResult.fromJson(raw);
    }
    if (accountHandle.trim().length < 3 ||
        accountPassword.trim().length < 8 ||
        vaultPassphrase.trim().length < 8) {
      throw Exception(
        'Handle (3+), password (8+), and vault passphrase (8+) are required',
      );
    }
    _mockPassphrase = vaultPassphrase;
    _mockStatus = VaultSyncStatus(
      vaultInitialized: true,
      vaultUnlocked: true,
      syncConnected: true,
      serverUrl: serverUrl.trim(),
      accountHandle: accountHandle.trim(),
      deviceId: 'android-preview-01',
      pendingOps: 0,
      cursorSeq: 5,
      lastSyncAt: DateTime.now().toUtc().toIso8601String(),
    );
    return SyncConnectResult(
      status: _mockStatus,
      recoveryKey: mode == 'register'
          ? 'SUTRA-A7F2-9C4D-E18B-3K6M-5P9Q-2R8T-7W4X'
          : null,
      pushed: mode == 'register' ? 5 : 0,
      applied: mode == 'login' ? 5 : 0,
    );
  }

  Future<SyncRunResult> syncNow() async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('sync_now', {}) as Map<String, dynamic>;
      return SyncRunResult.fromJson(raw);
    }
    _mockStatus = VaultSyncStatus(
      vaultInitialized: _mockStatus.vaultInitialized,
      vaultUnlocked: _mockStatus.vaultUnlocked,
      syncConnected: _mockStatus.syncConnected,
      serverUrl: _mockStatus.serverUrl,
      accountHandle: _mockStatus.accountHandle,
      deviceId: _mockStatus.deviceId,
      pendingOps: 0,
      cursorSeq: _mockStatus.cursorSeq + 1,
      lastSyncAt: DateTime.now().toUtc().toIso8601String(),
    );
    return SyncRunResult(
      pushed: 0,
      pulled: 0,
      applied: 0,
      latestSeq: _mockStatus.cursorSeq,
      status: _mockStatus,
    );
  }

  Future<VaultSyncStatus> disconnectSync() async {
    await init();
    if (_native != null) {
      final raw = await _native!.call('disconnect_sync', {}) as Map<String, dynamic>;
      return VaultSyncStatus.fromJson(raw);
    }
    _mockStatus = VaultSyncStatus(
      vaultInitialized: _mockStatus.vaultInitialized,
      vaultUnlocked: _mockStatus.vaultUnlocked,
      syncConnected: false,
      pendingOps: 0,
      cursorSeq: 0,
    );
    return _mockStatus;
  }

  void dispose() {
    _native?.close();
    _native = null;
  }

  static String _todayIso() {
    final now = DateTime.now();
    final m = now.month.toString().padLeft(2, '0');
    final d = now.day.toString().padLeft(2, '0');
    return '${now.year}-$m-$d';
  }
}
