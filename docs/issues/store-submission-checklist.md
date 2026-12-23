# Check and test before store submission

**Priority:** High · **Status:** Open

## Problem
Before applying to the App Store and Google Play, everything needs one full check on production builds,
on real phones. This list is the final gate. The work itself is tracked in the other issues; this file only
says what to check, and links to where the work lives. Tick items as we go, and re-run part 3 after any
big change.

## Why it matters
A rejection costs days per round trip, and the first real customers will meet whatever we ship. Apple
and Google both test with the demo login, so anything broken there is what they see.

## To do

### 1. Gates: these must be done first
- [ ] Clerk sign-in live on the website, web app and both phone apps ([clerk-authentication.md](clerk-authentication.md))
- [ ] Sign in with Apple, if Google sign-in is offered on iOS
- [ ] In-app account deletion works (built in v0.3.0; tick after part 3 confirms it on a phone) ([account-deletion-and-retention.md](account-deletion-and-retention.md))
- [ ] Pre-launch audit items closed: test accounts wiped, `SEED_ALLOWED` removed, platform admin accounts
  for Logan and Tim, Clerk's sign-in kept in secure storage ([pre-launch-audit.md](pre-launch-audit.md))
- [ ] Stripe: a real payment unlocked a business end to end ([billing-stripe.md](billing-stripe.md))
- [ ] Backups running and a restore tested once ([hosting-and-backups.md](hosting-and-backups.md))
- [ ] Privacy Policy and Terms published, provider list correct ([legal-documents.md](legal-documents.md), [../providers.md](../providers.md))
- [x] Android signed with the upload keystore (not debug), cleartext traffic off in release (v0.3.0)
- [ ] iOS team, signing and `ITSAppUsesNonExemptEncryption` set; iPhone-only or iPad decided

### 2. Automated checks
- [ ] Backend, app and website tests pass at 100% coverage ([../TESTING.md](../TESTING.md))
- [ ] `npm audit` clean for backend and website; `flutter analyze` clean
- [ ] CI green on the release commit

### 3. Manual test pass, on production builds
Run on: an Android phone (Play internal testing build), an iPhone (TestFlight build), and
`app.jampacked.co.nz` in a desktop browser. Use fresh accounts on production, not the seeded ones.

Sign-in and accounts
- [ ] Sign up, sign in, sign out, password reset (email arrives, link works)
- [ ] Google sign-in; Apple sign-in on iOS
- [ ] Invite a staff member; they sign up and land in the right business
- [ ] One person in two businesses: the business picker works
- [ ] Delete an account from inside the app; check what's kept for the 7-year records

Roles
- [ ] Admin, manager and staff each see only what they should (settings, invites, export are admin-only)

Main workflows (one business per programme type: NP1, NP2, NP3, Custom)
- [ ] Receive goods, including a barcode scan with the camera (permission prompt shows our text)
- [ ] Stock, locations, stocktake
- [ ] Production batches (manufacturer) and harvests (farm)
- [ ] Temperature checks, audits, corrective actions, records
- [ ] Trace a lot forwards and back
- [ ] Expiring and Due lists, Insights
- [ ] Export (admin only), and the file opens

Billing (without breaking store rules)
- [ ] No prices, "buy" buttons or purchase links anywhere in the phone apps
- [ ] An unlicensed business sees the neutral read-only message, can still view and export
- [ ] Paying on the website unlocks the business in the app

Phone-specific
- [ ] Poor signal or offline: sensible errors, nothing lost or duplicated
- [ ] Small screen and large text setting: nothing cut off
- [ ] Light and dark mode, if supported
- [ ] App icon, name and splash screen correct
- [ ] Links to Terms, Privacy Policy and Help open correctly

### 4. Store listing check
- [ ] Demo account for reviewers works on production and has realistic data
- [ ] Screenshots taken from the release builds, at each store's sizes
- [ ] Descriptions, support URL, privacy URL, account deletion URL
- [ ] Play data-safety form and Apple privacy label match what the app actually collects
- [ ] Content and age ratings; Apple review notes (B2B, no in-app purchasing, guideline 3.1.3(f))
- [ ] Open Food Facts credit where looked-up products show

### 5. Sign-off
- [ ] Logan and Tim have both done part 3 on their own phones
- [ ] Bugs found are fixed, or written up as issues and judged OK to ship
- [ ] Submit to Play internal testing and TestFlight first, then production review

## Notes
- The build and listing work itself is in [app-store-release.md](app-store-release.md).
- Check Apple's App Review Guidelines and Google Play's policies at submission time; both change often.
