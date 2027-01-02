import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class PerformanceScreen extends StatefulWidget {
  const PerformanceScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<PerformanceScreen> createState() => _PerformanceScreenState();
}

class _PerformanceScreenState extends State<PerformanceScreen> {
  String period = '30d';
  String selected = '';
  Map<String, dynamic>? score;
  List<Map<String, dynamic>> team = [];
  List<Map<String, dynamic>> members = [];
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
      if (admin && members.isEmpty) {
        final boot = await widget.api.request('/bootstrap');
        members = asMaps(boot['teamMembers']);
      }
      final userId = admin && selected.isNotEmpty ? selected : widget.session['email']?.toString();
      final q = 'period=$period${admin && selected.isEmpty ? '' : '&userId=${Uri.encodeComponent(userId ?? '')}'}';
      final res = await widget.api.request('/performance?$q');
      setState(() {
        if (res['scores'] is List) {
          team = asMaps(res['scores']);
          score = team.length == 1 ? team.first : null;
        } else {
          score = asMap(res['score']);
          team = [];
        }
        loading = false;
      });
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  String bandLabel(String? band) {
    switch (band) {
      case 'elite':
        return 'Elite';
      case 'strong':
        return 'Strong';
      case 'solid':
        return 'Solid';
      case 'developing':
        return 'Developing';
      case 'at_risk':
        return 'At risk';
      default:
        return 'Unscored';
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        PageHead(title: 'Performance', subtitle: 'Delivery, quality, and consistency scores'),
        Wrap(
          spacing: 8,
          children: [
            for (final p in ['7d', '30d', '90d'])
              ChoiceChip(label: Text(p), selected: period == p, onSelected: (_) {
                period = p;
                load();
              }),
          ],
        ),
        if (admin) ...[
          const SizedBox(height: 8),
          DropdownButtonFormField<String>(
            initialValue: selected,
            items: [
              const DropdownMenuItem(value: '', child: Text('Whole team')),
              for (final m in members)
                DropdownMenuItem(value: m['email']?.toString() ?? '', child: Text(m['name']?.toString() ?? m['email']?.toString() ?? '')),
            ],
            onChanged: (v) {
              selected = v ?? '';
              load();
            },
            decoration: const InputDecoration(labelText: 'Person'),
          ),
        ],
        const SizedBox(height: 12),
        ErrorBanner(message: error),
        if (loading) const LoadingBody(),
        if (!loading && score != null) ScoreCard(score: score!, bandLabel: bandLabel(score!['band']?.toString())),
        if (!loading && team.length > 1)
          ...team.asMap().entries.map((e) => Stagger(
                index: e.key,
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: VdCard(
                    onTap: () {
                      selected = e.value['userId']?.toString() ?? '';
                      load();
                    },
                    child: Row(
                      children: [
                        Expanded(child: Text(e.value['userName']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800))),
                        Text('${e.value['overall'] ?? '—'}', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Vd.accent)),
                      ],
                    ),
                  ),
                ),
              )),
      ],
    );
  }
}

class ScoreCard extends StatelessWidget {
  const ScoreCard({super.key, required this.score, required this.bandLabel});
  final Map<String, dynamic> score;
  final String bandLabel;

  @override
  Widget build(BuildContext context) {
    final overall = asDouble(score['overall']);
    return FadeSlide(
      child: Column(
        children: [
          VdCard(
            child: Column(
              children: [
                SizedBox(
                  width: 140,
                  height: 140,
                  child: TweenAnimationBuilder<double>(
                    tween: Tween(begin: 0, end: (overall / 100).clamp(0, 1)),
                    duration: const Duration(milliseconds: 800),
                    builder: (context, value, _) => Stack(
                      alignment: Alignment.center,
                      children: [
                        CircularProgressIndicator(value: value, strokeWidth: 10, color: Vd.accent, backgroundColor: Vd.sunken),
                        Text(score['overall'] == null ? '—' : '${score['overall']}', style: const TextStyle(fontSize: 32, fontWeight: FontWeight.w800)),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Text(score['userName']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
                StatusChip(label: bandLabel, tone: 'accent'),
                if (score['delta'] != null) Text('Change ${score['delta']}', style: const TextStyle(color: Vd.muted)),
              ],
            ),
          ),
          const SizedBox(height: 12),
          ...asMaps(score['components']).map((c) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: VdCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(children: [
                        Expanded(child: Text(c['label']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800))),
                        Text('${c['score'] ?? '—'}'),
                      ]),
                      const SizedBox(height: 6),
                      LinearProgressIndicator(value: ((asDouble(c['score'])) / 100).clamp(0, 1), color: Vd.accent, backgroundColor: Vd.sunken),
                      const SizedBox(height: 6),
                      Text(c['detail']?.toString() ?? '', style: const TextStyle(color: Vd.muted, fontSize: 12)),
                    ],
                  ),
                ),
              )),
          ...asMaps(score['insights']).map((i) => Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: VdCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(i['title']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800)),
                      Text(i['detail']?.toString() ?? '', style: const TextStyle(color: Vd.muted)),
                    ],
                  ),
                ),
              )),
        ],
      ),
    );
  }
}
