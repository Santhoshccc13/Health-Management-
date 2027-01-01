import React, { useState } from 'react';
import { Play, Pause, Plus, Minus, Footprints, Droplets } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { DailyActivity, UserProfile } from '../types/health';
import type { StepTrackerState } from '../hooks/useStepTracker';
import { formatDistance, formatWeekdayShort, offsetDateKey } from '../lib/utils';

interface ActivityViewProps {
  profile: UserProfile;
  todayKey: string;
  activities: DailyActivity[];
  stepTracker: StepTrackerState;
  onAddManualSteps: (steps: number) => void;
  onAdjustWater: (deltaMl: number) => void;
}

export const ActivityView: React.FC<ActivityViewProps> = ({
  profile,
  todayKey,
  activities,
  stepTracker,
  onAddManualSteps,
  onAdjustWater,
}) => {
  const [customSteps, setCustomSteps] = useState(1200);
  const today = activities.find((a) => a.dateKey === todayKey) ?? {
    userId: profile.userId,
    dateKey: todayKey,
    steps: 0,
    distanceKm: 0,
    activeCalories: 0,
    activeMinutes: 0,
    waterMl: 0,
    hourlySteps: new Array(24).fill(0),
    trackingMode: 'sensor' as const,
    updatedAtMs: Date.now(),
  };

  const pct = Math.min(100, Math.round((today.steps / Math.max(1, profile.dailyStepTarget)) * 100));

  const hourlyData = (today.hourlySteps || new Array(24).fill(0))
    .slice(5, 23)
    .map((val, idx) => {
      const hour = idx + 5;
      const label = hour === 12 ? '12p' : hour > 12 ? `${hour - 12}p` : `${hour}a`;
      return { hour: label, steps: val };
    });

  const weeklyData = [6, 5, 4, 3, 2, 1, 0].map((dAgo) => {
    const dk = offsetDateKey(dAgo);
    const act = activities.find((a) => a.dateKey === dk);
    return {
      day: dAgo === 0 ? 'Today' : formatWeekdayShort(dk),
      steps: act?.steps ?? 0,
    };
  });

  const waterTargetMl = 2500;
  const waterPct = Math.min(100, Math.round((today.waterMl / waterTargetMl) * 100));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F1F1B]">Activity &amp; Continuous Steps</h1>
          <p className="text-sm text-[#4D5E59] mt-0.5">
            DeviceMotion pedometer · Stride length {profile.strideLengthCm} cm · Daily target{' '}
            {profile.dailyStepTarget.toLocaleString()} steps
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={stepTracker.isTracking ? stepTracker.stopTracking : () => void stepTracker.startTracking()}
            className={`inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
              stepTracker.isTracking
                ? 'bg-[#EEF2F0] text-[#0F1F1B] hover:bg-[#DFE6E3]'
                : 'bg-[#0F4C45] text-white hover:bg-[#0A3A35]'
            }`}
          >
            {stepTracker.isTracking ? (
              <>
                <Pause className="w-4 h-4" aria-hidden="true" />
                Pause Step Monitor
              </>
            ) : (
              <>
                <Play className="w-4 h-4" aria-hidden="true" />
                Start Step Monitor
              </>
            )}
          </button>
          {stepTracker.isTracking && (
            <button
              type="button"
              onClick={() => void stepTracker.toggleWakeLock()}
              className={`min-h-[44px] px-4 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
                stepTracker.wakeLockActive
                  ? 'border-[#0F4C45] bg-[#E6F0EE] text-[#0F4C45]'
                  : 'border-[#DFE6E3] bg-white text-[#4D5E59] hover:text-[#0F1F1B]'
              }`}
            >
              {stepTracker.wakeLockActive ? 'Screen Awake On' : 'Keep Screen Awake'}
            </button>
          )}
        </div>
      </div>

      {stepTracker.lastError && (
        <div className="rounded-xl bg-[#FBF6EE] border border-[#E7D8BE] px-4 py-3 text-sm text-[#7A5114]">
          {stepTracker.lastError}
        </div>
      )}

      {/* Primary KPI summary row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE6E3] rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#EEF2F0]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#4D5E59]">Steps Today</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-[#0F1F1B] tabular-nums">
            {today.steps.toLocaleString()}
          </p>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[#EEF2F0] overflow-hidden">
            <div className="h-full bg-[#0F4C45] rounded-full" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="p-5 border-l lg:border-l-0 border-[#EEF2F0]">
          <p className="text-xs font-medium text-[#4D5E59]">Distance</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-[#0F1F1B] tabular-nums">
            {formatDistance(today.distanceKm, profile.unitSystem)}
          </p>
          <p className="mt-1 text-xs text-[#4D5E59]">From step stride estimate</p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#4D5E59]">Active Burn</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-[#0F1F1B] tabular-nums">
            {today.activeCalories}
          </p>
          <p className="mt-1 text-xs text-[#4D5E59]">kcal from movement</p>
        </div>
        <div className="p-5 border-l lg:border-l-0 border-[#EEF2F0]">
          <p className="text-xs font-medium text-[#4D5E59]">Active Minutes</p>
          <p className="mt-1.5 font-mono text-3xl font-semibold text-[#0F1F1B] tabular-nums">
            {today.activeMinutes}
          </p>
          <p className="mt-1 text-xs text-[#4D5E59]">
            Monitor: {stepTracker.isTracking ? 'Active' : 'Paused'}
            {stepTracker.sessionSteps > 0 ? ` · +${stepTracker.sessionSteps} live` : ''}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Manual walk logger + Hydration */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <div className="flex items-center gap-2">
              <Footprints className="w-4 h-4 text-[#0F4C45]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#0F1F1B]">Log a Walk or Adjust Steps</h2>
            </div>
            <p className="mt-1.5 text-xs text-[#4D5E59] leading-relaxed">
              On phones, HealthPulse listens continuously to the accelerometer while open or installed. On desktops without motion hardware, add walks here to keep your calorie targets accurate.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[500, 1500, 3000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onAddManualSteps(val)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#EEF2F0] text-xs font-mono font-medium text-[#0F1F1B] hover:bg-[#DFE6E3] transition-colors tabular-nums"
                >
                  +{val.toLocaleString()}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customSteps > 0) onAddManualSteps(customSteps);
              }}
              className="mt-4 flex gap-2"
            >
              <input
                type="number"
                min={50}
                max={40000}
                step={50}
                value={customSteps}
                onChange={(e) => setCustomSteps(Number(e.target.value) || 0)}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums focus:outline-none focus:border-[#0F4C45]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors whitespace-nowrap"
              >
                Add Steps
              </button>
            </form>
          </div>

          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-[#2E6A8E]" aria-hidden="true" />
                <h2 className="text-base font-semibold text-[#0F1F1B]">Hydration</h2>
              </div>
              <span className="font-mono text-sm font-semibold text-[#0F1F1B] tabular-nums">
                {today.waterMl} / {waterTargetMl} ml
              </span>
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-[#EEF2F0] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2E6A8E] transition-all duration-300"
                style={{ width: `${waterPct}%` }}
              />
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => onAdjustWater(-250)}
                className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-[#DFE6E3] text-[#4D5E59] hover:bg-[#EEF2F0] transition-colors"
                aria-label="Remove 250 ml water"
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onAdjustWater(250)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-[#EEF2F0] text-xs font-medium text-[#0F1F1B] hover:bg-[#DFE6E3] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                250 ml Glass
              </button>
              <button
                type="button"
                onClick={() => onAdjustWater(500)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-[#EEF2F0] text-xs font-medium text-[#0F1F1B] hover:bg-[#DFE6E3] transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                500 ml Bottle
              </button>
            </div>
          </div>
        </div>

        {/* Charts */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Hourly Step Cadence</h2>
            <p className="text-xs text-[#4D5E59] mt-0.5">Today&apos;s distribution from 5:00 AM to 10:00 PM</p>
            <div className="mt-4 h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" vertical={false} />
                  <XAxis
                    dataKey="hour"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#4D5E59', fontSize: 10 }}
                    interval={1}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#4D5E59', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F6F8F7' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DFE6E3',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="steps" name="Steps" fill="#2E6A8E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Past 7 Days</h2>
            <div className="mt-4 h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" vertical={false} />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#4D5E59', fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#4D5E59', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F6F8F7' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DFE6E3',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="steps" name="Steps" fill="#0F4C45" radius={[6, 6, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
