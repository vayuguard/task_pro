import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api.dart';
import 'helpers.dart';
import 'notify.dart';
import 'screens/auth_screens.dart';
import 'screens/shell.dart';
import 'theme.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initNotifications();
  runApp(const VayuDeskApp());
}

class VayuDeskApp extends StatefulWidget {
  const VayuDeskApp({super.key});
  @override
  State<VayuDeskApp> createState() => _VayuDeskAppState();
}

class _VayuDeskAppState extends State<VayuDeskApp> {
  ThemeMode mode = ThemeMode.system;

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((prefs) {
      final saved = prefs.getString('themeMode');
      if (!mounted) return;
      setState(() {
        mode = saved == 'dark'
            ? ThemeMode.dark
            : saved == 'light'
                ? ThemeMode.light
                : ThemeMode.system;
      });
    });
  }

  Future<void> setMode(ThemeMode next) async {
    setState(() => mode = next);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      'themeMode',
      next == ThemeMode.dark
          ? 'dark'
          : next == ThemeMode.light
              ? 'light'
              : 'system',
    );
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'VayuDesk',
      debugShowCheckedModeBanner: false,
      theme: Vd.light(),
      darkTheme: Vd.dark(),
      themeMode: mode,
      home: Gate(onTheme: setMode, themeMode: mode),
    );
  }
}

class Gate extends StatefulWidget {
  const Gate({super.key, required this.onTheme, required this.themeMode});
  final Future<void> Function(ThemeMode mode) onTheme;
  final ThemeMode themeMode;
  @override
  State<Gate> createState() => _GateState();
}

class _GateState extends State<Gate> {
  final api = ApiClient();
  bool loading = true;
  Map<String, dynamic>? session;
  bool mfa = false;

  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    await api.load();
    if (api.token != null) {
      try {
        final me = await api.request('/auth/me');
        session = asMap(me['session']);
        mfa = session?['role'] == 'admin' && session?['mfaVerified'] != true;
      } catch (_) {
        await api.saveToken(null);
      }
    }
    if (mounted) setState(() => loading = false);
  }

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Image(image: AssetImage('assets/vayudesk_logo.png'), height: 72),
              SizedBox(height: 16),
              Text('VayuDesk', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
              SizedBox(height: 16),
              CircularProgressIndicator(),
            ],
          ),
        ),
      );
    }
    if (session == null) {
      return LoginScreen(
        api: api,
        onLoggedIn: (next, needsMfa) => setState(() {
          session = next;
          mfa = needsMfa;
        }),
      );
    }
    if (mfa) {
      return MfaScreen(
        api: api,
        email: session!['email']?.toString() ?? '',
        onVerified: (next) => setState(() {
          session = next;
          mfa = false;
        }),
      );
    }
    return HomeShell(
      api: api,
      session: session!,
      themeMode: widget.themeMode,
      onTheme: widget.onTheme,
      onSession: (next) => setState(() => session = next),
      onLogout: () async {
        try {
          await api.request('/auth/logout', method: 'POST');
        } catch (_) {}
        await api.saveToken(null);
        setState(() => session = null);
      },
    );
  }
}
