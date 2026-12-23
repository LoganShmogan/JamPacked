import 'package:flutter/material.dart';

/// Colours from Lily Corbett's JamPacked brand guidelines (December 2026).
/// Deep Mulberry leads; Raspberry Wine, Hot Magenta and Blush Coral are accents.
/// Pass, warning and fail keep their green, amber and red so a food safety status is never mistaken for decoration.
class AppColors {
  static const jam = Color(0xFF4F0028); // Deep Mulberry
  static const jamDark = Color(0xFF9E004F); // Raspberry Wine
  static const jamLight = Color(0xFFFFE8F0); // a tint of Blush Coral
  static const magenta = Color(0xFFDB0078); // Hot Magenta
  static const coral = Color(0xFFFF76A4); // Blush Coral
  static const ink = Color(0xFF240012);
  static const muted = Color(0xFF6E5A63);
  static const border = Color(0xFFEFE3E8);
  static const surface = Color(0xFFFBF8F9);
  static const ok = Color(0xFF2E7D32);
  static const okLight = Color(0xFFE8F5E9);
  static const warn = Color(0xFF8A6800);
  static const warnLight = Color(0xFFFFF3D6);
  static const bad = Color(0xFFC62828);
  static const badLight = Color(0xFFFDECEA);
}

/// Cards and buttons use squircle corners (RoundedSuperellipseBorder), smoother than plain rounding.
/// Satoshi for headings, Inter for everything people scan or tap (brand guidelines, page 5).
const _display = 'Satoshi';
const _ui = 'Inter';

ThemeData buildTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.jam,
    primary: AppColors.jam,
    onPrimary: Colors.white,
    secondary: AppColors.magenta,
    onSecondary: Colors.white,
    tertiary: AppColors.coral,
    surface: Colors.white,
    brightness: Brightness.light,
  );
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: const BorderSide(color: AppColors.border),
  );
  final text = ThemeData.light().textTheme.apply(
    fontFamily: _ui,
    bodyColor: AppColors.ink,
    displayColor: AppColors.ink,
  );
  TextStyle? display(TextStyle? s) =>
      s?.copyWith(fontFamily: _display, fontWeight: FontWeight.w700);
  return ThemeData(
    colorScheme: scheme,
    useMaterial3: true,
    fontFamily: _ui,
    textTheme: text.copyWith(
      displayLarge: display(text.displayLarge),
      displayMedium: display(text.displayMedium),
      displaySmall: display(text.displaySmall),
      headlineLarge: display(text.headlineLarge),
      headlineMedium: display(text.headlineMedium),
      headlineSmall: display(text.headlineSmall),
      titleLarge: display(text.titleLarge),
    ),
    scaffoldBackgroundColor: AppColors.surface,
    appBarTheme: const AppBarTheme(
      backgroundColor: AppColors.jam,
      foregroundColor: Colors.white,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontFamily: _display,
        fontSize: 20,
        fontWeight: FontWeight.w700,
        color: Colors.white,
      ),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedSuperellipseBorder(
        borderRadius: BorderRadius.circular(14),
        side: const BorderSide(color: AppColors.border),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(
        borderSide: const BorderSide(color: AppColors.jam, width: 2),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(64, 50),
        shape: RoundedSuperellipseBorder(
          borderRadius: BorderRadius.circular(12),
        ),
        textStyle: const TextStyle(
          fontFamily: _ui,
          fontWeight: FontWeight.w700,
          fontSize: 16,
        ),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(64, 50),
        foregroundColor: AppColors.jam,
        side: const BorderSide(color: AppColors.jam),
        shape: RoundedSuperellipseBorder(
          borderRadius: BorderRadius.circular(12),
        ),
      ),
    ),
    floatingActionButtonTheme: const FloatingActionButtonThemeData(
      backgroundColor: AppColors.jam,
      foregroundColor: Colors.white,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      indicatorColor: AppColors.jamLight,
      iconTheme: WidgetStateProperty.resolveWith(
        (s) => IconThemeData(
          color: s.contains(WidgetState.selected)
              ? AppColors.jam
              : AppColors.muted,
        ),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (s) => TextStyle(
          fontSize: 12,
          fontWeight: s.contains(WidgetState.selected)
              ? FontWeight.w700
              : FontWeight.w500,
          color: s.contains(WidgetState.selected)
              ? AppColors.jam
              : AppColors.muted,
        ),
      ),
    ),
    chipTheme: const ChipThemeData(side: BorderSide(color: AppColors.border)),
    // Tab bars sit under the jam-coloured app bar, so their labels and indicator are white.
    tabBarTheme: const TabBarThemeData(
      labelColor: Colors.white,
      unselectedLabelColor: Colors.white70,
      indicatorColor: Colors.white,
      dividerColor: Colors.transparent,
    ),
    dividerTheme: const DividerThemeData(color: AppColors.border, space: 1),
  );
}
