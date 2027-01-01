import React, { useState } from 'react';
import { Moon, Sun, Plus } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { SleepLog, UserProfile } from '../types/health';
import { buildSleepBreakdown } from '../hooks/useSleepMonitor';
import { formatDuration, formatShortDate, formatWeekdayShort } from '../lib/utils';

interface SleepMonitorControls {
  isMonitoring: boolean;
  startTimeMs: number | null;
  disturbanceEvents: number;
  elapsedMinutes: number;
  wakeLockActive: boolean;
  startSleep: () => Promise<void>;
  stopSleep: (minOverride?: number) => Promise<SleepLog | null>;
  cancelSleep: () => Promise<void>;
}

interface SleepViewProps {
  profile: UserProfile;
  sleepLogs: SleepLog[];
  monitor: SleepMonitorControls;
  onSaveSleepLog: (log: SleepLog) => void;
}

export const SleepView: React.FC<SleepViewProps> = ({
  profile,
  sleepLogs,
  monitor,
  onSaveSleepLog,
}) => {
  const [bedtime, setBedtime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('06:45');
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const latest = sleepLogs[0];
  const avgDuration = sleepLogs.length
    ? Math.round(sleepLogs.reduce((a, s) => a + s.durationMinutes, 0) / sleepLogs.length)
    : 0;
  const avgQuality = sleepLogs.length
    ? Math.round(sleepLogs.reduce((a, s) => a + s.qualityScore, 0) / sleepLogs.length)
    : 0;

  const chartData = [...sleepLogs]
    .slice(0, 7)
    .reverse()
    .map((s) => ({
      day: formatWeekdayShort(s.dateKey),
      deep: Math.round((s.deepMinutes / 60) * 10) / 10,
      rem: Math.round((s.remMinutes / 60) * 10) / 10,
      light: Math.round((s.lightMinutes / 60) * 10) / 10,
    }));

  const handleStopAndLog = async () => {
    setFeedback(null);
    const result = await monitor.stopSleep();
    if (!result) {
      setFeedback('Session was under 15 minutes, so it was not saved. Use the manual form below for short naps.');
      return;
    }
    onSaveSleepLog(result);
    setFeedback(`Saved ${formatDuration(result.durationMinutes)} sleep session (quality ${result.qualityScore}).`);
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const [bh, bm] = bedtime.split(':').map(Number);
    const [wh, wm] = wakeTime.split(':').map(Number);
    const end = new Date();
    end.setHours(wh || 7, wm || 0, 0, 0);
    const start = new Date(end);
    start.setHours(bh || 23, bm || 0, 0, 0);
    if (start.getTime() >= end.getTime()) {
      start.setDate(start.getDate() - 1);
    }
    const log = buildSleepBreakdown(
      start.getTime(),
      end.getTime(),
      1,
      'manual',
      profile.userId,
      notes.trim() || undefined
    );
    onSaveSleepLog(log);
    setNotes('');
    setFeedback(`Logged ${formatDuration(log.durationMinutes)} manual sleep record.`);
  };

  const stageTotal = latest
    ? Math.max(1, latest.deepMinutes + latest.remMinutes + latest.lightMinutes + latest.awakeMinutes)
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F1F1B]">Sleep Pattern Monitor</h1>
          <p className="text-sm text-[#4D5E59] mt-0.5 tabular-nums">
            Target {profile.dailySleepTargetHours} hrs/night · Persisted session timing survives screen lock and reload
          </p>
        </div>
        {monitor.isMonitoring ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void monitor.cancelSleep()}
              className="min-h-[44px] px-4 rounded-xl border border-[#DFE6E3] bg-white text-sm font-medium text-[#4D5E59] hover:text-[#0F1F1B] transition-colors"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void handleStopAndLog()}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
            >
              <Sun className="w-4 h-4" aria-hidden="true" />
              End &amp; Log Sleep
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => void monitor.startSleep()}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
          >
            <Moon className="w-4 h-4" aria-hidden="true" />
            Start Sleep Session
          </button>
        )}
      </div>

      {monitor.isMonitoring && (
        <div className="rounded-2xl bg-[#0F1F1B] text-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs text-white/75">
              Sleep monitoring active · Started{' '}
              {monitor.startTimeMs
                ? new Date(monitor.startTimeMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'now'}
            </p>
            <p className="mt-1 font-mono text-3xl font-semibold tabular-nums">
              {formatDuration(monitor.elapsedMinutes)}
            </p>
          </div>
          <div className="text-sm text-white/80 tabular-nums">
            <p>{monitor.disturbanceEvents} movement disturbance(s) recorded</p>
            <p className="text-xs text-white/60 mt-0.5">
              Screen wake lock: {monitor.wakeLockActive ? 'On' : 'Standard background timer'}
            </p>
          </div>
        </div>
      )}

      {feedback && (
        <div className="rounded-xl bg-[#E6F0EE] border border-[#C6DAD5] px-4 py-3 text-sm text-[#0F4C45]">
          {feedback}
        </div>
      )}

      {/* KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE6E3] rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#EEF2F0]">
        <div className="p-5">
          <p className="text-xs font-medium text-[#4D5E59]">Latest Duration</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {latest ? formatDuration(latest.durationMinutes) : '—'}
          </p>
        </div>
        <div className="p-5 border-l lg:border-l-0 border-[#EEF2F0]">
          <p className="text-xs font-medium text-[#4D5E59]">Average Duration</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {avgDuration ? formatDuration(avgDuration) : '—'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs font-medium text-[#4D5E59]">Sleep Quality</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {avgQuality ? `${avgQuality} / 100` : '—'}
          </p>
        </div>
        <div className="p-5 border-l lg:border-l-0 border-[#EEF2F0]">
          <p className="text-xs font-medium text-[#4D5E59]">Latest Deep + REM</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {latest ? formatDuration(latest.deepMinutes + latest.remMinutes) : '—'}
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Stage breakdown bar for latest night */}
          {latest && (
            <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-base font-semibold text-[#0F1F1B]">Latest Sleep Stage Breakdown</h2>
                <span className="text-xs text-[#4D5E59] tabular-nums">
                  {formatShortDate(latest.dateKey)}
                </span>
              </div>
              <div className="mt-4 h-4 w-full rounded-full overflow-hidden flex bg-[#EEF2F0]">
                <div style={{ width: `${(latest.deepMinutes / stageTotal) * 100}%`, backgroundColor: '#0F4C45' }} />
                <div style={{ width: `${(latest.remMinutes / stageTotal) * 100}%`, backgroundColor: '#2E6A8E' }} />
                <div style={{ width: `${(latest.lightMinutes / stageTotal) * 100}%`, backgroundColor: '#8FB2BA' }} />
                <div style={{ width: `${(latest.awakeMinutes / stageTotal) * 100}%`, backgroundColor: '#C87A19' }} />
              </div>
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div>
                  <span className="text-[#4D5E59]">Deep</span>
                  <p className="font-mono font-semibold text-[#0F4C45] mt-0.5">{formatDuration(latest.deepMinutes)}</p>
                </div>
                <div>
                  <span className="text-[#4D5E59]">REM</span>
                  <p className="font-mono font-semibold text-[#2E6A8E] mt-0.5">{formatDuration(latest.remMinutes)}</p>
                </div>
                <div>
                  <span className="text-[#4D5E59]">Light</span>
                  <p className="font-mono font-semibold text-[#4D5E59] mt-0.5">{formatDuration(latest.lightMinutes)}</p>
                </div>
                <div>
                  <span className="text-[#4D5E59]">Awake</span>
                  <p className="font-mono font-semibold text-[#C87A19] mt-0.5">{formatDuration(latest.awakeMinutes)}</p>
                </div>
              </div>
            </div>
          )}

          {/* Stacked stage chart */}
          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Recent Sleep Patterns (hours)</h2>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" vertical={false} />
                  <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: '#4D5E59', fontSize: 12 }} />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#4D5E59', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#DFE6E3',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="deep" stackId="sleep" name="Deep (h)" fill="#0F4C45" />
                  <Bar dataKey="rem" stackId="sleep" name="REM (h)" fill="#2E6A8E" />
                  <Bar dataKey="light" stackId="sleep" name="Light (h)" fill="#8FB2BA" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Manual log form + History */}
        <div className="lg:col-span-5 space-y-6">
          <form onSubmit={handleManualAdd} className="bg-white border border-[#DFE6E3] rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Log Sleep Manually</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-[#4D5E59]">
                Bedtime
                <input
                  type="time"
                  value={bedtime}
                  onChange={(e) => setBedtime(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm text-[#0F1F1B] focus:outline-none focus:border-[#0F4C45]"
                />
              </label>
              <label className="block text-xs font-medium text-[#4D5E59]">
                Wake time
                <input
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm text-[#0F1F1B] focus:outline-none focus:border-[#0F4C45]"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-[#4D5E59]">
              Notes (optional)
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Rested well, late caffeine"
                className="mt-1.5 w-full min-h-[44px] px-3.5 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] text-sm text-[#0F1F1B] focus:outline-none focus:border-[#0F4C45]"
              />
            </label>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Save Sleep Entry
            </button>
          </form>

          <div className="bg-white border border-[#DFE6E3] rounded-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF2F0]">
              <h2 className="text-base font-semibold text-[#0F1F1B]">History</h2>
            </div>
            <div className="divide-y divide-[#EEF2F0]">
              {sleepLogs.slice(0, 6).map((s) => (
                <div key={s.id} className="px-6 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-[#0F1F1B]">{formatShortDate(s.dateKey)}</p>
                    <p className="text-xs text-[#4D5E59]">
                      {s.source === 'background_monitor' ? 'Background monitor' : 'Manual entry'} · Quality {s.qualityScore}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-[#0F1F1B] tabular-nums">
                    {formatDuration(s.durationMinutes)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
