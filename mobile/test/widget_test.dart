import 'package:flutter_test/flutter_test.dart';
import 'package:vayudesk/main.dart';

void main() {
  testWidgets('shows VayuDesk sign-in', (WidgetTester tester) async {
    await tester.pumpWidget(const VayuDeskApp());
    await tester.pump();
    expect(find.text('VayuDesk'), findsWidgets);
  });
}
