import 'package:flutter_test/flutter_test.dart';
import 'package:jampacked/screens/login_screen.dart';
import 'package:jampacked/services/auth_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../helpers.dart';

Future<AuthService> pumpLogin(WidgetTester tester, {String? error}) async {
  SharedPreferences.setMockInitialValues({});
  final convex = FakeConvex();
  final auth = AuthService(convex, FakeClerk(signedIn: error != null))
    ..loading = false
    ..error = error;
  await pumpScreen(tester, const LoginScreen(), convex: convex, auth: auth);
  return auth;
}

void main() {
  testWidgets("shows Clerk's sign-in and starts the sign-up clock", (
    tester,
  ) async {
    final auth = await pumpLogin(tester);
    expect(find.text('JamPacked'), findsOneWidget);
    expect(find.text('Clerk sign in'), findsOneWidget);
    expect(
      find.textContaining('Sign up with the email address'),
      findsOneWidget,
    );
    expect(auth.signUpStarted, isNotNull);
  });

  testWidgets('a refused sign-in shows why and offers to sign out', (
    tester,
  ) async {
    final auth = await pumpLogin(
      tester,
      error: 'Verify your email address first',
    );
    expect(find.text('Verify your email address first'), findsOneWidget);
    expect(find.text('Clerk sign in'), findsNothing);
    await tester.tap(find.text('Sign out and try again'));
    await tester.pumpAndSettle();
    expect((auth.clerk as FakeClerk).signOuts, 1);
    expect(find.text('Clerk sign in'), findsOneWidget);
  });

  testWidgets('links to the terms and privacy policy', (tester) async {
    final links = fakeUrlLauncher();
    await pumpLogin(tester);
    await tapOn(tester, find.textContaining('Terms and Privacy Policy'));
    expect(links.opened, ['https://jampacked.co.nz/legal/']);
  });
}
