import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../models/journal_models.dart';
import '../theme/edo_theme.dart';

/// Koyomi (暦) — Edo Mood Almanac Calendar & Sealed Time Capsules view.
class KoyomiCalendarView extends StatefulWidget {
  final List<CalendarEntryItem> allEntries;
  final List<SutraBook> books;
  final InkFontSpec fontSpec;
  final VoidCallback onBack;
  final VoidCallback onOpenSearch;
  final void Function(SutraBook book, String entryId) onJumpToEntry;
  final Future<void> Function(
    String bookId,
    String title,
    String body,
    int daysAhead,
  ) onSealTimeCapsule;

  const KoyomiCalendarView({
    super.key,
    required this.allEntries,
    required this.books,
    required this.fontSpec,
    required this.onBack,
    required this.onOpenSearch,
    required this.onJumpToEntry,
    required this.onSealTimeCapsule,
  });

  @override
  State<KoyomiCalendarView> createState() => _KoyomiCalendarViewState();
}

class _KoyomiCalendarViewState extends State<KoyomiCalendarView> {
  late DateTime _visibleMonth;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _visibleMonth = DateTime(now.year, now.month, 1);
  }

  static const _monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  MoodChopSpec _moodForEntry(SpreadEntry entry) {
    return moodChopFromKinds(
      entry.emotions.map((e) => (kind: e.kind, intensity: e.intensity)),
    );
  }

  String _buildMarkdownArchive() {
    final buf = StringBuffer()
      ..writeln('# SUTRA (सूत्र / 経) — Journal Archive')
      ..writeln('Exported: ${DateTime.now().toIso8601String()}')
      ..writeln();
    for (final book in widget.books) {
      buf.writeln('## ${book.sealInscription} ${book.title}');
      if (book.subtitle.isNotEmpty) buf.writeln('_${book.subtitle}_');
      buf.writeln();
      final entries = widget.allEntries
          .where((i) => i.book.id == book.id && i.bundle.entry.burnedAt == null);
      for (final item in entries) {
        final e = item.bundle.entry;
        if (e.isSealedCapsule) {
          buf.writeln('### ${e.entryDate} — 封 ${e.title.isEmpty ? "Sealed Time Capsule" : e.title}');
          buf.writeln('_Sealed until ${(e.timeCapsuleUnlockAt ?? '').split('T').first}_');
          buf.writeln();
          continue;
        }
        final mood = _moodForEntry(e);
        buf.writeln('### ${e.entryDate} — ${e.title.isEmpty ? "Untitled Leaf" : e.title} (${mood.kanji} ${mood.label})');
        if (e.tags.isNotEmpty) {
          buf.writeln('Tags: ${e.tags.map((t) => '#$t').join(' ')}');
        }
        if (e.dayNarrative.trim().isNotEmpty) {
          buf.writeln('\n**The Day:**\n${e.dayNarrative.trim()}');
        }
        if (e.truthNarrative.trim().isNotEmpty) {
          buf.writeln('\n**How Today Felt:**\n${e.truthNarrative.trim()}');
        }
        buf.writeln();
      }
    }
    return buf.toString();
  }

  void _openExportDialog() {
    final md = _buildMarkdownArchive();
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: EdoColors.washi,
        shape: const RoundedRectangleBorder(
          side: BorderSide(color: EdoColors.sumi, width: 1.6),
        ),
        title: Text(
          'Export Markdown Archive',
          style: TextStyle(
            fontFamily: widget.fontSpec.displayFamily,
            color: EdoColors.sumi,
          ),
        ),
        content: SizedBox(
          width: 300,
          height: 220,
          child: Container(
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFDF8),
              border: Border.all(color: EdoColors.washiLine),
            ),
            child: SingleChildScrollView(
              child: SelectableText(
                md,
                style: TextStyle(
                  fontFamily: widget.fontSpec.bodyFamily,
                  color: EdoColors.sumi,
                  fontSize: 11,
                ),
              ),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Close'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
            onPressed: () {
              Clipboard.setData(ClipboardData(text: md));
              Navigator.of(ctx).pop();
            },
            child: const Text('Copy Full .md'),
          ),
        ],
      ),
    );
  }

  void _openSealCapsuleDialog() {
    if (widget.books.isEmpty) return;
    final titleCtrl = TextEditingController();
    final bodyCtrl = TextEditingController();
    var selectedBookId = widget.books.first.id;
    var daysAhead = 30;

    showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => AlertDialog(
          backgroundColor: EdoColors.washi,
          shape: const RoundedRectangleBorder(
            side: BorderSide(color: EdoColors.sumi, width: 1.6),
          ),
          title: Row(
            children: [
              Container(
                width: 24,
                height: 24,
                alignment: Alignment.center,
                color: EdoColors.vermilion,
                child: Text(
                  '封',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.displayFamily,
                    color: EdoColors.washi,
                    fontSize: 13,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'Seal a Time Capsule',
                  style: TextStyle(
                    fontFamily: widget.fontSpec.displayFamily,
                    color: EdoColors.sumi,
                    fontSize: 18,
                  ),
                ),
              ),
            ],
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Capsule Title',
                    hintText: 'Letter to Next Winter',
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: bodyCtrl,
                  maxLines: 3,
                  decoration: const InputDecoration(
                    labelText: 'Sealed Message',
                    hintText: 'Stays encrypted & hidden until unlock day...',
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  children: [7, 30, 90, 365].map((days) {
                    final active = daysAhead == days;
                    return InkWell(
                      onTap: () => setModalState(() => daysAhead = days),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: active ? EdoColors.sumi : EdoColors.washiWarm,
                          border: Border.all(color: EdoColors.sumi),
                        ),
                        child: Text(
                          days == 365 ? '1 Year' : '${days}d',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.bodyFamily,
                            fontSize: 11.5,
                            color: active ? EdoColors.washi : EdoColors.sumi,
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 8),
                DropdownButton<String>(
                  value: selectedBookId,
                  isExpanded: true,
                  dropdownColor: EdoColors.washi,
                  items: widget.books
                      .map(
                        (b) => DropdownMenuItem<String>(
                          value: b.id,
                          child: Text(
                            '${b.sealInscription} · ${b.title}',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.bodyFamily,
                              fontSize: 12.5,
                            ),
                          ),
                        ),
                      )
                      .toList(),
                  onChanged: (v) {
                    if (v != null) setModalState(() => selectedBookId = v);
                  },
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Cancel'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: EdoColors.sumi),
              onPressed: () async {
                final title = titleCtrl.text.trim();
                final body = bodyCtrl.text.trim();
                if (title.isEmpty && body.isEmpty) return;
                Navigator.of(ctx).pop();
                await widget.onSealTimeCapsule(
                  selectedBookId,
                  title,
                  body,
                  daysAhead,
                );
              },
              child: const Text('Seal Letter 封'),
            ),
          ],
        ),
      ),
    ).whenComplete(() {
      titleCtrl.dispose();
      bodyCtrl.dispose();
    });
  }

  @override
  Widget build(BuildContext context) {
    final year = _visibleMonth.year;
    final month = _visibleMonth.month;
    final firstWeekday = DateTime(year, month, 1).weekday % 7; // Sun=0..Sat=6
    final daysInMonth = DateTime(year, month + 1, 0).day;
    final today = DateTime.now();

    final byDate = <String, List<CalendarEntryItem>>{};
    final moodCounts = <String, int>{};
    final capsules = <CalendarEntryItem>[];

    for (final item in widget.allEntries) {
      if (item.bundle.entry.isSealedCapsule) {
        capsules.add(item);
        continue;
      }
      final dateStr = item.bundle.entry.entryDate;
      (byDate[dateStr] ??= <CalendarEntryItem>[]).add(item);
      if (dateStr.startsWith(
        '$year-${month.toString().padLeft(2, '0')}-',
      )) {
        final chop = _moodForEntry(item.bundle.entry);
        moodCounts[chop.emotionKind] =
            (moodCounts[chop.emotionKind] ?? 0) + 1;
      }
    }

    final totalMonthEntries =
        moodCounts.values.fold<int>(0, (sum, n) => sum + n);
    final rhythmCount =
        byDate.values.fold<int>(0, (sum, list) => sum + list.length);

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
        child: Container(
          decoration: BoxDecoration(
            color: EdoColors.washi,
            border: Border.all(color: EdoColors.sumi, width: 2),
            boxShadow: const [
              BoxShadow(
                color: Color(0xAA000000),
                blurRadius: 24,
                offset: Offset(0, 10),
              ),
            ],
          ),
          child: Column(
            children: [
              // Top bar
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                decoration: const BoxDecoration(
                  color: EdoColors.washiWarm,
                  border: Border(
                    bottom: BorderSide(color: EdoColors.washiLine),
                  ),
                ),
                child: Row(
                  children: [
                    InkWell(
                      key: const Key('koyomi_back_btn'),
                      onTap: widget.onBack,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 7,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: EdoColors.washi,
                          border: Border.all(color: EdoColors.sumi),
                        ),
                        child: Text(
                          '← Book',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.bodyFamily,
                            color: EdoColors.sumi,
                            fontSize: 11,
                          ),
                        ),
                      ),
                    ),
                    Expanded(
                      child: Center(
                        child: Text(
                          '暦 Koyomi Almanac',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: widget.fontSpec.displayFamily,
                            color: EdoColors.sumi,
                            fontSize: 15,
                          ),
                        ),
                      ),
                    ),
                    InkWell(
                      key: const Key('koyomi_search_btn'),
                      onTap: widget.onOpenSearch,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 7,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: EdoColors.washi,
                          border: Border.all(color: EdoColors.sumi),
                        ),
                        child: Text(
                          '🔍 Search',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.bodyFamily,
                            color: EdoColors.sumi,
                            fontSize: 11,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              Expanded(
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(12, 12, 12, 16),
                  children: [
                    // Month navigation + Rhythm badge
                    Row(
                      children: [
                        InkWell(
                          onTap: () => setState(() {
                            _visibleMonth = DateTime(year, month - 1, 1);
                          }),
                          child: const Padding(
                            padding: EdgeInsets.all(4),
                            child: Icon(
                              Icons.chevron_left,
                              color: EdoColors.sumi,
                              size: 20,
                            ),
                          ),
                        ),
                        Expanded(
                          child: Text(
                            '${_monthNames[month - 1]} $year',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontFamily: widget.fontSpec.displayFamily,
                              color: EdoColors.sumi,
                              fontSize: 19,
                            ),
                          ),
                        ),
                        InkWell(
                          onTap: () => setState(() {
                            _visibleMonth = DateTime(year, month + 1, 1);
                          }),
                          child: const Padding(
                            padding: EdgeInsets.all(4),
                            child: Icon(
                              Icons.chevron_right,
                              color: EdoColors.sumi,
                              size: 20,
                            ),
                          ),
                        ),
                        const SizedBox(width: 4),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 7,
                            vertical: 4,
                          ),
                          color: EdoColors.sumi,
                          child: Text(
                            '☾ $rhythmCount LEAVES',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.uiFamily,
                              color: EdoColors.lanternAmber,
                              fontSize: 8.5,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),

                    // Day-of-week header
                    Row(
                      children: const ['S', 'M', 'T', 'W', 'T', 'F', 'S']
                          .map(
                            (d) => Expanded(
                              child: Center(
                                child: Text(
                                  d,
                                  style: TextStyle(
                                    fontFamily: 'Silkscreen',
                                    color: EdoColors.sumiMuted,
                                    fontSize: 9,
                                  ),
                                ),
                              ),
                            ),
                          )
                          .toList(),
                    ),
                    const SizedBox(height: 6),

                    // Calendar grid with Kanji Mood Chops
                    GridView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemCount: firstWeekday + daysInMonth,
                      gridDelegate:
                          const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 7,
                        mainAxisSpacing: 4,
                        crossAxisSpacing: 4,
                        childAspectRatio: 0.82,
                      ),
                      itemBuilder: (context, idx) {
                        if (idx < firstWeekday) {
                          return const SizedBox.shrink();
                        }
                        final day = idx - firstWeekday + 1;
                        final dateKey =
                            '$year-${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';
                        final dayList = byDate[dateKey];
                        final matched =
                            (dayList != null && dayList.isNotEmpty)
                                ? dayList.last
                                : null;
                        final isToday = today.year == year &&
                            today.month == month &&
                            today.day == day;
                        final chop = matched != null
                            ? _moodForEntry(matched.bundle.entry)
                            : null;

                        return InkWell(
                          onTap: matched != null
                              ? () => widget.onJumpToEntry(
                                    matched.book,
                                    matched.bundle.entry.id,
                                  )
                              : null,
                          child: Container(
                            padding: const EdgeInsets.all(2),
                            decoration: BoxDecoration(
                              color: isToday
                                  ? EdoColors.washiNote
                                  : const Color(0xFFFAF5E8),
                              border: Border.all(
                                color: isToday
                                    ? EdoColors.vermilion
                                    : EdoColors.washiLine,
                                width: isToday ? 1.5 : 1.0,
                              ),
                            ),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  '$day',
                                  style: TextStyle(
                                    fontFamily: widget.fontSpec.bodyFamily,
                                    fontSize: 9,
                                    color: EdoColors.sumiSoft,
                                  ),
                                ),
                                if (chop != null)
                                  Container(
                                    width: 20,
                                    height: 20,
                                    alignment: Alignment.center,
                                    decoration: BoxDecoration(
                                      border: Border.all(
                                        color: chop.inkColor,
                                        width: 1.1,
                                      ),
                                    ),
                                    child: Text(
                                      chop.kanji,
                                      style: TextStyle(
                                        fontFamily:
                                            widget.fontSpec.displayFamily,
                                        fontSize: 11,
                                        color: chop.inkColor,
                                      ),
                                    ),
                                  )
                                else
                                  const SizedBox(height: 18),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                    const SizedBox(height: 12),

                    // Monthly Ink Blend River
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: EdoColors.washiWarm,
                        border: Border.all(color: EdoColors.sumi),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  'Monthly Ink Blend',
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontFamily: widget.fontSpec.displayFamily,
                                    color: EdoColors.sumi,
                                    fontSize: 14,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Text(
                                totalMonthEntries == 0
                                    ? 'No chops'
                                    : '$totalMonthEntries days',
                                style: TextStyle(
                                  fontFamily: widget.fontSpec.bodyFamily,
                                  color: EdoColors.sumiSoft,
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 7),
                          Container(
                            height: 11,
                            decoration: BoxDecoration(
                              border: Border.all(color: EdoColors.sumi),
                            ),
                            child: totalMonthEntries == 0
                                ? Container(color: EdoColors.washiLine)
                                : Row(
                                    children: kMoodChops
                                        .where(
                                          (m) =>
                                              (moodCounts[m.emotionKind] ?? 0) >
                                              0,
                                        )
                                        .map(
                                          (m) => Expanded(
                                            flex: moodCounts[m.emotionKind]!,
                                            child: Container(color: m.inkColor),
                                          ),
                                        )
                                        .toList(),
                                  ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            'Tap any Kanji-stamped day to jump straight to that leaf.',
                            style: TextStyle(
                              fontFamily: widget.fontSpec.bodyFamily,
                              color: EdoColors.sumiMuted,
                              fontSize: 10.5,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),

                    // Sealed Time Capsules Section
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            '封 Time Capsules',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontFamily: widget.fontSpec.displayFamily,
                              color: EdoColors.sumi,
                              fontSize: 15,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        InkWell(
                          key: const Key('koyomi_seal_capsule_btn'),
                          onTap: _openSealCapsuleDialog,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                            color: EdoColors.sumi,
                            child: Text(
                              '+ Seal',
                              style: TextStyle(
                                fontFamily: widget.fontSpec.bodyFamily,
                                color: EdoColors.washi,
                                fontSize: 11,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    if (capsules.isEmpty)
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: EdoColors.washiWarm,
                          border: Border.all(color: EdoColors.washiLine),
                        ),
                        child: Text(
                          'No sealed time capsules yet. Write a letter to your future self and lock it until a chosen date.',
                          style: TextStyle(
                            fontFamily: widget.fontSpec.bodyFamily,
                            color: EdoColors.sumiSoft,
                            fontSize: 11.5,
                          ),
                        ),
                      )
                    else
                      ...capsules.map(
                        (cap) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: EdoColors.sumi,
                            border: Border.all(color: EdoColors.brass),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '封 SEALED CAPSULE · ${cap.book.title.toUpperCase()}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontFamily: widget.fontSpec.uiFamily,
                                        color: EdoColors.lanternAmber,
                                        fontSize: 8.5,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      cap.bundle.entry.title.isEmpty
                                          ? 'Sealed Future Letter'
                                          : cap.bundle.entry.title,
                                      style: TextStyle(
                                        fontFamily:
                                            widget.fontSpec.displayFamily,
                                        color: EdoColors.washi,
                                        fontSize: 14,
                                      ),
                                    ),
                                    Text(
                                      'Unlocks ${(cap.bundle.entry.timeCapsuleUnlockAt ?? '').split('T').first} · Hidden from search',
                                      style: TextStyle(
                                        fontFamily: widget.fontSpec.bodyFamily,
                                        color: EdoColors.washiWarm
                                            .withValues(alpha: 0.72),
                                        fontSize: 10.5,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 8),
                              Container(
                                width: 32,
                                height: 32,
                                alignment: Alignment.center,
                                color: EdoColors.vermilion,
                                child: Text(
                                  '封',
                                  style: TextStyle(
                                    fontFamily: widget.fontSpec.displayFamily,
                                    color: EdoColors.washi,
                                    fontSize: 16,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    const SizedBox(height: 10),
                    OutlinedButton(
                      key: const Key('koyomi_export_btn'),
                      style: OutlinedButton.styleFrom(
                        backgroundColor: EdoColors.washiWarm,
                        foregroundColor: EdoColors.sumi,
                        side: const BorderSide(color: EdoColors.sumi),
                        shape: const RoundedRectangleBorder(),
                      ),
                      onPressed: _openExportDialog,
                      child: Text(
                        '↓ Export Full Markdown Archive (.md)',
                        style: TextStyle(
                          fontFamily: widget.fontSpec.bodyFamily,
                          fontSize: 12,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
