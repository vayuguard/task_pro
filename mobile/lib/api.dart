import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

const defaultApiUrl = 'https://teamtasks.vayuguard.com/api';

class ApiClient {
  String baseUrl = defaultApiUrl;
  String? token;

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    baseUrl = prefs.getString('apiUrl') ?? defaultApiUrl;
    token = prefs.getString('token');
  }

  Future<void> saveToken(String? next) async {
    token = next;
    final prefs = await SharedPreferences.getInstance();
    if (next == null) {
      await prefs.remove('token');
    } else {
      await prefs.setString('token', next);
    }
  }

  Future<Map<String, dynamic>> request(
    String path, {
    String method = 'GET',
    Map<String, dynamic>? body,
  }) async {
    final uri = Uri.parse('${baseUrl.replaceAll(RegExp(r'/$'), '')}$path');
    final headers = <String, String>{
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
    late http.Response res;
    if (method == 'POST') {
      res = await http.post(uri, headers: headers, body: jsonEncode(body ?? {}));
    } else if (method == 'PUT') {
      res = await http.put(uri, headers: headers, body: jsonEncode(body ?? {}));
    } else if (method == 'DELETE') {
      res = await http.delete(uri, headers: headers, body: jsonEncode(body ?? {}));
    } else {
      res = await http.get(uri, headers: headers);
    }
    final data = jsonDecode(res.body.isEmpty ? '{}' : res.body);
    if (data is! Map<String, dynamic>) {
      throw Exception('Unexpected response');
    }
    if (res.statusCode >= 400 || data['ok'] == false) {
      throw Exception(data['error']?.toString() ?? 'Request failed (${res.statusCode})');
    }
    return data;
  }

  Future<String> download(String path, String filename) async {
    final uri = Uri.parse('${baseUrl.replaceAll(RegExp(r'/$'), '')}$path');
    final res = await http.get(uri, headers: {
      if (token != null) 'Authorization': 'Bearer $token',
    });
    final type = res.headers['content-type'] ?? '';
    if (res.statusCode >= 400 || type.contains('application/json')) {
      try {
        final data = jsonDecode(res.body.isEmpty ? '{}' : res.body);
        if (data is Map && data['error'] != null) {
          throw Exception(data['error'].toString());
        }
      } catch (e) {
        if (e is Exception) rethrow;
      }
      throw Exception('Download failed (${res.statusCode})');
    }
    final dir = await getApplicationDocumentsDirectory();
    final file = File('${dir.path}/$filename');
    await file.writeAsBytes(res.bodyBytes, flush: true);
    await OpenFilex.open(file.path);
    return file.path;
  }
}
