import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class TasksScreen extends StatefulWidget {
  const TasksScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  List<Map<String, dynamic>> tasks = [];
  List<Map<String, dynamic>> team = [];
  String filter = 'all';
  String query = '';
  String error = '';
  bool loading = true;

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
      final res = await widget.api.request('/bootstrap');
      setState(() {
        tasks = asMaps(res['tasks']);
        team = asMaps(res['teamMembers']);
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  List<Map<String, dynamic>> get visible {
    return tasks.where((t) {
      final status = t['status']?.toString() ?? '';
      final paused = status == 'In Progress' && t['timerPaused'] == true;
      if (filter == 'Paused' && !paused) return false;
      if (filter != 'all' && filter != 'Paused' && status != filter) return false;
      if (query.isEmpty) return true;
      final hay = '${t['title']} ${t['project']} ${asMap(t['assignee'])['name']}'.toLowerCase();
      return hay.contains(query.toLowerCase());
    }).toList();
  }

  Future<void> createTask() async {
    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      builder: (_) => CreateTaskSheet(api: widget.api, session: widget.session, team: team),
    );
    if (created == true) await load();
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBody();
    return Scaffold(
      backgroundColor: Colors.transparent,
      floatingActionButton: FloatingActionButton.extended(
        onPressed: createTask,
        icon: const Icon(Icons.add),
        label: const Text('New task'),
      ),
      body: RefreshIndicator(
        onRefresh: load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 88),
          children: [
            PageHead(title: isAdminSession(widget.session) ? 'All tasks' : 'My tasks', subtitle: '${visible.length} shown'),
            ErrorBanner(message: error),
            TextField(
              decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Search tasks'),
              onChanged: (v) => setState(() => query = v),
            ),
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final f in ['all', 'To Do', 'In Progress', 'Paused', 'Review', 'Done'])
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(label: Text(f == 'all' ? 'All' : f), selected: filter == f, onSelected: (_) => setState(() => filter = f)),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            if (visible.isEmpty) const EmptyHint(text: 'No tasks match this filter.'),
            for (var i = 0; i < visible.length; i++)
              Stagger(
                index: i,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: TaskCard(
                    task: visible[i],
                    onTap: () async {
                      await Navigator.of(context).push(MaterialPageRoute(
                        builder: (_) => TaskDetailScreen(api: widget.api, session: widget.session, taskId: visible[i]['id'].toString()),
                      ));
                      await load();
                    },
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class TaskCard extends StatelessWidget {
  const TaskCard({super.key, required this.task, this.onTap});
  final Map<String, dynamic> task;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final paused = task['status'] == 'In Progress' && task['timerPaused'] == true;
    final status = paused ? 'Paused' : (task['status']?.toString() ?? '');
    return VdCard(
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(task['title']?.toString() ?? 'Task', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
              StatusChip(label: status, tone: statusTone(paused ? 'pending' : status)),
            ],
          ),
          const SizedBox(height: 6),
          Text('${task['project'] ?? 'General'} · ${asMap(task['assignee'])['name'] ?? ''}', style: const TextStyle(color: Vd.muted)),
          const SizedBox(height: 8),
          Row(
            children: [
              StatusChip(label: task['priority']?.toString() ?? 'Medium', tone: task['priority'] == 'Highest' || task['priority'] == 'High' ? 'danger' : 'neutral'),
              const SizedBox(width: 8),
              Text(task['dueDate']?.toString() ?? 'No due date', style: const TextStyle(color: Vd.faint, fontSize: 12)),
            ],
          ),
        ],
      ),
    );
  }
}

class CreateTaskSheet extends StatefulWidget {
  const CreateTaskSheet({super.key, required this.api, required this.session, required this.team});
  final ApiClient api;
  final Map<String, dynamic> session;
  final List<Map<String, dynamic>> team;
  @override
  State<CreateTaskSheet> createState() => _CreateTaskSheetState();
}

class _CreateTaskSheetState extends State<CreateTaskSheet> {
  final title = TextEditingController();
  final project = TextEditingController();
  final description = TextEditingController();
  String priority = 'Medium';
  int assignee = 0;
  String error = '';
  bool busy = false;

  @override
  void dispose() {
    title.dispose();
    project.dispose();
    description.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (title.text.trim().isEmpty) return;
    setState(() {
      busy = true;
      error = '';
    });
    try {
      final me = asMap(widget.session['profile']);
      me['email'] = widget.session['email'];
      final canAssign = isAdminSession(widget.session);
      final people = widget.team.isEmpty ? [me] : widget.team;
      final chosen = canAssign ? people[assignee.clamp(0, people.length - 1)] : me;
      await widget.api.request('/tasks', method: 'POST', body: {
        'id': 'task-${DateTime.now().millisecondsSinceEpoch}',
        'title': title.text.trim(),
        'project': project.text.trim().isEmpty ? 'General' : project.text.trim(),
        'priority': priority,
        'status': 'To Do',
        'description': description.text.trim(),
        'assignee': chosen,
        'reporter': me,
        'createdDate': DateTime.now().toIso8601String(),
        'dueDate': 'No due date',
        'labels': [],
        'timeEstimated': 2,
        'timeLogged': 0,
        'subtasks': [],
        'attachments': [],
        'activity': [],
        'timingTrust': 'certified',
        'version': 0,
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      setState(() => error = errMsg(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final people = widget.team;
    return Padding(
      padding: EdgeInsets.only(left: 16, right: 16, top: 16, bottom: MediaQuery.of(context).viewInsets.bottom + 16),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('New task', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
            const SizedBox(height: 12),
            TextField(controller: title, decoration: const InputDecoration(labelText: 'Title')),
            const SizedBox(height: 8),
            TextField(controller: project, decoration: const InputDecoration(labelText: 'Project')),
            const SizedBox(height: 8),
            TextField(controller: description, decoration: const InputDecoration(labelText: 'Description'), maxLines: 3),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              initialValue: priority,
              items: const [
                DropdownMenuItem(value: 'Highest', child: Text('Highest')),
                DropdownMenuItem(value: 'High', child: Text('High')),
                DropdownMenuItem(value: 'Medium', child: Text('Medium')),
                DropdownMenuItem(value: 'Low', child: Text('Low')),
              ],
              onChanged: (v) => setState(() => priority = v ?? 'Medium'),
              decoration: const InputDecoration(labelText: 'Priority'),
            ),
            if (isAdminSession(widget.session) && people.isNotEmpty) ...[
              const SizedBox(height: 8),
              DropdownButtonFormField<int>(
                initialValue: assignee.clamp(0, people.length - 1),
                items: [
                  for (var i = 0; i < people.length; i++)
                    DropdownMenuItem(value: i, child: Text(people[i]['name']?.toString() ?? people[i]['email']?.toString() ?? 'Member')),
                ],
                onChanged: (v) => setState(() => assignee = v ?? 0),
                decoration: const InputDecoration(labelText: 'Assignee'),
              ),
            ],
            if (error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(error, style: const TextStyle(color: Vd.danger))),
            const SizedBox(height: 12),
            FilledButton(onPressed: busy ? null : submit, child: Text(busy ? 'Creating…' : 'Create task')),
          ],
        ),
      ),
    );
  }
}

class TaskDetailScreen extends StatefulWidget {
  const TaskDetailScreen({super.key, required this.api, required this.session, required this.taskId});
  final ApiClient api;
  final Map<String, dynamic> session;
  final String taskId;
  @override
  State<TaskDetailScreen> createState() => _TaskDetailScreenState();
}

class _TaskDetailScreenState extends State<TaskDetailScreen> {
  Map<String, dynamic>? task;
  String error = '';
  bool loading = true;
  final comment = TextEditingController();
  final subtask = TextEditingController();

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    comment.dispose();
    subtask.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final res = await widget.api.request('/tasks');
      final found = asMaps(res['tasks']).cast<Map<String, dynamic>?>().firstWhere(
            (t) => t?['id']?.toString() == widget.taskId,
            orElse: () => null,
          );
      setState(() {
        task = found;
        loading = false;
        error = found == null ? 'Task not found' : '';
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  Future<void> run(Future<void> Function() action) async {
    try {
      await action();
      await load();
    } catch (e) {
      setState(() => error = errMsg(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = task;
    return Scaffold(
      appBar: AppBar(title: Text(t?['title']?.toString() ?? 'Task')),
      body: loading
          ? const LoadingBody()
          : t == null
              ? Center(child: Text(error))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    ErrorBanner(message: error),
                    FadeSlide(
                      child: VdCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(spacing: 8, children: [
                              StatusChip(label: t['status']?.toString() ?? '', tone: statusTone(t['status']?.toString() ?? '')),
                              StatusChip(label: t['priority']?.toString() ?? '', tone: 'neutral'),
                            ]),
                            const SizedBox(height: 10),
                            Text(t['description']?.toString().isEmpty == true ? 'No description' : t['description'].toString()),
                            const SizedBox(height: 8),
                            Text('Project ${t['project']} · Due ${t['dueDate']}', style: const TextStyle(color: Vd.muted)),
                            Text('Assignee ${asMap(t['assignee'])['name'] ?? ''}', style: const TextStyle(color: Vd.muted)),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final status in ['To Do', 'In Progress', 'Review', 'Done'])
                          FilledButton.tonal(
                            onPressed: () => run(() async {
                              await widget.api.request('/tasks/${t['id']}/transition', method: 'POST', body: {
                                'status': status,
                                'expectedVersion': t['version'] ?? 0,
                              });
                            }),
                            child: Text(status),
                          ),
                        OutlinedButton(
                          onPressed: () => run(() async {
                            await widget.api.request('/tasks/${t['id']}/timer', method: 'POST', body: {'action': t['timerPaused'] == true ? 'resume' : 'pause'});
                          }),
                          child: Text(t['timerPaused'] == true ? 'Resume timer' : 'Pause timer'),
                        ),
                        if (isAdminSession(widget.session) && t['status'] == 'Review') ...[
                          FilledButton(
                            onPressed: () => run(() async {
                              await widget.api.request('/tasks/${t['id']}/review', method: 'POST', body: {'outcome': 'accepted'});
                            }),
                            child: const Text('Accept'),
                          ),
                          OutlinedButton(
                            onPressed: () => run(() async {
                              await widget.api.request('/tasks/${t['id']}/review', method: 'POST', body: {'outcome': 'changes_requested'});
                            }),
                            child: const Text('Request changes'),
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 16),
                    const Text('Subtasks', style: TextStyle(fontWeight: FontWeight.w800)),
                    ...asMaps(t['subtasks']).map((s) => CheckboxListTile(
                          value: s['completed'] == true,
                          title: Text(s['title']?.toString() ?? ''),
                          onChanged: (v) => run(() async {
                            final next = asMaps(t['subtasks']).map((item) {
                              if (item['id'] == s['id']) item['completed'] = v == true;
                              return item;
                            }).toList();
                            await widget.api.request('/tasks/${t['id']}', method: 'PUT', body: {...t, 'subtasks': next});
                          }),
                        )),
                    Row(
                      children: [
                        Expanded(child: TextField(controller: subtask, decoration: const InputDecoration(hintText: 'Add subtask'))),
                        IconButton(
                          onPressed: () => run(() async {
                            if (subtask.text.trim().isEmpty) return;
                            final next = [
                              ...asMaps(t['subtasks']),
                              {'id': 'st-${DateTime.now().millisecondsSinceEpoch}', 'title': subtask.text.trim(), 'completed': false},
                            ];
                            await widget.api.request('/tasks/${t['id']}', method: 'PUT', body: {...t, 'subtasks': next});
                            subtask.clear();
                          }),
                          icon: const Icon(Icons.add),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    const Text('Comments', style: TextStyle(fontWeight: FontWeight.w800)),
                    ...asMaps(t['activity']).map((a) => ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(a['content']?.toString() ?? ''),
                          subtitle: Text('${asMap(a['user'])['name'] ?? ''} · ${a['timestamp'] ?? ''}'),
                        )),
                    TextField(controller: comment, decoration: const InputDecoration(hintText: 'Write a comment')),
                    const SizedBox(height: 8),
                    FilledButton(
                      onPressed: () => run(() async {
                        if (comment.text.trim().isEmpty) return;
                        final me = asMap(widget.session['profile']);
                        me['email'] = widget.session['email'];
                        final next = [
                          ...asMaps(t['activity']),
                          {
                            'id': 'c-${DateTime.now().millisecondsSinceEpoch}',
                            'type': 'comment',
                            'user': me,
                            'content': comment.text.trim(),
                            'timestamp': DateTime.now().toIso8601String(),
                          },
                        ];
                        await widget.api.request('/tasks/${t['id']}', method: 'PUT', body: {...t, 'activity': next});
                        comment.clear();
                      }),
                      child: const Text('Post comment'),
                    ),
                    if (isAdminSession(widget.session)) ...[
                      const SizedBox(height: 16),
                      TextButton(
                        onPressed: () => run(() async {
                          await widget.api.request('/tasks/${t['id']}', method: 'DELETE');
                          if (context.mounted) Navigator.pop(context);
                        }),
                        child: const Text('Delete task', style: TextStyle(color: Vd.danger)),
                      ),
                    ],
                  ],
                ),
    );
  }
}
