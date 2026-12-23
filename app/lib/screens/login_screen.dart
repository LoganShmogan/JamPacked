import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../config.dart';
import '../services/auth_service.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// Signing in and creating an account are Clerk's (its panel on phones, its hosted page on web).
/// A new account sets up its business next, on the business picker.
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  @override
  void initState() {
    super.initState();
    context.auth.signUpStarted ??= DateTime.now();
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.only(bottom: 20),
                      child: AppLogo(size: 96),
                    ),
                  ),
                  // The wordmark: "Jam" bold, "Packed" lighter in a brand pink. Hot Magenta, not
                  // Blush Coral, because coral is too faint to read on white.
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text.rich(
                      const TextSpan(
                        text: 'Jam',
                        children: [
                          TextSpan(
                            text: 'Packed',
                            style: TextStyle(
                              fontWeight: FontWeight.w500,
                              color: AppColors.magenta,
                            ),
                          ),
                        ],
                      ),
                      semanticsLabel: 'JamPacked',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.headlineLarge!
                          .copyWith(color: AppColors.jam),
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Food safety records for NZ & Australian businesses',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppColors.muted),
                  ),
                  const SizedBox(height: 32),
                  if (auth.error != null) ...[
                    Text(
                      auth.error!,
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.bad),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: auth.logout,
                      child: const Text('Sign out and try again'),
                    ),
                  ] else
                    auth.clerk.signInView(),
                  const SizedBox(height: 16),
                  const Text(
                    'Invited by your workplace? Sign up with the email address the invite went to.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppColors.muted, fontSize: 12),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: () => openUrl('$siteUrl/legal/'),
                    child: const Text(
                      'By signing up you agree to the Terms and Privacy Policy',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 12),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    '© Save Point Limited',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppColors.muted, fontSize: 12),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
