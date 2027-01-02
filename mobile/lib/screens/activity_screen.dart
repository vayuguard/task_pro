import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class ActivityScreen extends StatefulWidget {
  const ActivityScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<ActivityScreen> createState() => _ActivityScreenState();
}

class _ActivityScreenState extends State<ActivityScreen> {
  List<Map<String, dynamic>> events = [];
  String error = '';
  bool loading = true;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    if (!isAdminSession(widget.session)) {
      setState(() {
        loading = false;
        error = 'Activity is available to admins.';
      });
      return;
    }
    try {
      final res = await widget.api.request('/activity?limit=100');
      setState(() {
        events = asMaps(res['events']);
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
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        PageHead(title: 'Activity', subtitle: 'Audit log and task events', action: IconButton(onPressed: load, icon: const Icon(Icons.refresh))),
        ErrorBanner(message: error),
        if (events.isEmpty) const EmptyHint(text: 'No events yet.'),
        for (var i = 0; i < events.length; i++)
          Stagger(
            index: i,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: VdCard(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    StatusChip(label: events[i]['kind']?.toString() ?? '', tone: events[i]['kind'] == 'audit' ? 'accent' : 'neutral'),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('${events[i]['action']} · ${events[i]['target'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w700)),
                          Text('${events[i]['actor']} · ${events[i]['createdAt'] ?? ''}', style: const TextStyle(color: Vd.muted, fontSize: 12)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}
