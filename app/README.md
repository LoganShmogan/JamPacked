# JamPacked: Flutter app

The Flutter client (Android, iOS, web) for JamPacked (by Save Point Limited). The project docs live at the repo root:

- [`../README.md`](../README.md): overview and how to run it locally
- [`../docs/DOCUMENTATION.md`](../docs/DOCUMENTATION.md): technical & user documentation (see §11 for the Flutter app reference)
- [`../docs/TESTING.md`](../docs/TESTING.md): running and writing tests

The icons are in `assets/brand/`, made from the designer's jar logo: `icon.png` (jar on Deep Mulberry),
`icon-foreground.png` (Android adaptive icon) and `icon-monochrome.png` (Android themed icon). After changing
them, regenerate the Android, iOS and web icons with `dart run flutter_launcher_icons` (settings in
`pubspec.yaml`). Satoshi is git-ignored (its licence forbids sharing it in a public repo); `scripts/fetch-satoshi.sh`
downloads it from Fontshare, and the build scripts and CI run it. The Android launch screen is `res/values/splash.xml` and `res/drawable-nodpi/splash_jar.png`.
