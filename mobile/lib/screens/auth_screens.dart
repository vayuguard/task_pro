import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../location.dart';
import '../theme.dart';
import '../widgets.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.api, required this.onLoggedIn});
  final ApiClient api;
  final void Function(Map<String, dynamic> session, bool mfa) onLoggedIn;
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> with SingleTickerProviderStateMixin {
  final email = TextEditingController();
  final password = TextEditingController();
  String error = '';
  bool busy = false;
  late final AnimationController intro = AnimationController(vsync: this, duration: const Duration(milliseconds: 700))..forward();

  @override
  void dispose() {
    intro.dispose();
    email.dispose();
    password.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    setState(() {
      busy = true;
      error = '';
    });
    try {
      Map<String, dynamic>? location;
      try {
        location = locationBody(await currentPosition());
      } catch (_) {}
      final res = await widget.api.request('/auth/login', method: 'POST', body: {
        'email': email.text.trim(),
        'password': password.text,
        'location': ?location,
      });
      await widget.api.saveToken(res['token']?.toString());
      widget.onLoggedIn(asMap(res['session']), res['mfaRequired'] == true);
    } catch (e) {
      setState(() => error = errMsg(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Stack(
        children: [
          const Positioned.fill(child: _LoginBackdrop()),
          Center(
            child: FadeTransition(
              opacity: CurvedAnimation(parent: intro, curve: Curves.easeOut),
              child: SlideTransition(
                position: Tween(begin: const Offset(0, 0.06), end: Offset.zero).animate(CurvedAnimation(parent: intro, curve: Curves.easeOutCubic)),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 420),
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: VdCard(
                      padding: const EdgeInsets.fromLTRB(22, 28, 22, 22),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Hero(tag: 'logo', child: Image.asset('assets/vayudesk_logo.png', height: 78)),
                          const SizedBox(height: 12),
                          const Text('VayuDesk', style: TextStyle(fontSize: 30, fontWeight: FontWeight.w800)),
                          const SizedBox(height: 6),
                          const Text('Sign in to attendance, tasks, chat, and payroll', textAlign: TextAlign.center, style: TextStyle(color: Vd.muted)),
                          const SizedBox(height: 22),
                          TextField(controller: email, decoration: const InputDecoration(labelText: 'Email'), keyboardType: TextInputType.emailAddress),
                          const SizedBox(height: 12),
                          TextField(controller: password, decoration: const InputDecoration(labelText: 'Password'), obscureText: true, onSubmitted: (_) => submit()),
                          if (error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 10), child: Text(error, style: const TextStyle(color: Vd.danger))),
                          const SizedBox(height: 16),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(onPressed: busy ? null : submit, child: Text(busy ? 'Signing in…' : 'Sign in')),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _LoginBackdrop extends StatefulWidget {
  const _LoginBackdrop();
  @override
  State<_LoginBackdrop> createState() => _LoginBackdropState();
}

class _LoginBackdropState extends State<_LoginBackdrop> with SingleTickerProviderStateMixin {
  late final AnimationController drift = AnimationController(vsync: this, duration: const Duration(seconds: 8))..repeat(reverse: true);
  @override
  void dispose() {
    drift.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: drift,
      builder: (context, _) {
        final t = drift.value;
        return DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment(-1 + t, -1),
              end: Alignment(1, 1 - t),
              colors: const [Color(0xFFE6FFFB), Color(0xFFF6F8FB), Color(0xFFE0E7FF)],
            ),
          ),
        );
      },
    );
  }
}

class MfaScreen extends StatefulWidget {
  const MfaScreen({super.key, required this.api, required this.email, required this.onVerified});
  final ApiClient api;
  final String email;
  final void Function(Map<String, dynamic> session) onVerified;
  @override
  State<MfaScreen> createState() => _MfaScreenState();
}

class _MfaScreenState extends State<MfaScreen> {
  final code = TextEditingController();
  String error = '';
  bool busy = false;

  @override
  void dispose() {
    code.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    setState(() {
      busy = true;
      error = '';
    });
    try {
      final res = await widget.api.request('/auth/mfa', method: 'POST', body: {'email': widget.email, 'code': code.text.trim()});
      widget.onVerified(asMap(res['session']));
    } catch (e) {
      setState(() => error = errMsg(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Verify identity')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: FadeSlide(
          child: VdCard(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('Enter the 6-digit admin code', style: TextStyle(fontWeight: FontWeight.w700)),
                const SizedBox(height: 12),
                TextField(controller: code, decoration: const InputDecoration(labelText: '6-digit code'), keyboardType: TextInputType.number),
                if (error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(error, style: const TextStyle(color: Vd.danger))),
                const SizedBox(height: 12),
                FilledButton(onPressed: busy ? null : submit, child: Text(busy ? 'Verifying…' : 'Verify')),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
