import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'config.dart';
import 'screens/business_picker_screen.dart';
import 'screens/home_shell.dart';
import 'screens/login_screen.dart';
import 'services/auth_service.dart';
import 'services/clerk/clerk.dart';
import 'services/convex_client.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // A release build made without deploy/ settings would ship pointing at localhost with the Clerk test key.
  // coverage:ignore-start
  if (kReleaseMode && !const bool.hasEnvironment('CONVEX_URL')) {
    throw StateError('Release build without CONVEX_URL: build with deploy/');
  }
  // coverage:ignore-end
  final Clerk clerk;
  try {
    clerk = await Clerk.load(clerkPublishableKey);
  } catch (e) {
    debugPrint('Clerk failed to load: $e');
    return runApp(const _Offline());
  }
  // Real Clerk only; start() itself is tested with a FakeClerk.
  // coverage:ignore-start
  start(clerk);
  // coverage:ignore-end
}

/// Runs the app once Clerk is ready.
void start(Clerk clerk) {
  final convex = ConvexClient(convexUrl);
  final auth = AuthService(convex, clerk)..restore();
  runApp(
    MultiProvider(
      providers: [
        Provider.value(value: convex),
        ChangeNotifierProvider.value(value: auth),
      ],
      child: const JamPackedApp(),
    ),
  );
}

class JamPackedApp extends StatelessWidget {
  const JamPackedApp({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    return MaterialApp(
      title: 'JamPacked',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(),
      builder: (context, child) =>
          auth.clerk.wrap(_WhileSaving(convex: context.read(), child: child!)),
      home: auth.loading
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : auth.user == null
          ? const LoginScreen()
          : auth.business == null
          ? const BusinessPickerScreen()
          : HomeShell(key: ValueKey(auth.business!.id)),
    );
  }
}

/// While a save is in flight: taps are ignored (no double saves, no closing two screens) and a thin
/// progress bar runs along the top. Requests time out ([ConvexClient.timeout]), so it never sticks.
class _WhileSaving extends StatelessWidget {
  const _WhileSaving({required this.convex, required this.child});
  final ConvexClient convex;
  final Widget child;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: convex.pending,
    builder: (_, pending, _) => Stack(
      children: [
        AbsorbPointer(absorbing: pending > 0, child: child),
        if (pending > 0)
          const Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              bottom: false,
              child: LinearProgressIndicator(minHeight: 3),
            ),
          ),
      ],
    ),
  );
}

/// Sign-in couldn't start (no connection on launch).
class _Offline extends StatelessWidget {
  const _Offline();

  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    theme: buildTheme(),
    home: Scaffold(
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text("Can't reach JamPacked. Check your connection."),
            const SizedBox(height: 12),
            FilledButton(onPressed: main, child: const Text('Try again')),
          ],
        ),
      ),
    ),
  );
}
