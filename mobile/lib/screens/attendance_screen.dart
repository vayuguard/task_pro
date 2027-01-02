import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../location.dart';
import '../theme.dart';
import '../widgets.dart';

class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  String tab = 'today';

  @override
  Widget build(BuildContext context) {
    final admin = isAdminSession(widget.session);
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
          child: PageHead(
            title: admin ? 'Attendance' : 'My attendance',
            subtitle: admin ? 'Punch, daily log, and the monthly incident register' : 'Mark entry and exit with GPS',
          ),
        ),
        if (admin)
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'today', label: Text('Today')),
                ButtonSegment(value: 'log', label: Text('Log')),
                ButtonSegment(value: 'month', label: Text('Month')),
              ],
              selected: {tab},
              onSelectionChanged: (v) => setState(() => tab = v.first),
            ),
          ),
        Expanded(
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 240),
            child: KeyedSubtree(
              key: ValueKey(tab),
              child: tab == 'log'
                  ? AttendanceLog(api: widget.api)
                  : tab == 'month'
                      ? MonthlyLog(api: widget.api, session: widget.session)
                      : ListView(
                          padding: const EdgeInsets.all(16),
                          children: [
                            PunchCard(api: widget.api),
                            if (admin) ...[
                              const SizedBox(height: 12),
                              OverviewCard(api: widget.api),
                            ],
                          ],
                        ),
            ),
          ),
        ),
      ],
    );
  }
}

class PunchCard extends StatefulWidget {
  const PunchCard({super.key, required this.api, this.compact = false});
  final ApiClient api;
  final bool compact;
  @override
  State<PunchCard> createState() => _PunchCardState();
}

