import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({
    super.key,
    required this.api,
    required this.session,
    required this.themeMode,
    required this.onTheme,
    required this.onSession,
    required this.onLogout,
  });
  final ApiClient api;
  final Map<String, dynamic> session;
  final ThemeMode themeMode;
  final Future<void> Function(ThemeMode mode) onTheme;
  final void Function(Map<String, dynamic> session) onSession;
  final Future<void> Function() onLogout;
  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final current = TextEditingController();
  final next = TextEditingController();
  final apiUrl = TextEditingController();
  final holidayDate = TextEditingController(text: istToday());
  final holidayName = TextEditingController();
  final reminderTitle = TextEditingController();
  final empName = TextEditingController();
  final empEmail = TextEditingController();
  final empPassword = TextEditingController();
  List<Map<String, dynamic>> holidays = [];
  List<Map<String, dynamic>> reminders = [];
  List<Map<String, dynamic>> employees = [];
  Map<String, dynamic>? office;
  List<Map<String, dynamic>> sites = [];
  String error = '';
  String notice = '';
  bool loading = true;

  bool get admin => isAdminSession(widget.session);

  @override
  void initState() {
    super.initState();
    apiUrl.text = widget.api.baseUrl;
    load();
  }

  @override
  void dispose() {
    current.dispose();
    next.dispose();
    apiUrl.dispose();
    holidayDate.dispose();
    holidayName.dispose();
    reminderTitle.dispose();
    empName.dispose();
    empEmail.dispose();
    empPassword.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final h = await widget.api.request('/holidays');
      final r = await widget.api.request('/reminders');
      Map<String, dynamic>? nextOffice;
      List<Map<String, dynamic>> nextSites = [];
      List<Map<String, dynamic>> nextEmployees = [];
      if (admin) {
        try {
          nextOffice = asMap((await widget.api.request('/office'))['office']);
        } catch (_) {}
        try {
          nextSites = asMaps((await widget.api.request('/sites'))['sites']);
        } catch (_) {}
        try {
          nextEmployees = asMaps((await widget.api.request('/employees'))['employees']);
        } catch (_) {}
      }
      setState(() {
        holidays = asMaps(h['holidays']);
        reminders = asMaps(r['reminders']);
        office = nextOffice;
        sites = nextSites;
        employees = nextEmployees;
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  Future<void> saveApi() async {
    final prefs = await SharedPreferences.getInstance();
    widget.api.baseUrl = apiUrl.text.trim();
    await prefs.setString('apiUrl', widget.api.baseUrl);
    setState(() => notice = 'API URL saved');
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBody();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        PageHead(title: 'Settings', subtitle: profileName(widget.session)),
        ErrorBanner(message: error),
        if (notice.isNotEmpty) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(notice, style: const TextStyle(color: Vd.success, fontWeight: FontWeight.w700))),
        VdCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Appearance', style: TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 8),
              SegmentedButton<ThemeMode>(
                segments: const [
                  ButtonSegment(value: ThemeMode.light, label: Text('Light')),
                  ButtonSegment(value: ThemeMode.dark, label: Text('Dark')),
                  ButtonSegment(value: ThemeMode.system, label: Text('System')),
                ],
                selected: {widget.themeMode},
                onSelectionChanged: (v) => widget.onTheme(v.first),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        VdCard(
          child: Column(
            children: [
              TextField(controller: current, decoration: const InputDecoration(labelText: 'Current password'), obscureText: true),
              const SizedBox(height: 8),
              TextField(controller: next, decoration: const InputDecoration(labelText: 'New password'), obscureText: true),
              const SizedBox(height: 8),
              FilledButton(
                onPressed: () async {
                  try {
                    await widget.api.request('/auth/password', method: 'POST', body: {
                      'currentPassword': current.text,
                      'newPassword': next.text,
                    });
                    current.clear();
                    next.clear();
                    setState(() => notice = 'Password updated');
                  } catch (e) {
                    setState(() => error = errMsg(e));
                  }
                },
                child: const Text('Change password'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        VdCard(
          child: Column(
            children: [
              TextField(controller: apiUrl, decoration: const InputDecoration(labelText: 'API URL')),
              const SizedBox(height: 8),
              FilledButton.tonal(onPressed: saveApi, child: const Text('Save API URL')),
            ],
          ),
        ),
        const SizedBox(height: 12),
        VdCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Reminders', style: TextStyle(fontWeight: FontWeight.w800)),
              TextField(controller: reminderTitle, decoration: const InputDecoration(labelText: 'Reminder title')),
              const SizedBox(height: 8),
              FilledButton.tonal(
                onPressed: () async {
                  try {
                    await widget.api.request('/reminders', method: 'POST', body: {
                      'title': reminderTitle.text.trim(),
                      'remindAt': DateTime.now().add(const Duration(hours: 1)).toIso8601String(),
                    });
                    reminderTitle.clear();
                    await load();
                  } catch (e) {
                    setState(() => error = errMsg(e));
                  }
                },
                child: const Text('Remind me in 1 hour'),
              ),
              for (final r in reminders)
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(r['title']?.toString() ?? ''),
                  subtitle: Text(r['remindAt']?.toString() ?? ''),
                  trailing: IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () async {
                      await widget.api.request('/reminders/${r['id']}/dismiss', method: 'POST');
                      await load();
                    },
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        VdCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Holidays', style: TextStyle(fontWeight: FontWeight.w800)),
              for (final h in holidays) ListTile(contentPadding: EdgeInsets.zero, title: Text(h['name']?.toString() ?? ''), subtitle: Text(h['date']?.toString() ?? '')),
              if (admin) ...[
                TextField(controller: holidayDate, decoration: const InputDecoration(labelText: 'Date')),
                const SizedBox(height: 8),
                TextField(controller: holidayName, decoration: const InputDecoration(labelText: 'Holiday name')),
                const SizedBox(height: 8),
                FilledButton.tonal(
                  onPressed: () async {
                    try {
                      await widget.api.request('/holidays', method: 'POST', body: {'date': holidayDate.text.trim(), 'name': holidayName.text.trim()});
                      holidayName.clear();
                      await load();
                    } catch (e) {
                      setState(() => error = errMsg(e));
                    }
                  },
                  child: const Text('Add holiday'),
                ),
              ],
            ],
          ),
        ),
        if (admin) ...[
          const SizedBox(height: 12),
          VdCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Office', style: TextStyle(fontWeight: FontWeight.w800)),
                Text(office == null || office!.isEmpty ? 'No office pin saved' : '${office!['label']} · ${office!['lat']}, ${office!['lng']} · ${office!['radiusM']} m'),
                const SizedBox(height: 8),
                const Text('Sites', style: TextStyle(fontWeight: FontWeight.w800)),
                for (final s in sites) Text('${s['label']} · ${s['radiusM']} m'),
              ],
            ),
          ),
          const SizedBox(height: 12),
          VdCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Team', style: TextStyle(fontWeight: FontWeight.w800)),
                for (final e in employees)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text(asMap(e['profile'])['name']?.toString() ?? e['email']?.toString() ?? ''),
                    subtitle: Text('${e['email']} · ${e['role']}'),
                  ),
                TextField(controller: empName, decoration: const InputDecoration(labelText: 'Name')),
                const SizedBox(height: 8),
                TextField(controller: empEmail, decoration: const InputDecoration(labelText: 'Email')),
                const SizedBox(height: 8),
                TextField(controller: empPassword, decoration: const InputDecoration(labelText: 'Temporary password'), obscureText: true),
                const SizedBox(height: 8),
                FilledButton(
                  onPressed: () async {
                    try {
                      await widget.api.request('/employees', method: 'POST', body: {
                        'name': empName.text.trim(),
                        'email': empEmail.text.trim(),
                        'password': empPassword.text,
                      });
                      empName.clear();
                      empEmail.clear();
                      empPassword.clear();
                      await load();
                    } catch (e) {
                      setState(() => error = errMsg(e));
                    }
                  },
                  child: const Text('Add employee'),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),
        OutlinedButton(onPressed: widget.onLogout, child: const Text('Sign out')),
      ],
    );
  }
}
