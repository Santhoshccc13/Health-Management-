import { useCallback, useEffect, useRef, useState } from 'react';
import type { SleepLog } from '../types/health';
import { createId, getDateKey } from '../lib/utils';

const SLEEP_SESSION_KEY = 'healthpulse_active_sleep_session_v1';

interface ActiveSleepSession {
  startTimeMs: number;
  disturbanceEvents: number;
  lastSampleMs: number;
}

function loadSession(): ActiveSleepSession | null {
  try {
    const raw = localStorage.getItem(SLEEP_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSleepSession>;
    if (typeof parsed.startTimeMs !== 'number') return null;
    return {
      startTimeMs: parsed.startTimeMs,
      disturbanceEvents: typeof parsed.disturbanceEvents === 'number' ? parsed.disturbanceEvents : 0,
      lastSampleMs: typeof parsed.lastSampleMs === 'number' ? parsed.lastSampleMs : parsed.startTimeMs,
    };
  } catch {
    return null;
  }
}

function persistSession(session: ActiveSleepSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SLEEP_SESSION_KEY);
    } else {
      localStorage.setItem(SLEEP_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export function buildSleepBreakdown(
  startMs: number,
  endMs: number,
  disturbances: number,
  source: 'background_monitor' | 'manual',
  userId: string,
  notes?: string
): SleepLog {
  const durationMinutes = Math.max(15, Math.min(1440, Math.round((endMs - startMs) / 60000)));
  const awakeRatio = Math.min(0.22, 0.04 + disturbances * 0.015);
  const awakeMinutes = Math.round(durationMinutes * awakeRatio);
  const asleepMinutes = Math.max(10, durationMinutes - awakeMinutes);

  const deepRatio = Math.max(0.14, 0.24 - disturbances * 0.01);
  const remRatio = Math.max(0.18, 0.24 - disturbances * 0.004);
  const deepMinutes = Math.round(asleepMinutes * deepRatio);
  const remMinutes = Math.round(asleepMinutes * remRatio);
  const lightMinutes = Math.max(0, asleepMinutes - deepMinutes - remMinutes);

  // Duration score (peaks around 7.5-8.5 hrs) + continuity factor
  const durationScore = Math.min(1, durationMinutes / 450);
  const continuityScore = Math.max(0.55, 1 - awakeRatio * 1.4);
  const qualityScore = Math.round(Math.min(100, Math.max(35, durationScore * 65 + continuityScore * 35)));

  return {
    id: createId('sleep'),
    userId,
    dateKey: getDateKey(new Date(endMs)),
    startTimeIso: new Date(startMs).toISOString(),
    endTimeIso: new Date(endMs).toISOString(),
    durationMinutes,
    deepMinutes,
    remMinutes,
    lightMinutes,
    awakeMinutes,
    qualityScore,
    source,
    notes,
    createdAtMs: endMs,
  };
}

/**
 * Persists an overnight sleep session start timestamp in localStorage so duration
 * tracking remains accurate across screen locks, app switches, and reloads.
 * Optionally detects nighttime movement spikes via DeviceMotion when supported.
 */
export function useSleepMonitor(userId: string) {
  const [session, setSession] = useState<ActiveSleepSession | null>(() => loadSession());
  const [elapsedMinutes, setElapsedMinutes] = useState<number>(0);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const sessionRef = useRef<ActiveSleepSession | null>(session);
  sessionRef.current = session;

  useEffect(() => {
    if (!session) {
      setElapsedMinutes(0);
      return;
    }
    const update = () => {
      setElapsedMinutes(Math.max(0, Math.floor((Date.now() - session.startTimeMs) / 60000)));
    };
    update();
    const id = window.setInterval(update, 15000);
    return () => window.clearInterval(id);
  }, [session]);

  useEffect(() => {
    if (!session || typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;
    let lastSpike = 0;

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const mag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      const delta = Math.abs(mag - 9.81);
      const now = Date.now();
      if (delta > 2.2 && now - lastSpike > 180000) {
        lastSpike = now;
        const current = sessionRef.current;
        if (!current) return;
        const updated: ActiveSleepSession = {
          ...current,
          disturbanceEvents: Math.min(20, current.disturbanceEvents + 1),
          lastSampleMs: now,
        };
        setSession(updated);
        persistSession(updated);
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [session]);

  const startSleep = useCallback(async () => {
    const next: ActiveSleepSession = {
      startTimeMs: Date.now(),
      disturbanceEvents: 0,
      lastSampleMs: Date.now(),
    };
    setSession(next);
    persistSession(next);

    if ('wakeLock' in navigator) {
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        wakeLockRef.current = sentinel;
        setWakeLockActive(true);
        sentinel.addEventListener('release', () => setWakeLockActive(false));
      } catch {
        setWakeLockActive(false);
      }
    }
  }, []);

  const stopSleep = useCallback(
    async (minDurationOverrideMinutes?: number): Promise<SleepLog | null> => {
      const current = sessionRef.current;
      if (!current) return null;

      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // ignore
        }
        wakeLockRef.current = null;
        setWakeLockActive(false);
      }

      const endMs = Date.now();
      const rawMinutes = Math.round((endMs - current.startTimeMs) / 60000);
      setSession(null);
      persistSession(null);

      if (rawMinutes < 15 && !minDurationOverrideMinutes) {
        return null;
      }

      const effectiveStart =
        rawMinutes < 15 && minDurationOverrideMinutes
          ? endMs - minDurationOverrideMinutes * 60000
          : current.startTimeMs;

      return buildSleepBreakdown(
        effectiveStart,
        endMs,
        current.disturbanceEvents,
        'background_monitor',
        userId,
        current.disturbanceEvents > 0
          ? `Recorded ${current.disturbanceEvents} movement disturbance(s) overnight.`
          : 'Quiet continuous sleep session.'
      );
    },
    [userId]
  );

  const cancelSleep = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // ignore
      }
      wakeLockRef.current = null;
      setWakeLockActive(false);
    }
    setSession(null);
    persistSession(null);
  }, []);

  return {
    isMonitoring: Boolean(session),
    startTimeMs: session?.startTimeMs ?? null,
    disturbanceEvents: session?.disturbanceEvents ?? 0,
    elapsedMinutes,
    wakeLockActive,
    startSleep,
    stopSleep,
    cancelSleep,
  };
}
