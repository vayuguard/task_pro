import 'package:flutter/material.dart';
import 'api.dart';
import 'theme.dart';
import 'widgets.dart';

String currentIstMonth() {
  final now = DateTime.now().toUtc().add(const Duration(hours: 5, minutes: 30));
  return '${now.year}-${now.month.toString().padLeft(2, '0')}';
}

int _n(dynamic value) => (value is num) ? value.round() : int.tryParse('$value') ?? 0;
double _d(dynamic value) => (value is num) ? value.toDouble() : double.tryParse('$value') ?? 0;

int fullLeaves(Map counts) =>
    _n(counts['cl']) + _n(counts['sl']) + _n(counts['adminLeave']) + _n(counts['unpaidLeave']) + _n(counts['absent']);

class SalaryTab extends StatefulWidget {
  const SalaryTab({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<SalaryTab> createState() => _SalaryTabState();
}

class _SalaryTabState extends State<SalaryTab> {
  String month = currentIstMonth();
  List<Map<String, dynamic>> rows = [];
  String error = '';
  bool loading = true;
  String? busyKey;
  Map<String, dynamic>? payrollEmp;
  final payroll = <String, TextEditingController>{};
  bool pfApplicable = true;
  bool esiApplicable = true;

  bool get isAdmin => widget.session['role'] == 'admin';

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    for (final c in payroll.values) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> load() async {
    setState(() {
      loading = true;
      error = '';
    });
    try {
      final res = await widget.api.request('/attendance/summary?month=$month');
      final employees = ((res['employees'] as List?) ?? []).map((raw) => Map<String, dynamic>.from(raw as Map)).toList();
      setState(() {
        rows = employees;
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = e.toString().replaceFirst('Exception: ', '');
        loading = false;
      });
    }
  }

  Future<void> downloadSlip(String email) async {
    setState(() => busyKey = 'slip-$email');
    try {
      await widget.api.download(
        '/attendance/salary-slip.pdf?month=$month&email=${Uri.encodeComponent(email)}',
        'salary-slip-$email-$month.pdf',
      );
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      setState(() => busyKey = null);
    }
  }

  Future<void> downloadExcel() async {
    setState(() => busyKey = 'xlsx');
    try {
      await widget.api.download('/attendance/report.xlsx?month=$month', 'attendance-salary-$month.xlsx');
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      setState(() => busyKey = null);
    }
  }

  Future<void> openPayroll(Map<String, dynamic> row) async {
    try {
      final res = await widget.api.request('/employees');
      final employees = ((res['employees'] as List?) ?? []).map((raw) => Map<String, dynamic>.from(raw as Map)).toList();
      final emp = employees.cast<Map<String, dynamic>?>().firstWhere(
            (e) => (e?['email']?.toString().toLowerCase() ?? '') == (row['email']?.toString().toLowerCase() ?? ''),
            orElse: () => null,
          );
      if (emp == null) throw Exception('Employee not found.');
      final src = Map<String, dynamic>.from(emp['payroll'] as Map? ?? {});
      for (final c in payroll.values) {
        c.dispose();
      }
      payroll
        ..clear()
        ..addAll({
          for (final key in [
            'employeeCode',
            'designation',
            'department',
            'dateOfJoining',
            'dateOfBirth',
            'pan',
            'aadhaar',
            'uan',
            'esiNumber',
            'bankAccount',
            'ifsc',
            'basic',
            'hra',
            'conveyance',
            'specialAllowance',
            'tds',
            'advance',
            'bonus',
            'otherDeductions'
          ])
            key: TextEditingController(
              text: '${src[key] ?? (key == 'basic' ? emp['monthlySalary'] ?? 0 : (key == 'hra' || key == 'conveyance' || key == 'specialAllowance' || key == 'tds' || key == 'advance' || key == 'bonus' || key == 'otherDeductions' ? 0 : ''))}',
            )
        });
      setState(() {
        payrollEmp = emp;
        pfApplicable = src['pfApplicable'] != false;
        esiApplicable = src['esiApplicable'] != false;
      });
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  Future<void> savePayroll() async {
    if (payrollEmp == null) return;
    setState(() => busyKey = 'payroll');
    try {
      await widget.api.request('/employees/${payrollEmp!['id']}/payroll', method: 'PUT', body: {
        for (final entry in payroll.entries)
          entry.key: [
            'basic',
            'hra',
            'conveyance',
            'specialAllowance',
            'tds',
            'advance',
            'bonus',
            'otherDeductions'
          ].contains(entry.key)
              ? double.tryParse(entry.value.text) ?? 0
              : entry.value.text,
        'pfApplicable': pfApplicable,
        'esiApplicable': esiApplicable,
      });
      setState(() => payrollEmp = null);
      await load();
    } catch (e) {
      setState(() => error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      setState(() => busyKey = null);
    }
  }

  Widget monthBar() {
    return VdCard(
      child: Row(
        children: [
          Expanded(
            child: TextFormField(
              initialValue: month,
              decoration: const InputDecoration(labelText: 'Month (YYYY-MM)'),
              onFieldSubmitted: (value) {
                if (RegExp(r'^\d{4}-\d{2}$').hasMatch(value.trim())) {
                  month = value.trim();
                  load();
                }
              },
            ),
          ),
          IconButton(onPressed: load, icon: const Icon(Icons.refresh)),
        ],
      ),
    );
  }

  Widget summaryCard(Map<String, dynamic> row) {
    final counts = Map<String, dynamic>.from(row['counts'] as Map? ?? {});
    final leaves = fullLeaves(counts);
    final half = _n(counts['halfDay']);
    final late = _n(counts['lateDays']);
    final email = row['email']?.toString() ?? '';
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: VdCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(row['name']?.toString() ?? email, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800)),
            Text('Payable ₹${row['payable']}', style: const TextStyle(color: Vd.accent, fontWeight: FontWeight.w800, fontSize: 18)),
            Text('Full leaves $leaves · Half days $half · Late arrivals $late'),
            Text('Total days lost ${leaves + half * 0.5} · Total incidents ${leaves + half + late}'),
            Text('Overtime ${_d(row['overtimeHours']).toStringAsFixed(2)} h · ₹${row['overtimePay'] ?? 0}'),
            Text('Extra days ${counts['extra'] ?? 0} · Extra-day pay ₹${row['extraDayPay'] ?? 0}'),
            const SizedBox(height: 8),
            if (isAdmin)
              Wrap(
                spacing: 8,
                children: [
                  FilledButton(
                    onPressed: busyKey == 'slip-$email' ? null : () => downloadSlip(email),
                    child: Text(busyKey == 'slip-$email' ? 'Downloading…' : 'Salary slip'),
                  ),
                  OutlinedButton(
                    onPressed: () => openPayroll(row),
                    child: const Text('Payroll'),
                  ),
                ],
              ),
            if (!isAdmin) ...[
              const Divider(),
              const Text('Salary slips are issued by admin.', style: TextStyle(color: Vd.muted)),
              ...(((row['days'] as List?) ?? []).map((raw) {
                final d = Map<String, dynamic>.from(raw as Map);
                if (d['status'] == 'weekly_off' || d['status'] == 'not_joined') return const SizedBox.shrink();
                return ListTile(
                  dense: true,
                  contentPadding: EdgeInsets.zero,
                  title: Text('${d['date']} · ${d['label']}'),
                  subtitle: Text(d['note']?.toString() ?? ''),
                );
              })),
            ],
          ],
        ),
      ),
    );
  }

