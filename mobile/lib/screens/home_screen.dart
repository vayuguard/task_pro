import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';
import 'attendance_screen.dart';
import 'tasks_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, required this.api, required this.session, required this.onOpen});
  final ApiClient api;
  final Map<String, dynamic> session;
  final void Function(String page) onOpen;
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  List<Map<String, dynamic>> tasks = [];
  Map<String, dynamic>? today;
  Map<String, dynamic>? overview;
  String error = '';
  bool loading = true;

  bool get admin => isAdminSession(widget.session);

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = '';
    });
    try {
      final boot = await widget.api.request('/bootstrap');
      Map<String, dynamic>? nextToday;
      Map<String, dynamic>? nextOverview;
      try {
        nextToday = await widget.api.request('/attendance/today');
      } catch (_) {}
      if (admin) {
        try {
          nextOverview = await widget.api.request('/attendance/overview');
        } catch (_) {}
      }
      setState(() {
        tasks = asMaps(boot['tasks']);
        today = nextToday;
        overview = nextOverview;
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBody();
    final open = tasks.where((t) => t['status'] != 'Done').toList();
    final inProgress = tasks.where((t) => t['status'] == 'In Progress' && t['timerPaused'] != true).toList();
    final done = tasks.where((t) => t['status'] == 'Done').toList();
    final overdue = tasks.where((t) {
      if (t['status'] == 'Done') return false;
      final due = DateTime.tryParse('${t['dueDate']}');
      return due != null && due.isBefore(DateTime.now());
    }).toList();
    final focus = inProgress.isNotEmpty ? inProgress.first : (open.isNotEmpty ? open.first : null);
    final punch = asMap(today?['punch']);

    return RefreshIndicator(
      onRefresh: load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          PageHead(
            eyebrow: istToday(),
            title: admin ? 'Team dashboard' : 'Hi, ${firstName(widget.session)}',
            subtitle: admin
                ? '${tasks.length} tasks · ${open.length} open · Sunday weekly off'
                : '${open.length} open · ${inProgress.length} in motion · ${overdue.length} overdue',
            action: IconButton(onPressed: load, icon: const Icon(Icons.refresh)),
          ),
          ErrorBanner(message: error),
          if (!admin)
            Stagger(
              index: 0,
              child: VdCard(
                onTap: () => widget.onOpen('attendance'),
                child: Row(
                  children: [
                    const CircleAvatar(backgroundColor: Vd.accentSoft, child: Icon(Icons.fingerprint, color: Vd.accent)),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Today’s attendance', style: TextStyle(fontWeight: FontWeight.w800)),
                          Text(
                            punch['entryAt'] == null
                                ? 'Not marked yet · ${today?['expectedLabel'] ?? ''}'
                                : 'In ${clockIst(punch['entryAt'])} · ${punch['placeLabel'] ?? ''}',
                            style: const TextStyle(color: Vd.muted),
                          ),
                        ],
                      ),
                    ),
                    const Icon(Icons.chevron_right),
                  ],
                ),
              ),
            ),
          if (admin && overview != null) ...[
            const SizedBox(height: 12),
            Stagger(
              index: 1,
              child: VdCard(
                onTap: () => widget.onOpen('attendance'),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Team attendance today', style: TextStyle(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 8),
                    Text('${asMaps(overview!['employees']).where((e) => e['marked'] == true).length} marked · ${asMaps(overview!['employees']).length} people'),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 12),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 12,
            crossAxisSpacing: 12,
            childAspectRatio: 1.15,
            children: [
              StatTile(label: 'Open', value: '${open.length}', icon: Icons.inbox_outlined, hint: 'Not yet done'),
              StatTile(label: 'In progress', value: '${inProgress.length}', icon: Icons.bolt, tone: Vd.accent, hint: 'Timer running'),
              StatTile(label: 'Completed', value: '${done.length}', icon: Icons.task_alt, tone: Vd.success, hint: tasks.isEmpty ? '0%' : '${((done.length / tasks.length) * 100).round()}% of all'),
              StatTile(label: 'Overdue', value: '${overdue.length}', icon: Icons.warning_amber, tone: Vd.danger, hint: 'Past due date'),
            ],
          ),
          if (focus != null) ...[
            const SizedBox(height: 12),
            Stagger(
              index: 2,
              child: VdCard(
                color: Vd.accentSoft.withValues(alpha: 0.45),
                onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => TaskDetailScreen(api: widget.api, session: widget.session, taskId: focus['id'].toString()))),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('FOCUS NOW', style: TextStyle(color: Vd.accentHover, fontWeight: FontWeight.w800, fontSize: 11, letterSpacing: 0.6)),
                    const SizedBox(height: 4),
                    Text(focus['title']?.toString() ?? 'Task', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                    Text('${focus['project'] ?? ''} · ${focus['status']}', style: const TextStyle(color: Vd.muted)),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 16),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.tonal(onPressed: () => widget.onOpen('tasks'), child: const Text('View all tasks')),
              FilledButton.tonal(onPressed: () => widget.onOpen('board'), child: const Text('Board')),
              FilledButton.tonal(onPressed: () => widget.onOpen('leave'), child: const Text('Leave')),
              if (admin) FilledButton.tonal(onPressed: () => widget.onOpen('attendance'), child: const Text('Attendance log')),
            ],
          ),
          const SizedBox(height: 8),
          PunchCard(api: widget.api, compact: true),
        ],
      ),
    );
  }
}
