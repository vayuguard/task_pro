import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import type { GeoPoint } from '../api/client';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const readLocation = (): Promise<GeoPoint | undefined> =>
    new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(undefined);
        return;
      }
      // Ask the browser for an exact GPS fix (not approximate IP/Wi-Fi location).
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy
          }),
        () => resolve(undefined),
        { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
      );
    });

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const location = await readLocation();
    // Employees are rejected server-side without GPS; admin may sign in without it.
    const result = await login(email, password, location);
    setLoading(false);
    if (!result.ok) {
      setError('error' in result ? result.error : 'Login failed');
      return;
    }
    if (result.mfaRequired) navigate('/mfa');
    else navigate('/');
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-6 overflow-hidden login-stage">
      <div className="login-stage-grid pointer-events-none" aria-hidden />
      <motion.div
        className="relative z-10 w-full max-w-md"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="text-center mb-8">
          <img
            src="/vayudesk_logo.png"
            alt="VayuDesk"
            className="mx-auto h-20 w-20 object-contain"
          />
          <h1 className="font-display text-3xl font-semibold text-ink mt-4">VayuDesk</h1>
          <p className="text-sm text-ink-muted mt-2">Sign in to your workspace</p>
          <p className="text-xs text-ink-faint mt-2">
            Login 8:00 AM–6:00 PM IST · first login of the day records time &amp; place · auto sign-out at 6:00 PM
          </p>
        </div>
        <form onSubmit={onSubmit} className="panel panel-3d p-6 space-y-4">
          {error && (
            <div className="text-sm text-danger bg-danger-soft border border-danger/20 rounded-lg px-3 py-2">{error}</div>
          )}
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <Input label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          <Button type="submit" className="w-full" loading={loading}>
            Sign in
          </Button>
        </form>
      </motion.div>
    </div>
  );
}
