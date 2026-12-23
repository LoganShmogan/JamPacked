# JamPacked: handover notes (design and code decisions)

Written 24 December 2026, at v0.4.0, for whoever picks JamPacked up next: a new team, a contractor, or an
AI agent. [DOCUMENTATION.md](DOCUMENTATION.md) is the reference: *what* every part is and how to run it.
This file is the other half: *why* things are the way they are, what was tried and dropped, which rules
must not be broken, and where the traps are. Read it once end to end before changing anything.

If something here disagrees with the code, the code wins; fix this file in the same pull request.

---

## Contents

1. [Read this first](#1-read-this-first)
2. [The product, in one page](#2-the-product-in-one-page)
3. [The stack, and why each piece was chosen](#3-the-stack-and-why-each-piece-was-chosen)
4. [Rules that must not be broken](#4-rules-that-must-not-be-broken)
5. [How the code is written](#5-how-the-code-is-written)
6. [Design system](#6-design-system)
7. [Interaction decisions (forms, saving, loading, errors)](#7-interaction-decisions-forms-saving-loading-errors)
8. [Security model and the December 2026 checks](#8-security-model-and-the-december-2026-checks)
9. [Records, retention and account deletion](#9-records-retention-and-account-deletion)
10. [Money: licences, Stripe and the store rules](#10-money-licences-stripe-and-the-store-rules)
11. [Environments, secrets, releases and deploys](#11-environments-secrets-releases-and-deploys)
12. [Traps (things that have bitten us or will)](#12-traps-things-that-have-bitten-us-or-will)
13. [Open work, in priority order](#13-open-work-in-priority-order)
14. [Notes for AI agents](#14-notes-for-ai-agents)
15. [Decision log](#15-decision-log)

---

## 1. Read this first

**What it is.** JamPacked is a food safety records app for New Zealand (and later Australian) food
businesses: cafés, kitchens, manufacturers, farms, retailers. Staff record deliveries, temperatures,
batches, harvests and checks on a phone as they work; JamPacked turns that into the records their MPI
National Programme (NP1, NP2, NP3) or custom food control plan asks for, traces stock both ways for
recalls, and pre-fills audits.

**Who owns it.** Save Point Limited (NZBN 9429053325013), trading as JamPacked. Logan Young built it; Tim is
co-founder (see the Founders Agreement outside this repo). Brand identity by Lily Corbett (December 2026).

**Where it's up to (24 Dec 2026).**
- Live: website `jampacked.co.nz`, web app `app.jampacked.co.nz`, Convex production in Sydney, Clerk
  production sign-in, Stripe Payment Links.
- Not yet: Google Play (the next goal), App Store (needs a Mac or macOS CI). Billing is built but
  `BILLING_ENFORCED` is off. Legal documents are drafts awaiting a lawyer.
- Every code requirement the stores have is done (account deletion, release signing, secure token storage,
  legal links, Open Food Facts credit). What's left is accounts, listings, a demo account and testing on
  real phones: [issues/app-store-release.md](issues/app-store-release.md).

**Reading order for a newcomer.**
1. This file.
2. [DOCUMENTATION.md](DOCUMENTATION.md) §1 (concepts), §2 (architecture), §9 (auth and roles), §10
   (retention), §13 (local development), §17 (releases).
3. [TESTING.md](TESTING.md) §1 and §5 (the 100% coverage rule and how to keep it).
4. [issues/README.md](issues/README.md): what's open.
5. [CHANGELOG.md](../CHANGELOG.md): what changed recently, in plain words.

**Repository map (one line each).**

| Folder | What | Language |
|---|---|---|
| `app/` | The app: one Flutter codebase for Android, iOS and the web app | Dart |
| `backend/` | Convex functions, schema and tests: all business logic | TypeScript |
| `web/` | The marketing website and the owner dashboard (`/admin`), a static Next.js export | TypeScript, React |
| `deploy/` | `deploy.sh` (production web and backend), `build-android.sh` (Play bundle), `production.env` | Bash |
| `scripts/` | Release prep, timing scripts, `fetch-satoshi.sh` | Bash, Node |
| `docs/` | Reference, testing, costs, providers, legal research, one file per open issue | Markdown |

Outside the repo, in the parent `JamPacked/` folder: `Branding/` (Lily's source files and guidelines PDF),
`Signing/` (the Android upload keystore: never commit, back up twice), `Legal/`, `Research/`, and the
store readiness review.

---

## 2. The product, in one page

**The problem.** NZ food businesses must keep records under the Food Act 2014: a National Programme (NP1
lowest risk, NP3 highest) or a Food Control Plan. Most do it on paper or in spreadsheets, badly, and panic
before a verifier visit. The records are boring, repetitive and mostly derivable from things staff already
do (receiving goods, checking fridges, making batches).

**The bet.** If recording happens in the flow of work (scan a barcode at the back door, tap a temperature),
the compliance paperwork can fill itself in. The name is the pitch: the jar fills up as you work, and at
audit time it's "jam packed" with every record you need.

**Who uses it.**
- Staff on phones, often gloved, in a chiller, at the back door, in a paddock, with poor signal. Design for
  thumbs, big targets, short forms, clear pass/fail.
- Managers and owners on phones or laptops: stock, trace, corrective actions, audits, exports.
- Verifiers never log in; they see exports and audits.

**Business model.** A licence per business, priced by programme: NP1 free for one person with no staff,
NP2 NZ$50/month or $500/year, NP3 $100/$1000, Custom $120/$1200, GST inclusive, 30-day money-back, no
trial. Sold only on the website (Stripe), never in the phone apps (store rules, §10). Running costs are
about NZ$57/month at launch ([costs.md](costs.md)); one NP2 customer covers them.

**What it deliberately isn't (yet).** No offline mode, no photo evidence, no live sync between devices,
no PDF reports, no AI features. Each was weighed and pushed back for scope; see
[DOCUMENTATION.md §16](DOCUMENTATION.md#16-known-limitations--roadmap).

---

## 3. The stack, and why each piece was chosen

Each entry: what we use, why, what was rejected, and what would make us change our minds.

### Flutter for the app (Android, iOS and web from one codebase)
- **Why:** one small team, three platforms. The same screens run as the store apps and as the web app at
  `app.jampacked.co.nz`, so a business can start in a browser and staff install the phone app later.
- **Rejected:** React Native (a second language next to the Dart we already had), native apps (three
  codebases), a PWA only (camera scanning and store presence matter to this market).
- **Cost of the choice:** the web build is heavy (about 2.65 MB before the sign-in screen, roughly 17 s on
  weak 4G; [issues/speed.md](issues/speed.md)). That's why the marketing site is separate Next.js, not
  Flutter.
- **Packages are kept few on purpose** ([DOCUMENTATION.md §11](DOCUMENTATION.md#packages)): `provider`,
  `http`, `shared_preferences`, `intl`, `mobile_scanner`, `share_plus`, `clerk_flutter`,
  `flutter_secure_storage`, `url_launcher`. No state management framework beyond `provider`, no code
  generation, no routing package.

### Convex for the backend
- **Why:** TypeScript functions with transactional writes, a typed schema, a dashboard, backups, and no
  servers to run. Production is in Sydney (`aws-ap-southeast-2`), close to NZ customers.
- **History:** it first ran self-hosted on Logan's home server (loganserver, Docker, Cloudflare Tunnel).
  Moved to Convex Cloud and Cloudflare Pages on 26 Nov 2026: a home server is not where a business's
  compliance records should live, and backups and uptime are Convex's job now.
- **Rejected:** Supabase/Postgres (row-level security is powerful but easy to get subtly wrong, and we
  wanted logic in one language next to the data), Firebase (document rules, vendor lock without
  transactions we liked).
- **What we don't use:** Convex's WebSocket client. See next entry.

### Convex over its HTTP API, not WebSockets
- **Why:** the Dart HTTP client works the same on web, Android and iOS with zero native build steps. The
  only Flutter WebSocket client for Convex needs a Rust toolchain for mobile.
- **How "live" is faked:** every successful mutation or action bumps `ConvexClient.changes`; every mounted
  `QueryBuilder` refetches. Pull-to-refresh is everywhere. A change on another device shows up on refresh or
  on the next local write.
- **When to revisit:** if two people working on the same screen at once becomes common (busy kitchens), or
  if refetch traffic grows. See the `recordTask` trap in §12.

### Clerk for sign-in
- **Why:** we used to keep our own passwords and sessions. Password resets, email verification, rate
  limiting, bot protection and later Google/Apple sign-in are a lot to own for a small team, and a breach
  of our own password table would be our fault. Moved on 29 Nov 2026 (v0.2.0).
- **How it fits:** Clerk holds identity; Convex holds users, memberships, roles and all data. The app sends
  a JWT from Clerk's `convex` template; Convex verifies it (`auth.config.ts`). The `users` row is found by
  `tokenIdentifier`, never by anything in the request args.
- **Risk we accepted:** `clerk_flutter` is a beta package (0.0.18-beta). Its file
  `app/lib/services/clerk/clerk_mobile.dart` is excluded from coverage and must be tested by hand on real
  phones. Watch its releases. MFA through it is untested (§8).

### Next.js static export on Cloudflare Pages for the website
- **Why static:** the marketing pages are the same for everyone; a static export is fast, cheap and has no
  server to attack. The owner dashboard (`/admin`) is a client-side page that fetches from Convex in the
  browser after Clerk sign-in.
- **Why Cloudflare Pages:** the DNS was already there, its free plan allows commercial use, and it serves
  both sites. **Vercel was rejected** because its free plan forbids commercial use.
- **Next 16 warning:** `web/AGENTS.md` says "This is NOT the Next.js you know". That file is regenerated by
  `next dev`. Read `web/node_modules/next/dist/docs/` before using an API from memory.
- **Tailwind 4:** configuration lives in `web/src/app/globals.css` (`@theme inline`), not a
  `tailwind.config` file.

### Stripe Payment Links and a webhook
- **Why links, not a custom checkout:** zero checkout code to maintain or secure, Stripe handles tax and
  receipts. `/store/?business=<id>` adds `client_reference_id` so the webhook knows which business paid.
- **Why the webhook decides the plan from the price, not the amount:** a promotion code once unlocked the
  wrong plan because the amount paid didn't match a list price (fixed v0.2.0).

### JSON export
- Every table with a `businessId` is paged into one JSON file (a test checks no table is missed). JSON
  because it is complete and lossless for a verifier or a future migration, and because it can't carry
  spreadsheet formula injection. PDF/CSV reports are wanted later ([issues/customer-reports.md](issues/customer-reports.md)).

### Open Food Facts for barcodes
- Free, open, good NZ coverage. Its ODbL licence requires a visible credit, which is in the app where
  looked-up products show, on the Legal page, and must go in store listings.

---

## 4. Rules that must not be broken

These are the load-bearing walls. Several are enforced by tests; the rest rely on reviewers.

1. **Business logic lives in Convex, not the app.** Temperature compliance, delivery status, corrective
   actions, audit scoring and auto-fill are computed server-side so a modified client can't bypass them.
   The app may mirror a rule for instant feedback (the temperature tick on the receive form) but the server
   decides. A December 2026 check found one place this was missing (delivery quantities, §8): validate every
   number and date server-side.
2. **Every business function starts with `requireMember(ctx, businessId, [roles])`** (`lib/session.ts`). It
   checks the Clerk identity, an active membership of that business, and the role when given.
3. **Every record fetched by id goes through `inBusiness(doc, businessId, "Name")`** so an id from another
   business is "not found". Never `ctx.db.get(id)` and use it raw.
4. **Identity only comes from the token.** No function takes a user id or email as an argument to decide
   who is calling.
5. **Every mutation that changes a record calls `logAudit()`** after writing, with field diffs. The only
   exception is `analytics:recordTask` (usage data, not a record).
6. **Nothing is deleted.** Records are voided with a reason, members deactivated, businesses archived,
   stock changed by append-only movements. `tests/retention.test.ts` scans the backend source and fails on
   any new `db.delete` or `db.replace`. Account deletion patches the user, it doesn't delete (§9).
7. **No prices, buy buttons or purchase links in the phone apps.** Licences are sold on the website only.
   An unlicensed business sees a neutral read-only message. Breaking this gets the app rejected (§10).
8. **100% test coverage in all three parts**, enforced in CI. Not a vanity number: it means every line has
   been run by a test, and it has caught real bugs ([TESTING.md §6](TESTING.md#6-bugs-the-tests-found)).
   Code that truly can't be tested (real Clerk on a device) is excluded explicitly with a comment saying why.
9. **Nothing secret in the repo, and the repo is public.** That includes fonts we can't redistribute
   (Satoshi, §6).
10. **Status colours are not brand colours.** Pass, warning and fail stay green, amber and red everywhere.
    A food safety status must never be mistaken for decoration (§6).

---

## 5. How the code is written

**The house style is "simplest thing that works".** No interface with one implementation, no factory for
one product, no config for a value that never changes, no scaffolding for later. Prefer the standard
library, then the platform, then an already-installed package, then a few lines of our own. Deleting code
is a good pull request. Logan's own words: prefer simplifying over adding complexity.

**Comments explain why, in plain English.** Not what the next line does. A comment like
`// Checked here, not only in the app: a negative quantity would put negative stock on the shelf.` is the
model. Docs and user-facing copy follow the same rule (below).

**Backend (`backend/convex/`).**
- One file per area (`deliveries.ts`, `stock.ts`, `production.ts`...), shared logic in `lib/`.
- Read `backend/convex/_generated/ai/guidelines.md` before writing Convex code; it overrides general
  knowledge of Convex APIs.
- Errors users should see are `throw new ConvexError("Plain sentence a staff member understands")`. The app
  shows that string as-is. Anything else becomes "Something went wrong" in the app and is logged.
- Validation pattern: `if (!(qty > 0)) throw ...` (the negated form also catches `NaN`).
- Tests: Vitest + `convex-test`, helpers in `tests/helpers.ts` (`setup`, `signIn(t, role)`, `item()`,
  `addSupplier`). Every new rule gets a test that the wrong input is rejected.

**App (`app/lib/`).**
- One file per screen in `screens/`, shared widgets in `widgets/common.dart`.
- `BuildContext` extension (`common.dart`): `context.q/m/a` call Convex with the current business added;
  `context.run(fn, success:)` shows server errors as a snackbar; `context.toast`; `context.recordTask`.
- `QueryBuilder(path:, args:, builder:)` fetches, refetches on any write, shows a spinner, and on failure an
  error with **Retry**. Use it for every screen that reads data.
- `ConvexClient` (`services/convex_client.dart`) is a thin HTTP client: 20 s timeout, counts writes in
  flight (`pending`), turns every failure into a `ConvexException` with a readable message.
- `AuthService` (`services/auth_service.dart`): Clerk sign-in, the business picked for today, roles.
- Tests: `flutter_test` with `FakeConvex` (handlers per function path, records calls) and `FakeClerk`, in
  `test/helpers.dart`. `pumpScreen` wraps a widget with providers and the theme.
- `app/screenshots/` renders the website's app screenshots from demo data with the real fonts. Not part of
  the normal test run: `flutter test screenshots`.

**Website (`web/src/`).**
- Copy lives in `lib/content.ts`, `lib/programmes.ts`, `lib/legal.ts`, `lib/site.ts` (prices, URLs), not in
  JSX, so it can be tested and reused for SEO.
- Help guides come from the app (`app/assets/help/guides.json`), synced by `npm run sync-guides`; CI fails
  if they differ.
- Tests render pages and check content, links and metadata (`tests/pages.test.tsx`). `next/font` and
  `next/image` are mocked in `tests/setup.ts`.

**Writing (copy, docs, commit messages).**
- Plain English, short sentences, NZ spelling (colour, licence, organisation).
- "JamPacked" is one word with a capital P. Never "Jam Packed" or "Jampacked" in copy.
- No em dashes in documents or printable material (a house preference); colons and full stops instead.
- No hyphenated filler in store listings.
- Changelog entries are written for the people who use JamPacked, not for developers.

---

## 6. Design system

### Where it comes from
Lily Corbett's brand guidelines (`JamPacked/Branding/JAM PACKED ASSETS/JamPacked-Design-Guidlines .pdf`,
outside the repo) define the logo, palette, type, pattern and hero illustration. The palette "draws on the
colours of fruit preserves": deep berry shades carry authority and trust, the pinks add warmth for accents
and alerts, white keeps it clean and hygienic.

### Palette and what each colour is for

| Name (guide) | Hex | App token (`theme.dart`) | Web token (`globals.css`) | Used for |
|---|---|---|---|---|
| Deep Mulberry | `#4F0028` | `AppColors.jam` | `--jam-dark` | App bar, primary buttons, headings, dark blocks (web header, hero, footer, pricing band) |
| Raspberry Wine | `#9E004F` | `AppColors.jamDark` | `--jam` | Secondary emphasis, links and small labels on white, text on blush tint, jar bodies |
| Hot Magenta | `#DB0078` | `AppColors.magenta` | `--magenta` | Small accents only ("Packed" in the sign-in wordmark) |
| Blush Coral | `#FF76A4` | `AppColors.coral` | `--rose` | Accents **on mulberry only** (web CTAs, eyebrow-free highlights, jar lids) |
| Pure White | `#FFFFFF` | surfaces | `--bg` | Page and card backgrounds |
| Blush tint | `#FFE8F0` | `AppColors.jamLight` | `--cream` | Selected states, gentle highlight panels |

Supporting neutrals (not in the guide, derived to sit with it): ink `#240012`/`#2A0015`, muted `#6E5A63`,
border `#EFE3E8`, surface `#FBF8F9`/`#FBF6F8`.

**Status colours stay separate:** ok `#2E7D32`, warn `#8A6800`, bad `#C62828`, each with a light background.
Hot Magenta looks close enough to red that it must never mark a failure. The guide suggests pinks "for
alerts"; we deliberately didn't follow that for pass/fail, because in a food safety app a status must be
unambiguous.

### Decisions behind the palette
- **Light with mulberry, not dark mulberry everywhere.** The guide's pages are all on Deep Mulberry. For
  the app's everyday screens (forms, lists, checklists) Logan chose white screens with a mulberry app bar
  and buttons: easier to read in a bright kitchen or chiller, and forms on dark backgrounds are harder to
  scan. The website uses mulberry for the header, hero, pricing band and footer (where Lily's full-colour
  logo is designed to sit) and white for everything you read.
- **"Pink is an add-on."** Logan wanted the pinks as accents, not the base. That matches the guide's own
  description. If a screen feels too pink, it's wrong.
- **Blush Coral never sits on white as text.** Its contrast on white is about 2.4:1, unreadable. On white we
  use Hot Magenta (sign-in wordmark) or Raspberry Wine.
- **No gradients.** The first rebrand had a mulberry-to-raspberry gradient on the app's home header and the
  website's jars; both were removed in December 2026 as dated. Flat colour only. (The website's
  `.mulberry-pattern` uses a `linear-gradient` of one flat colour as a tint over the pattern; that's a
  technique, not a visible gradient.)

### Type

| Role | Font | Where | Notes |
|---|---|---|---|
| Display / headings | Satoshi (Medium 500, Bold 700) | App: headline and title styles, app bar title, home greeting. Web: h1 to h3 | Fontshare FFL licence, see below |
| Editorial body | Literata | Web only: paragraphs, list items, definitions people read in full | Not in the app: the app is all interface |
| Interface | Inter (400 to 700) | App: everything else. Web: buttons, labels, small print, prices, the owner dashboard | OFL, bundled |

The guide's scale: body 16px on screen, steps of about 1.25 to 1.333, interface text never under 12px.

**How the website chooses Literata vs Inter** (`globals.css`): `main` has class `editorial`; `p`, `li`
and `dd` inside it get Literata, except anything with `text-sm`, `text-xs` or `uppercase`, anything inside
such an element, and anything inside `[data-ui]`. Put `data-ui` on any interface region inside a page (the
plan picker, the product label card, the whole owner dashboard via `admin/layout.tsx`). Rule of thumb:
if people read it as a sentence, Literata; if they scan it or tap it, Inter.

**Satoshi licensing (important).** Fontshare's FFL lets us embed Satoshi in our own app and self-host it on
our website, but forbids making the font files available "through a repository" or "publicly accessible
servers" beyond that. This repo is public, so the Satoshi files are **git-ignored** and
`scripts/fetch-satoshi.sh` downloads them from Fontshare's official endpoint when missing. CI, `deploy.sh`
and `build-android.sh` run it. Run it once after cloning. If Fontshare's URL ever changes, builds fail at
that step; download the family manually from fontshare.com into `app/assets/fonts/` and
`web/src/app/fonts/`.

### Shape, space and surface (from the December 2026 design pass)
- **Squircle corners.** App: cards, buttons and the home header use `RoundedSuperellipseBorder` (Flutter
  3.32+). Web: `[class*="rounded-"] { corner-shape: squircle; }`, progressive (Chrome 139+; other browsers
  get ordinary rounding). Buttons are `rounded-2xl`, not pills.
- **Tint, not outlines.** Cards are separated by a light surface tint, not a border on every box. Hairlines
  are fine where they divide a list (FAQ rows). Sections alternate white and tinted instead of divider lines.
- **No eyebrows** (the small uppercase kicker above a heading), **no tags or pills** for decoration, **no
  section numbering** on marketing pages. Information that lived in an eyebrow goes into the heading or
  paragraph. Legal documents keep clause numbers (people cite them).
- **One idea per headline.** "Priced by the jar. NP1 is free." became "Priced by the jar"; the free plan is in
  the paragraph under it.
- **Room to breathe.** Homepage sections are `py-20 sm:py-24`, section headings `text-3xl sm:text-4xl`,
  reading text line height 1.6. If something doesn't stand out, make the scale difference bigger rather
  than adding colour or decoration.
- **One primary action per view.** The hero has one big button ("Get JamPacked"); the second action is a
  text link.

### Motion
- Hovers and presses ease over 150 ms; buttons scale to 0.98 when pressed.
- The hero jar drops in and then bobs slowly (5 s loop).
- No pulsing dots, no attention-seeking loops on data.
- Everything stops under `prefers-reduced-motion: reduce`.

### Logo and assets
- App icons: `app/assets/brand/` (`icon.png` jar on mulberry, `icon-foreground.png` adaptive,
  `icon-monochrome.png` Android themed icon, `jar.png`). Regenerate platform icons with
  `dart run flutter_launcher_icons`. The jar shapes were lifted from Lily's coloured SVG; the icon keeps her
  geometry exactly.
- Android launch screen: `res/values/splash.xml` (colour) and `res/drawable-nodpi/splash_jar.png`;
  Android 12+ uses `windowSplashScreenBackground`. The iOS launch screen has **not** been rebranded yet.
- Web: `public/logo.svg` (full-colour horizontal logo, cropped from Lily's file with the artboard removed;
  only for mulberry backgrounds), `public/hero.png` (her hero jar), `public/pattern.svg` (a 180px tile
  rebuilt from her jar silhouette, so it's tiny and crisp), `public/og.png` (1200x630 social preview),
  `src/app/icon.png` and `apple-icon.png`.
- Clearance around the logo: a third of the jar's width on every side (guide page 2).

---

## 7. Interaction decisions (forms, saving, loading, errors)

**Saving: the whole app ignores taps while a write is in flight.** `ConvexClient.pending` counts mutations
and actions in progress; `_WhileSaving` in `main.dart` wraps every screen in an `AbsorbPointer` and shows a
3px progress bar at the top while it's above zero.
- *Why one global guard, not a disabled state on each button:* half the save buttons had no guard, and a
  double tap created duplicate suppliers or popped two screens (closing the parent). Fixing ~30 buttons one
  by one would miss the next one someone writes. One guard in the one place every write passes through
  fixes all of them, now and later.
- *Cost:* buttons don't *look* disabled during a save; the progress bar is the signal. Saves take about
  100 to 300 ms, so this is rarely noticed.
- *Background writes* (task timings) use `ConvexClient.backgroundMutation` and don't block the screen.

**Every request times out after 20 s** (`ConvexClient.timeout`), becoming "Cannot reach the server. Check
your connection." `QueryBuilder` then shows Retry. Before this, a stalled connection could leave a spinner
running forever.
- *Known gap:* a write that reached the server but whose answer was lost (signal dropped on the way back)
  looks like a failure; if the user retries, the record may be saved twice. The real fix is an idempotency
  key per save (the client sends a random id; the server ignores a second write with the same id). Not
  built yet; listed in §13.

**Validation happens when you leave a field**, not on every keystroke and not only on Save
(`autovalidateMode: AutovalidateMode.onUnfocus` on every `Form`). The server validates again regardless.

**Enter submits** the short text dialogs (`promptText`). Long forms deliberately don't submit on Enter: a
stray Enter would save a half-filled delivery.

**Errors are sentences people can act on.** Server rules throw `ConvexError` messages written for staff
("How many Milk 2L came in?"). Connection problems say to check the connection. Never a stack trace.

**Toasts** (snackbars) are floating, replace the previous one, red for errors. Hover-to-pause doesn't apply
on touchscreens.

**No light/dark switching.** The app and website are light only (`color-scheme: light`), so there's no theme
flash to manage. If dark mode is added, set the theme before first paint.

**Hit areas.** Material's 48dp minimum in the app; header and footer links on the website have vertical
padding so the tap target is bigger than the text.

---

## 8. Security model and the December 2026 checks

**Model in one paragraph.** Clerk proves who you are; Convex trusts only Clerk-signed JWTs with audience
`convex`. Every business function checks membership and role (`requireMember`) and that every id belongs to
the business (`inBusiness`). Business rules run server-side. Everything is audited and nothing is deleted.
Secrets live in Convex env vars and the GitHub `production` environment, never in the repo. Details:
[DOCUMENTATION.md §9](DOCUMENTATION.md#9-authentication-roles--security), [SECURITY.md](../SECURITY.md).

**Checks run on 24 Dec 2026** (Logan's list), with results:

| Check | Result |
|---|---|
| Negative or zero orders | **Bug fixed.** Delivery quantities weren't validated server-side; a crafted request could create negative stock. Now rejected, and negative par levels too. Tests added |
| Time zone / clock tricks | **Fixed.** A delivery can't be dated in the future (5-minute allowance for clock drift); backdating late entries is allowed. "Today" on dashboards comes from the device's local midnight, which only shifts what's shown |
| npm advisories | **Fixed.** Backend (critical, in Vite test tooling) and website (high and moderate) now report 0 |
| Double payment | Stripe's checkout guards its own button; webhook events upsert by subscription id, so a repeated event updates rather than duplicates. Two separate checkouts for one business would be two subscriptions: refund one (an alert for this is open work) |
| Lost signal after paying | Licences unlock from Stripe's server-to-server webhook, not from the phone |
| Capital letters in email | Sign-in linking and invites lowercase and trim emails |
| Apostrophes and scripts in names | No SQL; React and Flutter render text, not HTML; the one JSON-LD block escapes `<`; exports are JSON (no spreadsheet formula injection) |
| Changing an id in the URL | `inBusiness` on every fetch by id; `/store/?business=` only tags a Stripe payment |
| API keys in the browser | Only publishable keys (Clerk `pk_`, Convex URL) are in builds. A scan hit in the Flutter build (`sk_test_bit`) is a CanvasKit symbol, not a key |
| Price edits in the console | The plan comes from the Stripe price on the webhook, not from anything the browser sends |
| Delete buttons and permissions | Voids and removals need manager or admin; there are no delete endpoints for records |
| Second account (cross-tenant) | Tests sign in as another business and try to read or change data |
| Prompt injection | No AI in the product. When the support chatbot is built, it must not have tools that touch customer data |
| Server-side env vars | Stripe webhook secret and Clerk issuer are Convex env vars; `.env*` files are git-ignored |
| Password resets, auth | Clerk's |
| MFA, alerts | Dashboard work for the owners, see below |

**Known weaknesses we've accepted for now.**
- Anyone with the Convex admin key or dashboard access can edit data directly. Keep the team to the owners
  with MFA on.
- `businesses:invite` adds an existing user to a business without their consent (it gives them access to
  the inviter's business, not the reverse). Consider accept-to-join.
- No limit on businesses per user; no rate limit on barcode lookups (Open Food Facts).
- `clerk_flutter` is beta. **MFA through it has not been tested.** Turn MFA on for the owners' accounts first
  and test on a phone before requiring it for anyone.

**Owner dashboard tasks (not code).**
- Clerk: Multi-factor (authenticator app and backup codes), Attack protection (bot protection, lockout).
- Convex: team MFA; exception reporting to Sentry or log streams (may need the Pro plan); check the Health
  page weekly until then.
- Stripe: MFA, failed payment and dispute emails, Radar defaults.
- Cloudflare: notifications for failed Pages deploys.
- An uptime monitor on both sites and the Convex HTTP URL.

---

## 9. Records, retention and account deletion

- Records are kept at least **7 years** (`lib/retention.ts`, `RETENTION_YEARS`); MPI requires 4. Detail
  screens show "Kept until".
- **Account deletion** (store requirement) vs retention was the hardest product decision. The rule:
  deleting an account removes the *person* (name becomes "Deleted user", email wiped to
  `deleted-<id>`, Clerk account deleted, memberships ended); the *business's* records stay, attributed to
  "Deleted user". A business's last admin is refused until another admin is appointed or the business is
  archived. Audit entries keep the name they were written with. Web page for Google Play:
  `/delete-account/`.
- Closing a business archives it; records are kept for the retention period.

---

## 10. Money: licences, Stripe and the store rules

- **Never sell in the phone apps.** Apple guideline 3.1 and Google Play's payments policy require their own
  billing for digital goods bought in-app. JamPacked relies on being a free companion to a paid web service
  (Apple 3.1.3(f)): licences are bought on the website, the apps have no prices, buy buttons or links to
  pay. An unlicensed business sees a neutral read-only message ("ask your account admin"). Check both
  stores' rules at every submission; they change.
- `BILLING_ENFORCED=true` on production makes unlicensed businesses read-only. It's off until existing
  businesses are given licences.
- The webhook (`http.ts`, `billing.ts`) checks the HMAC signature in constant time, rejects events older than
  5 minutes, handles out-of-order events, and ignores prices that aren't JamPacked's. Payments without a
  `client_reference_id` are matched by hand with `billing:link`.

---

## 11. Environments, secrets, releases and deploys

| | Development | Production |
|---|---|---|
| Convex | `insightful-dodo-192` | `adjoining-alligator-324` (Sydney) |
| Clerk | `creative-pheasant-2405.clerk.accounts.dev` (`pk_test_`) | `clerk.jampacked.co.nz` (`pk_live_`) |
| Website | `npm run dev` | `jampacked.co.nz` (Pages `jampacked-site`) |
| Web app | `flutter run -d chrome` (see traps) | `app.jampacked.co.nz` (Pages `jampacked-app`) |

**Release flow** ([DOCUMENTATION.md §17](DOCUMENTATION.md#17-ci-versions--releases)):
1. Every pull request adds plain-English lines under "Unreleased" in `CHANGELOG.md`; CI must be green.
2. `scripts/prepare-release.sh X.Y.Z` sets one version in `app/pubspec.yaml`, `backend/package.json` and
   `web/package.json`, bumps the app build number, and dates the changelog.
3. Merge to `main`, then `git tag vX.Y.Z && git push origin vX.Y.Z`.
4. `release.yml`: CI again, checks the tag matches the code, publishes a GitHub release, and (because
   `DEPLOY_ENABLED=true`) runs `deploy/deploy.sh`: Convex functions to production, then both Pages sites.
5. Roll back by deploying an older tag.

**Android:** `deploy/build-android.sh` (not in CI yet). Needs `app/android/key.properties` pointing at
`JamPacked/Signing/jampacked-upload.jks`. Play App Signing holds the real signing key. Build number must go
up for every upload.

**Secrets and where they live:** Convex env vars (`STRIPE_WEBHOOK_SECRET`, `CLERK_JWT_ISSUER_DOMAIN`,
`BILLING_ENFORCED`), GitHub environment `production` (`CONVEX_DEPLOY_KEY`, `CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_ACCOUNT_ID`), the keystore and its passwords outside the repo. Leak procedures: SECURITY.md.

---

## 12. Traps (things that have bitten us or will)

- **`npx convex ... --prod` can point at the wrong deployment.** Change production data from the Convex
  dashboard's Functions page. And close the terminal after a manual deploy: with `CONVEX_DEPLOY_KEY` set,
  every `npx convex` command goes to production.
- **`flutter run -d chrome` stops serving when the tab goes to Clerk's sign-in page.** Test web sign-in with
  a release build served locally ([DOCUMENTATION.md §15](DOCUMENTATION.md#15-clerk-setup)).
- **A fresh clone has no Satoshi.** Run `scripts/fetch-satoshi.sh` before `flutter run` or `next dev`, or
  the app's font assets and the website's `next/font/local` fail.
- **`flutter_launcher_icons` overwrites** `app/web/favicon.png`, Android `colors.xml`'s
  `ic_launcher_background`, and the iOS icons. That's expected; check the diff.
- **The store build number** (after `+` in `pubspec.yaml`) must increase for every upload, including failed
  ones. `prepare-release.sh` does it.
- **A release build without `--dart-define=CONVEX_URL` refuses to start** on purpose (it would otherwise
  point at localhost with the Clerk test key). Use the deploy scripts.
- **Task timings bump `changes`.** `recordTask` goes through a mutation, and every mutation makes every
  mounted `QueryBuilder` refetch. Harmless at today's scale; if refetch traffic matters, stop bumping
  `changes` for background writes.
- **Timeouts can duplicate writes** (§7): idempotency keys are the fix.
- **`web/AGENTS.md` is rewritten by `next dev`.** Commit it with your work to keep the tree clean.
- **Next.js 16 and Tailwind 4 differ from what most people (and AI models) remember.** Check the bundled
  docs.
- **`corner-shape: squircle` is CSS that only newer Chrome understands.** Don't build layouts that depend
  on it; it's decoration.
- **The website's screenshots** come from `flutter test screenshots`, which writes into
  `web/public/screenshots/`. Re-run after changing a screen or the theme.
- **`clerk_mobile.dart` is excluded from coverage.** Any change to sign-in must be tested by hand on Android
  (and iOS) before release.
- **Store screenshots can't reuse the website's** (780x1688 is taller than Play's 2:1 limit).
- **Backend tests pass `sessionToken` in call args, but the functions never see it.** `setup()` in
  `tests/helpers.ts` strips it and turns it into the Clerk identity (`t.withIdentity`). The name is left over
  from before Clerk; don't add a `sessionToken` argument to real functions.

---

## 13. Open work, in priority order

1. **Google Play launch**: Play Console account, production clean-up (test accounts, `SEED_ALLOWED`,
   platform admins), one real Stripe payment, demo account, legal review, listing, internal testing on both
   founders' phones, submit. Checklist: [issues/app-store-release.md](issues/app-store-release.md),
   [issues/store-submission-checklist.md](issues/store-submission-checklist.md).
2. **MFA and alerts** in Clerk, Convex, Stripe, Cloudflare, plus uptime monitoring (§8).
3. **Idempotency keys for saves**, so a retried save after a timeout can't create a duplicate.
4. **iOS**: Mac or macOS CI, rebrand the launch screen, signing, TestFlight, App Store review.
5. **Billing on**: give existing businesses licences, then `BILLING_ENFORCED=true`. Alert on a business with
   two active subscriptions.
6. **Offline receiving** (a local queue): walk-in chillers have no signal. Biggest product gap.
7. **Speed** of the web app's first load ([issues/speed.md](issues/speed.md)) and queries that grow with
   data ([issues/growing-queries.md](issues/growing-queries.md)).
8. **Reports for verifiers** (PDF/CSV), photo evidence, live sync between devices.
9. **Support chatbot** ([issues/support-chatbot.md](issues/support-chatbot.md)); no tools that touch
   customer data.

---

## 14. Notes for AI agents

- Start with `AGENTS.md` at the repo root, then this file. For Convex code, read
  `backend/convex/_generated/ai/guidelines.md` first. For Next.js, read `web/node_modules/next/dist/docs/`.
- Keep all three test suites at 100% coverage. Run, per part you touched:
  `cd backend && npm run typecheck && npm run test:coverage`;
  `cd app && flutter analyze && flutter test --coverage && dart run tool/check_coverage.dart`;
  `cd web && npm run lint && npm run test:coverage && npm run build`.
- Never add a `db.delete`/`db.replace` in the backend, never put purchase links in the app, never commit
  secrets or the Satoshi files, never weaken `requireMember`/`inBusiness`.
- Validate inputs server-side even when the app already checks them.
- Prefer the smallest change at the shared choke point over many local patches (the saving guard is the
  example).
- Don't open windows on the user's screen: use headless browsers with their own profile for screenshots.
- Add a CHANGELOG line under Unreleased in every pull request, written for users.
- Ask before deleting files, and before anything outward-facing (pushing, deploying, emailing).

---

## 15. Decision log

| Date | Decision | Why |
|---|---|---|
| Oct 2026 | Flutter for app and web app; Convex backend | One codebase for three platforms; typed transactional backend without servers |
| 23 Oct | Programme modules for NP1/NP2/NP3 plus custom programmes | Match MPI's National Programme guidance; let businesses build their own |
| 23 Oct | 7-year retention, no deletes, guard test | Compliance records must survive; MPI requires 4 years |
| 24 Oct | Name JamPacked, domain jampacked.co.nz | Memorable, ties the jar metaphor to "every record" |
| 27 Oct | Sell through Save Point Limited, no new company | Existing company, GST-registered; JamPacked is a trading name (registered 31 Oct) |
| 27 Oct | Separate Next.js marketing site | Flutter web is too heavy for a landing page and SEO |
| 31 Oct | Licence per business, priced by programme; NP1 free | Price follows the compliance burden; free tier for sole traders |
| 3 Nov | Production as its own tab; operations (kitchen, manufacturer, farm, retail, mixed) | The app had to fit makers and growers, not only receivers |
| 6 Nov | One version for app, backend and website; releases from tags | They ship together; tags give a clean audit of what's live |
| 13 Nov | Task timings and Insights in our own database | Useful to customers and the owner dashboard without a third-party tracker in the app |
| 26 Nov | Move off the home server to Convex Cloud (Sydney) and Cloudflare Pages; not Vercel | Reliability and backups; Vercel's free plan forbids commercial use |
| 29 Nov | Clerk for sign-in everywhere | Don't own passwords, resets, verification and rate limiting |
| 4 Dec | Plan from Stripe price, not amount | Promotion codes broke amount matching |
| 16 Dec | Account deletion removes the person, keeps the business's records | Store rules vs 7-year retention |
| 16 Dec | Upload-key signing, HTTPS only in release, token in secure storage, release builds refuse dev settings | Store and security blockers |
| 21 Dec | Rebrand to Lily Corbett's identity; light app with mulberry, pinks as accents | Professional identity for launch; readability in kitchens |
| 21 Dec | Satoshi git-ignored, fetched at build | Its licence forbids sharing it in a public repo |
| 24 Dec | Design pass: no gradients, eyebrows, pills or section numbers; tint over borders; squircles; motion with reduced-motion fallback | Less template-looking, clearer hierarchy |
| 24 Dec | One global saving guard and a 20 s timeout | Double taps duplicated records; stalled requests spun forever |
| 24 Dec | Server-side validation of delivery quantities and dates | A negative quantity could create negative stock |
