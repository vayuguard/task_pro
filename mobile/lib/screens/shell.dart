import 'dart:async';
import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../notify.dart';
import '../salary.dart';
import '../theme.dart';
import 'activity_screen.dart';
import 'alerts_screen.dart';
import 'attendance_screen.dart';
import 'board_screen.dart';
import 'chat_screen.dart';
import 'home_screen.dart';
import 'leave_screen.dart';
import 'performance_screen.dart';
import 'settings_screen.dart';
import 'tasks_screen.dart';
import 'timesheet_screen.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({
    super.key,
    required this.api,
    required this.session,
    required this.onLogout,
    required this.onTheme,
    required this.themeMode,
    required this.onSession,
  });
  final ApiClient api;
  final Map<String, dynamic> session;
  final Future<void> Function() onLogout;
  final Future<void> Function(ThemeMode mode) onTheme;
  final ThemeMode themeMode;
  final void Function(Map<String, dynamic> session) onSession;
  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  String page = 'home';
  Timer? poll;
  final seen = <String>{};
  final scaffoldKey = GlobalKey<ScaffoldState>();

  bool get admin => isAdminSession(widget.session);

  @override
  void initState() {
    super.initState();
    poll = Timer.periodic(const Duration(seconds: 30), (_) => _poll());
    _poll();
  }

  @override
  void dispose() {
    poll?.cancel();
    super.dispose();
  }

  Future<void> _poll() async {
    try {
      final res = await widget.api.request('/device/notifications');
      final list = (res['notifications'] as List?) ?? [];
      for (final raw in list) {
        final n = asMap(raw);
        final id = n['id']?.toString() ?? '';
        if (id.isEmpty || seen.contains(id)) continue;
        seen.add(id);
        if (seen.length > 1) {
          await showLocalNotice(id, n['title']?.toString() ?? 'VayuDesk', n['body']?.toString() ?? '');
        }
      }
    } catch (_) {}
  }

  void open(String next) {
    setState(() => page = next);
    if (scaffoldKey.currentState?.isDrawerOpen == true) Navigator.of(context).pop();
  }

  int get bottomIndex {
    switch (page) {
      case 'tasks':
        return 1;
      case 'board':
        return 2;
      case 'chat':
        return 3;
      case 'home':
        return 0;
      default:
        return 4;
    }
  }

  Widget body() {
    switch (page) {
      case 'tasks':
        return TasksScreen(api: widget.api, session: widget.session);
      case 'board':
        return BoardScreen(api: widget.api, session: widget.session);
      case 'attendance':
        return AttendanceScreen(api: widget.api, session: widget.session);
      case 'leave':
        return LeaveScreen(api: widget.api, session: widget.session);
      case 'timesheet':
        return TimesheetScreen(api: widget.api, session: widget.session);
      case 'performance':
        return PerformanceScreen(api: widget.api, session: widget.session);
      case 'chat':
        return ChatScreen(api: widget.api, session: widget.session);
      case 'activity':
        return ActivityScreen(api: widget.api, session: widget.session);
      case 'salary':
        return SalaryTab(api: widget.api, session: widget.session);
      case 'alerts':
        return AlertsScreen(api: widget.api);
      case 'settings':
        return SettingsScreen(
          api: widget.api,
          session: widget.session,
          themeMode: widget.themeMode,
          onTheme: widget.onTheme,
          onSession: widget.onSession,
          onLogout: widget.onLogout,
        );
      case 'more':
        return MoreScreen(admin: admin, onOpen: open);
      default:
        return HomeScreen(api: widget.api, session: widget.session, onOpen: open);
    }
  }

  @override
  Widget build(BuildContext context) {
    final items = <_NavItem>[
      const _NavItem('home', 'Dashboard', Icons.dashboard_outlined),
      const _NavItem('tasks', 'My tasks', Icons.checklist),
      const _NavItem('board', 'Board', Icons.view_kanban_outlined),
      if (admin) const _NavItem('attendance', 'Attendance', Icons.fingerprint),
      const _NavItem('leave', 'Leave & requests', Icons.event_busy_outlined),
      const _NavItem('timesheet', 'Timesheet', Icons.schedule),
      const _NavItem('performance', 'Performance', Icons.insights_outlined),
      const _NavItem('chat', 'Chat', Icons.forum_outlined),
      if (admin) const _NavItem('activity', 'Activity', Icons.history),
      const _NavItem('salary', 'Salary', Icons.payments_outlined),
      const _NavItem('alerts', 'Alerts', Icons.notifications_outlined),
      const _NavItem('settings', 'Settings', Icons.settings_outlined),
    ];

    return Scaffold(
      key: scaffoldKey,
      appBar: AppBar(
        title: Row(
          children: [
            Hero(tag: 'logo', child: Image.asset('assets/vayudesk_logo.png', height: 28)),
            const SizedBox(width: 8),
            const Text('VayuDesk', style: TextStyle(fontWeight: FontWeight.w800)),
          ],
        ),
        actions: [
          IconButton(onPressed: () => open('alerts'), icon: const Icon(Icons.notifications_outlined)),
          IconButton(onPressed: widget.onLogout, icon: const Icon(Icons.logout)),
        ],
      ),
      drawer: Drawer(
        backgroundColor: Vd.sidebar,
        child: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(profileName(widget.session), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 18)),
                    Text(widget.session['email']?.toString() ?? '', style: const TextStyle(color: Vd.sidebarMuted, fontSize: 12)),
                    const SizedBox(height: 6),
                    Text(admin ? 'Admin' : 'Employee', style: const TextStyle(color: Color(0xFF5EEAD4), fontWeight: FontWeight.w700, fontSize: 12)),
                  ],
                ),
              ),
              const Divider(color: Color(0xFF1E2A42)),
              Expanded(
                child: ListView(
                  children: [
                    for (final item in items)
                      ListTile(
                        leading: Icon(item.icon, color: page == item.id ? Colors.white : Vd.sidebarMuted),
                        title: Text(item.label, style: TextStyle(color: page == item.id ? Colors.white : Vd.sidebarMuted, fontWeight: FontWeight.w600)),
                        selected: page == item.id,
                        selectedTileColor: Vd.accent,
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        onTap: () => open(item.id),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
      body: AnimatedSwitcher(
        duration: const Duration(milliseconds: 280),
        switchInCurve: Curves.easeOutCubic,
        switchOutCurve: Curves.easeInCubic,
        transitionBuilder: (child, animation) => FadeTransition(
          opacity: animation,
          child: SlideTransition(position: Tween(begin: const Offset(0.03, 0), end: Offset.zero).animate(animation), child: child),
        ),
        child: KeyedSubtree(key: ValueKey(page), child: body()),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: bottomIndex,
        onDestinationSelected: (i) {
          open(['home', 'tasks', 'board', 'chat', 'more'][i]);
        },
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.checklist), label: 'Tasks'),
          NavigationDestination(icon: Icon(Icons.view_kanban_outlined), selectedIcon: Icon(Icons.view_kanban), label: 'Board'),
          NavigationDestination(icon: Icon(Icons.forum_outlined), selectedIcon: Icon(Icons.forum), label: 'Chat'),
          NavigationDestination(icon: Icon(Icons.grid_view_rounded), label: 'More'),
        ],
      ),
    );
  }
}

