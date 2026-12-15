import 'package:flutter/widgets.dart';

import 'clerk_mobile.dart'
    if (dart.library.js_interop) 'clerk_web.dart'
    as platform;

/// Clerk sign-in, one way per platform: clerk_flutter on phones, Clerk JS on the web build
/// (clerk_flutter has no web support). [AuthService] only talks to this.
abstract class Clerk extends ChangeNotifier {
  static Future<Clerk> load(String publishableKey) =>
      platform.load(publishableKey);

  bool get signedIn;

  /// A JWT from the `convex` JWT template, for [ConvexClient.authToken]; null when signed out.
  Future<String?> token();

  Future<void> signOut();

  /// Deletes the Clerk account (signing out with it). The JamPacked side goes first: [AuthService.deleteAccount].
  Future<void> deleteAccount();

  /// Sign in / sign up: clerk_flutter's own panel on phones, a button to Clerk's hosted page on web.
  Widget signInView();

  /// Wraps the app, for [MaterialApp.builder]; clerk_flutter needs its state above its widgets.
  Widget wrap(Widget app) => app;
}
