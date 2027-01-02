Map<String, dynamic> asMap(dynamic value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return Map<String, dynamic>.from(value);
  return <String, dynamic>{};
}

List<Map<String, dynamic>> asMaps(dynamic value) {
  if (value is! List) return const [];
  return value.map(asMap).toList();
}

String errMsg(Object error) => error.toString().replaceFirst('Exception: ', '');

String istToday() {
  final now = DateTime.now().toUtc().add(const Duration(hours: 5, minutes: 30));
  return '${now.year}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
}

String istMonth() => istToday().substring(0, 7);

String shiftIstDay(String day, int delta) {
  final parts = day.split('-').map(int.parse).toList();
  final next = DateTime.utc(parts[0], parts[1] - 1, parts[2] + delta);
  return '${next.year}-${next.month.toString().padLeft(2, '0')}-${next.day.toString().padLeft(2, '0')}';
}

String clockIst(dynamic value) {
  if (value == null || '$value'.isEmpty) return '—';
  final parsed = DateTime.tryParse('$value');
  if (parsed == null) return '$value';
  final ist = parsed.toUtc().add(const Duration(hours: 5, minutes: 30));
  final hour = ist.hour % 12 == 0 ? 12 : ist.hour % 12;
  final ampm = ist.hour >= 12 ? 'PM' : 'AM';
  return '$hour:${ist.minute.toString().padLeft(2, '0')} $ampm';
}

String profileName(Map<String, dynamic> session) {
  final profile = asMap(session['profile']);
  final name = profile['name']?.toString().trim();
  if (name != null && name.isNotEmpty) return name;
  return session['email']?.toString() ?? 'there';
}

String firstName(Map<String, dynamic> session) => profileName(session).split(' ').first;

bool isAdminSession(Map<String, dynamic> session) => session['role'] == 'admin';

int asInt(dynamic value) => value is num ? value.round() : int.tryParse('$value') ?? 0;

double asDouble(dynamic value) => value is num ? value.toDouble() : double.tryParse('$value') ?? 0;

String moneyInr(dynamic value) {
  final n = asDouble(value);
  return '₹${n.toStringAsFixed(n.truncateToDouble() == n ? 0 : 2)}';
}