class _NavItem {
  const _NavItem(this.id, this.label, this.icon);
  final String id;
  final String label;
  final IconData icon;
}

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key, required this.admin, required this.onOpen});
  final bool admin;
  final void Function(String page) onOpen;

  @override
  Widget build(BuildContext context) {
    final tiles = <(String, String, IconData, Color)>[
      ('attendance', 'Attendance', Icons.fingerprint, Vd.accent),
      ('leave', 'Leave & requests', Icons.event_busy_outlined, Vd.warning),
      ('timesheet', 'Timesheet', Icons.schedule, Vd.info),
      ('performance', 'Performance', Icons.insights_outlined, Vd.success),
      ('salary', 'Salary', Icons.payments_outlined, Vd.accentHover),
      if (admin) ('activity', 'Activity', Icons.history, Vd.info),
      ('alerts', 'Alerts', Icons.notifications_outlined, Vd.warning),
      ('settings', 'Settings', Icons.settings_outlined, Vd.muted),
    ];
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Workspace', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        const Text('The same tools as the VayuDesk website.', style: TextStyle(color: Vd.muted)),
        const SizedBox(height: 16),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 1.25,
          children: [
            for (var i = 0; i < tiles.length; i++)
              TweenAnimationBuilder<double>(
                tween: Tween(begin: 0, end: 1),
                duration: Duration(milliseconds: 280 + i * 40),
                builder: (context, t, child) => Opacity(opacity: t, child: Transform.scale(scale: 0.96 + 0.04 * t, child: child)),
                child: Material(
                  color: Theme.of(context).cardTheme.color ?? Vd.raised,
                  borderRadius: BorderRadius.circular(18),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(18),
                    onTap: () => onOpen(tiles[i].$1),
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          CircleAvatar(backgroundColor: tiles[i].$4.withValues(alpha: 0.14), child: Icon(tiles[i].$3, color: tiles[i].$4)),
                          const Spacer(),
                          Text(tiles[i].$2, style: const TextStyle(fontWeight: FontWeight.w800)),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ],
    );
  }
}