class _PunchCardState extends State<PunchCard> {
  Map<String, dynamic>? today;
  String error = '';
  bool busy = false;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final res = await widget.api.request('/attendance/today');
      setState(() {
        today = res;
        error = '';
      });
    } catch (e) {
      setState(() => error = errMsg(e));
    }
  }

  Future<void> mark(String kind) async {
    setState(() => busy = true);
    try {
      final pos = await currentPosition();
      await widget.api.request('/attendance/$kind', method: 'POST', body: {'location': locationBody(pos)});
      await load();
    } catch (e) {
      setState(() => error = errMsg(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final punch = asMap(today?['punch']);
    final entered = punch['entryAt'] != null;
    final exited = punch['exitAt'] != null;
    return FadeSlide(
      child: VdCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Today ${today?['day'] ?? istToday()}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatusChip(label: punch['placeLabel']?.toString() ?? today?['expectedLabel']?.toString() ?? 'Office', tone: 'accent'),
                StatusChip(label: entered ? 'Entered ${clockIst(punch['entryAt'])}' : 'Not in', tone: entered ? 'success' : 'warning'),
                if (exited) StatusChip(label: 'Exit ${clockIst(punch['exitAt'])}', tone: 'info'),
              ],
            ),
            if (!widget.compact) ...[
              const SizedBox(height: 10),
              Text('Duration ${today?['durationHours'] ?? 0} h · OT potential ${today?['potentialOtHours'] ?? 0} h · approved ${today?['approvedOtHours'] ?? 0} h'),
              Text('GPS ${punch.isEmpty ? 'not marked' : (punch['entryVerified'] == true ? 'verified' : punch['entryStatus'] ?? '—')}'),
            ],
            ErrorBanner(message: error),
            if (error.isNotEmpty)
              TextButton(
                onPressed: () async {
                  try {
                    await widget.api.request('/work-requests', method: 'POST', body: {
                      'kind': 'exception',
                      'fromDate': today?['day'] ?? istToday(),
                      'toDate': today?['day'] ?? istToday(),
                      'reason': error,
                    });
                    setState(() => error = 'Exception sent to admin');
                  } catch (e) {
                    setState(() => error = errMsg(e));
                  }
                },
                child: const Text('Request admin exception'),
              ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(child: PulseButton(label: 'Mark entry', busy: busy, enabled: !entered, onPressed: () => mark('entry'))),
                const SizedBox(width: 8),
                Expanded(
                  child: FilledButton.tonal(
                    onPressed: busy || !entered || exited ? null : () => mark('exit'),
                    child: const Text('Mark exit'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class OverviewCard extends StatefulWidget {
  const OverviewCard({super.key, required this.api});
  final ApiClient api;
  @override
  State<OverviewCard> createState() => _OverviewCardState();
}

class _OverviewCardState extends State<OverviewCard> {
  Map<String, dynamic>? data;
  @override
  void initState() {
    super.initState();
    widget.api.request('/attendance/overview').then((res) {
      if (mounted) setState(() => data = res);
    }).catchError((_) {});
  }

  @override
  Widget build(BuildContext context) {
    final people = asMaps(data?['employees']);
    return VdCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Who is in', style: TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          if (people.isEmpty) const Text('No overview yet.', style: TextStyle(color: Vd.muted)),
          for (final p in people)
            ListTile(
              dense: true,
              contentPadding: EdgeInsets.zero,
              title: Text(p['name']?.toString() ?? p['email']?.toString() ?? ''),
              trailing: StatusChip(label: p['marked'] == true ? (p['working'] == true ? 'Working' : 'Marked') : 'Not marked', tone: p['marked'] == true ? 'success' : 'warning'),
            ),
        ],
      ),
    );
  }
}

class AttendanceLog extends StatefulWidget {
  const AttendanceLog({super.key, required this.api});
  final ApiClient api;
  @override
  State<AttendanceLog> createState() => _AttendanceLogState();
}

class _AttendanceLogState extends State<AttendanceLog> {
  List<Map<String, dynamic>> rows = [];
  String error = '';
  bool loading = true;

  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final res = await widget.api.request('/attendance?days=30');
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
    if (loading) return const LoadingBody();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        ErrorBanner(message: error),
        if (rows.isEmpty) const EmptyHint(text: 'No attendance rows in the last 30 days.'),
        for (var i = 0; i < rows.length; i++)
          Stagger(
            index: i,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: VdCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('${rows[i]['name']} · ${rows[i]['date']}', style: const TextStyle(fontWeight: FontWeight.w800)),
                    Text('Login ${clockIst(rows[i]['loginAt'])} · Logout ${clockIst(rows[i]['logoutAt'])}', style: const TextStyle(color: Vd.muted)),
                    Text('Office ${clockIst(rows[i]['officeEnterAt'])} → ${clockIst(rows[i]['officeLeaveAt'])} · ${rows[i]['locationStatus'] ?? ''}', style: const TextStyle(color: Vd.muted, fontSize: 12)),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class MonthlyLog extends StatefulWidget {
  const MonthlyLog({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<MonthlyLog> createState() => _MonthlyLogState();
}

class _MonthlyLogState extends State<MonthlyLog> {
  String month = istMonth();
  String search = '';
  String statusFilter = 'all';
  List<Map<String, dynamic>> rows = [];
  String error = '';
  bool loading = true;
  String? busy;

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
      final res = await widget.api.request('/attendance/summary?month=$month');
      setState(() {
        rows = asMaps(res['employees']);
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  int fullLeaves(Map counts) => asInt(counts['cl']) + asInt(counts['sl']) + asInt(counts['adminLeave']) + asInt(counts['unpaidLeave']) + asInt(counts['absent']);

  List<Map<String, dynamic>> incidents(List<Map<String, dynamic>> people) {
    final out = <Map<String, dynamic>>[];
    for (final r in people) {
      final lateDays = <String>[];
      for (final d in asMaps(r['days'])) {
        final status = d['status']?.toString() ?? '';
        if (status == 'not_joined') continue;
        if (['cl', 'sl', 'admin_leave', 'unpaid_leave', 'absent'].contains(status)) {
          out.add({'date': d['date'], 'name': r['name'], 'email': r['email'], 'status': 'Full Leave', 'reason': d['label'], 'impact': 'Full Day', 'remark': d['note'] ?? d['label']});
        }
        if (d['late'] == true) {
          lateDays.add(d['date']?.toString() ?? '');
          out.add({'date': d['date'], 'name': r['name'], 'email': r['email'], 'status': 'Late Arrival', 'reason': 'Late Arrival', 'impact': 'Delayed', 'remark': d['note'] ?? d['label']});
        }
        if (asDouble(d['approvedOtHours']) > 0) {
          out.add({'date': d['date'], 'name': r['name'], 'email': r['email'], 'status': 'Overtime', 'reason': 'Overtime', 'impact': '${d['approvedOtHours']} h', 'remark': d['note'] ?? ''});
        }
        if (status == 'extra') {
          out.add({'date': d['date'], 'name': r['name'], 'email': r['email'], 'status': 'Extra Day', 'reason': 'Extra Day', 'impact': 'Full Day', 'remark': d['note'] ?? d['label']});
        }
      }
      final halfDays = asInt(asMap(r['counts'])['halfDay']);
      for (var i = 0; i < halfDays; i++) {
        final idx = ((i + 1) * 3 - 1).clamp(0, lateDays.isEmpty ? 0 : lateDays.length - 1);
        final date = lateDays.isEmpty ? '${r['month'] ?? month}-01' : lateDays[idx];
        out.add({
          'date': date,
          'name': r['name'],
          'email': r['email'],
          'status': 'Half Day Leave',
          'reason': 'Late half-day cut',
          'impact': 'Half Day',
          'remark': 'Every 3 late arrivals deduct half a day',
        });
      }
    }
    return out;
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBody();
    final q = search.trim().toLowerCase();
    final people = rows.where((r) => q.isEmpty || '${r['name']} ${r['email']}'.toLowerCase().contains(q)).toList();
    final allIncidents = incidents(people);
    final visible = allIncidents.where((r) => statusFilter == 'all' || r['status'] == statusFilter).toList();
    final full = allIncidents.where((r) => r['status'] == 'Full Leave').length;
    final half = allIncidents.where((r) => r['status'] == 'Half Day Leave').length;
    final late = allIncidents.where((r) => r['status'] == 'Late Arrival').length;
    final impacted = allIncidents.map((r) => r['email']).toSet().length;
    final lost = people.fold<double>(0, (sum, r) => sum + fullLeaves(asMap(r['counts'])) + asInt(asMap(r['counts'])['halfDay']) * 0.5);

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text('Attendance, Leave & Late Arrival Log', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
        const Text('Incident register and employee attendance summary for the selected month.', style: TextStyle(color: Vd.muted)),
        const SizedBox(height: 12),
        TextFormField(
          initialValue: month,
          decoration: const InputDecoration(labelText: 'Month (YYYY-MM)'),
          onFieldSubmitted: (v) {
            if (RegExp(r'^\d{4}-\d{2}$').hasMatch(v.trim())) {
              month = v.trim();
              load();
            }
          },
        ),
        const SizedBox(height: 8),
        TextField(decoration: const InputDecoration(labelText: 'Search name or email'), onChanged: (v) => setState(() => search = v)),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          initialValue: statusFilter,
          items: const [
            DropdownMenuItem(value: 'all', child: Text('All')),
            DropdownMenuItem(value: 'Full Leave', child: Text('Full Leave')),
            DropdownMenuItem(value: 'Half Day Leave', child: Text('Half Day Leave')),
            DropdownMenuItem(value: 'Late Arrival', child: Text('Late Arrival')),
            DropdownMenuItem(value: 'Overtime', child: Text('Overtime')),
            DropdownMenuItem(value: 'Extra Day', child: Text('Extra Day')),
          ],
          onChanged: (v) => setState(() => statusFilter = v ?? 'all'),
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 8,
          children: [
            FilledButton.tonal(
              onPressed: busy == 'xlsx'
                  ? null
                  : () async {
                      setState(() => busy = 'xlsx');
                      try {
                        await widget.api.download('/attendance/report.xlsx?month=$month', 'attendance-salary-$month.xlsx');
                      } catch (e) {
                        setState(() => error = errMsg(e));
                      } finally {
                        setState(() => busy = null);
                      }
                    },
              child: const Text('Excel'),
            ),
            FilledButton.tonal(
              onPressed: busy == 'csv'
                  ? null
                  : () async {
                      setState(() => busy = 'csv');
                      try {
                        await widget.api.download('/attendance/report.csv?month=$month', 'attendance-salary-$month.csv');
                      } catch (e) {
                        setState(() => error = errMsg(e));
                      } finally {
                        setState(() => busy = null);
                      }
                    },
              child: const Text('CSV'),
            ),
          ],
        ),
        ErrorBanner(message: error),
        const SizedBox(height: 12),
        GridView.count(
          crossAxisCount: 2,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          childAspectRatio: 1.35,
          children: [
            StatTile(label: 'Full day leaves', value: '$full', icon: Icons.event_busy, tone: Vd.danger),
            StatTile(label: 'Half day leaves', value: '$half', icon: Icons.timelapse, tone: Vd.warning),
            StatTile(label: 'Late arrivals', value: '$late', icon: Icons.schedule, tone: Vd.info),
            StatTile(label: 'Employees impacted', value: '$impacted', icon: Icons.groups, tone: Vd.accent),
          ],
        ),
        const SizedBox(height: 8),
        StatTile(label: 'Total leave days', value: lost.toStringAsFixed(1), icon: Icons.summarize, tone: Vd.warning),
        const SizedBox(height: 16),
        const Text('Incident register', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const SizedBox(height: 8),
        if (visible.isEmpty) const EmptyHint(text: 'No incidents for this filter.'),
        for (final row in visible)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: VdCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(children: [
                    Expanded(child: Text('${row['name']} · ${row['date']}', style: const TextStyle(fontWeight: FontWeight.w800))),
                    StatusChip(label: row['status'].toString(), tone: row['status'] == 'Late Arrival' ? 'warning' : 'danger'),
                  ]),
                  Text('${row['reason']} · ${row['impact']}', style: const TextStyle(color: Vd.muted)),
                  if ('${row['remark']}'.isNotEmpty) Text('${row['remark']}', style: const TextStyle(color: Vd.faint, fontSize: 12)),
                ],
              ),
            ),
          ),
        const SizedBox(height: 12),
        const Text('Employee summary', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
        const SizedBox(height: 8),
        for (final row in people)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: VdCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(row['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800)),
                  Text('Payable ${moneyInr(row['payable'])} · Late ${asInt(asMap(row['counts'])['lateDays'])} · Lost ${fullLeaves(asMap(row['counts'])) + asInt(asMap(row['counts'])['halfDay']) * 0.5}'),
                  if (isAdminSession(widget.session))
                    TextButton(
                      onPressed: () async {
                        try {
                          await widget.api.download(
                            '/attendance/salary-slip.pdf?month=$month&email=${Uri.encodeComponent(row['email'].toString())}',
                            'salary-slip-${row['email']}-$month.pdf',
                          );
                        } catch (e) {
                          setState(() => error = errMsg(e));
                        }
                      },
                      child: const Text('Salary slip'),
                    ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
