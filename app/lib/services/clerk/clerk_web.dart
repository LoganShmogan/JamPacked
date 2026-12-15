import 'dart:async';
import 'dart:convert';
import 'dart:js_interop';

import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

import 'clerk.dart';

/// Loads Clerk JS from the instance's own Frontend API (the host is encoded in the publishable key),
/// the way Clerk's script-tag install does.
Future<Clerk> load(String publishableKey) async {
  final host = utf8
      .decode(base64.decode(base64.normalize(publishableKey.split('_').last)))
      .replaceAll(r'$', '');
  final script = web.HTMLScriptElement()
    ..src = 'https://$host/npm/@clerk/clerk-js@5/dist/clerk.browser.js'
    ..crossOrigin = 'anonymous'
    ..setAttribute('data-clerk-publishable-key', publishableKey);
  final loaded = Completer<void>();
  script.onLoad.first.then((_) => loaded.complete());
  script.onError.first.then(
    (_) => loaded.completeError(StateError('Could not load Clerk')),
  );
  web.document.head!.append(script);
  await loaded.future;
  final clerk = _clerk!;
  await clerk.load().toDart;
  return _WebClerk(clerk);
}

class _WebClerk extends Clerk {
  _WebClerk(this._js) {
    _js.addListener(((JSAny? _) => notifyListeners()).toJS);
  }
  final _ClerkJs _js;

  @override
  bool get signedIn => _js.user != null;

  @override
  Future<String?> token() async =>
      (await _js.session
              ?.getToken({'template': 'convex'}.jsify() as JSObject)
              .toDart)
          ?.toDart;

  @override
  Future<void> signOut() => _js.signOut().toDart;

  @override
  Future<void> deleteAccount() async {
    await _js.user?.delete().toDart;
    await signOut();
  }

  @override
  Widget signInView() => FilledButton(
    onPressed: () => _js.redirectToSignIn(),
    child: const Text('Sign in or create an account'),
  );
}

@JS('Clerk')
external _ClerkJs? get _clerk;

extension type _ClerkJs._(JSObject _) implements JSObject {
  external JSPromise<JSAny?> load();
  external _User? get user;
  external _Session? get session;
  external JSPromise<JSAny?> signOut();
  external void redirectToSignIn();
  external JSFunction addListener(JSFunction listener);
}

extension type _User._(JSObject _) implements JSObject {
  external JSPromise<JSAny?> delete();
}

extension type _Session._(JSObject _) implements JSObject {
  external JSPromise<JSString?> getToken(JSObject options);
}
