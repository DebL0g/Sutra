class SutraBook {
  final String id;
  final String title;
  final String subtitle;
  final String theme;
  final String coverFabric;
  final String sealInscription;
  final int sortOrder;

  const SutraBook({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.theme,
    required this.coverFabric,
    required this.sealInscription,
    required this.sortOrder,
  });

  factory SutraBook.fromJson(Map<String, dynamic> json) {
    return SutraBook(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? 'Untitled Volume',
      subtitle: json['subtitle'] as String? ?? '',
      theme: json['theme'] as String? ?? 'washi_ink',
      coverFabric: json['cover_fabric'] as String? ?? 'indigo_cloth',
      sealInscription: json['seal_inscription'] as String? ?? '経',
      sortOrder: (json['sort_order'] as num?)?.toInt() ?? 0,
    );
  }
}

class EmotionWeight {
  final String kind;
  final int intensity;
  final String? label;

  const EmotionWeight({
    required this.kind,
    required this.intensity,
    this.label,
  });

  factory EmotionWeight.fromJson(Map<String, dynamic> json) {
    return EmotionWeight(
      kind: json['kind'] as String? ?? 'serenity',
      intensity: (json['intensity'] as num?)?.toInt() ?? 70,
      label: (json['label'] ?? json['note']) as String?,
    );
  }

  Map<String, dynamic> toJson() => {
        'kind': kind,
        'intensity': intensity,
        if (label != null) 'label': label,
      };
}

class SutraAttachment {
  final String id;
  final String entryId;
  final String kind; // margin_note | photo_ascii_polaroid | voice_memo | ink_doodle
  final String side;
  final String title;
  final String? asciiPayload;
  final String? blobRef;
  final int? durationMs;

  const SutraAttachment({
    required this.id,
    required this.entryId,
    required this.kind,
    required this.side,
    required this.title,
    this.asciiPayload,
    this.blobRef,
    this.durationMs,
  });

  factory SutraAttachment.fromJson(Map<String, dynamic> json) {
    return SutraAttachment(
      id: json['id'] as String? ?? '',
      entryId: json['entry_id'] as String? ?? '',
      kind: json['kind'] as String? ?? 'margin_note',
      side: json['side'] as String? ?? 'left_day',
      title: json['title'] as String? ?? '',
      asciiPayload: json['ascii_payload'] as String?,
      blobRef: json['blob_ref'] as String?,
      durationMs: (json['duration_ms'] as num?)?.toInt(),
    );
  }
}

class SpreadEntry {
  final String id;
  final String bookId;
  final String entryDate;
  final String title;
  final String dayNarrative;
  final String truthNarrative;
  final List<EmotionWeight> emotions;
  final List<String> tags;
  final bool isBookmarked;
  final String? timeCapsuleUnlockAt;
  final String? burnedAt;
  final Map<String, dynamic> rawJson;

  const SpreadEntry({
    required this.id,
    required this.bookId,
    required this.entryDate,
    required this.title,
    required this.dayNarrative,
    required this.truthNarrative,
    required this.emotions,
    required this.tags,
    required this.isBookmarked,
    this.timeCapsuleUnlockAt,
    this.burnedAt,
    required this.rawJson,
  });

  bool get isSealedCapsule {
    if (timeCapsuleUnlockAt == null || timeCapsuleUnlockAt!.isEmpty) {
      return false;
    }
    final unlock = DateTime.tryParse(timeCapsuleUnlockAt!);
    return unlock != null && unlock.isAfter(DateTime.now().toUtc());
  }

