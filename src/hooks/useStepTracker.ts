import { useCallback, useEffect, useRef, useState } from 'react';

const ACTIVE_PREF_KEY = 'healthpulse_step_monitor_active';

interface DeviceMotionEventConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export interface StepTrackerState {
  isTracking: boolean;
  sensorSupported: boolean;
  permissionState: 'idle' | 'granted' | 'denied' | 'unsupported';
  wakeLockActive: boolean;
  sessionSteps: number;
  lastError: string | null;
  startTracking: () => Promise<void>;
  stopTracking: () => void;
  toggleWakeLock: () => Promise<void>;
}

/**
 * Uses the device accelerometer (DeviceMotionEvent) to detect steps in real time.
 * Accumulates steps via a low-pass gravity filter + peak hysteresis threshold.
 * Persists preference across reloads so background monitoring resumes automatically
 * whenever the browser grants sensor access.
 */
export function useStepTracker(onStepDetected: (count: number) => void): StepTrackerState {
  const [isTracking, setIsTracking] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ACTIVE_PREF_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [sensorSupported, setSensorSupported] = useState<boolean>(false);
  const [permissionState, setPermissionState] = useState<'idle' | 'granted' | 'denied' | 'unsupported'>('idle');
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [sessionSteps, setSessionSteps] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);

  const onStepRef = useRef(onStepDetected);
  onStepRef.current = onStepDetected;

  const lastStepTsRef = useRef(0);
  const gravityRef = useRef(9.81);
  const wasAboveRef = useRef(false);
  const pendingStepsRef = useRef(0);
  const flushTimerRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    const hasMotion = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
    setSensorSupported(hasMotion);
    if (!hasMotion) {
      setPermissionState('unsupported');
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      // Ignore release errors
    } finally {
      setWakeLockActive(false);
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener('release', () => setWakeLockActive(false));
      return true;
    } catch {
      setWakeLockActive(false);
      return false;
    }
  }, []);

  const toggleWakeLock = useCallback(async () => {
    if (wakeLockActive) {
      await releaseWakeLock();
    } else {
      await acquireWakeLock();
    }
  }, [wakeLockActive, releaseWakeLock, acquireWakeLock]);

  const flushPending = useCallback(() => {
    if (pendingStepsRef.current > 0) {
      const n = pendingStepsRef.current;
      pendingStepsRef.current = 0;
      onStepRef.current(n);
    }
  }, []);

  useEffect(() => {
    if (!isTracking || !sensorSupported) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;

      const magnitude = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      // Low-pass filter to track gravity baseline
      gravityRef.current = gravityRef.current * 0.85 + magnitude * 0.15;
      const linearDelta = magnitude - gravityRef.current;
      const now = performance.now();

      // Peak detection with hysteresis (ignores micro-jitters & counts up to ~3.5 steps/sec)
      if (linearDelta > 2.05 && !wasAboveRef.current && now - lastStepTsRef.current > 290) {
        wasAboveRef.current = true;
        lastStepTsRef.current = now;
        pendingStepsRef.current += 1;
        setSessionSteps((prev) => prev + 1);

        if (flushTimerRef.current === null) {
          flushTimerRef.current = window.setTimeout(() => {
            flushTimerRef.current = null;
            flushPending();
          }, 1200);
        }
      } else if (linearDelta < 0.7) {
        wasAboveRef.current = false;
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => {
      window.removeEventListener('devicemotion', handleMotion);
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      flushPending();
    };
  }, [isTracking, sensorSupported, flushPending]);

  const startTracking = useCallback(async () => {
    setLastError(null);
    if (!('DeviceMotionEvent' in window)) {
      setPermissionState('unsupported');
      setLastError('Motion sensors are unavailable on this browser. You can still log walks manually below.');
      return;
    }

    const dm = DeviceMotionEvent as unknown as DeviceMotionEventConstructorWithPermission;
    if (typeof dm.requestPermission === 'function') {
      try {
        const result = await dm.requestPermission();
        if (result !== 'granted') {
          setPermissionState('denied');
          setLastError('Motion permission was denied. Enable Motion & Orientation access in your browser settings.');
          return;
        }
        setPermissionState('granted');
      } catch {
        setPermissionState('denied');
        setLastError('Could not request motion sensor permission.');
        return;
      }
    } else {
      setPermissionState('granted');
    }

    setIsTracking(true);
    try {
      localStorage.setItem(ACTIVE_PREF_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const stopTracking = useCallback(() => {
    setIsTracking(false);
    flushPending();
    void releaseWakeLock();
    try {
      localStorage.setItem(ACTIVE_PREF_KEY, '0');
    } catch {
      // ignore
    }
  }, [flushPending, releaseWakeLock]);

  useEffect(() => {
    return () => {
      void releaseWakeLock();
    };
  }, [releaseWakeLock]);

  return {
    isTracking,
    sensorSupported,
    permissionState,
    wakeLockActive,
    sessionSteps,
    lastError,
    startTracking,
    stopTracking,
    toggleWakeLock,
  };
}
