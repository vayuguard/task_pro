import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class AlertsScreen extends StatefulWidget {
  const AlertsScreen({super.key, required this.api});
  final ApiClient api;
  @override
  State<AlertsScreen> createState() => _AlertsScreenState();
}

class _AlertsScreenState extends State<AlertsScreen> {
  List<Map<String, dynamic>> items = [];
  String error = '';
  bool loading = true;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final bell = await widget.api.request('/notifications');
      final stored = await widget.api.request('/device/notifications');
      setState(() {
        items = [...asMaps(stored['notifications']), ...asMaps(bell['items'])];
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
        PageHead(title: 'Alerts', subtitle: 'Approvals, reminders, and device notices', action: IconButton(onPressed: load, icon: const Icon(Icons.refresh))),
        ErrorBanner(message: error),
        if (items.isEmpty) const EmptyHint(text: 'No alerts right now.', icon: Icons.notifications_none),
        for (var i = 0; i < items.length; i++)
          Stagger(
            index: i,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: VdCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(items[i]['title']?.toString() ?? 'Notice', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text(items[i]['body']?.toString() ?? '', style: const TextStyle(color: Vd.muted)),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}
