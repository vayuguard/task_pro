import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class TimesheetScreen extends StatefulWidget {
  const TimesheetScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<TimesheetScreen> createState() => _TimesheetScreenState();
}

class _TimesheetScreenState extends State<TimesheetScreen> {
  late final from = TextEditingController(text: shiftIstDay(istToday(), -13));
  late final to = TextEditingController(text: istToday());
  final email = TextEditingController();
  List<Map<String, dynamic>> rows = [];
  String error = '';
  bool loading = true;

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    from.dispose();
    to.dispose();
    email.dispose();
    super.dispose();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = '';
    });
    try {
      final q = <String, String>{
        'from': from.text.trim(),
        'to': to.text.trim(),
        if (isAdminSession(widget.session) && email.text.trim().isNotEmpty) 'email': email.text.trim(),
      };
      final suffix = q.entries.map((e) => '${e.key}=${Uri.encodeComponent(e.value)}').join('&');
      final res = await widget.api.request('/timesheet?$suffix');
      setState(() {
        rows = asMaps(res['rows']);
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
    final hours = rows.fold<double>(0, (sum, r) => sum + asDouble(r['hours']));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        PageHead(title: 'Timesheet', subtitle: 'Hours logged from task timers', action: IconButton(onPressed: load, icon: const Icon(Icons.refresh))),
        TextField(controller: from, decoration: const InputDecoration(labelText: 'From')),
        const SizedBox(height: 8),
        TextField(controller: to, decoration: const InputDecoration(labelText: 'To')),
        if (isAdminSession(widget.session)) ...[
          const SizedBox(height: 8),
          TextField(controller: email, decoration: const InputDecoration(labelText: 'Employee email (optional)')),
        ],
        const SizedBox(height: 8),
        FilledButton(onPressed: load, child: const Text('Load timesheet')),
        const SizedBox(height: 12),
        ErrorBanner(message: error),
        if (loading) const LoadingBody() else ...[
          StatTile(label: 'Hours in range', value: hours.toStringAsFixed(1), icon: Icons.timelapse, hint: '${rows.length} day rows'),
          const SizedBox(height: 12),
          if (rows.isEmpty) const EmptyHint(text: 'No timesheet rows for this range.'),
          for (var i = 0; i < rows.length; i++)
            Stagger(
              index: i,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: VdCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('${rows[i]['date']} · ${rows[i]['name']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text('${asDouble(rows[i]['hours']).toStringAsFixed(2)} h', style: const TextStyle(color: Vd.accent, fontWeight: FontWeight.w700)),
                      ...asMaps(rows[i]['tasks']).map((t) => Text('${t['title']} · ${asDouble(t['hours']).toStringAsFixed(2)} h', style: const TextStyle(color: Vd.muted, fontSize: 12))),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ],
    );
  }
}
