import 'dart:async';
import 'package:flutter/material.dart';
import '../api.dart';
import '../helpers.dart';
import '../theme.dart';
import '../widgets.dart';

class ChatScreen extends StatefulWidget {
  const ChatScreen({super.key, required this.api, required this.session});
  final ApiClient api;
  final Map<String, dynamic> session;
  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  List<Map<String, dynamic>> channels = [];
  List<Map<String, dynamic>> messages = [];
  String channel = '';
  final text = TextEditingController();
  final scroll = ScrollController();
  String error = '';
  bool loading = true;
  Timer? poll;

  @override
  void initState() {
    super.initState();
    loadChannels();
    poll = Timer.periodic(const Duration(seconds: 15), (_) {
      if (channel.isNotEmpty) loadMessages(silent: true);
    });
  }

  @override
  void dispose() {
    poll?.cancel();
    text.dispose();
    scroll.dispose();
    super.dispose();
  }

  Future<void> loadChannels() async {
    try {
      final res = await widget.api.request('/chat-channels');
      final list = asMaps(res['channels']);
      setState(() {
        channels = list;
        channel = channel.isEmpty && list.isNotEmpty ? list.first['name'].toString() : channel;
        loading = false;
      });
      if (channel.isNotEmpty) await loadMessages();
    } catch (e) {
      setState(() {
        error = errMsg(e);
        loading = false;
      });
    }
  }

  Future<void> loadMessages({bool silent = false}) async {
    if (channel.isEmpty) return;
    try {
      final res = await widget.api.request('/chat/${Uri.encodeComponent(channel)}');
      setState(() => messages = asMaps(res['messages']));
      if (!silent) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (scroll.hasClients) scroll.jumpTo(scroll.position.maxScrollExtent);
        });
      }
    } catch (e) {
      if (!silent) setState(() => error = errMsg(e));
    }
  }

  Future<void> send() async {
    if (text.text.trim().isEmpty || channel.isEmpty) return;
    final sender = asMap(widget.session['profile']);
    sender['email'] = widget.session['email'];
    try {
      await widget.api.request('/chat/${Uri.encodeComponent(channel)}', method: 'POST', body: {
        'sender': sender,
        'text': text.text.trim(),
      });
      text.clear();
      await loadMessages();
    } catch (e) {
      setState(() => error = errMsg(e));
    }
  }

  Future<void> react(Map<String, dynamic> message, String emoji) async {
    final key = (widget.session['email'] ?? asMap(widget.session['profile'])['name'] ?? '').toString().toLowerCase();
    try {
      await widget.api.request('/chat/${Uri.encodeComponent(channel)}/${message['id']}/react', method: 'POST', body: {
        'emoji': emoji,
        'userKey': key,
      });
      await loadMessages(silent: true);
    } catch (e) {
      setState(() => error = errMsg(e));
    }
  }

  Future<void> createChannel() async {
    final name = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('New channel'),
        content: TextField(controller: name, decoration: const InputDecoration(labelText: 'Name')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Create')),
        ],
      ),
    );
    if (ok == true && name.text.trim().isNotEmpty) {
      await widget.api.request('/chat-channels', method: 'POST', body: {'name': name.text.trim()});
      await loadChannels();
    }
    name.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (loading) return const LoadingBody();
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String>(
                  initialValue: channel.isEmpty ? null : channel,
                  items: [
                    for (final c in channels) DropdownMenuItem(value: c['name']?.toString(), child: Text('# ${c['name']}')),
                  ],
                  onChanged: (v) {
                    setState(() => channel = v ?? '');
                    loadMessages();
                  },
                  decoration: const InputDecoration(labelText: 'Channel'),
                ),
              ),
              if (isAdminSession(widget.session)) IconButton(onPressed: createChannel, icon: const Icon(Icons.add)),
            ],
          ),
        ),
        if (error.isNotEmpty) Padding(padding: const EdgeInsets.all(12), child: ErrorBanner(message: error)),
        Expanded(
          child: ListView.builder(
            controller: scroll,
            padding: const EdgeInsets.all(16),
            itemCount: messages.length,
            itemBuilder: (context, i) {
              final m = messages[i];
              final mine = asMap(m['sender'])['email']?.toString() == widget.session['email']?.toString();
              return Stagger(
                index: i,
                child: Align(
                  alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 320),
                    child: Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: VdCard(
                        color: mine ? Vd.accentSoft : null,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(asMap(m['sender'])['name']?.toString() ?? '', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
                            Text(m['text']?.toString() ?? ''),
                            Text(clockIst(m['createdAt'] ?? m['timestamp']), style: const TextStyle(color: Vd.faint, fontSize: 11)),
                            Wrap(
                              spacing: 4,
                              children: [
                                for (final emoji in ['👍', '✅', '🎉', '❤️'])
                                  InkWell(onTap: () => react(m, emoji), child: Text(emoji)),
                                ...asMap(m['reactions']).entries.map((e) => StatusChip(label: '${e.key} ${(e.value as List?)?.length ?? 0}')),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
            child: Row(
              children: [
                Expanded(child: TextField(controller: text, decoration: const InputDecoration(hintText: 'Message the team'), onSubmitted: (_) => send())),
                const SizedBox(width: 8),
                FilledButton(onPressed: send, child: const Icon(Icons.send)),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
