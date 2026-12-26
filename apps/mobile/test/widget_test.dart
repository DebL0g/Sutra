import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sutra_mobile/bridge/sutra_bridge.dart';
import 'package:sutra_mobile/main.dart';

void main() {
  testWidgets(
      'Full Mobile Flow: Cover -> Journal + Memories -> Mood Stamp -> Burn Sheet -> Koyomi Calendar -> Shelf -> Sync',
      (WidgetTester tester) async {
    tester.view.physicalSize = const Size(390 * 2, 844 * 2);
    tester.view.devicePixelRatio = 2.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final bridge = SutraBridge();
    await bridge.init(forcePreview: true);

    await tester.pumpWidget(
      SutraMobileApp(
        bridge: bridge,
        animateAtmosphere: false,
      ),
    );
    await tester.pumpAndSettle();

    // 1. Cover renders Daily Chronicle + uncropped Great Wave
    expect(find.text('Daily Chronicle'), findsOneWidget);
    expect(find.text('The Great Wave'), findsOneWidget);

    // 2. Open book -> lands on "The Day" page with photo memory, voice slip & note slip
    await tester.tap(find.byKey(const Key('cover_open_btn')));
    await tester.pumpAndSettle();
    expect(find.text('Plum Blossoms at Dusk'), findsOneWidget);
    expect(find.text('Courtyard rain voice memo'), findsOneWidget);

    // 2b. Verify Photo dialog exposes real Camera & Gallery pickers
    await tester.tap(find.text('+ Photo'));
    await tester.pumpAndSettle();
    expect(find.text('📷 Camera'), findsOneWidget);
    expect(find.text('🖼 Gallery'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();

    // 3. Switch to "How Today Felt" page & press Calm mood chop
    await tester.tap(find.byKey(const Key('tab_how_felt')));
    await tester.pumpAndSettle();
    expect(find.text('How Today Felt'), findsOneWidget);
    await tester.tap(find.byKey(const Key('mood_serenity')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Calm · Quiet & unhurried'), findsOneWidget);

    // 4. Open Burn Ritual sheet & close safely
    await tester.tap(find.byKey(const Key('journal_burn_btn')));
    await tester.pumpAndSettle();
    expect(find.text('Impermanence Burn Ritual'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close).last);
    await tester.pumpAndSettle();

    // 5. Open Koyomi Mood Almanac & verify Time Capsule + Search
    await tester.tap(find.byKey(const Key('journal_koyomi_btn')));
    await tester.pumpAndSettle();
    expect(find.text('暦 Koyomi Almanac'), findsOneWidget);
    expect(find.text('Letter to Next Winter'), findsOneWidget);

    // 6. Back to cover -> Shelf -> toggle Moonlit -> Sync Sheet
    await tester.tap(find.byKey(const Key('koyomi_back_btn')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('cover_shelf_btn')));
    await tester.pumpAndSettle();
    expect(find.text('SUTRA Library'), findsOneWidget);
    await tester.tap(find.byKey(const Key('shelf_ambiance_toggle')));
    await tester.pumpAndSettle();
    expect(find.text('☾'), findsOneWidget);

    await tester.tap(find.byKey(const Key('shelf_sync_btn')));
    await tester.pumpAndSettle();
    expect(find.text('Encrypted Sync & Vault Lock'), findsOneWidget);
    expect(
      find.text('ZERO-KNOWLEDGE ARGON2ID + XCHACHA20-POLY1305'),
      findsOneWidget,
    );
  });
}
