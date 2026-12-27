import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'bridge/sutra_bridge.dart';
import 'data/edo_art_catalog.dart';
import 'models/journal_models.dart';
import 'services/live_sync_service.dart';
import 'theme/edo_theme.dart';
import 'widgets/burn_ritual_sheet.dart';
import 'widgets/chigaidana_shelf_view.dart';
import 'widgets/edo_cover_view.dart';
import 'widgets/edo_journal_view.dart';
import 'widgets/hd2d_atmosphere.dart';
import 'widgets/koyomi_calendar_view.dart';
import 'widgets/vault_sync_sheet.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const SutraMobileApp());
}

enum SutraScreenMode { cover, journal, shelf, koyomi }

class SutraMobileApp extends StatelessWidget {
  final SutraBridge? bridge;
  final bool animateAtmosphere;

  const SutraMobileApp({
    super.key,
    this.bridge,
    this.animateAtmosphere = true,
  });

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SUTRA · 経',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: EdoColors.vermilion,
          surface: EdoColors.washi,
        ),
        scaffoldBackgroundColor: EdoColors.duskBg,
      ),
      home: SutraHomeScreen(
        bridge: bridge,
        animateAtmosphere: animateAtmosphere,
      ),
    );
  }
}

class SutraHomeScreen extends StatefulWidget {
  final SutraBridge? bridge;
  final bool animateAtmosphere;

  const SutraHomeScreen({
    super.key,
    this.bridge,
    this.animateAtmosphere = true,
  });

  @override
  State<SutraHomeScreen> createState() => _SutraHomeScreenState();
}

class _SutraHomeScreenState extends State<SutraHomeScreen> {
  late final SutraBridge _bridge;
  late final bool _ownsBridge;
  late final LiveSyncService _liveSync;
  Timer? _autoPushTimer;
  bool _syncingBg = false;

  SutraScreenMode _mode = SutraScreenMode.cover;
  bool _loading = true;
  String? _fatalError;
  bool _moonlit = false;
  InkFontPreset _fontPreset = InkFontPreset.brushInk;

  bool get _isVaultLocked =>
      _vaultStatus.vaultInitialized && !_vaultStatus.vaultUnlocked;

  List<SutraBook> _books = const [];
  SutraBook? _activeBook;
  List<SpreadBundle> _entries = const [];
  List<CalendarEntryItem> _allCalendarEntries = const [];
  int _activeEntryIndex = 0;
  VaultSyncStatus _vaultStatus = VaultSyncStatus.empty;

  final Map<String, EdoArtwork> _bookArt = {};
  final Map<String, EdoArtwork> _entryArt = {};

  InkFontSpec get _fontSpec => kInkFonts[_fontPreset]!;

  @override
  void initState() {
    super.initState();
    _ownsBridge = widget.bridge == null;
    _bridge = widget.bridge ?? SutraBridge();
    _liveSync = LiveSyncService(
      onRemoteDelta: () {
        if (!_syncingBg &&
            _vaultStatus.syncConnected &&
            _vaultStatus.vaultUnlocked) {
          _runBackgroundSync();
        }
      },
    );
    _bootstrap();
  }

  @override
  void dispose() {
    _autoPushTimer?.cancel();
    _liveSync.dispose();
    if (_ownsBridge) {
      _bridge.dispose();
    }
    super.dispose();
  }

  Future<void> _refreshLiveSyncChannel() async {
    if (_vaultStatus.syncConnected && _vaultStatus.vaultUnlocked) {
      final wsUrl = await _bridge.getSyncWsUrl();
      _liveSync.connect(wsUrl);
    } else {
      _liveSync.disconnect();
    }
  }

  void _scheduleAutoPush() {
    if (!_vaultStatus.syncConnected || !_vaultStatus.vaultUnlocked) return;
    _autoPushTimer?.cancel();
    _autoPushTimer = Timer(const Duration(milliseconds: 1800), () {
      if (!_syncingBg &&
          _vaultStatus.syncConnected &&
          _vaultStatus.vaultUnlocked) {
        _runBackgroundSync();
      }
    });
  }

