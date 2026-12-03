// coverage:ignore-file
// The clerk_flutter wrapper only runs on a phone with Clerk reachable; it is checked by hand (DOCUMENTATION.md §15).
import 'package:clerk_flutter/clerk_flutter.dart';
import 'package:flutter/widgets.dart';

import 'clerk.dart';

Future<Clerk> load(String publishableKey) async => _MobileClerk(
  await ClerkAuthState.create(
    config: ClerkAuthConfig(publishableKey: publishableKey),
  ),
);

class _MobileClerk extends Clerk {
  _MobileClerk(this._state) {
    _state.addListener(notifyListeners);
  }
  final ClerkAuthState _state;

  @override
  bool get signedIn => _state.isSignedIn;

  @override
  Future<String?> token() async =>
      signedIn ? (await _state.sessionToken(templateName: 'convex')).jwt : null;

  @override
  Future<void> signOut() => _state.signOut();

  @override
  Widget signInView() => const ClerkAuthentication();

  @override
  Widget wrap(Widget app) => ClerkAuth(
    authState: _state,
    child: ClerkErrorListener(child: app),
  );
}
