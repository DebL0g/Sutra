import 'package:material_ui/material_ui.dart';

import 'bridge/sutra_bridge.dart';
import 'data/edo_art_catalog.dart';
import 'models/journal_models.dart';
import 'theme/edo_theme.dart';
import 'widgets/chigaidana_shelf_view.dart';
import 'widgets/edo_cover_view.dart';
import 'widgets/edo_journal_view.dart';
import 'widgets/hd2d_atmosphere.dart';
import 'widgets/vault_sync_sheet.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const SutraMobileApp());
}

enum SutraScreenMode { cover, journal, shelf }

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

  SutraScreenMode _mode = SutraScreenMode.cover;
  bool _loading = true;
  bool _moonlit = false;
  InkFontPreset _fontPreset = InkFontPreset.brushInk;

  List<SutraBook> _books = const [];
  SutraBook? _activeBook;
  List<SpreadBundle> _entries = const [];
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
    _bootstrap();
  }

  @override
  void dispose() {
    if (_ownsBridge) {
      _bridge.dispose();
    }
    super.dispose();
  }

  Future<void> _bootstrap() async {
    await _bridge.init();
    await _reloadData();
  }

  Future<void> _reloadData() async {
    final books = await _bridge.listBooks();
    final status = await _bridge.getVaultStatus();
    if (books.isEmpty) {
      if (mounted) {
        setState(() {
          _books = books;
          _vaultStatus = status;
          _loading = false;
        });
      }
      return;
    }

    final selected = _activeBook != null
        ? books.firstWhere(
            (b) => b.id == _activeBook!.id,
            orElse: () => books.first,
          )
        : books.first;

    final entries = await _bridge.listEntries(selected.id);
    if (!mounted) return;
    setState(() {
      _books = books;
      _activeBook = selected;
      _entries = entries;
      _activeEntryIndex = entries.isEmpty ? 0 : entries.length - 1;
      _vaultStatus = status;
      _loading = false;
    });
  }

  Future<void> _selectBook(SutraBook book, {bool openImmediately = false}) async {
    final entries = await _bridge.listEntries(book.id);
    if (!mounted) return;
    setState(() {
      _activeBook = book;
      _entries = entries;
      _activeEntryIndex = entries.isEmpty ? 0 : entries.length - 1;
      if (openImmediately) {
        if (_vaultStatus.vaultInitialized && !_vaultStatus.vaultUnlocked) {
          _openVaultSyncSheet();
        } else {
          _mode = SutraScreenMode.journal;
        }
      }
    });
  }

  void _handleOpenBook() {
    if (_vaultStatus.vaultInitialized && !_vaultStatus.vaultUnlocked) {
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
          setState(() {
            _vaultStatus = status;
            if (status.vaultInitialized && !status.vaultUnlocked) {
              _mode = SutraScreenMode.cover;
            }
          });
        },
        onSyncedDataChanged: _reloadData,
      ),
    );
  }

  EdoArtwork _artForBook(SutraBook book) {
    return _bookArt[book.id] ?? defaultArtworkForBook(book.sortOrder);
  }

  EdoArtwork _artForEntry(String entryId, SutraBook book) {
    return _entryArt[entryId] ?? artworkById('tea_spirit');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Hd2dAtmosphere(
        moonlit: _moonlit,
        animate: widget.animateAtmosphere,
        child: _loading || _activeBook == null
            ? const Center(
                child: CircularProgressIndicator(color: EdoColors.lanternAmber),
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
          onOpenBook: _handleOpenBook,
          onOpenShelf: () => setState(() => _mode = SutraScreenMode.shelf),
          onOpenSync: _openVaultSyncSheet,
          onSelectArtwork: (art) => setState(() => _bookArt[book.id] = art),
        );

      case SutraScreenMode.journal:
        final currentId =
            _entries.isNotEmpty ? _entries[_activeEntryIndex].entry.id : '';
        return EdoJournalView(
          book: book,
          entries: _entries,
          activeIndex: _activeEntryIndex,
          entryArtwork: _artForEntry(currentId, book),
          fontSpec: _fontSpec,
          vaultStatus: _vaultStatus,
          onCloseBook: () => setState(() => _mode = SutraScreenMode.cover),
          onOpenShelf: () => setState(() => _mode = SutraScreenMode.shelf),
          onOpenSync: _openVaultSyncSheet,
          onChangeFont: (preset) => setState(() => _fontPreset = preset),
          onChangeEntryArt: (art) => setState(() => _entryArt[currentId] = art),
          onSelectEntryIndex: (i) => setState(() => _activeEntryIndex = i),
          onCreateEntry: () async {
            final created = await _bridge.createEntry(book.id);
            if (!mounted) return;
            setState(() {
              _entries = [..._entries, created];
              _activeEntryIndex = _entries.length - 1;
            });
          },
          onSaveEntry: (entry) async {
            final saved = await _bridge.saveEntry(entry);
            if (!mounted) return;
            setState(() {
              final next = List<SpreadBundle>.from(_entries);
              final idx = next.indexWhere((b) => b.entry.id == saved.entry.id);
              if (idx >= 0) next[idx] = saved;
              _entries = next;
            });
          },
          onAddNoteSlip: (text) async {
            if (_entries.isEmpty) return;
            final entryId = _entries[_activeEntryIndex].entry.id;
            await _bridge.addNoteSlip(entryId, book.id, text);
            final refreshed = await _bridge.listEntries(book.id);
            if (!mounted) return;
            setState(() => _entries = refreshed);
          },
          onDeleteAttachment: (attId) async {
            if (_entries.isEmpty) return;
            final entryId = _entries[_activeEntryIndex].entry.id;
            await _bridge.deleteAttachment(attId, entryId, book.id);
            final refreshed = await _bridge.listEntries(book.id);
            if (!mounted) return;
            setState(() => _entries = refreshed);
          },
        );

      case SutraScreenMode.shelf:
        return ChigaidanaShelfView(
          books: _books,
          activeBookId: book.id,
          bookArtMap: _bookArt,
          fontSpec: _fontSpec,
          moonlit: _moonlit,
          vaultStatus: _vaultStatus,
          onToggleMoonlit: () => setState(() => _moonlit = !_moonlit),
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
          },
        );
    }
  }
}
