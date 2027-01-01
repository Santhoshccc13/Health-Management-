import React from 'react';
import { Camera, ArrowRight, Loader2, RefreshCw } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type {
  AppSection,
  DailyActivity,
  DailySummary,
  MealEntry,
  SleepLog,
  UserProfile,
} from '../types/health';
import {
  HERO_IMAGE,
  formatDuration,
  formatShortDate,
  formatWeekdayShort,
  formatWeight,
  offsetDateKey,
} from '../lib/utils';

interface OverviewViewProps {
  profile: UserProfile;
  todayKey: string;
  todayMeals: MealEntry[];
  activities: DailyActivity[];
  sleepLogs: SleepLog[];
  summary: DailySummary | null;
  summaryLoading: boolean;
  summaryError: string | null;
  stepTrackingActive: boolean;
  sleepMonitoringActive: boolean;
  onGenerateSummary: () => void;
  onOpenPhotoModal: () => void;
  onNavigate: (section: AppSection) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  profile,
  todayKey,
  todayMeals,
  activities,
  sleepLogs,
  summary,
  summaryLoading,
  summaryError,
  stepTrackingActive,
  sleepMonitoringActive,
  onGenerateSummary,
  onOpenPhotoModal,
  onNavigate,
}) => {
  const todayActivity = activities.find((a) => a.dateKey === todayKey);
  const latestSleep = sleepLogs[0];

  const totals = todayMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: Math.round((acc.proteinG + m.proteinG) * 10) / 10,
      carbsG: Math.round((acc.carbsG + m.carbsG) * 10) / 10,
      fatG: Math.round((acc.fatG + m.fatG) * 10) / 10,
      fiberG: Math.round((acc.fiberG + m.fiberG) * 10) / 10,
      sodiumMg: Math.round(acc.sodiumMg + m.sodiumMg),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sodiumMg: 0 }
  );

  const remaining = Math.max(0, profile.dailyCalorieTarget - totals.calories);
  const caloriePct = Math.min(100, Math.round((totals.calories / Math.max(1, profile.dailyCalorieTarget)) * 100));
  const ringRadius = 54;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - caloriePct / 100);

  const todaySteps = todayActivity?.steps ?? 0;
  const stepPct = Math.min(100, Math.round((todaySteps / Math.max(1, profile.dailyStepTarget)) * 100));

  const chartData = [6, 5, 4, 3, 2, 1, 0].map((dAgo) => {
    const dk = offsetDateKey(dAgo);
    const act = activities.find((a) => a.dateKey === dk);
    return {
      day: dAgo === 0 ? 'Today' : formatWeekdayShort(dk),
      steps: act?.steps ?? 0,
    };
  });

  const goalLabel =
    profile.goalType === 'loss'
      ? 'Weight loss'
      : profile.goalType === 'gain'
      ? 'Weight gain'
      : 'Maintenance';

  return (
    <div className="space-y-6">
      {/* Top balanced hero split: Calm editorial imagery + Live calorie budget */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 relative overflow-hidden rounded-2xl border border-[#DFE6E3] bg-[#0F1F1B] min-h-[240px]">
          <img
            src={HERO_IMAGE}
            alt="Sunlit morning wellness table with water glass and whole food bowl"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F1F1B]/80 via-[#0F1F1B]/30 to-transparent" />
          <div className="relative z-10 h-full flex flex-col justify-end p-6 sm:p-8 text-white">
            <p className="text-xs font-medium text-white/80">
              {formatShortDate(todayKey)} · {goalLabel} plan · Step monitor {stepTrackingActive ? 'active' : 'ready'}
              {sleepMonitoringActive ? ' · Sleep session recording' : ''}
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight max-w-xl leading-tight">
              Daily nutrition, movement, and recovery in one view.
            </h1>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenPhotoModal}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-white text-[#0F1F1B] text-sm font-medium hover:bg-[#EEF2F0] transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4 text-[#0F4C45]" aria-hidden="true" />
                Log Meal Photo
              </button>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white/15 text-white text-sm font-medium hover:bg-white/25 transition-colors whitespace-nowrap backdrop-blur-xs"
              >
                Review Weight Goal
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#DFE6E3] rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F1F1B]">Daily Energy Budget</h2>
              <p className="text-xs text-[#4D5E59] mt-0.5 tabular-nums">
                Target {profile.dailyCalorieTarget.toLocaleString()} kcal · Active burn {todayActivity?.activeCalories ?? 0} kcal
              </p>
            </div>
          </div>

          <div className="my-4 flex items-center gap-6">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke="#EEF2F0"
                  strokeWidth="10"
                />
                <circle
                  cx="64"
                  cy="64"
                  r={ringRadius}
                  fill="none"
                  stroke={totals.calories > profile.dailyCalorieTarget ? '#B84A3E' : '#0F4C45'}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center font-mono tabular-nums">
                <span className="text-2xl font-semibold text-[#0F1F1B] leading-none">{totals.calories}</span>
                <span className="text-[11px] font-sans text-[#4D5E59] mt-1">kcal logged</span>
              </div>
            </div>

            <div className="flex-1 space-y-3 min-w-0">
              {[
                { label: 'Protein', val: totals.proteinG, target: profile.dailyProteinTargetG, color: '#0F4C45' },
                { label: 'Carbs', val: totals.carbsG, target: profile.dailyCarbsTargetG, color: '#C87A19' },
                { label: 'Fat', val: totals.fatG, target: profile.dailyFatTargetG, color: '#2E6A8E' },
              ].map((m) => {
                const pct = Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100));
                return (
                  <div key={m.label}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-[#0F1F1B]">{m.label}</span>
                      <span className="font-mono text-[#4D5E59] tabular-nums">
                        {m.val} / {m.target}g
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full rounded-full bg-[#EEF2F0] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pct}%`, backgroundColor: m.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-[#EEF2F0] flex items-center justify-between text-xs text-[#4D5E59] tabular-nums">
            <span>
              {totals.calories > profile.dailyCalorieTarget
                ? `${totals.calories - profile.dailyCalorieTarget} kcal above target`
                : `${remaining} kcal remaining today`}
            </span>
            <span>Fiber {totals.fiberG}g · Na {totals.sodiumMg}mg</span>
          </div>
        </div>
      </section>

      {/* Full-width 4-column KPI strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#DFE6E3] rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#EEF2F0]">
        <button
          type="button"
          onClick={() => onNavigate('nutrition')}
          className="text-left p-5 hover:bg-[#F6F8F7] transition-colors lg:rounded-l-2xl"
        >
          <p className="text-xs font-medium text-[#4D5E59]">Calories Remaining</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {remaining.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#4D5E59] tabular-nums">{todayMeals.length} meal(s) logged</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('activity')}
          className="text-left p-5 hover:bg-[#F6F8F7] transition-colors border-l lg:border-l-0 border-[#EEF2F0]"
        >
          <p className="text-xs font-medium text-[#4D5E59]">Steps Today</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {todaySteps.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-[#4D5E59] tabular-nums">
            {stepPct}% of {profile.dailyStepTarget.toLocaleString()} goal
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('sleep')}
          className="text-left p-5 hover:bg-[#F6F8F7] transition-colors"
        >
          <p className="text-xs font-medium text-[#4D5E59]">Last Night Sleep</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {latestSleep ? formatDuration(latestSleep.durationMinutes) : '—'}
          </p>
          <p className="mt-1 text-xs text-[#4D5E59] tabular-nums">
            {latestSleep ? `Quality ${latestSleep.qualityScore} · Deep ${formatDuration(latestSleep.deepMinutes)}` : 'No session yet'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('goals')}
          className="text-left p-5 hover:bg-[#F6F8F7] transition-colors border-l lg:border-l-0 border-[#EEF2F0] lg:rounded-r-2xl"
        >
          <p className="text-xs font-medium text-[#4D5E59]">Current Weight</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0F1F1B] tabular-nums">
            {formatWeight(profile.weightKg, profile.unitSystem)}
          </p>
          <p className="mt-1 text-xs text-[#4D5E59] tabular-nums">
            Target {formatWeight(profile.targetWeightKg, profile.unitSystem)}
          </p>
        </button>
      </section>

      {/* Main two-column insight & meals section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Nutritional Summary */}
        <div className="lg:col-span-7 bg-white border border-[#DFE6E3] rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#0F1F1B]">Daily Nutritional Summary</h2>
              <p className="text-xs text-[#4D5E59] mt-0.5">
                Synthesized from your USDA-matched meals, steps, hydration, and sleep
              </p>
            </div>
            <button
              type="button"
              onClick={onGenerateSummary}
              disabled={summaryLoading}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl border border-[#DFE6E3] bg-white text-xs font-medium text-[#0F1F1B] hover:bg-[#EEF2F0] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {summaryLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#0F4C45]" aria-hidden="true" />
              )}
              {summary ? 'Refresh Summary' : 'Generate Summary'}
            </button>
          </div>

          {summaryError && (
            <div className="mt-4 rounded-xl bg-[#FBF2F1] border border-[#E7CFCB] px-4 py-3 text-sm text-[#8F352B]">
              {summaryError}
            </div>
          )}

          {summary ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm font-semibold text-[#0F4C45]">{summary.headline}</p>
              <p className="text-sm text-[#0F1F1B] leading-relaxed">{summary.overview}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#EEF2F0]">
                <div>
                  <h3 className="text-xs font-semibold text-[#0F1F1B] mb-2">What is going well</h3>
                  <ul className="space-y-1.5 text-xs text-[#4D5E59] leading-relaxed">
                    {summary.highlights.map((h, i) => (
                      <li key={i}>— {h}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#0F1F1B] mb-2">Focus for the rest of the day</h3>
                  <ul className="space-y-1.5 text-xs text-[#4D5E59] leading-relaxed">
                    {summary.gaps.map((g, i) => (
                      <li key={i}>— {g}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="pt-3 border-t border-[#EEF2F0]">
                <h3 className="text-xs font-semibold text-[#0F1F1B]">Suggested next meal</h3>
                <p className="mt-1 text-sm text-[#4D5E59] leading-relaxed">{summary.nextMealSuggestion}</p>
              </div>
            </div>
          ) : (
            <div className="mt-5 py-8 text-center border-t border-[#EEF2F0]">
              <p className="text-sm text-[#4D5E59]">
                Generate an AI summary to evaluate today&apos;s macro balance, fiber and sodium intake, and recovery alignment.
              </p>
              <button
                type="button"
                onClick={onGenerateSummary}
                disabled={summaryLoading}
                className="mt-4 inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] disabled:opacity-60 transition-colors"
              >
                {summaryLoading ? 'Summarizing...' : 'Generate Today’s Summary'}
              </button>
            </div>
          )}
        </div>

        {/* Weekly Step Consistency */}
        <div className="lg:col-span-5 bg-white border border-[#DFE6E3] rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F1F1B]">7-Day Step Consistency</h2>
              <p className="text-xs text-[#4D5E59] mt-0.5 tabular-nums">
                Goal {profile.dailyStepTarget.toLocaleString()} steps/day
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('activity')}
              className="text-xs font-medium text-[#0F4C45] hover:underline whitespace-nowrap"
            >
              Details
            </button>
          </div>

          <div className="mt-5 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" vertical={false} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#4D5E59', fontSize: 12 }}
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
                <Bar dataKey="steps" name="Steps" fill="#0F4C45" radius={[6, 6, 0, 0]} maxBarSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Today's Logged Meals */}
      <section className="bg-white border border-[#DFE6E3] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#EEF2F0] flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-[#0F1F1B]">Today&apos;s Meals</h2>
          <button
            type="button"
            onClick={() => onNavigate('nutrition')}
            className="text-xs font-medium text-[#0F4C45] hover:underline whitespace-nowrap"
          >
            Open Nutrition Log
          </button>
        </div>
        {todayMeals.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-[#4D5E59]">No meals logged yet for today.</p>
            <button
              type="button"
              onClick={onOpenPhotoModal}
              className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
            >
              Log First Meal
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F0]">
            {todayMeals.map((meal) => (
              <div key={meal.id} className="px-6 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0F1F1B] truncate">{meal.name}</p>
                  <p className="text-xs text-[#4D5E59] mt-0.5 capitalize tabular-nums">
                    {meal.mealType} · {meal.items.length} item(s) ·{' '}
                    {meal.source === 'photo_ai'
                      ? 'Photo AI + USDA'
                      : meal.source === 'usda_search'
                      ? 'USDA Search'
                      : 'Manual'}
                  </p>
                </div>
                <div className="text-right shrink-0 font-mono tabular-nums">
                  <p className="text-sm font-semibold text-[#0F1F1B]">{meal.calories} kcal</p>
                  <p className="text-[11px] text-[#4D5E59]">
                    P {meal.proteinG}g · C {meal.carbsG}g · F {meal.fatG}g
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
