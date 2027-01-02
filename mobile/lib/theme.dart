import 'package:flutter/material.dart';

class Vd {
  static const surface = Color(0xFFF6F8FB);
  static const raised = Color(0xFFFFFFFF);
  static const sunken = Color(0xFFEEF2F7);
  static const ink = Color(0xFF0F172A);
  static const muted = Color(0xFF5A6B82);
  static const faint = Color(0xFF93A3B8);
  static const border = Color(0xFFE3E9F0);
  static const accent = Color(0xFF0D9488);
  static const accentHover = Color(0xFF0F766E);
  static const accentSoft = Color(0xFFD3F6F0);
  static const danger = Color(0xFFDC2626);
  static const dangerSoft = Color(0xFFFEE2E2);
  static const warning = Color(0xFFD97706);
  static const warningSoft = Color(0xFFFEF3C7);
  static const success = Color(0xFF059669);
  static const successSoft = Color(0xFFD1FAE5);
  static const info = Color(0xFF4F46E5);
  static const infoSoft = Color(0xFFE0E7FF);
  static const sidebar = Color(0xFF0E1729);
  static const sidebarHover = Color(0xFF1B2740);
  static const sidebarMuted = Color(0xFF9AA9BD);

  static ThemeData light() {
    final scheme = ColorScheme.fromSeed(
      seedColor: accent,
      brightness: Brightness.light,
      primary: accent,
      surface: raised,
    );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: surface,
      appBarTheme: const AppBarTheme(
        backgroundColor: raised,
        foregroundColor: ink,
        elevation: 0,
        scrolledUnderElevation: 0.4,
        centerTitle: false,
      ),
      cardTheme: CardThemeData(
        color: raised,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: border),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: raised,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: border)),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: border)),
        focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: accent, width: 1.6)),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: raised,
        indicatorColor: accentSoft,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(fontSize: 12, fontWeight: selected ? FontWeight.w700 : FontWeight.w500, color: selected ? accentHover : muted);
        }),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: sunken,
        selectedColor: accentSoft,
        labelStyle: const TextStyle(color: ink, fontWeight: FontWeight.w600),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
      ),
    );
  }

  static ThemeData dark() {
    const bg = Color(0xFF0B1220);
    const raisedDark = Color(0xFF121A2B);
    final scheme = ColorScheme.fromSeed(
      seedColor: accent,
      brightness: Brightness.dark,
      primary: const Color(0xFF2DD4BF),
      surface: raisedDark,
    );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: bg,
      appBarTheme: const AppBarTheme(backgroundColor: raisedDark, elevation: 0, centerTitle: false),
      cardTheme: CardThemeData(
        color: raisedDark,
        elevation: 0,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: const Color(0xFF2DD4BF),
          foregroundColor: const Color(0xFF042F2E),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
      ),
    );
  }
}
