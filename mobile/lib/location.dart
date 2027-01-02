import 'package:geolocator/geolocator.dart';

Future<Position> currentPosition() async {
  var permission = await Geolocator.checkPermission();
  if (permission == LocationPermission.denied) {
    permission = await Geolocator.requestPermission();
  }
  if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
    throw Exception('Location permission is required to mark attendance.');
  }
  return Geolocator.getCurrentPosition(
    locationSettings: const LocationSettings(accuracy: LocationAccuracy.best),
  );
}

Map<String, dynamic> locationBody(Position pos) => {
      'lat': pos.latitude,
      'lng': pos.longitude,
      'accuracy': pos.accuracy,
    };
