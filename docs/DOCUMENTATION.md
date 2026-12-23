# JamPacked: Technical & User Documentation

JamPacked, by Save Point Limited: food safety record-keeping for New Zealand and Australian food businesses. Mobile-first Flutter app
(Android, iOS, web) backed by Convex. **Goods inwards and stock are the core**: every delivery recorded
becomes stock you can rotate, use, dispatch, hold and recall, and feeds audits, corrective actions,
expiry alerts and tracing automatically. On top of that, each business follows a **programme module**
(MPI National Programme 1, 2 or 3, or a custom programme it builds) that decides which extra checks
and records the app asks for. One account can run several businesses.

Live: https://app.jampacked.co.nz

© Save Point Limited (trading as JamPacked). Proprietary, not open source; see [LICENSE](../LICENSE).

---

Why things are built this way (design and code decisions, rules, traps): [HANDOVER.md](HANDOVER.md).

## Contents

1. [Concepts & workflow](#1-concepts--workflow)
2. [Architecture](#2-architecture)
3. [Repository layout](#3-repository-layout)
4. [Data model](#4-data-model)
5. [Backend (Convex) reference](#5-backend-convex-reference)
6. [Audit auto-fill engine](#6-audit-auto-fill-engine)
7. [Audit templates](#7-audit-templates)
8. [Compliance rules (NZ & AU)](#8-compliance-rules-nz--au)
9. [Authentication, roles & security](#9-authentication-roles--security)
10. [Audit trail, record integrity & 7-year retention](#10-audit-trail-record-integrity--7-year-retention)
11. [Flutter app reference](#11-flutter-app-reference)
12. [Screens: user guide](#12-screens-user-guide)
13. [Local development](#13-local-development)
14. [Deployment](#14-deployment)
15. [Clerk setup](#15-clerk-setup)
16. [Known limitations & roadmap](#16-known-limitations--roadmap)
17. [CI, versions & releases](#17-ci-versions--releases)
18. [Performance](#18-performance)

---

## 1. Concepts & workflow

```
 Sign up ─► your account + main business (what you do: kitchen / manufacturer / farm / retail / mixed;
            programme: NP1 / NP2 / NP3 / custom, plus sectors)
            add more businesses later; each day pick the one you're working in
       │
       ▼
 GOODS INWARDS  ──► products catalogue (auto-created / barcode lookup; entered once, picked or scanned after)
 (per item: temp, batch,        │
  dates, condition, allergens,  ├──► STOCK LOTS (put away to a location)
  accept / reject; plus the     │      use · sell · dispatch · waste · adjust · move · hold
  programme's receiving checks) │      FIFO / expiry alerts · par levels · stocktakes · recall
                                │      │
                                │      ▼
                                ├──► PRODUCTION (its own tab): recipe or one-off batch uses lots, or a harvest
                                │      from a growing area ─► new lot (batch P0001...), with production checks;
                                │      planned ahead (shortfalls shown), voided if recorded by mistake
       │                        ├──► CORRECTIVE ACTIONS (auto-raised on problems)
       │                        └──► TRACE & RECALL (one step back and one step forward)
       ▼
 PROGRAMME: "Due" list ─► records (pest checks, calibration, mock recall, cooking, pH...)
                         ─► checklists (self-check) and the built-in audits
       │
       ▼
 AUDITS pre-answer themselves from goods inwards, stock, temperatures, records and CAs
       │
       ▼
 AUDIT TRAIL records every action: who, what, when, field-level changes. Kept 7 years; nothing is deleted.
```

| Term | Meaning |
|---|---|
| **Business** | One site/company. Everything below belongs to exactly one business. |
| **Membership** | A user's role (admin / manager / staff) in one business. One person can be in several. |
| **Programme** | What the business follows: NP1, NP2 or NP3 (built in, from MPI's Dec 2025 guidance) or a custom programme. Sectors narrow it (e.g. NP2 ECE). |
| **Delivery** | One drop-off from one supplier (header: supplier, invoice, vehicle check, programme checks). |
| **Delivery item** | One product line on a delivery, checked individually and accepted or rejected. |
| **Stock lot** | What an accepted delivery item becomes: quantity on hand, batch, dates, location, status (available / hold / depleted). |
| **Supply / made product** | A product is a supply (bought in; `kind` unset or `supply`) or made here (`kind: made`). Either can be an ingredient. |
| **Recipe** | What one batch of a made product takes: `yieldQty`, ingredients (product, qty, unit) and an optional shelf life. |
| **Operation** | What kind of business it is (`kitchen`, `manufacturer`, `farm`, `retail`, `mixed`; unset = mixed). Sets the Production tab's name and whether harvests show. Mixed / other gets everything. |
| **Production run** | One batch made here (`kind: make`) or harvested (`kind: harvest`): the lots it used (as `use` movements) and the new lot it became. |
| **Growing area** | Where a farm grows or raises what it harvests: paddock, block, glasshouse, orchard, hive, herd. |
| **Production check** | A programme record type marked `production` (`make` / `harvest` / `both`), filled in on a batch and saved as a record linked to it. |
| **Planned batch** | A batch or harvest planned for a day; starting it fills the form in and marks it done. |
| **Movement** | Any change to a lot (receive, use, sell, dispatch, waste, adjust, stocktake, transfer, hold, release, void). Append-only. |
| **Record** | A programme record such as a pest check or mock recall. Fields come from the programme; answers outside limits raise CAs. |
| **Corrective action (CA)** | A recorded non-conformance and how it was resolved. Open → closed with a resolution. |
| **Audit** | A filled-in copy of a template or programme checklist covering a time period. In progress → completed (locked). |
| **Fact** | A value computed from records (e.g. "all deliveries in range?") used to auto-answer audit questions. |
| **Void** | The only way to "remove" a record. It stays in the database flagged void, with a reason, in the audit trail. |

## 2. Architecture

```
 ┌──────────────── Flutter app (web / Android / iOS) ───────────────┐
 │ screens ─► context.q / m / a ─► ConvexClient (HTTP JSON)        │
 │ AuthService: Clerk sign-in + business chosen for today           │
 └──────────────────────────────┬───────────────────────────────────┘
                                │  POST /api/query | /api/mutation | /api/action
                                │  Authorization: Bearer <Clerk JWT, "convex" template>
                                ▼
 ┌──────────────────────── Convex backend ──────────────────────────┐
 │ queries (read) · mutations (transactional writes) · actions      │
 │ (Open Food Facts fetch) · auth.config.ts trusts Clerk's issuer   │
 │ Every business function: requireMember(businessId) → ...         │
 │ → logAudit(businessId, ...)                                      │
 └──────────────────────────────────────────────────────────────────┘
```

- **Why the HTTP API, not WebSockets?** It works identically on web, Android and iOS with zero native
  build requirements. Live reactivity is approximated: any successful mutation/action bumps
  `ConvexClient.changes`, and every mounted `QueryBuilder` refetches. Pull-to-refresh is on every list.
  Changes made on *another* device appear on refresh or the next local mutation.
- **Business logic lives server-side.** Temperature compliance, delivery status, auto-raised CAs, audit
  scoring and auto-fill are all computed in Convex so they can't be bypassed by a client.
  The item editor mirrors the temperature rule client-side only for instant feedback.

---

## 3. Repository layout

```
JamPacked/
├── README.md                    Quick start
├── CHANGELOG.md                 What changed in each version (§17)
├── .github/workflows/           ci.yml: every pull request; release.yml: version tags → GitHub release + deploy (§17)
├── scripts/                     prepare-release.sh (§17), backend-timings.mjs and live-timings.mjs (§18)
├── docs/DOCUMENTATION.md        This file
├── docs/TESTING.md              Unit tests: running, structure, helpers, coverage
├── docs/test-accounts.md        The seeded test accounts: who they are, what to test with each
├── docs/providers.md            Every outside provider (Stripe, Convex, Clerk, Cloudflare...) and its status
├── docs/performance.md          The speed baseline: backend calls, page and app loads, builds (§18)
├── backend/                     Convex project (TypeScript)
│   ├── .env.example             Every setting: CLI deployment, and env vars set on the deployment
│   ├── package.json             scripts: dev, deploy, typecheck, test, test:coverage
│   ├── vitest.config.mts        Test runner + 100% coverage thresholds
│   ├── tests/                   Vitest + convex-test unit tests (see docs/TESTING.md)
│   └── convex/
│       ├── schema.ts            Tables, indexes, shared validators
│       ├── auth.ts              Register (account + main business) / login / logout / me
│       ├── businesses.ts        Programme catalogue, my businesses, add, archive, members, invites
│       ├── settings.ts          The current business's settings and programme
│       ├── suppliers.ts         Approved supplier list
│       ├── products.ts          Catalogue (supplies and made products), recipes, par levels, barcode lookup (Open Food Facts)
│       ├── deliveries.ts        Goods inwards (creates stock lots), void, trace
│       ├── production.ts        Recipes → plan, production runs and harvests (inputs out, batch in), checks, planned batches, void, batch codes, trace
│       ├── areas.ts             Growing areas (paddocks, blocks, hives...) harvests come from
│       ├── stock.ts             On hand, lot history, movements, hold/release, recall, low stock, expiring, past customers
│       ├── locations.ts         Chillers, freezers, dry store...
│       ├── stocktakes.ts        Count, correct, flag variances
│       ├── programmes.ts        The business's programme module and its "Due" list
│       ├── records.ts           Programme records (pest checks, calibration, mock recall...)
│       ├── customProgrammes.ts  Build, edit and reuse your own programmes
│       ├── temperature.ts       Temperature checks
│       ├── correctiveActions.ts Corrective actions
│       ├── audits.ts            Start / answer / refresh / complete audits
│       ├── auditLog.ts          Read-only audit trail
│       ├── dashboard.ts         Home screen summary
│       ├── exportData.ts        Admin export of every record a business has
│       ├── platform.ts          Owner dashboard numbers (platform admins only)
│       ├── analytics.ts         Task timings from the app, a business's Insights numbers
│       ├── billing.ts           Licences: status, Stripe webhook events, matching a payment by hand
│       ├── http.ts              HTTP routes: the Stripe webhook (signature checked)
│       ├── migrations.ts        One-off: single-business install → multi-business
│       ├── auth.ts              signIn (link a Clerk sign-in to a users row), me
│       ├── auth.config.ts       Trusts Clerk's tokens (CLERK_JWT_ISSUER_DOMAIN, §9)
│       ├── lib/
│       │   ├── session.ts       requireUser / requireMember / requirePlatformAdmin / inBusiness
│       │   ├── licence.ts       Plan a business needs, its licence, read-only when unlicensed (BILLING_ENFORCED)
│       │   ├── business.ts      createBusiness, sector checks
│       │   ├── regions.ts       NZ regions and AU states, region checks
│       │   ├── programmes.ts    NP1/NP2/NP3 catalogue and modules (from the MPI guides)
│       │   ├── module.ts        Load a business's module (built-in or custom)
│       │   ├── stock.ts         recordMovement, createLot, FIFO, usable, below-par
│       │   ├── retention.ts     RETENTION_YEARS = 7
│       │   ├── audit.ts         logAudit() + diff()
│       │   ├── settings.ts      Default limits, temperature compliance rules
│       │   ├── templates.ts     Built-in audit templates
│       │   └── facts.ts         Auto-fill fact engine
│       └── _generated/          Convex codegen (committed, do not edit)
├── app/                         Flutter app
│   ├── pubspec.yaml
│   ├── test/                    Unit & widget tests (see docs/TESTING.md)
│   ├── tool/check_coverage.dart Fails unless line coverage is 100%
│   ├── screenshots/             Renders the website's screenshots from demo data (not in the normal test run)
│   ├── assets/help/guides.json  The how-to guides: the app's Help screen and the website's /help/ page
│   └── lib/
│       ├── main.dart            Providers, MaterialApp, auth gate (sign in → business → app)
│       ├── config.dart          CONVEX_URL, CLERK_PUBLISHABLE_KEY (dart-define)
│       ├── theme.dart           Jam colours from the logo + colour tokens
│       ├── services/
│       │   ├── convex_client.dart  Sends the Clerk token as a bearer token
│       │   ├── auth_service.dart  Follows Clerk; businesses, today's business
│       │   └── clerk/           Clerk sign-in: clerk_flutter on phones, Clerk JS on web (§9)
│       ├── widgets/
│       │   ├── common.dart      QueryBuilder, Pill, helpers, constants
│       │   ├── business_form.dart  Name, programme cards, sectors
│       │   ├── product_picker.dart Search or scan the catalogue (enter once, pick after)
│       │   ├── record_fields.dart  A programme record's fields as form inputs (record form, production checks)
│       │   └── audit_history.dart
│       └── screens/             One file per screen (see §11)
├── web/                         Website: jampacked.co.nz (Next.js, static export to web/out/)
│   ├── next.config.ts           output: "export", so Cloudflare Pages serves plain files
│   ├── .env.example             Convex URL, PostHog and (later) Clerk keys
│   └── src/
│       ├── app/page.tsx         Landing page: how it works, enter-it-once, programmes, pricing teaser
│       ├── app/features|faq|programmes|contact/  The other public pages
│       ├── app/welcome/         Stripe's after-payment page: sends phones to the app (not indexed)
│       ├── app/help/            How-to guides with screenshots (from lib/guides.json, synced from the app)
│       ├── app/legal/           Legal index (in the header menu) + terms, privacy, cookies
│       ├── lib/legal.ts         Legal documents' titles, links and "Last updated" dates; outside providers (Privacy Policy)
│       ├── app/store/           Pricing: a plan per programme, monthly / yearly (PlanPicker.tsx)
│       ├── app/admin/page.tsx   Owner dashboard (platform admins only)
│       ├── lib/site.ts          Company details, contact email, URLs, pricing (plans, money-back days)
│       ├── lib/content.ts       Shared copy: steps, features, FAQs, price sentences
│       ├── lib/guides.json      Copy of app/assets/help/guides.json (scripts/sync-guides.mjs, run before build)
│       ├── lib/screenshots.ts   The app screenshots in public/screenshots/, with alt text and captions
│       ├── components/Phone.tsx A screenshot in a phone frame
│       ├── lib/convex.ts        Convex client + the backend functions the site calls
│       └── components/Analytics.tsx  PostHog page views (off unless a key is set)
└── deploy/
    └── deploy.sh                One-command deploy: Convex Cloud + Cloudflare Pages (§14)
```

## 4. Data model

Defined in `backend/convex/schema.ts`. All timestamps are **milliseconds since epoch (UTC)**.
Every document also has Convex's `_id` and `_creationTime`.

**Every record table has `businessId`**, and every index starts with it (`by_business_...`), so one
business can never read another's data. `businessId` is declared optional only so data from before the
multi-business change still validates until `migrations:toMultiBusiness` has run (§14); every write sets it.

### Accounts and businesses
| Table | Fields | Notes |
|---|---|---|
| `users` | `email` (unique, `by_email`), `name` (follows Clerk), `tokenIdentifier?` (Clerk identity, `by_tokenIdentifier`; set on first Clerk sign-in), `active`, `platformAdmin?`, `createdAt`, legacy `role?`, `passwordHash?`/`passwordSalt?` (pre-Clerk accounts only) | Roles live on memberships. Passwords are Clerk's (§9). |
| `businesses` | `name`, `jurisdiction` (NZ/AU), `region?` (NZ region or AU state, `lib/regions.ts`; asked for at sign-up, unset on older businesses), `registrationNumber?`, `address?`, `chilledMaxC` (5), `frozenMaxC` (-15), `hotMinC` (60), `expiryWarningDays` (3), `programme` (NP1/NP2/NP3/custom), `customProgrammeId?`, `sectors[]`, `operation?` (kitchen/manufacturer/farm/retail/mixed; unset = mixed), `ownerId`, `archived`, `createdAt` | Replaces the old single-row `settings` table (kept only for the migration). Archived, never deleted. |
| `memberships` | `userId`, `businessId`, `role` (admin/manager/staff), `active`, `createdAt` | `by_user`, `by_business`, `by_user_business`. |
| `invites` | `businessId`, `email`, `role`, `invitedByName`, `createdAt`, `acceptedAt?` | Claimed when that email signs up. |
| `subscriptions` | `businessId?` (unset until the payment is matched to a business), `stripeSubscriptionId` (`by_stripe_id`), `stripeCustomerId?`, `email?`, `businessHint?` (business name typed at checkout), `plan?` (np2/np3/custom), `status` (Stripe's), `currentPeriodEnd?`, `cancelAtPeriodEnd?`, `updatedAt` | Written only by the Stripe webhook and `billing:link`. `by_business`. |
| `customProgrammes` | `ownerId`, `name`, `description?`, `dailyChilledCheck`, `receivingPrompts[]`, `recordTypes[]`, `templates[]`, timestamps | Owned by a user, usable by any business they administer. |

### Receiving
- `suppliers`: `name`, `contactName?`, `phone?`, `email?`, `address?`, `registrationNumber?`, `approved`,
  `approvalNotes?`, `active`, `createdAt`.
- `products`: `name`, `brand?`, `barcode?`, `storageType` (chilled/frozen/hot/ambient), `allergens[]`,
  `ingredients?`, `novaGroup?`, `imageUrl?`, `defaultSupplierId?`, **`parLevel?`, `reorderQty?`**,
  **`kind?`** (supply/made), **`unit?`** (remembered from the first delivery or batch), **`recipe?`**
  (`yieldQty`, `shelfLifeDays?`, `checks?[]` (record types every batch must fill in), `ingredients[]`: `productId, productName, qty, unit`), `active`, `createdAt`.
  Created manually, **automatically on first delivery**, or by naming something new in production.
  A barcode belongs to one product per business.
- `deliveries`: `receivedAt`, `supplierId`, `supplierName`, `supplierApproved` (snapshot), `invoiceNumber?`,
  `vehicleClean`, `vehicleTempC?`, `notes?`, **`programmeAnswers?`** (`{key, text, value: true/false/null}`),
  `status` (accepted/partial/rejected), `receivedById/Name`, `voided`, `voidReason?`.
- `deliveryItems`: `deliveryId`, `receivedAt`, `supplierId`, `productId?`, `productName`, `barcode?`,
  `batchCode?`, `quantity`, `unit`, `useBy?`, `bestBefore?`, `storageType`, `temperatureC?`,
  `temperatureCompliant` (true/false/null for ambient), `packagingOk`, `labelOk`, `allergens[]`, `accepted`,
  `rejectionReason?`, `voided`.

### Stock
| Table | Fields | Notes |
|---|---|---|
| `locations` | `name`, `kind` (chiller/freezer/dry/display/other), `active` | Retired, not deleted. |
| `stockLots` | `productId?`, `productName`, `barcode?`, `deliveryId?`, `deliveryItemId?`, `productionRunId?`, `supplierName?`, `batchCode?`, `useBy?`, `bestBefore?`, `locationId?`, `storageType`, `unit`, `qtyReceived`, `qtyOnHand`, `status` (available/hold/depleted), `holdReason?`, `receivedAt` | One per accepted delivery line, production run, or opening stock. |
| `stockMovements` | `lotId`, `productName`, `type`, `qty` (signed change), `qtyAfter`, `reason?`, `customer?` (dispatch), `toLocationId?`, `productionRunId?` (use: the batch it went into), `at`, `byId/Name` | Append-only: a lot's movements always add up to what is on hand. |
| `productionRuns` | `productId`, `productName`, `batchCode` (`by_business_batch`, unique per business), `qty`, `unit`, `fromRecipe`, `kind?` (make/harvest; unset = make), `areaId?`, `areaName?`, `plannedId?`, `inputs[]` (`lotId, productName, batchCode?, supplierName?, qty, unit`; may be empty for a harvest), `allergens[]` (everything the inputs carry), `useBy?`, `bestBefore?`, `lotId` (the batch's stock), `notes?`, `madeAt`, `madeById/Name`, `voided?`, `voidReason?`, `voidedAt?`, `voidedByName?` | Never edited, only voided. Inputs are snapshots, so the batch traces back even after lots are used up. |
| `plannedBatches` | `productId`, `productName`, `qty`, `unit?`, `kind`, `areaId?`, `dueOn` (start of the day), `notes?`, `status` (planned/done/cancelled), `runId?`, `createdAt`, `createdByName` | `by_business_status`. |
| `areas` | `name`, `kind` (paddock/block/glasshouse/orchard/hive/herd/other), `notes?`, `active`, `createdAt` | Growing areas. Retired, not deleted. |
| `stocktakes` | `locationId?`, `title`, `status`, `startedAt/ByName`, `completedAt?/ByName?`, `lines[]` (`lotId, productName, batchCode?, unit, expected, counted`) | |

### Checks and records
- `temperatureLogs`: `checkedAt`, `unitName`, `unitType` (chiller/freezer/hot_hold/cooking/cooling),
  `temperatureC`, `compliant`, `correctiveAction?`, `checkedById/Name`.
- `records`: `programme`, `recordType`, `recordName`, `values` (field key → answer), `issues[]` (limits
  it failed), `at`, `byId/Name`, `voided`, `voidReason?`, `productionRunId?` (a check filled in on that
  batch, `by_productionRun`). One table for every programme record type.
- `audits`: `templateKey`, `templateName`, `standardRef`, `title`, `periodStart/End`, `tzOffsetMinutes?`,
  `status`, `started*/completed*`, `score`, `answers[]`. Questions are **copied into the audit**, so later
  template or programme changes never alter past audits.
- `correctiveActions`: `title`, `description?`, `source` (goods_inward/temperature/audit/stock/record/manual),
  `sourceId?`, `severity`, `status`, `raised*`, `closed*`, `resolution?`.
- `auditLog`: `businessId?` (absent only for account events: register, sign-in, sign-out), `at`, `userId?`,
  `userName`, `action`, `entityType`, `entityId?`, `summary`, `changes?`.
- `taskTimings`: `businessId`, `userId`, `task` (goodsIn/production/temperature/record), `durationMs`, `at`
  (`by_business_at`, `by_at`). Usage data, not a food safety record: written without an audit-log entry, but
  exported with everything else.

## 5. Backend (Convex) reference

Function names are `module:function`. Who is calling comes from the Clerk token on the request (§9), never
from args. **Business-scoped functions take `businessId`** (the app adds it to every call); they start with
`requireMember`, which rejects anyone who isn't an active member of that business, and every record fetched
by id is checked with `inBusiness` so ids from another business behave as "not found". User-level functions
(sign-in, my businesses, my custom programmes) need only the signed-in user. Errors meant for users are
`ConvexError("message")`, shown as a red snackbar.

Role legend (role **in that business**): **any** = any member, **mgr** = admin or manager, **admin**.

### `auth` (user-level)
| Function | Role | Description |
|---|---|---|
| `signIn()` | Clerk sign-in | Called by the app and `/admin` right after Clerk signs someone in. Finds their `users` row by `tokenIdentifier`, or links an existing account with the same **verified** email, or creates one and claims pending invites. Refuses an unverified email or a deactivated account; takes the name from Clerk; logs `register` / `login`. Returns `{_id, email, name}`. A new account with no invites then sets up a business with `businesses:create`. |
| `me()` | user | `{_id, email, name}`, or null when signed out. |

### `businesses`
| Function | Role | Description |
|---|---|---|
| `programmes()` | public | NP1/NP2/NP3: name, risk, "use this if you...", sectors. Shown at sign-up. |
| `regions()` | public | NZ regions and AU states, per country. Shown at sign-up and in settings. |
| `mine()` | user | The business picker: each active membership with programme, role, archived flag and open CA count. |
| `create(name, programme, sectors?, jurisdiction?, region?, ...)` | user | Add another business; you become its admin. The region must be one of its country's. |
| `setArchived(archived)` | admin | Hide/restore a business. Nothing is deleted. |
| `members()` | mgr | Members with their role here, plus pending invites. |
| `invite(email, role)` | admin | Adds an existing user straight away (or reactivates them); otherwise stores an invite. |
| `updateMember(userId, role?, active?)` | admin | Can't change yourself. |

### `settings`
`get()` (any) returns the business (as `businessName`, limits, programme, sectors, archived...).
`update(...)` (admin): details, limits, `jurisdiction`, `region`, `programme`, `sectors`. Sectors must
belong to the programme; switching programme clears the old programme's sectors. The region must be one
of the country's, and changing country needs a new region if one was set.

### Receiving
| Function | Role | Description |
|---|---|---|
| `suppliers:list/get/create/update` | any / mgr to change | As before, scoped to the business. |
| `products:list/byBarcode/create` | any | `create` takes `kind?`, `unit?`, `recipe?`. A barcode already on another product is refused. |
| `products:update(id, ..., parLevel?, reorderQty?, kind?, unit?, recipe?)` | mgr | A recipe's ingredients must be products in the business (not itself); their names are filled in from the catalogue. |
| `products:lookupBarcode(barcode)` | any | Open Food Facts lookup. |
| `deliveries:create(supplierId, ..., programmeAnswers?, items[] (each with optional locationId))` | any | See below. |
| `deliveries:voidDelivery(id, reason)` | mgr | Voids the delivery and its items, and takes any remaining stock out (`void` movement). |
| `deliveries:updateNotes`, `list`, `get`, `suggestionsForSupplier` | any | |
| `deliveries:trace(search)` | any | Receipts matching batch/product/barcode, each with its lot: what's left, who it was dispatched to, and `usedIn` (production runs it went into). |

**`deliveries:create`, in order:** validate (items, rejection reasons, supplier and locations belong to
the business, receiving-check keys belong to the programme) → status → insert delivery (with the
programme answers and their text) → per item: find/create product (and remember its unit), compute temperature compliance, insert,
**create a stock lot for accepted items**, raise CAs (accepted out of temp: high; accepted past use-by: high;
rejected: medium) → CA per receiving check answered "No" (medium), unapproved supplier (medium), dirty
vehicle (low) → one audit-log entry.

### `stock`, `locations`, `stocktakes`
| Function | Role | Description |
|---|---|---|
| `stock:onHand(locationId?)` | any | Available + held lots, first-expiring first, with location name and `expired` / `expiringSoon`. |
| `stock:lot(id)` | any | Lot, its movements (newest first) and location. |
| `stock:move(lotId, type, qty, reason?, customer?)` | any | `use`/`sell`/`dispatch`/`waste` take stock out; `adjust` is signed. Waste and adjust need a reason, dispatch a customer. Held or past-use-by stock can only be wasted. |
| `stock:transfer(lotId, locationId)` | any | |
| `stock:hold(lotId, reason)` | any | Quarantine. |
| `stock:release(lotId, reason)` | mgr | |
| `stock:addLot(...)` | mgr | Opening stock / stock without a goods-inwards record. |
| `stock:lowStock()` | any | Active products whose available stock is below `parLevel`. |
| `stock:expiring()` | any | On-hand lots within the warning window or past date. |
| `stock:customers()` | any | Everyone stock has been dispatched to, most recent first, for picking instead of retyping. |
| `stock:recall(lotIds, reason)` | mgr | Holds every available lot listed and raises one high CA ("Recall: ..."). |
| `locations:list/create/update` | any / mgr to change | |
| `stocktakes:list/get` | any | |
| `stocktakes:start(locationId?)` | mgr | Snapshots on-hand lots (everywhere or one location). |
| `stocktakes:count(id, lotId, counted)` | any | |
| `stocktakes:complete(id)` | mgr | All lines counted → each lot corrected to its count (against what is on hand *now*, so stock used mid-count isn't double counted). Lines off by ≥1 and ≥10% raise one low CA. Locks. |

### `production`
| Function | Role | Description |
|---|---|---|
| `production:batchCode()` | any | The next batch code (`P0001`, `P0002`...), skipping any typed by hand. |
| `production:plan(productId, qty)` | any | Scales the product's recipe to `qty` and picks lots for each ingredient, first expiring first (matching unit, not held, not past use-by, not promised to another line). Returns `need`, `picks[]` and `short` per ingredient, a use-by from the shelf life, and the recipe's `checks`. |
| `production:create(productId? \| productName?, qty, unit?, storageType?, batchCode?, useBy?, bestBefore?, locationId?, fromRecipe?, notes?, inputs[] (lotId, qty), kind?, areaId?, plannedId?, checks?[] (recordType, values))` | any | Records the run: each input is a `use` movement on its lot (held / out-of-date / not-enough stock refused), the batch becomes a new lot with the batch code, the inputs' allergens are added to the product, and one audit-log entry is written. Naming something new adds it to the catalogue as a made product. Batch codes are unique per business. A harvest needs `areaId` and no inputs. Each check must be a production check for this kind of run; the recipe's checks are required. Checks are saved as records linked to the run (`food` / `batch` fields filled in with the batch), and their failures raise CAs. A `plannedId` is marked done. |
| `production:list(limit?)`, `production:get(id)` | any | Runs newest first (voided ones included); one run with its lot (what's left, who it was dispatched to) and its `checks`. |
| `production:trace(search)` | any | Runs whose batch, product, growing area, or any input product or batch matches. |
| `production:voidRun(id, reason)` | mgr | Only while the batch lot has no movement but its first: empties it and puts each input back on its lot (`void` movements), and marks the run voided. The batch code stays taken; Insights stop counting it. |
| `production:planned()` | any | Planned batches (status `planned`), with `areaName`, `hasRecipe` and today's ingredient `short`fall for recipes. Each plan is checked against all stock on its own. |
| `production:planBatch(productId, qty, unit?, kind?, areaId?, dueOn, notes?)`, `production:cancelPlanned(id)` | mgr | Plan or cancel a batch. |
| `areas:list(includeInactive?)`, `areas:create(name, kind, notes?)`, `areas:update(id, ...)` | any / mgr / mgr | Growing areas, archived with `active: false`. |

### Programmes and records
| Function | Role | Description |
|---|---|---|
| `programmes:current()` | any | The business's module trimmed to its sectors: receiving prompts, record types, checklists (summaries), schedule, sector labels, custom programme id and whether you own it. |
| `programmes:due(dayStart?)` | any | Each schedule item with `done` and `lastAt` for its period (daily = the caller's local day; weekly/monthly/yearly = last 7/30/365 days). Satisfied by a record of that type, a completed audit of that checklist, or a chiller/freezer temperature check. |
| `records:list(recordType?, limit?)` | any | |
| `records:create(recordType, values)` | any | Checks the type is in the programme, required fields and answer kinds; trims text; each limit failed is listed in `issues` and raises a medium CA. |
| `records:voidRecord(id, reason)` | mgr | |
| `customProgrammes:mine()`, `get(id)` | user (owner) | |
| `customProgrammes:create(name, copyFrom?, businessId?)` | user (admin of `businessId` if given) | Blank or a copy of NP1/2/3 (sector tags dropped, checklist keys prefixed `custom_`); optionally put straight onto the business. |
| `customProgrammes:update(id, ...)` | owner | Validated: unique keys, names, ≥1 field per record and question per checklist, no clash with built-in audit keys. |
| `customProgrammes:useForBusiness(id)` | admin + owner | |

### `billing` (licences)
| Function | Role | Description |
|---|---|---|
| `billing:status()` | any | `{needs, plan, status, currentPeriodEnd, enforced, readOnly}`: the plan the business needs (NP1 alone: none; NP1 with staff or NP2: np2; NP3: np3; custom: custom), the best live plan it has (a dearer plan covers a cheaper one) and whether it's read-only. |
| `billing:applyEvent(type, object)` | internal | One Stripe event. `checkout.session.completed` (subscription mode) links the subscription to the business in `client_reference_id`, with the buyer's email and the business name typed at checkout; `customer.subscription.*` updates status, plan (from the price, `PLAN_BY_AMOUNT`) and period end. Each upserts, so events can arrive in any order. Logged in the business's audit trail once it's linked. |
| `billing:link(stripeSubscriptionId, businessId)` | internal | Match a payment to a business by hand (CLI), when Stripe had no `client_reference_id`. |

**`POST /stripe/webhook`** (`http.ts`): checks the `Stripe-Signature` header (HMAC-SHA256 with
`STRIPE_WEBHOOK_SECRET`, within 5 minutes) and passes the event to `billing:applyEvent`. 503 until the secret
is set, 400 for a bad signature. Production URL: `https://adjoining-alligator-324.ap-southeast-2.convex.site/stripe/webhook` (§14).

**Read-only when unlicensed.** With `BILLING_ENFORCED=true` on the deployment, `requireMember` refuses every
mutation on a business whose licence doesn't cover what it needs, with a message saying so. Queries
(including export) always work, because records must be available for 7 years. The admin changes that bring
a business back within its licence still work: `settings:update` (change programme), `businesses:updateMember`
(remove staff from a free NP1 business) and `businesses:setArchived`. Unset (as now), nothing is read-only.

**How a payment finds its business:** `/store/?business=<businessId>` adds `?client_reference_id=<id>` to
the Stripe Payment Links. Until the website has sign-in (Clerk) nothing sends people there with that, so
payments arrive unmatched: look up the buyer's email and business name in `subscriptions`, then run
`npx convex run billing:link '{"stripeSubscriptionId":"sub_...","businessId":"..."}'`.

### `analytics`
| Function | Role | Description |
|---|---|---|
| `analytics:recordTask(task, durationMs)` | any | The app reports how long a task took, from opening the form to saving it: receiving goods, making a batch, a temperature check, a programme record, using or moving stock (`stockMove`, transfers included), holding or releasing stock, raising and closing a corrective action, and, for the owner dashboard only (`PLATFORM_TASKS`), signing up, adding or editing a supplier, adding a product you make, opening stock and editing a custom programme. Under 1 second or over 4 hours is dropped (a double tap, or a form left open). Stocktakes and audits are timed by `stocktakes:complete` and `audits:complete` themselves, from started to completed (`timeTask`). Only the duration is stored, never what was recorded. |
| `analytics:insights(days?)` | any | The Insights screen for the last `days` (7 to 365, default 30): deliveries, items received and rejected, batches made, temperature checks and how many were in range, programme records, waste and dispatch movements, corrective actions raised and closed with the median time to close, and per task the business's median time and the signed-in person's own. Business totals only: no person-by-person comparison. |

`platform:overview(taskDays?)` also returns `taskTimes`, across every business for the last `taskDays`
(7, 30 or 90; default 30): per task, the median time, the usual range (a quarter are quicker than
`quickMs`, a tenth slower than `slowMs`), the median in the same number of days before that, and how many
times it was done, by how many businesses and people. Durations and counts only.

### Other modules
- `temperature:record/list/units` (any); rules in `lib/settings.ts → unitCompliant`.
- `correctiveActions:list/create/close` (any).
- `audits:templates/list/get/start/answer/refreshAutoFill/complete` (any). Templates are the built-in ones
  plus the programme's checklists. If a programme change removes an in-progress audit's checklist, refresh
  leaves its answers alone.
- `auditLog:list(...)`: entity history for any member; the full trail for mgr. Rows from other businesses
  are never returned.
- `dashboard:summary(dayStart?)`: today's deliveries/temps, CAs, expiring, plus `stockLines`, `onHold`,
  `lowStock`, `programme`, `readOnly` (no active licence; Home shows a banner).
- `exportData:manifest()`, `exportData:page(table, paginationOpts)` (admin): see §10.
- `migrations:toMultiBusiness(programme, sectors?)` (internal): see §14.
- `platform:overview()` (platform admin): users, businesses (active in the last 7/30 days, by programme,
  and by country then region), sign-ups per week for 12 weeks, and a per-business list (members, last activity) for
  support. Counts only, never a business's records. Activity is the newest audit log row per business.
- `platform:setPlatformAdmin(email, platformAdmin)` (internal): see §9.
- `platform:setBusinessRegion(businessId, region)` (internal): fill in the region of a business created
  before regions were asked for.

## 6. Audit auto-fill engine

`backend/convex/lib/facts.ts → computeFacts(ctx, business, start, end, tz)` reads non-void records in the period
and returns `{ [key]: { value, evidence } }`. A question with `autoFill: "<key>"` takes that value.
If the value is `null` (e.g. no deliveries that period) the question is left for a human, with the
evidence explaining why ("No deliveries recorded in this period").

| Key | Type | Value | Evidence example |
|---|---|---|---|
| `gi.count` | number | Deliveries in period | "4 deliveries, 11 line items (1 rejected)" |
| `gi.allApprovedSuppliers` | yes/no | No delivery from an unapproved supplier (snapshot) | "Unapproved: Bob's Veg" |
| `gi.tempChecked` | yes/no | Every chilled/frozen/hot item has a reading | "Missing: Milk 2L" |
| `gi.tempCompliant` | yes/no | No **accepted** item out of range | "Out of range: Chicken 7°C" |
| `gi.packagingLabels` | yes/no | All accepted items packaging & label OK | |
| `gi.noExpiredAccepted` | yes/no | No accepted item past use-by on receipt | |
| `gi.traceable` | yes/no | All accepted items have batch + a date mark | "Missing batch/date: Bread" |
| `gi.vehiclesClean` | yes/no | All vehicles clean | |
| `gi.rejectionsHandled` | yes/no | Every rejected item has a reason | Lists rejections |
| `gi.rejectionRate` | number | % of line items rejected | "1 of 11 line items rejected" |
| `gi.allergens` | text | Allergens on accepted goods | "egg, milk, sesame" |
| `stock.noExpired` | yes/no | No lot on hand is past its use-by | |
| `stock.noneOnHold` | yes/no | Nothing on hold awaiting a decision | Lists held lots and reasons |
| `stock.stocktakeDone` | yes/no | A stocktake was completed in the period | "1 stocktake(s) completed, last 2026-10-20" |
| `records.mockRecall` | yes/no | A mock recall recorded in the last 12 months | |
| `records.noPests` | yes/no | Pest checks in the period found nothing (null if none done) | Dates pests were found |
| `records.calibrated` | yes/no | Thermometer checked in the last 3 months | |
| `records.training` | yes/no | Training recorded in the last 12 months | |
| `records.issuesHandled` | yes/no | Every record that flagged a problem this period has its CA closed | |
| `temp.count` | number | Temperature checks in period | |
| `temp.compliant` | yes/no | All checks within limits | Lists out-of-range + actions |
| `temp.daily` | yes/no | At least one check every local day in period | "No checks on: 2026-10-09" |
| `ca.allClosed` | yes/no | No open corrective actions (any date) | Lists open CAs |

Evidence lists show up to 5 entries then "(+N more)".

**Adding a fact:** add a key to the object returned by `computeFacts`, then reference it with
`autoFill: "your.key"` in a template question.

---

## 7. Audit templates

Defined in `backend/convex/lib/templates.ts` (code, version-controlled). Each has `key`, `name`,
`description`, `standardRef`, `defaultPeriodDays`, `questions[]` (`id, section, text,
type: yesno|number|text, autoFill?, guidance?`).

| Key | Name | Period | Questions (auto) | Standard basis |
|---|---|---|---|---|
| `goods_receipt` | Goods Receipt & Supplier Verification | 7 days | 11 (10) | MPI FCP "Buying & receiving"; FSANZ 3.2.2 cl.5 & 12; 3.2.2A |
| `daily_check` | Daily Food Safety Check | today | 10 (5) | MPI FCP Diary; FSANZ 3.2.2 cl.4; 3.2.2A |
| `monthly_review` | Monthly Food Safety Review | 30 days | 13 (10) | MPI FCP "Checking for problems"; FSANZ 3.2.2A |
| `hygiene` | Cleaning, Pest & Personal Hygiene | today | 9 (0) | MPI FCP cleaning/pests; FSANZ 3.2.2 cl.13–24, 3.2.3 |

Each business also gets its **programme's checklists** (the NP self-check, or a custom programme's own),
listed after these. See §8.

**Writing questions:** phrase yes/no questions so **"Yes" = compliant** (scoring and CA-raising rely on it).

**Adding a template:** append to `TEMPLATES` and deploy. It appears in the app automatically. Keep
existing `key`/question `id`s stable, because `refreshAutoFill` matches on them.

---

## 8. Programmes & compliance rules

### Choosing a programme
At sign-up (and later under **Your programme → Change programme**, admins only) a business picks:

| Programme | For (from MPI's guidance, Dec 2025 v2) | Sectors that change the rules |
|---|---|---|
| **NP1** (lowest risk) | Honey, horticulture, sugar/syrups, hot drinks + packaged shelf-stable food, packaged ice cream, storage/transport only | honey (tutin records and receiving check), transport (transport temperature records) |
| **NP2** (low-medium) | Bread, cereals, snacks, spreads, confectionery, ice, frozen/dried produce, chilled/frozen retail, nuts & seeds, ECE / Kōhanga Reo | ECE and chilled/frozen retail don't need sickness or transport records; chilled/frozen retail skip the process-control questions |
| **NP3** (medium) | Brewing/distilling, non-alcoholic drinks, oils & fats, additives, grain, herbs & spices, retail food handling, dry mixes | retail food handling adds the reheating question |
| **Custom** | Anything else (Food Control Plans, AU businesses, your own rules) | none: you build it |

### What a module contains (`backend/convex/lib/programmes.ts`)
- **Receiving prompts**: extra yes / no / N/A checks on every delivery ("Someone was there to receive it",
  "Chilled first, then frozen, then ambient", "Allergen info on file", NP1 honey: tutin declaration).
  "No" raises a medium CA.
- **Record types**: field lists with limits. Every NP: pest check (weekly), thermometer check (monthly,
  ice slurry within ±1°C), maintenance, staff training, mock recall (yearly), self-supply water test,
  customer complaint. Then by programme: sickness, transport temperature, cooking (69-75°C time/temperature
  combinations), cooling (21°C in 2 h, 5°C in 6 h), reheating (75°C), water activity (< 0.85), pH (≤ 4.6),
  tutin, and in every programme an allergen & label check and a harvest check. Each `failIf` limit raises a CA.
  Record types with `production` (`make`, `harvest` or `both`) are **production checks** too: they're offered on
  the batch or harvest form (cooking, cooling, reheating, water activity, pH, allergen & label on batches; harvest
  check and tutin on harvests). Custom programmes can mark any of their record types the same way.
- **Checklists**: the NP self-check (monthly), built from "Checking the programme is working well" and each
  card's "Show" section, auto-filled from facts (§6).
- **Schedule**: drives the **Due** list: daily chilled check (any chiller/freezer temperature log),
  weekly pest check, monthly thermometer check and self-check, yearly mock recall.

Items tagged `sectors` only apply to businesses in one of those sectors; `excludeSectors` are exempt.
`moduleFor(key, sectors)` returns the trimmed module.

### Custom programmes
Built in the app (**Your programme → Build your programme**): start blank or copy NP1/2/3, then edit the
receiving checks, record types (fields: yes/no, number, text, date; problem when yes/no, or above/below a
number) with how often each is due, and checklists. A daily chilled check can be switched on. Keys never
change once created, so records stay linked if things are renamed. Owned by the user who made it and
reusable across their businesses; editing it changes what every business using it asks for (records
already kept are untouched).

### How the app meets the rules
| Requirement | How the app meets it |
|---|---|
| Trusted suppliers (NP "Sourcing, receiving and tracing"; FSANZ 3.2.2 cl.5) | Approved supplier list; approval snapshot on each delivery; CA if unapproved. |
| Check deliveries: temperature (≤5°C / >60°C / frozen), packaging, use-by | Per-item checks with live pass/fail; server-side compliance; CAs. |
| Records of what was received (type, quantity, date, chilled temperature) | Every delivery line; batch and date marks for batch-level recall. |
| Who you sold/delivered to (unless the final consumer) | `dispatch` movements record the customer; trace shows them. |
| Test tracing every 12 months | Mock recall record (yearly on the Due list); `records.mockRecall` fact. |
| Recall: identify, separate (HOLD), tell the supplier/verifier | Trace → **Recall** holds all matching stock and raises a high CA with the steps. |
| Use-by rotation; nothing used past use-by | FIFO on hand, expiring alerts, past-use-by stock can only be wasted. |
| Daily check that chilled food is ≤5°C | Temperature checks; daily item on the Due list. |
| Records of pests, maintenance, training, sickness, process controls | Programme record types with limits and CAs. |
| Allergens (FSANZ 1.2.3 / PEAL) | Per-item allergen capture; allergens-received audit answer. |
| Taking action when something goes wrong | Auto-raised CAs from every source; close-out needs a resolution. |
| Keep records (NP: 4 years) | Kept **7 years**, never deleted (§10). |

Limits are configurable in **Business settings**. The defaults and modules are a starting point. Confirm
them against your registration and your verifier's expectations.

## 9. Authentication, roles & security

**Sign-in is Clerk's** (setup: §15). Clerk holds the identity: email, password (and resets), email
verification codes, rate limiting and, later, Google / Apple sign-in. Convex keeps the `users` row,
memberships, roles and all business data.
- The app and `/admin` sign in with Clerk, then send a JWT from Clerk's **`convex` JWT template** with every
  request (`Authorization: Bearer`). `backend/convex/auth.config.ts` trusts tokens from the issuer in the
  deployment's `CLERK_JWT_ISSUER_DOMAIN` with audience `convex`; Convex checks the signature and expiry.
- `getUser` (`lib/session.ts`) is the only place a request becomes a user: `ctx.auth.getUserIdentity()`, then
  the `users` row with that `tokenIdentifier`. No args carry identity, so one can't be forged.
- **Linking** (`auth:signIn`, called once after each Clerk sign-in): an existing account with the same email
  is linked on first sign-in, so accounts from before Clerk keep their businesses. Only a **verified** email
  links or claims invites, so nobody can sign up with someone else's address and take their account or invite.
- Every business function also requires an active membership of that business (`requireMember`). Inactive
  users and removed members are rejected, and ids from another business are "not found" (`inBusiness`).
- Sign-ups and sign-ins are in the audit trail (`register`, `login`). Failed attempts are Clerk's, in its
  dashboard.
- Anyone can create an account (Clerk's access mode is Open), and a new account can set up a business. That's
  intended: the business is read-only until it's licensed once `BILLING_ENFORCED` is on.

**Roles are per business** (a membership): someone can be admin of their own café and staff at another.
Sign-up makes you admin of the business you create; admins add people under **More → Members** (an
existing account is added at once, a new email becomes an invite claimed when they sign up).

**Roles:**

| Capability | staff | manager | admin |
|---|:-:|:-:|:-:|
| Record deliveries, temps, audits, CAs, programme records | ✓ | ✓ | ✓ |
| Move stock (use, sell, dispatch, waste, move), put on hold, count stocktakes | ✓ | ✓ | ✓ |
| Add/edit suppliers, edit products & par levels, manage locations | | ✓ | ✓ |
| Release holds, adjust stock, add opening stock, start/complete stocktakes, recall | | ✓ | ✓ |
| Void deliveries and records | | ✓ | ✓ |
| View full audit trail & members | | ✓ | ✓ |
| Invite, change roles / remove members | | | ✓ |
| Business settings, change programme, build custom programmes, archive, export | | | ✓ |

**Platform admins** are JamPacked's own staff, not a business role: `users.platformAdmin` lets someone
see the owner dashboard (`jampacked.co.nz/admin`, `platform:overview`). It can't be set from the apps;
they sign up through Clerk first (on the website's `/admin` or in the app; no business needed), then it's
granted with the internal mutation. On dev from the CLI; on production, the Convex dashboard's Functions page
(`--prod` from the CLI points at the wrong deployment, see §14):
```bash
npx convex run platform:setPlatformAdmin '{"email":"you@example.com","platformAdmin":true}'
```

---

## 10. Audit trail, record integrity & 7-year retention

- `logAudit()` is called by **every** mutation that changes a record after it writes, tagged with the business
  (the one exception is `analytics:recordTask`, which stores usage data, not a record). Entries contain
  user, time, action, entity, a readable summary and `changes` (field diffs or the create payload).
- **Records are kept for at least 7 years** (`lib/retention.ts → RETENTION_YEARS`; MPI requires 4). In
  practice nothing is ever removed:
  - there are **no delete endpoints** for records; deliveries and programme records are **voided** with a
    reason, locations retired, members removed (membership deactivated), businesses **archived**;
  - stock changes are **append-only movements**; completed audits and stocktakes are locked;
  - the only `db.delete` in the backend is the session on sign-out. A test (`tests/retention.test.ts`)
    scans the backend source and fails if any other delete or replace appears.
- **Deleting an account** (More → Delete my account, `auth:deleteAccount`; the web page Google Play links to is
  `/delete-account/`) patches, never deletes: the user's name becomes "Deleted user", the email is wiped, the
  Clerk link and every membership end, then the app deletes the Clerk account. Records keep pointing at the
  user, so they show "Deleted user"; audit entries keep the name they were written with. A business's last
  admin is refused until another admin is appointed or the business is archived.
- Detail screens show **"Kept until"** (7 years after the record was made).
- **Export** (More → Export records, admin): pages through every table with a `businessId` (a test checks
  none is missed) and saves one JSON file with the business, retention period and all rows, via the share
  sheet on mobile or a download on web.
- Supplier approval is snapshotted on each delivery so later changes don't rewrite history; likewise a
  production run snapshots each input (product, batch, supplier, quantity), and its stock changes are
  ordinary append-only movements.
- Where to see it: **More → Audit trail**, plus "Record history" on delivery, supplier and audit screens and
  the movement history on every stock lot.

Note: a Convex admin (dashboard / admin key) can still edit data directly. Protect the admin key
(`~/foodsafe/.admin_key` on the server), and keep server backups (§14) for at least as long.

## 11. Flutter app reference

### Services
- **`ConvexClient`** (`services/convex_client.dart`): `query`, `mutation`, `action` → POST
  `{baseUrl}/api/{kind}` with `{path, args, format: "json"}`. Strips `null` values recursively (Convex
  rejects explicit nulls for optional fields). Throws `ConvexException` with the server's `ConvexError`
  message, or a generic message for unexpected errors (details go to the debug console).
  `changes` (`ValueNotifier<int>`) increments after each mutation/action. `authToken` (set by `AuthService`)
  supplies the Clerk JWT, sent as `Authorization: Bearer <jwt>`.
- **`Clerk`** (`services/clerk/`): the only part of the app that knows Clerk. `clerk_mobile.dart` wraps
  `clerk_flutter` (Android/iOS: its own sign-in, sign-up, code and reset panels); `clerk_web.dart` loads Clerk JS
  and sends people to Clerk's hosted sign-in page (`clerk_flutter` has no web support). A conditional import
  picks one at build time, so the web build never includes `clerk_flutter`. `web/index.html` stubs
  `PasskeyAuthenticator`, because Flutter registers the web half of `clerk_flutter`'s passkeys plugin anyway.
- **`AuthService`** (`services/auth_service.dart`, `ChangeNotifier`): follows `Clerk`. When Clerk is signed in
  it calls `auth:signIn` once, then loads `businesses` (`businesses:mine`); if that's refused (unverified email,
  deactivated account) `error` says why and the login screen offers to sign out. On sign-out it clears. The
  business chosen today is remembered in `shared_preferences` with the date, so the picker shows again
  tomorrow; with only one open business it is chosen automatically. `selectBusiness`, `switchBusiness`,
  `refreshCurrent`, `timeSignUp`, `logout`. Exposes `user` (`AppUser`; `role`, `isManager`, `isAdmin` are the
  role **in the current business**) and `business`.

### Shared widgets & helpers (`widgets/common.dart`)
| Name | Purpose |
|---|---|
| `context.q / m / a` | Query / mutation / action with the **current `businessId`** added |
| `context.userQ / userM` | User-level calls (custom programmes): no business |
| `context.run(fn, success:)` | Runs a call; shows errors (and optional success) as snackbars; returns null on failure |
| `context.toast(msg, error:)` | Snackbar |
| `context.recordTask(task, started)` | Reports how long a task took (fire and forget; a failure never affects the task) |
| `QueryBuilder(path, args, builder, userScoped:)` | Loads a query, shows spinner/error+retry, refetches on any mutation, pull-to-refresh |
| `Pill(text, tone:, icon:)` | Status chip; tones `ok`, `warn`, `bad`, `neutral`, `brand` |
| `SectionTitle`, `EmptyState`, `InfoRow`, `Responsive` | Layout helpers; `Responsive` caps width on tablets/web |
| `promptText(context, ...)` | Text-input dialog |
| `fmtDateTime`, `fmtDate`, `fmtNum`, `fromMs`, `localDayStartMs`, `keptUntil` | Formatting |
| `storageLabels`, `storageIcons`, `allergenList` | Shared constants |

`widgets/audit_history.dart`: `AuditHistory(entries)` timeline and `auditActionIcon(action)`.

`widgets/product_picker.dart`: `pickProduct(context, title:, allowNew:)` opens the catalogue to search (name,
brand, barcode) or scan; with `allowNew` it also offers "New: <typed name>". Used wherever a product would
otherwise be typed again: goods-in items, recipe ingredients and what a batch makes.

### Theme (`theme.dart`)
`AppColors`: from Lily Corbett's brand guidelines (`Branding/` outside the repo): `jam` Deep Mulberry
`#4F0028`, `jamDark` Raspberry Wine `#9E004F`, `jamLight` a Blush Coral tint, `magenta` and `coral` accents,
`ink`, `muted`, `border`, `surface`, and ok/warn/bad pairs that stay green, amber and red. Fonts are bundled in
`assets/fonts/`: Satoshi for headings and the app bar, Inter for everything else. `buildTheme()` sets
Material 3 with mulberry app bars, white rounded cards, 50px-tall buttons, filled inputs, and a jam-accented
navigation bar.

### Navigation
`main.dart` shows a spinner while restoring, `LoginScreen` if signed out, `BusinessPickerScreen` until a
business is chosen, else `HomeShell` (keyed by business, so switching rebuilds everything).
`HomeShell` has 6 tabs (Home, Goods In, Production, Stock, Checks, More) in an `IndexedStack`; retail
businesses have no Production tab, and the tab is called Kitchen for kitchens and Harvest for farms
(`Business.productionLabel`). **Bottom bar under 900px width (labels only on the selected tab when there are 6),
side rail above** (desktop web). Other screens are pushed with `MaterialPageRoute`.
`HomeShell.of(context).go('stock')` switches tab by key from inside a page.

### Screen files
| File | Screen(s) |
|---|---|
| `login_screen.dart` | Sign in / create account (account → business & programme, or "I've been invited") |
| `business_picker_screen.dart` | Your businesses (programme, role, open actions, archived) + `AddBusinessScreen` |
| `home_shell.dart` | Tab container |
| `dashboard_screen.dart` | Home: header (business · programme, ? for Help & support), today's KPIs, stock KPIs, Due list, quick actions |
| `goods_in_screen.dart` | Delivery list |
| `goods_in_form_screen.dart` | Receive goods form (incl. programme checks) + `ItemEditorScreen` (incl. put-away location) |
| `stock_screen.dart` | Stock tab: On hand / Low stock / Stocktakes; `AddStockScreen`, `LotCard`, `LocationPicker` |
| `lot_detail_screen.dart` | One lot: details, actions (use, sell, dispatch, waste, move, hold/release, adjust), history |
| `stocktake_screen.dart` | Count lines, complete |
| `locations_screen.dart` | Add / rename / retire locations |
| `areas_screen.dart` | Add / rename / retire growing areas (managers) |
| `programme_screen.dart` | Your programme: Due list, records, receiving checks, checklists; `ChangeProgrammeScreen`, `DueList` |
| `records_screen.dart` | `RecordsScreen` (history, void) and `RecordFormScreen` (generic form from fields) |
| `custom_programme_editor.dart` | Custom programme builder + `RecordTypeEditor`, `ChecklistEditor` |
| `export_screen.dart` | Export every record as JSON |
| `insights_screen.dart` | Insights: the business's numbers for 7 / 30 / 90 days and how long tasks take (business and you) |
| `help_screen.dart` | Help & support: searchable guides from `assets/help/guides.json`, and the support email (copy) |
| `scanner_screen.dart` | Camera barcode scanner (with "Type it" fallback) |
| `delivery_detail_screen.dart` | Delivery record, items, edit notes, void, history |
| `audits_screen.dart` | Checks tab: programme card, Start-new (templates + programme checklists) / History; `startAudit()` |
| `audit_detail_screen.dart` | Answer questions, evidence, notes, refresh, sign off, trail |
| `corrective_actions_screen.dart` | Open / Closed tabs, raise, close out |
| `temperature_screen.dart` | Readings list + record sheet |
| `suppliers_screen.dart` | Supplier list + `SupplierFormScreen` |
| `products_screen.dart` | Catalogue: All / Supplies / Made here, allergens & NOVA; managers set reorder levels, add recipes and products they make |
| `production_screen.dart` | `ProductionScreen` (the tab: planned, recent batches), `ProductionRunScreen` (one batch: inputs or area, checks, stock, dispatches, void), `ProductionFormScreen` (make a batch or harvest, with checks; from a plan), `PlanBatchScreen`, `LotPickerScreen` (usable stock), `RecipeScreen` (with its checks) |
| `expiring_screen.dart` | Expiring / expired stock on hand |
| `trace_screen.dart` | Trace & recall: receipts (and what was made from them) and batches made here, what's left, dispatched to; Recall button |
| `more_screen.dart` | Profile, business (switch / programme / add / Insights), records, compliance, Help & support, sign out |
| `admin_screens.dart` | `AuditTrailScreen`, `MembersScreen` (invites), `SettingsScreen` (archive / restore) |

### Packages
`http`, `provider`, `shared_preferences`, `intl`, `mobile_scanner` (camera on Android/iOS/web),
`share_plus` (export file: share sheet on mobile, download on web).
Platform setup done: Android `INTERNET` + `CAMERA` permissions and `usesCleartextTraffic` (for local
http dev; move it to the debug manifest before store builds), iOS `NSCameraUsageDescription`, web
title/theme colour. What's left for the stores: [issues/app-store-release.md](issues/app-store-release.md).

---

## 12. Screens: user guide

### Sign up, sign in and choosing a business
- **Sign in or create an account** with Clerk: on phones its panel is on the sign-in screen, on the web the
  button opens Clerk's sign-in page. Creating an account asks for your name, email and a password, and
  emails a code to check the address. Forgotten passwords are reset there too.
- Someone invited by a manager signs up with **the email address the invite went to** and joins that business
  straight away. Anyone else sees "You are not part of any business yet" and taps **Add business** to set up
  their main business: its name, the programme it follows (each card lists who it's for) and which kinds of
  business apply.
- After signing in you see **Your businesses** with each one's programme, your role and open actions. Pick
  the one you're working in today; the app remembers it until tomorrow (or until **More → Switch business**).
  **Add business** creates another one you run. Archived businesses are under "Show archived".

### Home
- Header: greeting, business name and programme, NZ/MPI or AU/FSANZ badge, and **?** for Help & support.
- **Read-only for now** (only when billing is enforced and the business has no active licence): nothing new
  can be recorded, but everything can still be viewed and exported.
- **Today**: Deliveries, Temp checks, Open actions, Expiring soon. **Stock**: on hand, on hold, low stock.
- **Due**: what your programme still needs this period (tap to do it). **Programme** opens the full list.
- **Quick actions**: Receive goods, Temperature check, Make a batch, Stock, Start audit, Trace / recall,
  Suppliers, Expiring stock.

### Receive goods (the main workflow)
1. **Supplier**, invoice/docket, vehicle clean, vehicle temperature.
2. **Add items** (scan, pick from your catalogue, type a new one, or "usually from this supplier" chips). The item check covers temperature,
   batch, dates, condition, allergens, accept/reject and, for accepted goods, **Put away to** a location.
3. **Programme checks**: answer each of your programme's receiving checks Yes / No / N/A.
4. **Save**: accepted goods go into stock; problems (and any "No") become corrective actions.

### Stock
- **On hand**: everything in stock, first-expiring first, filter by location. **DISCARD** = past use-by,
  **PAST BB** = past best-before, **ON HOLD** in red. Tap a lot to **Use, Sell, Dispatch** (who to),
  **Waste** (why), **Move**, **Hold** / **Release** (managers) or **Adjust** (managers), and see its history.
- **Low stock**: products below their par level (set par in **More → Products**, managers).
- **Stocktakes** (managers start): count everything or one location, enter counts, complete. Stock is
  corrected and big differences become a corrective action.
- Managers: **Locations** (chillers, freezers, dry store) and **Add stock** (opening stock).

### Production
The **Production** tab (Kitchen / Harvest, by business type; **More → Production** for retail), or
**Home → Make a batch / Harvest**. It shows what's **planned** (with shortfalls), **Record a harvest** for mixed
businesses, and recent batches (voided ones struck through).
1. **What are you making?** Search or scan your catalogue, or type a new name.
2. If it has a **recipe**, say how much you made and the ingredients are filled in from stock, first expiring
   first; anything short is flagged. Without one it's a **one-off**: **Add from stock** for each thing you used
   (held and out-of-date stock isn't offered). Change any amount, or remove a line.
3. The **batch code** is filled in (P0001, P0002...), as is the use-by when the recipe has a shelf life. Pick
   where it's put away, then **Save batch**. The ingredients come out of stock, the batch goes in, and it
   carries every allergen in what went into it.
4. **Checks**: tap any production check the programme offers and fill it in. A recipe's own checks are open
   already and can't be turned off. Each is saved as a programme record on the batch.

**Harvest** (farms and mixed): pick what you harvested and **Harvested from** (a growing area), how much, and
optionally anything used from stock; then the harvest check. Growing areas are managed from the grass icon on
the tab, or **More → Growing areas**.

**Plan** (managers): product, how much, the day, and Make or Harvest. **Start** opens the form filled in;
saving marks the plan done. **Void this batch** (managers) on a batch none of which has been used, moved or
dispatched puts its ingredients back and keeps the record, struck through.

**Recipes** (managers): **Production → Recipes** or **More → Products**, tap a product → **Add a recipe**, or
**Product you make** to start a new one. Set what one batch makes, its shelf life, the checks every batch needs,
and pick the ingredients (supplies or other things you make).

### Checks (programme, records and audits)
- **Your programme**: the Due list, record types (tap for history, **Add record**), what's asked at goods
  inwards, and checklists. Admins can **Change programme**; on a custom programme, **Edit programme**.
- Record forms check your answers against the programme's limits (e.g. thermometer more than 1°C out,
  cooling not under 21°C in 2 h) and raise corrective actions for anything outside them.
- **Audits**: built-in templates plus your programme's checklist(s), pre-filled from your records. Sign-off
  locks the audit and raises a CA for each "No".

### Building a custom programme (admins)
On a business set to **Custom**: **Start blank** or **Copy NP1/2/3**, or reuse one you've built for another
business. In the editor add receiving checks, records (fields, whether each is required, and when an answer
is a problem) with how often they're due, and checklists (questions by section). Save applies it everywhere
the programme is used.

### Trace & recall
Search a batch code, product or barcode: where it came from, what was made from it, how much is left, and
who it was dispatched to. Batches made here show what went into them (back to the supplier batches). Managers can **Recall**: every matching lot still in stock goes on hold and a high-severity corrective
action is raised listing it.

### Corrective actions, temperature checks, suppliers, products, expiring stock
As before; corrective actions are now under **More** and the Home "Open actions" card.

### Insights
**More › Insights.** Pick the last 7, 30 or 90 days. Shows deliveries (and items), rejected items, batches
made, temperature checks and the share in range, programme records, stock wasted, dispatches and corrective
actions (with how long they typically take to close). **How long tasks take** lists the typical time to receive
goods, make a batch, record a temperature and fill in a programme record, for the business and for you. It's
timed from opening the form to saving it. Nobody is compared with anybody else.

### Help & support
The **?** on Home, or **More › Help & support**: step-by-step guides for every task, searchable ("How do I..."),
and the support email address (tap to copy). The same guides are on the website at `/help/`. They live in
one file, `app/assets/help/guides.json`; keep their button names in step with the screens.

### More
- **Business**: switch business, your programme, Insights, add another business.
- **Records**: corrective actions, temperature checks, suppliers, production, products, expiring stock, trace & recall.
- **Compliance** (managers): audit trail, **Members** (admins invite and change roles);
  admins also get **Business settings** (archive / restore at the bottom) and **Export records**.
- **Support**: Help & support.

## 13. Local development

```bash
# Backend (local Convex, no account) → http://127.0.0.1:3210
cd backend && npm install
CONVEX_AGENT_MODE=anonymous npx convex env set CLERK_JWT_ISSUER_DOMAIN https://creative-pheasant-2405.clerk.accounts.dev   # once (§15)
CONVEX_AGENT_MODE=anonymous npx convex dev     # watches & redeploys on save, type-checks

# App
cd app && flutter pub get
flutter run -d chrome
flutter run -d emulator-5554 --dart-define=CONVEX_URL=http://10.0.2.2:3210   # Android emulator
flutter run -d <iphone>     --dart-define=CONVEX_URL=http://<your-LAN-ip>:3210
```

- `CONVEX_URL` defaults to `http://127.0.0.1:3210` and `CLERK_PUBLISHABLE_KEY` to the development Clerk
  instance (`app/lib/config.dart`). Sign in with a Clerk account; web sign-in needs a release build (§15).
- Backend type check: `cd backend && npm run typecheck`. App lints: `cd app && flutter analyze`.
- Unit tests (100% coverage enforced): `cd backend && npm run test:coverage` and
  `cd app && flutter test --coverage && dart run tool/check_coverage.dart`. See
  [TESTING.md](TESTING.md) for structure, helpers and how to add tests.
- Calling functions by hand: internal ones with `npx convex run`; public ones need a Clerk token from the
  `convex` template (in the browser console of the signed-in web app:
  `await Clerk.session.getToken({template: "convex"})`), which lasts a minute:
  ```bash
  curl -X POST http://127.0.0.1:3210/api/query -H 'content-type: application/json' \
    -H "authorization: Bearer $JWT" \
    -d '{"path":"dashboard:summary","args":{"businessId":"<id>"},"format":"json"}'
  ```
- Convex dashboard for the local deployment: `npx convex dashboard`.
- Website: `cd web && npm install && cp .env.example .env.local && npm run dev`
  (http://localhost:3000; the owner dashboard is `/admin`, signed in with Clerk). `npm run lint` and `npm run build` check it.
  Without `NEXT_PUBLIC_CONVEX_URL` it talks to production.
- **Help guides:** edit `app/assets/help/guides.json` only. `npm run build` (and `npm run sync-guides`) copies
  it to `web/src/lib/guides.json`; commit both. A website test fails if they differ.
- **Screenshots** for the website: after changing a screen that's shown, run `cd app && flutter test screenshots`.
  It renders the screens from demo data with the app's fonts and rewrites `web/public/screenshots/*.png`
  (always: the demo data is dated relative to today, so there's nothing stable to compare against).
- After adding a backend module, regenerate `convex/_generated/api.d.ts` with
  `npx convex codegen --typecheck disable` (uses the local deployment) so tests can reference it.

---

## 14. Deployment

**Topology:**
```
jampacked.co.nz        → Cloudflare Pages project jampacked-site (web/out)
www.jampacked.co.nz    → 301 to jampacked.co.nz (a Cloudflare redirect rule)
app.jampacked.co.nz    → Cloudflare Pages project jampacked-app (the Flutter web build)
Both call Convex Cloud directly:
  production   adjoining-alligator-324, Sydney (aws-ap-southeast-2)
               https://adjoining-alligator-324.ap-southeast-2.convex.cloud   functions
               https://adjoining-alligator-324.ap-southeast-2.convex.site    HTTP actions (the Stripe webhook)
  development  insightful-dodo-192 (what `npx convex dev` in backend/ talks to)
```
Convex team `logan-young`, project `jampackedapp`; dashboard at https://dashboard.convex.dev. Response
headers (security headers, and `noindex` on the app) are in each build's `_headers` file:
`app/web/_headers` and `web/public/_headers`.

**Deploy / update** (from this repo, with Flutter and Node):
```bash
read -s CONVEX_DEPLOY_KEY && export CONVEX_DEPLOY_KEY          # paste, Enter (kept out of shell history)
read -s CLOUDFLARE_API_TOKEN && export CLOUDFLARE_API_TOKEN
export CLOUDFLARE_ACCOUNT_ID=<account id>
./deploy/deploy.sh
```
It pushes the Convex functions to production, builds the web app and the website against production and
uploads both to Pages. Re-running is safe. Releases deploy themselves from GitHub Actions with the same
script (§17); deploy from a tagged commit, so what's live is a version in [CHANGELOG.md](../CHANGELOG.md).
Pages makes a deploy live at once and browsers recheck every file on load, so nothing needs purging.
Close the terminal afterwards: with `CONVEX_DEPLOY_KEY` set, `npx convex` commands go to production.

**One-off setup** (all done 26 Nov 2026; kept for rebuilding it or rotating keys):
1. **Convex:** the production deployment (`npx convex deployment create production --type prod --region
   aws-ap-southeast-2`) and a production deploy key with only `deployment:deploy` (deployment → Settings →
   Deploy keys).
2. **Cloudflare API token:** My Profile → API Tokens → Create Token → Custom token, permission
   Account → Cloudflare Pages → Edit, for the JamPacked account. The account ID is on the Workers & Pages
   overview.
3. **Pages projects** (once, with the token in the environment):
   `npx wrangler@4.168.0 pages project create jampacked-app --production-branch main`, and the same for
   `jampacked-site`. Then run `./deploy/deploy.sh`.
4. **Domains:** remove the `jampacked.co.nz`, `www` and `app` public hostnames from the old loganserver
   tunnel (Zero Trust → Networks → Tunnels), and delete their DNS records if they're left behind. Then
   Workers & Pages → each project → Custom domains: `jampacked.co.nz` and `www.jampacked.co.nz` on
   `jampacked-site`, `app.jampacked.co.nz` on `jampacked-app`.
5. **www redirect:** Rules → Redirect Rules → hostname equals `www.jampacked.co.nz` → dynamic
   `concat("https://jampacked.co.nz", http.request.uri.path)`, 301, keep the query string.

**Android (Google Play):** `./deploy/build-android.sh` builds `app/build/app/outputs/bundle/release/app-release.aab`
against production (settings in `deploy/production.env`, shared with `deploy.sh`). It needs
`app/android/key.properties` (git-ignored), which points at the upload keystore:
```
storeFile=/home/loganyoung/Documents/JamPacked/Signing/jampacked-upload.jks
storePassword=…
keyAlias=upload
keyPassword=…
```
Keep the keystore and its password backed up outside this machine. Play App Signing holds the real app
signing key; if the upload key is lost, Play Console can reset it. Without key.properties a release build is
unsigned (never debug-signed), and a release build without `--dart-define=CONVEX_URL` refuses to start.
Raise the build number (after the `+` in `app/pubspec.yaml`) for every upload; `scripts/prepare-release.sh` does.

**Environment variables** go on the deployment, not in the repo: `npx convex env set NAME value` (add
`--prod` for production). Which ones: `backend/.env.example`.

**Test accounts:** the old seed (`seed.ts`, `@jampacked.test` accounts with a shared password) was removed
with the move to Clerk, because accounts now live in Clerk. New demo and test accounts are still to come.

**Operations:** logs with `npx convex logs` (`--prod` for production) or the dashboard's Logs page; data,
functions, backups and env vars are in the dashboard too.

---

## 15. Clerk setup

Sign-in is Clerk's (§9). Each Clerk **instance** pairs with one Convex deployment:

| Clerk instance | Publishable key | Convex deployment (`CLERK_JWT_ISSUER_DOMAIN`) |
|---|---|---|
| Development (`creative-pheasant-2405.clerk.accounts.dev`) | `pk_test_…`, the default in `app/lib/config.dart` and `web/.env.example` | dev `insightful-dodo-192`, and any local backend |
| Production (`clerk.jampacked.co.nz`) | `pk_live_…`, `CLERK_KEY` in `deploy/deploy.sh` | production `adjoining-alligator-324` |

**Clerk dashboard settings** (repeat for each instance; production starts empty):
1. **User & authentication:** email with password; **verify at sign-up** on; **first and last name** required.
2. **Access mode:** Open.
3. **JWT templates → New → Convex**, named exactly `convex`. Its claims must include `aud: "convex"`, `email`,
   `email_verified` and `name` (the Convex preset has them).
4. **Native applications:** leave enabled (the phone apps use Clerk's native API). For production, add the
   Android package and iOS bundle id here before store builds; Google / Apple sign-in also needs their
   redirect URLs in the allowlist.
5. Copy the **Frontend API URL** (the issuer) and the **publishable key**. The secret key isn't used anywhere.

**Convex:** set the issuer on the deployment, then deploy. A deployment without it refuses
`auth.config.ts`, so set it before pushing:
```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://creative-pheasant-2405.clerk.accounts.dev   # dev or local
```
On production, set it in the Convex dashboard (Settings → Environment variables) to the production Frontend
API, e.g. `https://clerk.jampacked.co.nz`.

**Builds:** the app takes the key as `--dart-define=CLERK_PUBLISHABLE_KEY=…` and the website as
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`; both default to (or are given) the development key, and
`deploy/deploy.sh` passes the production one. It refuses to run until `CLERK_KEY` is filled in.

**Going live** (once): in Clerk, **Go to prod** with domain `jampacked.co.nz` and add the DNS records it lists in
Cloudflare as **DNS only** (grey cloud). Redo the dashboard settings above, set `CLERK_JWT_ISSUER_DOMAIN` on
production Convex, put the `pk_live_` key in `deploy.sh`, then release. Existing live accounts sign up in Clerk
with the same email and are linked to their old account on first sign-in.

**Web gotchas:** `flutter run -d chrome` stops serving when the tab goes to Clerk's sign-in page, so test web
sign-in with a release build: `flutter build web --dart-define=CONVEX_URL=…`, then serve `build/web` (e.g.
`python3 -m http.server 5173`) and open `http://localhost:5173`.

---

## 16. Known limitations & roadmap

- **No live push between devices**: data refreshes on any local change or pull-to-refresh.
  Option: `convex_flutter` WebSocket client (needs Rust toolchain for mobile).
- **No photo evidence**: Convex file storage could hold delivery/damage photos.
- **No offline mode**: receiving in a walk-in with no signal fails; a local queue would fix it.
- **Production can't be edited, and is voided only while untouched**: once any of a batch has been used,
  moved or dispatched it's corrected with stock movements instead. Recipes have no versions: a past run keeps
  what actually went in, but not the recipe as it was.
- **Planned batches don't reserve stock**: each plan's shortfall is worked out against all stock on its own.
- **Units aren't converted**: a recipe line in `kg` only draws on lots counted in `kg`.
- **Licences are built but off**: with `BILLING_ENFORCED=true` an unlicensed business is read-only (§5
  `billing`). It stays off until existing businesses are given licences and payments can be matched to a
  business without doing it by hand ([billing-stripe.md](issues/billing-stripe.md)).
- **Exports are JSON**: PDF/CSV reports of audits and records for verifiers are a natural next step.
- **Large businesses**: some queries read whole indexes (e.g. stock on hand, production trace over the last
  2000 runs); pagination would be needed
  at very large scale.
- **The web app's first load on a phone** takes about 17 s on a weak 4G signal (2.65 MB before the sign-in
  screen): §18 and [issues/speed.md](issues/speed.md).

---

## 17. CI, versions & releases

**CI** (`.github/workflows/ci.yml`) runs on every pull request and push to `main`: the backend's type
check and tests, the website's lint, tests and build, and the app's analyze, tests and web build, with
100% coverage enforced ([TESTING.md §7](TESTING.md#7-ci)). A red check means don't merge.

**Versions.** One version for the app, backend and website, because they ship together:
`version:` in `app/pubspec.yaml` (`0.1.0+2`: the version, then the app's build number, which the stores
need to go up every time) and `version` in `backend/package.json` and `web/package.json`.
[Semver](https://semver.org): PATCH for fixes, MINOR for new features, MAJOR for changes people must adapt
to; 0.x while in testing, 1.0.0 at launch. Every pull request adds a line under **Unreleased** in
[CHANGELOG.md](../CHANGELOG.md), written for the people who use JamPacked.

**Cutting a release:**
```bash
scripts/prepare-release.sh 0.2.0   # sets the version everywhere, build number +1, dates the changelog
git commit -am "Release v0.2.0"     # in a pull request; merge it to main as usual
git switch main && git pull
git tag v0.2.0 && git push origin v0.2.0
```
The tag starts `.github/workflows/release.yml`:
1. CI runs again on the tagged commit.
2. The tag is checked against the versions in the code, and `CHANGELOG.md` must have that version.
3. A GitHub release is published: the changelog section, then GitHub's list of the pull requests merged
   since the last release, with a link comparing the two versions.
4. If deploys are on, the release is deployed to production with `deploy/deploy.sh`.

Nothing is released if any step fails. To redo a release, fix it, delete the tag and the GitHub release,
and tag again. To roll back, deploy an older tag: `git checkout v0.1.0 && ./deploy/deploy.sh`.

**Switching on deploys from GitHub** (one-off): Settings → Environments → New environment `production`;
under "Deployment branches and tags" allow only tags `v*` (add yourself as a required reviewer if you want
to approve each deploy). Environment secrets: `CONVEX_DEPLOY_KEY`, `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` (§14). Then Settings → Variables → Actions → `DEPLOY_ENABLED` = `true`. If any of
these leak: [SECURITY.md](../SECURITY.md).

**Not in releases yet:** the Android and iOS builds. Add them to `release.yml` as release files once
signing is set up ([issues/app-store-release.md](issues/app-store-release.md)); they'll take the version
and build number from `pubspec.yaml`.

## 18. Performance

[performance.md](performance.md) has the baseline, measured on 6 Nov 2026: every call the app's screens
make (fastest, median, average and slowest), the live site's page loads and the web app's first frame on
a good connection and a weak phone signal, and how long the builds and tests take. In short: the backend
takes 5 to 20 ms for most screens, the network about 100 ms a call, and the web app's first load on a
phone is the slowest thing people wait for.

To measure again after a change: `node scripts/backend-timings.mjs <seeded test deployment>` and
`node scripts/live-timings.mjs [--phone]` (setup in performance.md). What to look at first:
[issues/speed.md](issues/speed.md).
