# Move sign-in to Clerk

**Priority:** High · **Status:** Ready to release, branch `clerk-auth` (development and production instances set up, 29 Nov 2026)

## Problem
Sign-in was the development system: passwords hashed in Convex and session tokens. Known gaps:

- open registration: anyone with the URL could create an account and a business
- no rate limiting on sign-in
- no password reset

## Why it matters
Not safe for real customers. Clerk handles passwords, resets, rate limiting, and Google / Apple sign-in,
and the same account works on the website and both phone apps.

## Done (branch `clerk-auth`)
How it works: [DOCUMENTATION.md §9](../DOCUMENTATION.md#9-authentication-roles--security); setup:
[§15](../DOCUMENTATION.md#15-clerk-setup).

- [x] Clerk development instance: email + password, verification at sign-up, names required, JWT
  template `convex`
- [x] `backend/convex/auth.config.ts`; `CLERK_JWT_ISSUER_DOMAIN` on dev Convex
- [x] `users.tokenIdentifier` (+ index); `getUser` uses `ctx.auth`; `sessionToken` args, the `sessions` table,
  password hashing, `createPlatformAdmin` and the seed removed (a clean cutover: no old sign-in alongside)
- [x] `auth:signIn` links existing accounts by **verified** email on first Clerk sign-in, claims invites,
  and keeps the name in step with Clerk
- [x] Flutter: `clerk_flutter` on phones, Clerk JS on the web build (no web support in `clerk_flutter`),
  Clerk JWT as `Authorization: Bearer`; new accounts set up their business on the business picker
- [x] Website `/admin` signs in with Clerk JS
- [x] Tests (100% coverage on backend, website; app at 99.6%, the rest needs a device) and docs
- [x] Web sign-up, business setup and `/admin` tested against dev

## To do
- [ ] Test `clerk_flutter` sign-in on an Android phone (and iOS when there's a Mac)
- [x] Clerk production instance (cloned from development) on `jampacked.co.nz`: `clerk.`, `accounts.` and the
  three email records in Cloudflare (DNS only), SSL issued; `convex` JWT template; social sign-in off
- [x] `CLERK_JWT_ISSUER_DOMAIN=https://clerk.jampacked.co.nz` on production Convex, `pk_live_` key in
  `CLERK_KEY` in `deploy/deploy.sh`
- [ ] Merge and release; then Logan and Tim sign up on production and get `platform:setPlatformAdmin`
- [ ] Keep `clerk_flutter`'s sign-in in secure storage (a `flutter_secure_storage` persistor), before the
  store release ([pre-launch-audit.md](pre-launch-audit.md))
- [ ] Production native apps in Clerk: Android package and iOS bundle id
- [ ] If offering Google sign-in on iOS, also offer Sign in with Apple ([app-store-release.md](app-store-release.md));
  both need their redirect URLs in Clerk's allowlist
- [ ] New demo and test accounts (the seed went with passwords; [test-accounts.md](../test-accounts.md)), and
  `scripts/backend-timings.mjs` with them ([performance.md](../performance.md))
- [ ] Drop `passwordHash` / `passwordSalt` from the schema once no row has them

## Notes
- Clerk holds identity (email, password, social logins); Convex keeps the `users` row, memberships, roles
  and all business data.
- Billing was waiting on this: now the website signs admins in, it can send them to `/store/?business=<id>`
  so payments unlock their business without matching by hand ([billing-stripe.md](billing-stripe.md)).
- `clerk_flutter` is a community-maintained beta (0.0.18-beta): breaking changes are possible before 1.0. Only
  `app/lib/services/clerk/clerk_mobile.dart` touches it.
- Its passkeys plugin's web half is registered by Flutter even though the web build doesn't use it, and
  crashes on start; `app/web/index.html` stubs `PasskeyAuthenticator` to stop that.