  factory SpreadEntry.fromJson(Map<String, dynamic> json) {
    final emotionsRaw = json['emotions'] as List<dynamic>? ?? const [];
    final tagsRaw = json['tags'] as List<dynamic>? ?? const [];
    return SpreadEntry(
      id: json['id'] as String? ?? '',
      bookId: json['book_id'] as String? ?? '',
      entryDate: json['entry_date'] as String? ?? '2026-12-25',
      title: json['title'] as String? ?? '',
      dayNarrative: json['day_narrative'] as String? ?? '',
      truthNarrative: json['truth_narrative'] as String? ?? '',
      emotions: emotionsRaw
          .map((e) => EmotionWeight.fromJson(e as Map<String, dynamic>))
          .toList(),
      tags: tagsRaw.map((e) => e.toString()).toList(),
      isBookmarked: json['is_bookmarked'] as bool? ?? false,
      timeCapsuleUnlockAt: json['time_capsule_unlock_at'] as String?,
      burnedAt: json['burned_at'] as String?,
      rawJson: Map<String, dynamic>.from(json),
    );
  }

  SpreadEntry copyWith({
    String? title,
    String? dayNarrative,
    String? truthNarrative,
    List<EmotionWeight>? emotions,
    List<String>? tags,
    bool? isBookmarked,
    String? timeCapsuleUnlockAt,
    String? burnedAt,
  }) {
    final nextRaw = Map<String, dynamic>.from(rawJson);
    if (title != null) nextRaw['title'] = title;
    if (dayNarrative != null) nextRaw['day_narrative'] = dayNarrative;
    if (truthNarrative != null) nextRaw['truth_narrative'] = truthNarrative;
    if (emotions != null) {
      nextRaw['emotions'] = emotions.map((e) => e.toJson()).toList();
    }
    if (tags != null) nextRaw['tags'] = tags;
    if (isBookmarked != null) nextRaw['is_bookmarked'] = isBookmarked;
    if (timeCapsuleUnlockAt != null) {
      nextRaw['time_capsule_unlock_at'] = timeCapsuleUnlockAt;
    }
    if (burnedAt != null) nextRaw['burned_at'] = burnedAt;
    return SpreadEntry(
      id: id,
      bookId: bookId,
      entryDate: entryDate,
      title: title ?? this.title,
      dayNarrative: dayNarrative ?? this.dayNarrative,
      truthNarrative: truthNarrative ?? this.truthNarrative,
      emotions: emotions ?? this.emotions,
      tags: tags ?? this.tags,
      isBookmarked: isBookmarked ?? this.isBookmarked,
      timeCapsuleUnlockAt: timeCapsuleUnlockAt ?? this.timeCapsuleUnlockAt,
      burnedAt: burnedAt ?? this.burnedAt,
      rawJson: nextRaw,
    );
  }

  Map<String, dynamic> toJson() {
    final map = Map<String, dynamic>.from(rawJson);
    map['id'] = id;
    map['book_id'] = bookId;
    map['entry_date'] = entryDate;
    map['title'] = title;
    map['day_narrative'] = dayNarrative;
    map['truth_narrative'] = truthNarrative;
    map['emotions'] = emotions.map((e) => e.toJson()).toList();
    map['tags'] = tags;
    map['is_bookmarked'] = isBookmarked;
    if (timeCapsuleUnlockAt != null) {
      map['time_capsule_unlock_at'] = timeCapsuleUnlockAt;
    }
    if (burnedAt != null) {
      map['burned_at'] = burnedAt;
    }
    return map;
  }
}

class SpreadBundle {
  final SpreadEntry entry;
  final List<SutraAttachment> attachments;

  const SpreadBundle({
    required this.entry,
    required this.attachments,
  });

  factory SpreadBundle.fromJson(Map<String, dynamic> json) {
    final attRaw = json['attachments'] as List<dynamic>? ?? const [];
    return SpreadBundle(
      entry: SpreadEntry.fromJson(json['entry'] as Map<String, dynamic>),
      attachments: attRaw
          .map((a) => SutraAttachment.fromJson(a as Map<String, dynamic>))
          .toList(),
    );
  }

  SpreadBundle copyWith({
    SpreadEntry? entry,
    List<SutraAttachment>? attachments,
  }) {
    return SpreadBundle(
      entry: entry ?? this.entry,
      attachments: attachments ?? this.attachments,
    );
  }
}

