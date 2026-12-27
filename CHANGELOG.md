# Changelog

What changed in each JamPacked release. One version covers the app (Android, iOS, web), the backend
and the website, because they ship together. Versions follow [semver](https://semver.org): PATCH for
fixes, MINOR for new features, MAJOR for changes people have to adapt to. 0.x while in testing; 1.0.0
is the public launch.

Add to **Unreleased** in the same pull request as the change, in plain words for the people who use
JamPacked. `scripts/prepare-release.sh` turns it into the next version, and its section becomes the
GitHub release notes ([DOCUMENTATION.md §17](docs/DOCUMENTATION.md#17-ci-versions--releases)).

## Unreleased

## 0.4.2 (2026-12-27)

### Website
- Sharper preview image when jampacked.co.nz is shared on Facebook, LinkedIn or in messages.

## 0.4.1 (2026-12-27)

### Behind the scenes
- `demo:fill`, run from the Convex dashboard, fills an empty business with a week of realistic bakery records, for
  the Google Play and App Store reviewers' demo account.

## 0.4.0 (2026-12-24)

### App (Android, iOS, web)
- **A new look**, from JamPacked's brand designer Lily Corbett: a new app icon and launch screen, Deep
  Mulberry and berry pinks, and the Satoshi and Inter fonts. Pass, warning and fail keep their green, amber
  and red. On Android 13 and later the icon can follow your phone's theme colours.
- Saving is steadier: while something saves, the screen waits for it and shows a thin bar along the top,
  so a double tap can't save twice. If the connection drops, you get a Retry button after 20 seconds
  instead of a spinner that never stops. Form fields are checked as you leave them.
- Cards and buttons have smoother squircle corners; the home header is flat mulberry.

### Website
- A cleaner layout: more space, bigger headings, fewer boxes and labels, and small animations.
- The same new look: Lily's logo and jar illustration, mulberry header and footer, and new fonts. Links to
  JamPacked shared on social media and in messages show a new preview image.

### Behind the scenes
- The server now refuses a delivery with zero or negative quantities, a received time in the future, and
  negative par levels, even if a modified app sends them.
- Security updates to backend and website packages.
- New handover notes for the next team: docs/HANDOVER.md, and AGENTS.md for AI tools.

## 0.3.0 (2026-12-16)

### App (Android, iOS, web)
- **Delete my account**, at the bottom of More. Your name, email and sign-in are removed; records you made stay
  with your business for seven years, shown as made by "Deleted user". A business's only admin needs to make
  someone else admin (or archive the business) first.
- Links to the Terms and Privacy Policy on the sign-in screen and in More, and credit to Open Food Facts for
  barcode lookups.
- Phones keep your sign-in in the phone's secure storage.

### Website
- New page, jampacked.co.nz/delete-account, explaining how to delete your account. The Privacy Policy says the same.

### Behind the scenes
- Android release builds are signed with JamPacked's own upload key, never allow plain HTTP, and refuse to
  start without production settings (`deploy/build-android.sh`).
- Security updates to backend and website packages; CI actions pinned to exact versions.

## 0.2.0 (2026-12-04)

### App (Android, iOS, web)
- **A new way to sign in.** Accounts now use Clerk: creating one checks your email with a code, and a forgotten
  password can be reset. Everyone signs in again once: use **Sign up** with the same email as before and
  your businesses and records are still there.
- Signing up no longer asks for your business first: after creating your account, tap **Add business** to
  set it up. People invited by a manager sign up with the email the invite went to and join straight away.
- Insights times more everyday tasks: using or moving stock (transfers too), stocktakes, audits, raising
  and closing corrective actions, and holding or releasing stock, alongside receiving goods, making a
  batch, temperature checks and records.

### Behind the scenes
- Passwords are no longer kept by JamPacked: signing in, password resets and limits on repeated attempts
  are handled by Clerk. The old test accounts and their shared password are gone.
- A payment made with a promotion code now unlocks the right plan (the plan comes from the price, not from
  the amount paid).
- Both sites send security headers (HTTPS only, no framing by other sites).
- JamPacked moves off Save Point's own server: the data is kept by Convex in Sydney, and the website and
  web app are served by Cloudflare, so the app stays up if one machine fails.
- Signing up and setting up (suppliers, products you make, opening stock, custom programmes) are timed for
  the owner dashboard.

### Website (jampacked.co.nz)
- The owner dashboard signs in the same new way as the app.
- Owner dashboard: how long tasks take can be shown for the last 7, 30 or 90 days, with the usual range
  (quick to slow), whether each task is getting quicker or slower than the period before, and how many
  people did it. Still durations and counts only, never what was recorded.
- A new look: an off white page with burgundy text and pink as the accent, a new logo, and jam jars and
  clipboards on the home page, where the day's checklist ticks off as the jar fills.
- Plainer wording across the site and the help guides (in the app too): "use by date", "sign in",
  "30 day money back guarantee" and so on.
- Built on Next.js 16.4.6 and nginx 1.30 (security updates).

## 0.1.0 (2026-11-06)

The first tagged version: everything built so far, in web testing on app.jampacked.co.nz and
jampacked.co.nz.

### App (Android, iOS, web)
- Sign up with your main business and the programme it follows (NP1, NP2, NP3 or one you build), run
  several businesses from one account with a role in each, and invite staff by email.
- Goods inwards: supplier, vehicle and programme checks, then each item's temperature, batch, dates,
  condition and allergens, accepted or rejected. Barcode scanning, with Open Food Facts filling in
  products you haven't seen before. Anything entered once is picked or scanned after that.
- Stock by location, first expiring first: use, sell, dispatch, waste, adjust, move, hold and release,
  par levels, stocktakes, expiring stock, trace and one-tap recall.
- Production as its own tab (Kitchen, Production or Harvest, by business type): recipes, batches with
  their own batch codes and allergens, harvests from growing areas, production checks, planning with
  shortfalls, and voiding a batch recorded by mistake.
- Programme modules from MPI's National Programme 1, 2 and 3 guidance (Dec 2025 v2), narrowed to what
  the business does: the records each one needs with their limits, the Due list and the monthly
  self-check. Or a custom programme, reusable across your businesses.
- Audits that answer themselves from your records, corrective actions raised automatically, and
  temperature checks.
- Insights (7, 30 or 90 days) with how long everyday tasks take, and Help & support with step-by-step
  guides.
- Records kept 7 years: every change in the audit trail, nothing deleted (voided with a reason
  instead), and admins can export everything.
- Licences: a business without the licence its programme needs becomes read-only, once billing is
  switched on (`BILLING_ENFORCED`). Home says so.

### Website (jampacked.co.nz)
- Home, features, programme pages, pricing by programme with Stripe Payment Links, FAQ, the help guides
  with screenshots of the app, contact, and draft Terms, Privacy Policy and Cookies policy.
- The owner dashboard (`/admin`) for JamPacked staff.

### Behind the scenes
- A Stripe webhook keeps each business's licence in step with its subscription.
- Test accounts for every kind of business ([docs/test-accounts.md](docs/test-accounts.md)).
- CI on every pull request, and releases from version tags, with an optional deploy.
- A speed baseline for the backend and the live site ([docs/performance.md](docs/performance.md)).
