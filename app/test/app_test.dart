import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jampacked/config.dart';
import 'package:jampacked/main.dart' as app;
import 'package:jampacked/screens/business_picker_screen.dart';
import 'package:jampacked/screens/home_shell.dart';
import 'package:jampacked/screens/login_screen.dart';
import 'package:jampacked/services/auth_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'fixtures.dart';
import 'helpers.dart';

void main() {
  test('CONVEX_URL defaults to the local dev backend', () {
    expect(convexUrl, 'http://127.0.0.1:3210');
  });

  test('the Clerk key defaults to the development instance', () {
    expect(clerkPublishableKey, startsWith('pk_test_'));
  });

  testWidgets("main() offers a retry when sign-in can't start", (tester) async {
    // Tests have no network, so Clerk can't load.
    SharedPreferences.setMockInitialValues({});
    await tester.runAsync(app.main);
    await tester.pumpAndSettle();
    expect(find.textContaining("Can't reach JamPacked"), findsOneWidget);
    expect(find.text('Try again'), findsOneWidget);
  });

  testWidgets('start() boots to the sign-in screen when Clerk is signed out', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    app.start(FakeClerk());
    await tester.pumpAndSettle();
    expect(find.byType(LoginScreen), findsOneWidget);
    expect(find.text('Clerk sign in'), findsOneWidget);
  });

  group('auth gate', () {
    Future<void> pumpGate(WidgetTester tester, AuthService auth) => pumpScreen(
      tester,
      const app.JamPackedApp(),
      convex: auth.convex as FakeConvex,
      auth: auth,
    );

    testWidgets('spinner while restoring', (tester) async {
      final auth = AuthService(fakeWith(), FakeClerk(signedIn: true));
      await tester.pumpWidget(
        wrapProviders(auth.convex, auth, const app.JamPackedApp()),
      );
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.byType(LoginScreen), findsNothing);
    });

    testWidgets('a save in flight blocks taps and shows a progress bar', (
      tester,
    ) async {
      final auth = AuthService(fakeWith(), FakeClerk())..loading = false;
      await pumpGate(tester, auth);
      expect(find.byType(LinearProgressIndicator), findsNothing);
      auth.convex.pending.value = 1;
      await tester.pump();
      expect(find.byType(LinearProgressIndicator), findsOneWidget);
      expect(
        find.byWidgetPredicate((w) => w is AbsorbPointer && w.absorbing),
        findsOneWidget,
      );
      auth.convex.pending.value = 0;
      await tester.pump();
      expect(find.byType(LinearProgressIndicator), findsNothing);
    });

    testWidgets('login screen when signed out', (tester) async {
      await pumpGate(
        tester,
        AuthService(fakeWith(), FakeClerk())..loading = false,
      );
      expect(find.byType(LoginScreen), findsOneWidget);
    });

    testWidgets('business picker when signed in without a business today', (
      tester,
    ) async {
      final auth = signedIn(fakeWith())..business = null;
      await pumpGate(tester, auth);
      expect(find.byType(BusinessPickerScreen), findsOneWidget);
      await tester.tap(find.text('Kai Cafe'));
      await tester.pumpAndSettle();
      expect(find.byType(HomeShell), findsOneWidget);
    });

    testWidgets('home shell when signed in, swapping back on sign-out', (
      tester,
    ) async {
      final convex = fakeWith();
      final auth = signedIn(convex);
      await pumpGate(tester, auth);
      expect(find.byType(HomeShell), findsOneWidget);
      SharedPreferences.setMockInitialValues({});
      await auth.logout();
      await tester.pumpAndSettle();
      expect(find.byType(LoginScreen), findsOneWidget);
    });
  });
}
