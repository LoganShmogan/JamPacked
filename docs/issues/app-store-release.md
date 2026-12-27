# Releasing to the Play Store & App Store

**Priority:** High · **Status:** In progress (Google Play first, App Store after)

## Problem
Only the web build is deployed (`deploy/deploy.sh`). The Android and iOS apps haven't been set up for store
release.

## Why it matters
Most staff will use the app on a phone in the chiller or at the back door, so the store apps are the main
way customers will use it.

## Next steps (updated 27 Dec 2026)
Done 27 Dec: Play Console account, app created, App content declarations, store listing (assets and text in
[docs/store/play/](../store/play/listing.md)), production clean-up, demo account (`demo:fill`), and v0.4.1 on
Play internal testing. Left: steps 3, 5, 8 and 9 below.

Original plan (21 Dec 2026):
Google Play is the goal; the App Store follows once a Mac or macOS CI is sorted. Every store requirement
that needs code was done in v0.3.0, and the app and website carry the new branding. What's left, in order:

1. **Play Console account** as an organisation (Save Point Limited, D-U-N-S 758849184), and register
   `nz.co.jampacked.app`
2. **Production clean-up** (Convex dashboard): wipe the `@jampacked.test` accounts, remove `SEED_ALLOWED`,
   make Logan and Tim platform admins, confirm `BILLING_ENFORCED`
3. **One real Stripe payment** unlocks a business end to end; **one backup restore** tested
4. **Demo account** on production with realistic data, for the reviewers
5. **Legal review** of the Privacy Policy and Terms by a NZ lawyer (both still marked draft)
6. **Release bundle**: `deploy/build-android.sh`, then enrol in Play App Signing
7. **Listing**: screenshots from the release build, the 1024×500 feature graphic (Lily's hero jar on
   mulberry), short and full descriptions, data safety form, content rating, target audience, app access
   (demo login), account deletion URL (`https://jampacked.co.nz/delete-account/`)
8. **Internal testing**: upload, then Logan and Tim run part 3 of
   [store-submission-checklist.md](store-submission-checklist.md) on their own phones
9. **Submit** for production review; once live, set `playStoreUrl` and add the Play badge to the website

## To do
Accounts & listings:
- [x] Google Play developer account (27 Dec 2026). [ ] Apple Developer Program (yearly fee), both as an
  organisation (Save Point Limited), which needs a D-U-N-S number: start early. A *personal* Play account
  would first need a closed test with 12+ testers for 14 days. *Check both at sign-up.*
- [x] App name (JamPacked), bundle ID / application ID (`nz.co.jampacked.app`), icons (rebranded 21 Dec 2026)
- [ ] Screenshots, descriptions. The website's screenshots (390×844 at 2×, so 780×1688) can't be reused:
  Play allows at most 2:1, and the App Store wants its own sizes (e.g. 6.9" iPhone). Play also needs a
  1024×500 feature graphic
- [ ] Play: content rating, target audience, app access (the demo login), account deletion URL.
  Apple: age rating, support URL (`https://jampacked.co.nz/help/`), review notes (B2B, no purchasing in
  the app, guideline 3.1.3(f)), and either Apple's standard EULA or Apple's minimum terms in ours
- [x] Privacy policy URL (set in Play, 27 Dec 2026) (what's collected, where it's stored, how long; see
  [hosting-and-backups.md](hosting-and-backups.md))
- [ ] Google Play data-safety form and Apple privacy "nutrition label"

Requirements that need code:
- [x] In-app account deletion (v0.3.0): see [account-deletion-and-retention.md](account-deletion-and-retention.md)
- [ ] Sign in with Apple if any other social login is offered on iOS (see
  [clerk-authentication.md](clerk-authentication.md))
- [ ] **No prices, "buy" buttons or purchase links in the phone apps.** Licences are sold on the website
  ([billing-stripe.md](billing-stripe.md)). A business without a licence sees a neutral message (e.g. "Ask your
  account admin"). Check Apple's App Review Guidelines 3.1 (3.1.3 covers enterprise / multiplatform
  services) and Google Play's payments policy at submission time, as both change often. The app has none
  today (checked 6 Nov 2026), and Home's read-only banner for an unlicensed business is neutral
- [x] Links to the Terms and Privacy Policy on sign-up and in More (v0.3.0) ([legal-documents.md](legal-documents.md))
- [x] Camera permission text for barcode scanning: iOS `NSCameraUsageDescription` ("Scan product barcodes
  when receiving goods."), Android `CAMERA`. Three stray copies pasted inside the iOS scene manifest were
  removed (6 Nov 2026)
- [x] "Product data from Open Food Facts" where looked-up products show and on the Legal page (v0.3.0).
  Still to do: mention it in the store listings (ODbL; [legal-research.md §4](../legal-research.md)). The custom User-Agent is done (`products.ts`)
- [x] Demo account for the store reviewers (demo@jampacked.co.nz, Demo Bakery, filled with `demo:fill`)

Builds:
- [x] Android release signing with the upload keystore (v0.3.0). The keystore and a `key.properties`
  backup are in `JamPacked/Signing/`, outside the repo: keep a second copy somewhere safe, it can't be
  replaced. Build with `deploy/build-android.sh`
- [x] Cleartext traffic only in debug builds; release builds use HTTPS only (v0.3.0)
- [ ] Target SDK is Flutter's default (36 on Flutter 3.47): check Play's current requirement at submission
- [x] Android launch screen and themed (monochrome) icon in the new branding (21 Dec 2026)
- [ ] iOS launch screen still has the old design: update it before the App Store
- [ ] iOS: set the Apple team (`DEVELOPMENT_TEAM`), and decide iPad. The project targets iPhone and iPad
  (`TARGETED_DEVICE_FAMILY = "1,2"`), which means iPad screenshots and review on an iPad; or make it
  iPhone-only
- [ ] iOS: `ITSAppUsesNonExemptEncryption` = `NO` in `Info.plist` (HTTPS only), so each upload skips the
  export-compliance question
- [ ] iOS signing in Xcode, then `flutter build ipa --dart-define=CONVEX_URL=<production URL>` (needs a Mac)
- [ ] Internal testing tracks first (Play internal testing, TestFlight)
- [ ] Add the mobile builds to the deploy docs (DOCUMENTATION.md §14)
- [ ] Once listed: set `playStoreUrl` / `appStoreUrl` in `web/src/lib/site.ts`, so the after-payment page
  sends phones to the right store, and add the download badges ([website.md](website.md))

## Notes
- All three front ends (Android, iOS, web) talk to the same Convex backend; the device stores only
  Clerk's sign-in, so there's no per-platform database to set up.
