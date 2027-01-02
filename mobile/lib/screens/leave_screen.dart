import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class LeaveScreen extends StatefulWidget {
  const LeaveScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<LeaveScreen> createState() => _LeaveScreenState();
}

class _LeaveScreenState extends State<LeaveScreen> {
  List<Map<String, dynamic>> leave = [];
  List<Map<String, dynamic>> work = [];
  Map<String, dynamic>? summary;
  String kind = 'CL';
  final reason = TextEditingController();
  final place = TextEditingController();
  final hours = TextEditingController(text: '1');
  final from = TextEditingController(text: istToday());
  final to = TextEditingController(text: istToday());
  String error = '';
  bool loading = true;
  bool busy = false;

  bool get admin => isAdminSession(widget.session);

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    reason.dispose();
    place.dispose();
    hours.dispose();
    from.dispose();
    to.dispose();
    super.dispose();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = '';
    });
    try {
      final a = await widget.api.request('/leave-requests');
      final b = await widget.api.request('/work-requests');
      Map<String, dynamic>? nextSummary;
      try {
        nextSummary = await widget.api.request('/attendance/summary?month=${istMonth()}');
      } catch (_) {}
      setState(() {
        leave = asMaps(a['requests']);
        work = asMaps(b['requests']);
        summary = nextSummary;
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  Future<void> submit() async {
    setState(() => busy = true);
    try {
      if (kind == 'CL' || kind == 'SL' || kind == 'WFH' || kind == 'LEAVE') {
        await widget.api.request('/leave-requests', method: 'POST', body: {
          'type': kind,
          'fromDate': from.text.trim(),
          'toDate': to.text.trim(),
          'reason': reason.text,
        });
      } else {
        await widget.api.request('/work-requests', method: 'POST', body: {
          'kind': kind,
          'fromDate': from.text.trim(),
          'toDate': to.text.trim(),
          'reason': reason.text,
          'placeLabel': place.text,
          'activityType': kind == 'external' ? 'Official visit' : '',
          'hours': kind == 'overtime' ? double.tryParse(hours.text) : null,
        });
      }
      reason.clear();
      await load();
    } catch (e) {
      setState(() => error = errMsg(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> decideLeave(String id, String decision) async {
    try {
      await widget.api.request('/leave-requests/$id/decision', method: 'POST', body: {'decision': decision});
      await load();
    } catch (e) {
      setState(() => error = errMsg(e));
    }
  }

  Future<void> decideWork(String id, String decision) async {
    try {
      await widget.api.request('/work-requests/$id/decision', method: 'POST', body: {'decision': decision});
      await load();
    } catch (e) {
      setState(() => error = errMsg(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBody();
    final mine = asMaps(summary?['employees']);
    final quota = mine.isEmpty ? <String, dynamic>{} : asMap(mine.first['quota']);
    return RefreshIndicator(
      onRefresh: load,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          PageHead(title: 'Leave & requests', subtitle: 'Casual leave, sick leave, WFH, site, overtime, and exceptions'),
          ErrorBanner(message: error),
          if (quota.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  Expanded(child: StatTile(label: 'CL left', value: '${quota['clLeft'] ?? 0}', icon: Icons.beach_access, hint: 'of ${quota['clAllowed'] ?? 0}')),
                  const SizedBox(width: 10),
                  Expanded(child: StatTile(label: 'SL left', value: '${quota['slLeft'] ?? 0}', icon: Icons.healing, tone: Vd.info, hint: 'of ${quota['slAllowed'] ?? 0}')),
                ],
              ),
            ),
          VdCard(
            child: Column(
              children: [
                DropdownButtonFormField<String>(
                  initialValue: kind,
                  items: [
                    const DropdownMenuItem(value: 'CL', child: Text('Casual leave')),
                    const DropdownMenuItem(value: 'SL', child: Text('Sick leave')),
                    const DropdownMenuItem(value: 'WFH', child: Text('Work from home')),
                    if (admin) const DropdownMenuItem(value: 'LEAVE', child: Text('Paid leave (admin)')),
                    const DropdownMenuItem(value: 'site', child: Text('Site work')),
                    const DropdownMenuItem(value: 'external', child: Text('External work')),
                    const DropdownMenuItem(value: 'overtime', child: Text('Overtime')),
                    const DropdownMenuItem(value: 'extra_day', child: Text('Extra working day')),
                    const DropdownMenuItem(value: 'exception', child: Text('Attendance exception')),
                  ],
                  onChanged: (v) => setState(() => kind = v ?? 'CL'),
                  decoration: const InputDecoration(labelText: 'Request type'),
                ),
                const SizedBox(height: 8),
                TextField(controller: from, decoration: const InputDecoration(labelText: 'From (YYYY-MM-DD)')),
                const SizedBox(height: 8),
                TextField(controller: to, decoration: const InputDecoration(labelText: 'To (YYYY-MM-DD)')),
                if (kind == 'site' || kind == 'external') ...[
                  const SizedBox(height: 8),
                  TextField(controller: place, decoration: const InputDecoration(labelText: 'Site / location')),
                ],
                if (kind == 'overtime') ...[
                  const SizedBox(height: 8),
                  TextField(controller: hours, decoration: const InputDecoration(labelText: 'Overtime hours'), keyboardType: TextInputType.number),
                ],
                const SizedBox(height: 8),
                TextField(controller: reason, decoration: const InputDecoration(labelText: 'Reason')),
                const SizedBox(height: 12),
                SizedBox(width: double.infinity, child: FilledButton(onPressed: busy ? null : submit, child: Text(busy ? 'Sending…' : 'Send request'))),
              ],
            ),
          ),
          const SizedBox(height: 16),
          const Text('Leave requests', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          const SizedBox(height: 8),
          if (leave.isEmpty) const EmptyHint(text: 'No leave requests yet.'),
          for (var i = 0; i < leave.length; i++)
            Stagger(
              index: i,
              child: Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: VdCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        Expanded(child: Text('${admin ? '${leave[i]['name']} · ' : ''}${leave[i]['type']} ${leave[i]['fromDate']}', style: const TextStyle(fontWeight: FontWeight.w800))),
                        StatusChip(label: leave[i]['status']?.toString() ?? '', tone: statusTone(leave[i]['status']?.toString() ?? '')),
                      ]),
                      if ('${leave[i]['reason'] ?? ''}'.isNotEmpty) Text('${leave[i]['reason']}', style: const TextStyle(color: Vd.muted)),
                      if (admin && leave[i]['status'] == 'pending')
                        Row(children: [
                          TextButton(onPressed: () => decideLeave(leave[i]['id'].toString(), 'approved'), child: const Text('Approve')),
                          TextButton(onPressed: () => decideLeave(leave[i]['id'].toString(), 'rejected'), child: const Text('Reject')),
                        ]),
                    ],
                  ),
                ),
              ),
            ),
          const SizedBox(height: 12),
          const Text('Work requests', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
          const SizedBox(height: 8),
          if (work.isEmpty) const EmptyHint(text: 'No work requests yet.'),
          for (final r in work)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: VdCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(children: [
                      Expanded(child: Text('${admin ? '${r['name']} · ' : ''}${r['kind']} ${r['fromDate']}', style: const TextStyle(fontWeight: FontWeight.w800))),
                      StatusChip(label: r['status']?.toString() ?? '', tone: statusTone(r['status']?.toString() ?? '')),
                    ]),
                    Text('${r['reason'] ?? ''} ${r['placeLabel'] ?? ''}', style: const TextStyle(color: Vd.muted)),
                    if (admin && r['status'] == 'pending')
                      Row(children: [
                        TextButton(onPressed: () => decideWork(r['id'].toString(), 'approved'), child: const Text('Approve')),
                        TextButton(onPressed: () => decideWork(r['id'].toString(), 'rejected'), child: const Text('Reject')),
                      ]),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
