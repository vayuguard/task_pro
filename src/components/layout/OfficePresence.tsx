import { useEffect } from 'react';
import { useAuth } from '../../auth/AuthContext';
import { apiPresencePing, type GeoPoint } from '../../api/client';

function readPrecisePoint(): Promise<GeoPoint | undefined> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(undefined);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        });
      },
      () => resolve(undefined),
      // Exact GPS — never reuse a stale / approximate network location.
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 }
    );
  });
}

/** Quiet GPS pings while logged in. Office enter/leave is decided on the server. */
export function OfficePresence() {
  const { isLoggedIn, session } = useAuth();

  useEffect(() => {
    if (!isLoggedIn || !session) return;
    let cancelled = false;
    let lastSent = 0;
    let watchId: number | null = null;

    const send = (point: GeoPoint) => {
      const now = Date.now();
      if (now - lastSent < 45_000) return;
      // Skip coarse samples (city-level / Wi-Fi approx)
      if (typeof point.accuracy === 'number' && point.accuracy > 200) return;
      lastSent = now;
      void apiPresencePing(point).catch(() => {});
    };

    const ping = () => {
      void readPrecisePoint().then((point) => {
        if (cancelled || !point) return;
        send(point);
      });
    };

    ping();
    const intervalId = window.setInterval(ping, 60_000);

    if (navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (cancelled) return;
          send({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy
          });
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 0, timeout: 25_000 }
      );
    }

    const onVis = () => {
      if (document.visibilityState === 'visible') ping();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVis);
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
    };
  }, [isLoggedIn, session?.userId]);

  return null;
}
