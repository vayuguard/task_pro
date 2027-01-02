import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';
import 'tasks_screen.dart';

class BoardScreen extends StatefulWidget {
  const BoardScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<BoardScreen> createState() => _BoardScreenState();
}

class _BoardScreenState extends State<BoardScreen> {
  List<Map<String, dynamic>> tasks = [];
  String error = '';
  bool loading = true;
  String? movingId;

  static const columns = ['To Do', 'In Progress', 'Paused', 'Review', 'Done'];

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
      final res = await widget.api.request('/tasks');
      setState(() {
        tasks = asMaps(res['tasks']);
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  String columnOf(Map<String, dynamic> task) {
    if (task['status'] == 'In Progress' && task['timerPaused'] == true) return 'Paused';
    if (task['status'] == 'In Progress') return 'In Progress';
    return task['status']?.toString() ?? 'To Do';
  }

  Future<void> move(Map<String, dynamic> task, String column) async {
    setState(() => movingId = task['id']?.toString());
    try {
      if (column == 'Paused') {
        if (task['status'] != 'In Progress') {
          await widget.api.request('/tasks/${task['id']}/transition', method: 'POST', body: {
            'status': 'In Progress',
            'expectedVersion': task['version'] ?? 0,
          });
        }
        await widget.api.request('/tasks/${task['id']}/timer', method: 'POST', body: {'action': 'pause'});
      } else if (column == 'In Progress') {
        if (task['status'] != 'In Progress') {
          await widget.api.request('/tasks/${task['id']}/transition', method: 'POST', body: {
            'status': 'In Progress',
            'expectedVersion': task['version'] ?? 0,
          });
        } else if (task['timerPaused'] == true) {
          await widget.api.request('/tasks/${task['id']}/timer', method: 'POST', body: {'action': 'resume'});
        }
      } else {
        await widget.api.request('/tasks/${task['id']}/transition', method: 'POST', body: {
          'status': column,
          'expectedVersion': task['version'] ?? 0,
        });
      }
      await load();
    } catch (e) {
      setState(() => error = errMsg(e));
    } finally {
      if (mounted) setState(() => movingId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBody();
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          child: PageHead(title: 'Board', subtitle: 'Move work across To Do, In Progress, Paused, Review, and Done', action: IconButton(onPressed: load, icon: const Icon(Icons.refresh))),
        ),
        if (error.isNotEmpty) Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: ErrorBanner(message: error)),
        Expanded(
          child: ListView.builder(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 16),
            itemCount: columns.length,
            itemBuilder: (context, i) {
              final column = columns[i];
              final cards = tasks.where((t) => columnOf(t) == column).toList();
              return Stagger(
                index: i,
                child: Container(
                  width: 280,
                  margin: const EdgeInsets.symmetric(horizontal: 6),
                  child: VdCard(
                    padding: const EdgeInsets.all(12),
                    color: Theme.of(context).brightness == Brightness.dark ? null : Vd.sunken,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(child: Text(column, style: const TextStyle(fontWeight: FontWeight.w800))),
                            StatusChip(label: '${cards.length}'),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Expanded(
                          child: ListView(
                            children: [
                              if (cards.isEmpty) const Padding(padding: EdgeInsets.only(top: 24), child: Text('Drop work here', style: TextStyle(color: Vd.faint))),
                              for (final task in cards)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 8),
                                  child: LongPressDraggable<Map<String, dynamic>>(
                                    data: task,
                                    feedback: Material(
                                      elevation: 8,
                                      borderRadius: BorderRadius.circular(16),
                                      child: SizedBox(width: 240, child: TaskCard(task: task)),
                                    ),
                                    childWhenDragging: Opacity(opacity: 0.35, child: TaskCard(task: task)),
                                    child: TaskCard(
                                      task: task,
                                      onTap: () async {
                                        await Navigator.of(context).push(MaterialPageRoute(
                                          builder: (_) => TaskDetailScreen(api: widget.api, session: widget.session, taskId: task['id'].toString()),
                                        ));
                                        await load();
                                      },
                                    ),
                                  ),
                                ),
                              DragTarget<Map<String, dynamic>>(
                                onAcceptWithDetails: (details) => move(details.data, column),
                                builder: (context, candidate, rejected) => AnimatedContainer(
                                  duration: const Duration(milliseconds: 180),
                                  height: 48,
                                  alignment: Alignment.center,
                                  decoration: BoxDecoration(
                                    color: candidate.isNotEmpty ? Vd.accentSoft : Colors.transparent,
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Text(movingId == null ? 'Hold a card, then drop here' : 'Updating…', style: const TextStyle(color: Vd.faint, fontSize: 12)),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}
