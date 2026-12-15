/// Convex deployment URL. Override per environment:
///   flutter run --dart-define=CONVEX_URL=https://your-deployment.convex.cloud
/// Android emulator reaching a local backend: --dart-define=CONVEX_URL=http://10.0.2.2:3210
const convexUrl = String.fromEnvironment(
  'CONVEX_URL',
  defaultValue: 'http://127.0.0.1:3210',
);

/// The website: legal documents, help and account deletion.
const siteUrl = 'https://jampacked.co.nz';

/// Clerk publishable key (public; it ships in the app). Defaults to the development instance, which
/// the dev Convex deployment trusts. Production builds pass the pk_live_ key (deploy/deploy.sh).
const clerkPublishableKey = String.fromEnvironment(
  'CLERK_PUBLISHABLE_KEY',
  defaultValue:
      'pk_test_Y3JlYXRpdmUtcGhlYXNhbnQtMjQwNS5jbGVyay5hY2NvdW50cy5kZXYk',
);