class SearchHit {
  final String entryId;
  final String bookId;
  final String entryDate;
  final String title;
  final String snippet;

  const SearchHit({
    required this.entryId,
    required this.bookId,
    required this.entryDate,
    required this.title,
    required this.snippet,
  });

  factory SearchHit.fromJson(Map<String, dynamic> json) {
    return SearchHit(
      entryId: json['entry_id'] as String? ?? '',
      bookId: json['book_id'] as String? ?? '',
      entryDate: json['entry_date'] as String? ?? '',
      title: json['title'] as String? ?? 'Untitled Leaf',
      snippet: json['snippet'] as String? ?? '',
    );
  }
}

class CalendarEntryItem {
  final SutraBook book;
  final SpreadBundle bundle;

  const CalendarEntryItem({
    required this.book,
    required this.bundle,
  });
}

class VaultSyncStatus {
  final bool vaultInitialized;
  final bool vaultUnlocked;
  final bool syncConnected;
  final String? serverUrl;
  final String? accountHandle;
  final String? deviceId;
  final int pendingOps;
  final int cursorSeq;
  final String? lastSyncAt;

  const VaultSyncStatus({
    required this.vaultInitialized,
    required this.vaultUnlocked,
    required this.syncConnected,
    this.serverUrl,
    this.accountHandle,
    this.deviceId,
    required this.pendingOps,
    required this.cursorSeq,
    this.lastSyncAt,
  });

  factory VaultSyncStatus.fromJson(Map<String, dynamic> json) {
    return VaultSyncStatus(
      vaultInitialized: json['vault_initialized'] as bool? ?? false,
      vaultUnlocked: json['vault_unlocked'] as bool? ?? false,
      syncConnected: json['sync_connected'] as bool? ?? false,
      serverUrl: json['server_url'] as String?,
      accountHandle: json['account_handle'] as String?,
      deviceId: json['device_id'] as String?,
      pendingOps: (json['pending_ops'] as num?)?.toInt() ?? 0,
      cursorSeq: (json['cursor_seq'] as num?)?.toInt() ?? 0,
      lastSyncAt: json['last_sync_at'] as String?,
    );
  }

  static const empty = VaultSyncStatus(
    vaultInitialized: false,
    vaultUnlocked: false,
    syncConnected: false,
    pendingOps: 0,
    cursorSeq: 0,
  );
}

class SyncConnectResult {
  final VaultSyncStatus status;
  final String? recoveryKey;
  final int pushed;
  final int applied;

  const SyncConnectResult({
    required this.status,
    this.recoveryKey,
    required this.pushed,
    required this.applied,
  });

  factory SyncConnectResult.fromJson(Map<String, dynamic> json) {
    return SyncConnectResult(
      status: VaultSyncStatus.fromJson(json['status'] as Map<String, dynamic>),
      recoveryKey: json['recovery_key'] as String?,
      pushed: (json['pushed'] as num?)?.toInt() ?? 0,
      applied: (json['applied'] as num?)?.toInt() ?? 0,
    );
  }
}

class SyncRunResult {
  final int pushed;
  final int pulled;
  final int applied;
  final int latestSeq;
  final VaultSyncStatus status;

  const SyncRunResult({
    required this.pushed,
    required this.pulled,
    required this.applied,
    required this.latestSeq,
    required this.status,
  });

  factory SyncRunResult.fromJson(Map<String, dynamic> json) {
    return SyncRunResult(
      pushed: (json['pushed'] as num?)?.toInt() ?? 0,
      pulled: (json['pulled'] as num?)?.toInt() ?? 0,
      applied: (json['applied'] as num?)?.toInt() ?? 0,
      latestSeq: (json['latest_seq'] as num?)?.toInt() ?? 0,
      status: VaultSyncStatus.fromJson(json['status'] as Map<String, dynamic>),
    );
  }
}
