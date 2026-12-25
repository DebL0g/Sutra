import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sutra_mobile/bridge/sutra_bridge.dart';
import 'package:sutra_mobile/main.dart';

void main() {
  testWidgets('Cover -> Open Journal -> Mood Chop -> Chigaidana Shelf -> Sync Sheet',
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

    // 1. Cover renders Daily Chronicle + Great Wave
    expect(find.text('Daily Chronicle'), findsOneWidget);
    expect(find.text('The Great Wave'), findsOneWidget);

    // 2. Open book -> lands on "The Day" page with starter entry
    await tester.tap(find.byKey(const Key('cover_open_btn')));
    await tester.pumpAndSettle();
    expect(find.text('Plum Blossoms at Dusk'), findsOneWidget);

    // 3. Switch to "How Today Felt" page & tap Calm mood chop
    await tester.tap(find.byKey(const Key('tab_how_felt')));
    await tester.pumpAndSettle();
    expect(find.text('How Today Felt'), findsOneWidget);
    await tester.tap(find.byKey(const Key('mood_serenity')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Calm · Quiet & unhurried'), findsOneWidget);

    // 4. Open Chigaidana Shelf & toggle Moonlit Shoji
    await tester.tap(find.text('← Shelf'));
    await tester.pumpAndSettle();
    expect(find.text('SUTRA Library'), findsOneWidget);
    await tester.tap(find.byKey(const Key('shelf_ambiance_toggle')));
    await tester.pumpAndSettle();
    expect(find.text('☾ Moonlit'), findsOneWidget);

    // 5. Open Encrypted Sync & Vault Lock sheet and verify zero-knowledge contract
    await tester.tap(find.byKey(const Key('shelf_sync_btn')));
    await tester.pumpAndSettle();
    expect(find.text('Encrypted Sync & Vault Lock'), findsOneWidget);
    expect(
      find.text('ZERO-KNOWLEDGE ARGON2ID + XCHACHA20-POLY1305'),
      findsOneWidget,
    );
  });
}