  Future<void> _runBackgroundSync() async {
    if (_syncingBg) return;
    _syncingBg = true;
    try {
      final res = await _bridge.syncNow();
      if (!mounted) return;
      setState(() => _vaultStatus = res.status);
      if (res.applied > 0) {
        await _reloadData();
      }
    } catch (_) {
      // Retry silently on next edit or manual sync.
    } finally {
      _syncingBg = false;
    }
  }

  Future<void> _bootstrap() async {
    try {
      await _bridge.init();
      await _reloadData();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _fatalError = e.toString().replaceFirst('Bad state: ', '');
        _loading = false;
      });
    }
  }

  Future<void> _reloadData({String? preserveEntryId}) async {
    final books = await _bridge.listBooks();
    final status = await _bridge.getVaultStatus();
    final locked = status.vaultInitialized && !status.vaultUnlocked;
    if (locked || books.isEmpty) {
      if (mounted) {
        setState(() {
          _books = books;
          _activeBook = books.isNotEmpty
              ? (_activeBook != null
                  ? books.firstWhere(
                      (b) => b.id == _activeBook!.id,
                      orElse: () => books.first,
                    )
                  : books.first)
              : null;
          _entries = const [];
          _allCalendarEntries = const [];
          _activeEntryIndex = 0;
          _vaultStatus = status;
          if (locked) _mode = SutraScreenMode.cover;
          _loading = false;
        });
      }
      _refreshLiveSyncChannel();
      return;
    }

    final selected = _activeBook != null
        ? books.firstWhere(
            (b) => b.id == _activeBook!.id,
            orElse: () => books.first,
          )
        : books.first;

    final currentEntryId = preserveEntryId ??
        (_entries.isNotEmpty && _activeEntryIndex < _entries.length
            ? _entries[_activeEntryIndex].entry.id
            : null);

    final entries = await _bridge.listEntries(selected.id);
    if (!mounted) return;
    var nextIdx = entries.isEmpty ? 0 : entries.length - 1;
    if (currentEntryId != null) {
      final found = entries.indexWhere((e) => e.entry.id == currentEntryId);
      if (found >= 0) nextIdx = found;
    }
    setState(() {
      _books = books;
      _activeBook = selected;
      _entries = entries;
      _activeEntryIndex = nextIdx;
      _vaultStatus = status;
      _loading = false;
    });
    _refreshLiveSyncChannel();
  }

  Future<void> _selectBook(
    SutraBook book, {
    bool openImmediately = false,
    String? targetEntryId,
  }) async {
    if (_isVaultLocked) {
      _openVaultSyncSheet();
      return;
    }
    final entries = await _bridge.listEntries(book.id);
    if (!mounted) return;
    var nextIdx = entries.isEmpty ? 0 : entries.length - 1;
    if (targetEntryId != null) {
      final found = entries.indexWhere((e) => e.entry.id == targetEntryId);
      if (found >= 0) nextIdx = found;
    }
    setState(() {
      _activeBook = book;
      _entries = entries;
      _activeEntryIndex = nextIdx;
      if (openImmediately) {
        _mode = SutraScreenMode.journal;
      }
    });
  }

  Future<void> _openKoyomi() async {
    if (_isVaultLocked) {
      _openVaultSyncSheet();
      return;
    }
    final calendar = await _bridge.listAllCalendarEntries();
    if (!mounted) return;
    setState(() {
      _allCalendarEntries = calendar;
      _mode = SutraScreenMode.koyomi;
    });
  }

  void _openShelf() {
    if (_isVaultLocked) {
      _openVaultSyncSheet();
      return;
    }
    setState(() => _mode = SutraScreenMode.shelf);
  }

  void _handleOpenBook() {
    if (_isVaultLocked) {
      _openVaultSyncSheet();
      return;
    }
    setState(() => _mode = SutraScreenMode.journal);
  }

  void _openVaultSyncSheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => VaultSyncSheet(
        bridge: _bridge,
        initialStatus: _vaultStatus,
        fontSpec: _fontSpec,
        onStatusChanged: (status) {
          final wasLocked = _isVaultLocked;
          final nowLocked = status.vaultInitialized && !status.vaultUnlocked;
          setState(() {
            _vaultStatus = status;
            if (nowLocked) {
              _entries = const [];
              _allCalendarEntries = const [];
              _activeEntryIndex = 0;
              _mode = SutraScreenMode.cover;
            }
          });
          if (wasLocked && !nowLocked) {
            _reloadData();
          } else {
            _refreshLiveSyncChannel();
          }
        },
        onSyncedDataChanged: _reloadData,
      ),
    );
  }

  void _openSearchSheet() {
    if (_isVaultLocked) {
      _openVaultSyncSheet();
      return;
    }
    final queryCtrl = TextEditingController();
    var hits = <SearchHit>[];

    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: EdoColors.washi,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(6)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => SafeArea(
          child: Padding(
            padding: EdgeInsets.fromLTRB(
              14,
              14,
              14,
              14 + MediaQuery.of(ctx).viewInsets.bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Text(
                      '🔍 Search All Volumes',
                      style: TextStyle(
                        fontFamily: _fontSpec.displayFamily,
                        color: EdoColors.sumi,
                        fontSize: 18,
                      ),
                    ),
                    const Spacer(),
                    IconButton(
                      onPressed: () => Navigator.of(ctx).pop(),
                      icon: const Icon(Icons.close, color: EdoColors.sumi),
                    ),
                  ],
                ),
                TextField(
                  controller: queryCtrl,
                  autofocus: true,
                  decoration: const InputDecoration(
                    hintText: 'Search words, moods, #tags...',
                    border: OutlineInputBorder(borderRadius: BorderRadius.zero),
                    isDense: true,
                  ),
                  onChanged: (q) async {
                    final found = await _bridge.searchEntries(q);
                    if (ctx.mounted) {
                      setModalState(() => hits = found);
                    }
                  },
                ),
                const SizedBox(height: 10),
                if (hits.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    child: Text(
                      queryCtrl.text.trim().isEmpty
                          ? 'Type any word (e.g. "rain", "plum", "hojicha") to search offline FTS5 index.'
                          : 'No matching leaves found.',
                      style: TextStyle(
                        fontFamily: _fontSpec.bodyFamily,
                        color: EdoColors.sumiMuted,
                        fontSize: 12,
                      ),
                    ),
                  )
                else
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxHeight: 280),
                    child: ListView.builder(
                      shrinkWrap: true,
                      itemCount: hits.length,
                      itemBuilder: (_, idx) {
                        final hit = hits[idx];
                        return InkWell(
                          onTap: () async {
                            Navigator.of(ctx).pop();
                            if (_books.isEmpty) return;
                            final book = _books.firstWhere(
                              (b) => b.id == hit.bookId,
                              orElse: () => _books.first,
                            );
                            await _selectBook(
                              book,
                              openImmediately: true,
                              targetEntryId: hit.entryId,
                            );
                          },
                          child: Container(
                            margin: const EdgeInsets.only(bottom: 6),
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: EdoColors.washiWarm,
                              border: Border.all(color: EdoColors.sumi),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '${hit.entryDate} · ${hit.title}',
                                  style: TextStyle(
                                    fontFamily: _fontSpec.displayFamily,
                                    color: EdoColors.sumi,
                                    fontSize: 13.5,
                                  ),
                                ),
                                Text(
                                  hit.snippet,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontFamily: _fontSpec.bodyFamily,
                                    color: EdoColors.sumiSoft,
                                    fontSize: 11,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    ).whenComplete(queryCtrl.dispose);
  }

  Future<void> _openBurnRitual() async {
    if (_activeBook == null || _entries.isEmpty) return;
    final safeIdx = _activeEntryIndex.clamp(0, _entries.length - 1);
    final current = _entries[safeIdx].entry;
    await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (_) => BurnRitualSheet(
        entryTitle: current.title,
        fontSpec: _fontSpec,
        onConfirmBurn: () async {
          await _bridge.burnEntry(current.id, _activeBook!.id, hardWipe: true);
          await _reloadData();
          _scheduleAutoPush();
        },
      ),
    );
  }

  EdoArtwork _artForBook(SutraBook book) {
    return _bookArt[book.id] ?? defaultArtworkForBook(book.sortOrder);
  }

  EdoArtwork _artForEntry(String entryId, SutraBook book) {
    return _entryArt[entryId] ?? artworkById('great_wave');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Hd2dAtmosphere(
        moonlit: _moonlit,
        animate: widget.animateAtmosphere,
        child: _fatalError != null
            ? Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: EdoColors.washi,
                      border: Border.all(color: EdoColors.vermilion, width: 2),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          'Storage Error',
                          style: TextStyle(
                            fontFamily: _fontSpec.displayFamily,
                            color: EdoColors.vermilion,
                            fontSize: 18,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          _fatalError!,
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontFamily: _fontSpec.bodyFamily,
                            color: EdoColors.sumi,
                            fontSize: 13,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              )
            : _loading
                ? const Center(
                    child: CircularProgressIndicator(
                        color: EdoColors.lanternAmber),
                  )
                : _activeBook == null
                    ? Center(
                        child: FilledButton(
                          style: FilledButton.styleFrom(
                              backgroundColor: EdoColors.sumi),
                          onPressed: () async {
                            await _bridge.createBook(
                              title: 'Daily Chronicle',
                              subtitle: 'Ink & Quiet Reflection',
                            );
                            await _reloadData();
                          },
                          child: const Text('Bind Your First Volume'),
                        ),
                      )
                    : _buildActiveScreen(_activeBook!),
      ),
    );
  }

  Widget _buildActiveScreen(SutraBook book) {
    switch (_mode) {
      case SutraScreenMode.cover:
        return EdoCoverView(
          book: book,
          artwork: _artForBook(book),
          entryCount: _entries.length,
          fontSpec: _fontSpec,
          vaultStatus: _vaultStatus,
          animate: widget.animateAtmosphere,
          onOpenBook: _handleOpenBook,
          onOpenShelf: _openShelf,
          onOpenKoyomi: _openKoyomi,
          onOpenSync: _openVaultSyncSheet,
          onSelectArtwork: (art) => setState(() => _bookArt[book.id] = art),
        );

      case SutraScreenMode.journal:
        final safeIdx =
            _entries.isEmpty ? 0 : _activeEntryIndex.clamp(0, _entries.length - 1);
        final currentId =
            _entries.isNotEmpty ? _entries[safeIdx].entry.id : '';
        return EdoJournalView(
          book: book,
          entries: _entries,
          activeIndex: safeIdx,
          entryArtwork: _artForEntry(currentId, book),
          fontSpec: _fontSpec,
          vaultStatus: _vaultStatus,
          onCloseBook: () => setState(() => _mode = SutraScreenMode.cover),
          onOpenShelf: _openShelf,
          onOpenKoyomi: _openKoyomi,
          onOpenSync: _openVaultSyncSheet,
          onChangeFont: (preset) => setState(() => _fontPreset = preset),
          onChangeEntryArt: (art) => setState(() => _entryArt[currentId] = art),
          onSelectEntryIndex: (i) => setState(() => _activeEntryIndex = i),
          onCreateEntry: () async {
            final created = await _bridge.createEntry(book.id);
            if (!mounted || _activeBook?.id != book.id) return;
            setState(() {
              _entries = [..._entries, created];
              _activeEntryIndex = _entries.length - 1;
            });
            _scheduleAutoPush();
          },
          onSaveEntry: (entry) async {
            final saved = await _bridge.saveEntry(entry);
            if (!mounted || _activeBook?.id != book.id) return;
            setState(() {
              final next = List<SpreadBundle>.from(_entries);
              final idx = next.indexWhere((b) => b.entry.id == saved.entry.id);
              if (idx >= 0) next[idx] = saved;
              _entries = next;
            });
            _scheduleAutoPush();
          },
          onAddNoteSlip: (text) async {
            if (_entries.isEmpty) return;
            final entryId = _entries[safeIdx].entry.id;
            await _bridge.addNoteSlip(entryId, book.id, text);
            final refreshed = await _bridge.listEntries(book.id);
            if (!mounted || _activeBook?.id != book.id) return;
            setState(() {
              _entries = refreshed;
              _activeEntryIndex = refreshed.isEmpty
                  ? 0
                  : _activeEntryIndex.clamp(0, refreshed.length - 1);
            });
            _scheduleAutoPush();
          },
          onAddPhoto: (caption, blobRef, base64ForAscii, style) async {
            if (_entries.isEmpty) return;
            final entryId = _entries[safeIdx].entry.id;
            String? asciiPayload = style;
            if (style == 'ascii' && base64ForAscii != null) {
              asciiPayload =
                  await _bridge.renderPhotoAscii(base64ForAscii) ?? style;
            }
            await _bridge.addPhotoMemory(
              entryId: entryId,
              bookId: book.id,
              caption: caption,
              blobRef: blobRef,
              asciiPayload: asciiPayload,
            );
            final refreshed = await _bridge.listEntries(book.id);
            if (!mounted || _activeBook?.id != book.id) return;
            setState(() {
              _entries = refreshed;
              _activeEntryIndex = refreshed.isEmpty
                  ? 0
                  : _activeEntryIndex.clamp(0, refreshed.length - 1);
            });
            _scheduleAutoPush();
          },
          onAddVoiceMemo: (title, durationMs, audioDataUri) async {
            if (_entries.isEmpty) return;
            final entryId = _entries[safeIdx].entry.id;
            await _bridge.addVoiceMemo(
              entryId: entryId,
              bookId: book.id,
              title: title,
              durationMs: durationMs,
              audioDataUri: audioDataUri,
            );
            final refreshed = await _bridge.listEntries(book.id);
            if (!mounted || _activeBook?.id != book.id) return;
            setState(() {
              _entries = refreshed;
              _activeEntryIndex = refreshed.isEmpty
                  ? 0
                  : _activeEntryIndex.clamp(0, refreshed.length - 1);
            });
            _scheduleAutoPush();
          },
          onDeleteAttachment: (attId) async {
            if (_entries.isEmpty) return;
            final entryId = _entries[safeIdx].entry.id;
            await _bridge.deleteAttachment(attId, entryId, book.id);
            final refreshed = await _bridge.listEntries(book.id);
            if (!mounted || _activeBook?.id != book.id) return;
            setState(() {
              _entries = refreshed;
              _activeEntryIndex = refreshed.isEmpty
                  ? 0
                  : _activeEntryIndex.clamp(0, refreshed.length - 1);
            });
            _scheduleAutoPush();
          },
          onOpenBurnRitual: _openBurnRitual,
        );

      case SutraScreenMode.shelf:
        return ChigaidanaShelfView(
          books: _books,
          activeBookId: book.id,
          bookArtMap: _bookArt,
          fontSpec: _fontSpec,
          moonlit: _moonlit,
          animate: widget.animateAtmosphere,
          vaultStatus: _vaultStatus,
          onToggleMoonlit: () => setState(() => _moonlit = !_moonlit),
          onOpenSearch: _openSearchSheet,
          onOpenKoyomi: _openKoyomi,
          onOpenSync: _openVaultSyncSheet,
          onBackToBook: () => setState(() => _mode = SutraScreenMode.cover),
          onOpenBook: (picked) => _selectBook(picked, openImmediately: true),
          onBindNewVolume: (title, subtitle, seal) async {
            final created = await _bridge.createBook(
              title: title,
              subtitle: subtitle,
              seal: seal,
            );
            await _reloadData();
            await _selectBook(created, openImmediately: true);
            _scheduleAutoPush();
          },
        );

      case SutraScreenMode.koyomi:
        return KoyomiCalendarView(
          allEntries: _allCalendarEntries,
          books: _books,
          fontSpec: _fontSpec,
          onBack: () => setState(() => _mode = SutraScreenMode.cover),
          onOpenSearch: _openSearchSheet,
          onJumpToEntry: (targetBook, entryId) => _selectBook(
            targetBook,
            openImmediately: true,
            targetEntryId: entryId,
          ),
          onSealTimeCapsule: (bookId, title, body, daysAhead) async {
            await _bridge.createTimeCapsule(
              bookId: bookId,
              title: title,
              body: body,
              daysAhead: daysAhead,
            );
            await _openKoyomi();
            _scheduleAutoPush();
          },
        );
    }
  }
}
