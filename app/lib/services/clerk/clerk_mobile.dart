// coverage:ignore-file
// The clerk_flutter wrapper only runs on a phone with Clerk reachable; it is checked by hand (DOCUMENTATION.md §15).
import 'dart:async';
import 'dart:convert';

import 'package:clerk_auth/clerk_auth.dart' show Persistor;
import 'package:clerk_flutter/clerk_flutter.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'clerk.dart';

Future<Clerk> load(String publishableKey) async => _MobileClerk(
  await ClerkAuthState.create(
    config: ClerkAuthConfig(
      publishableKey: publishableKey,
      persistor: _SecurePersistor(),
    ),
  ),
);

/// Keeps Clerk's client and session tokens in the Keychain / Keystore, not the plain JSON file its
/// default persistor writes (that one still holds its image cache's ETags, which aren't secret).
class _SecurePersistor implements Persistor {
  static const _store = FlutterSecureStorage();
  static const _prefix = 'clerk.';

  @override
  Future<void> initialize() async {}

  @override
  void terminate() {}

  @override
  Future<T?> read<T>(String key) async {
    final s = await _store.read(key: '$_prefix$key');
    return s == null ? null : json.decode(s) as T?;
  }

  @override
  FutureOr<void> write<T>(String key, T value) =>
      _store.write(key: '$_prefix$key', value: json.encode(value));

  @override
  FutureOr<void> delete(String key) => _store.delete(key: '$_prefix$key');
}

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
  Future<void> deleteAccount() => _state.deleteUser();

  @override
  Widget signInView() => const ClerkAuthentication();

  @override
  Widget wrap(Widget app) => ClerkAuth(
    authState: _state,
    child: ClerkErrorListener(child: app),
  );
}