  Widget payrollForm() {
    final labels = {
      'employeeCode': 'Employee code',
      'designation': 'Designation',
      'department': 'Department',
      'dateOfJoining': 'Date of joining',
      'dateOfBirth': 'Date of birth',
      'pan': 'PAN',
      'aadhaar': 'Aadhaar',
      'uan': 'UAN',
      'esiNumber': 'ESI number',
      'bankAccount': 'Bank account',
      'ifsc': 'IFSC',
      'basic': 'Basic',
      'hra': 'HRA',
      'conveyance': 'Conveyance',
      'specialAllowance': 'Special allowance',
      'tds': 'TDS',
      'advance': 'Advance / loan',
      'bonus': 'Bonus',
      'otherDeductions': 'Other deductions',
    };
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text('Payroll · ${payrollEmp?['profile'] is Map ? (payrollEmp!['profile'] as Map)['name'] : payrollEmp?['email']}',
            style: Theme.of(context).textTheme.titleLarge),
        ...labels.entries.map((e) => TextField(controller: payroll[e.key], decoration: InputDecoration(labelText: e.value))),
        CheckboxListTile(
          value: pfApplicable,
          onChanged: (v) => setState(() => pfApplicable = v ?? true),
          title: const Text('PF applicable (12% of Basic)'),
        ),
        CheckboxListTile(
          value: esiApplicable,
          onChanged: (v) => setState(() => esiApplicable = v ?? true),
          title: const Text('ESI applicable (0.75% of Basic)'),
        ),
        FilledButton(onPressed: busyKey == 'payroll' ? null : savePayroll, child: const Text('Save payroll')),
        TextButton(onPressed: () => setState(() => payrollEmp = null), child: const Text('Back')),
        if (error.isNotEmpty) Text(error, style: const TextStyle(color: Colors.red)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    if (payrollEmp != null) return payrollForm();
    if (loading) return const Center(child: CircularProgressIndicator());
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        PageHead(title: 'Salary', subtitle: isAdmin ? 'Payroll, Excel, and salary slips' : 'Your monthly payable summary'),
        monthBar(),
        if (isAdmin)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: FilledButton.tonal(
              onPressed: busyKey == 'xlsx' ? null : downloadExcel,
              child: Text(busyKey == 'xlsx' ? 'Downloading…' : 'Download Excel'),
            ),
          ),
        const Text('Every 3 late days after 10:15 AM deduct half a day of salary.', style: TextStyle(color: Vd.muted)),
        if (error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(error, style: const TextStyle(color: Vd.danger))),
        const SizedBox(height: 8),
        if (rows.isEmpty) const EmptyHint(text: 'No attendance rows for this month.'),
        ...rows.map(summaryCard),
      ],
    );
  }
}
