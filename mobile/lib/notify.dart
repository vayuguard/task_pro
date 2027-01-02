import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:permission_handler/permission_handler.dart';

final notifications = FlutterLocalNotificationsPlugin();

Future<void> initNotifications() async {
  const android = AndroidInitializationSettings('@mipmap/ic_launcher');
  await notifications.initialize(const InitializationSettings(android: android));
  await Permission.notification.request();
}

Future<void> showLocalNotice(String id, String title, String body) async {
  await notifications.show(
    id.hashCode,
    title,
    body,
    const NotificationDetails(
      android: AndroidNotificationDetails(
        'vayudesk',
        'VayuDesk',
        channelDescription: 'Attendance, approvals, and reminders',
        importance: Importance.high,
        priority: Priority.high,
      ),
    ),
  );
}
