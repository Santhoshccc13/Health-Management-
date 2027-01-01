import React, { useState } from 'react';
import { Loader2, Check, ArrowUpRight, Plus } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import type { GoalRecommendation, Sex, UnitSystem, UserProfile, WeightLog } from '../types/health';
import { formatShortDate, formatWeight } from '../lib/utils';

interface GoalsViewProps {
  profile: UserProfile;
  weightLogs: WeightLog[];
  recommendations: GoalRecommendation[];
  avgDailySteps: number;
  avgDailyCalories: number;
  avgSleepHours: number;
  suggestLoading: boolean;
  suggestError: string | null;
  onUpdateProfile: (next: UserProfile) => void;
  onLogWeight: (weightKg: number, notes?: string) => void;
  onRequestGoalSuggestion: () => void;
  onApplyRecommendation: (rec: GoalRecommendation) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  profile,
  weightLogs,
  recommendations,
  avgDailySteps,
  avgDailyCalories,
  avgSleepHours,
  suggestLoading,
  suggestError,
  onUpdateProfile,
  onLogWeight,
  onRequestGoalSuggestion,
  onApplyRecommendation,
}) => {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);
  const [newWeightInput, setNewWeightInput] = useState(String(profile.weightKg));
  const [weightNote, setWeightNote] = useState('');

  const latestRec = recommendations[0];

  const chartData = [...weightLogs]
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((w) => ({
      date: formatShortDate(w.dateKey),
      weight:
        profile.unitSystem === 'imperial'
          ? Math.round(w.weightKg * 2.20462 * 10) / 10
          : w.weightKg,
    }));

  const targetPlot =
    profile.unitSystem === 'imperial'
      ? Math.round(profile.targetWeightKg * 2.20462 * 10) / 10
      : profile.targetWeightKg;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(draft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleWeightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(newWeightInput);
    if (!Number.isFinite(val) || val < 25 || val > 500) return;
    const kg = profile.unitSystem === 'imperial' ? val / 2.20462 : val;
    onLogWeight(Math.round(kg * 10) / 10, weightNote.trim() || undefined);
    setWeightNote('');
  };

  const goalLabel = (g: 'loss' | 'maintain' | 'gain') =>
    g === 'loss' ? 'Weight Loss' : g === 'gain' ? 'Weight Gain' : 'Maintenance';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F1F1B]">Adaptive Weight Goals</h1>
          <p className="text-sm text-[#4D5E59] mt-0.5 tabular-nums">
            7-day average {avgDailySteps.toLocaleString()} steps/day · {avgDailyCalories.toLocaleString()} kcal/day · {avgSleepHours} hrs sleep
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestGoalSuggestion}
          disabled={suggestLoading}
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          {suggestLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          )}
          {suggestLoading ? 'Analyzing Progress...' : 'Suggest Goal Plan'}
        </button>
      </div>

      {suggestError && (
        <div className="rounded-xl bg-[#FBF2F1] border border-[#E7CFCB] px-4 py-3 text-sm text-[#8F352B]">
          {suggestError}
        </div>
      )}

      {/* AI Goal Recommendation Card */}
      {latestRec && (
        <section className="bg-white border border-[#0F4C45]/30 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#0F4C45]">Recommended strategy</p>
              <h2 className="mt-1 text-xl font-semibold text-[#0F1F1B]">
                {goalLabel(latestRec.recommendedGoal)} · {latestRec.dailyCalorieTarget.toLocaleString()} kcal / day
              </h2>
              <p className="mt-1 text-xs text-[#4D5E59] tabular-nums">
                Estimated BMR {latestRec.estimatedBmr} kcal · Step-adjusted TDEE {latestRec.estimatedTdee} kcal · Pace{' '}
                {latestRec.weeklyRateKg > 0 ? '+' : ''}
                {latestRec.weeklyRateKg} kg/week
              </p>
            </div>
            <button
              type="button"
              onClick={() => onApplyRecommendation(latestRec)}
              disabled={latestRec.applied}
              className={`inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                latestRec.applied
                  ? 'bg-[#EEF2F0] text-[#4D5E59] cursor-default'
                  : 'bg-[#0F4C45] text-white hover:bg-[#0A3A35]'
              }`}
            >
              {latestRec.applied && <Check className="w-4 h-4" />}
              {latestRec.applied ? 'Applied to Profile' : 'Apply Targets'}
            </button>
          </div>

          <p className="text-sm text-[#0F1F1B] leading-relaxed">{latestRec.summary}</p>

          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#EEF2F0] font-mono tabular-nums">
            <div>
              <p className="text-xs font-sans text-[#4D5E59]">Protein target</p>
              <p className="text-xl font-semibold text-[#0F4C45] mt-0.5">{latestRec.proteinG} g</p>
            </div>
            <div>
              <p className="text-xs font-sans text-[#4D5E59]">Carbohydrate target</p>
              <p className="text-xl font-semibold text-[#C87A19] mt-0.5">{latestRec.carbsG} g</p>
            </div>
            <div>
              <p className="text-xs font-sans text-[#4D5E59]">Fat target</p>
              <p className="text-xl font-semibold text-[#2E6A8E] mt-0.5">{latestRec.fatG} g</p>
            </div>
          </div>

          <div className="pt-4 border-t border-[#EEF2F0]">
            <h3 className="text-xs font-semibold text-[#0F1F1B] mb-2">Recommended actions</h3>
            <ul className="space-y-1.5 text-sm text-[#4D5E59] leading-relaxed">
              {latestRec.actions.map((action, idx) => (
                <li key={idx}>— {action}</li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Weight Trend + Check-in */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[#0F1F1B]">Weight Progress</h2>
              <p className="text-xs text-[#4D5E59] tabular-nums">
                Current {formatWeight(profile.weightKg, profile.unitSystem)} · Target{' '}
                {formatWeight(profile.targetWeightKg, profile.unitSystem)}
              </p>
            </div>
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EEF2F0" vertical={false} />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: '#4D5E59', fontSize: 11 }} />
                  <YAxis
                    domain={['auto', 'auto']}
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
                  <ReferenceLine y={targetPlot} stroke="#C87A19" strokeDasharray="4 4" />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    name={`Weight (${profile.unitSystem === 'imperial' ? 'lb' : 'kg'})`}
                    stroke="#0F4C45"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#0F4C45' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <form onSubmit={handleWeightSubmit} className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Log Today&apos;s Weight</h2>
            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              <input
                type="number"
                step="0.1"
                value={newWeightInput}
                onChange={(e) => setNewWeightInput(e.target.value)}
                className="w-full sm:w-36 min-h-[44px] px-3.5 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums focus:outline-none focus:border-[#0F4C45]"
                placeholder={profile.unitSystem === 'imperial' ? 'lb' : 'kg'}
              />
              <input
                type="text"
                value={weightNote}
                onChange={(e) => setWeightNote(e.target.value)}
                placeholder="Optional note (e.g., morning weigh-in)"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] text-sm focus:outline-none focus:border-[#0F4C45]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Save
              </button>
            </div>
          </form>
        </div>

        {/* Profile & Preferences Form */}
        <form onSubmit={handleSaveProfile} className="lg:col-span-5 bg-white border border-[#DFE6E3] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Biometrics &amp; Daily Targets</h2>
            <div className="flex p-0.5 rounded-lg bg-[#EEF2F0]">
              {(['metric', 'imperial'] as UnitSystem[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setDraft({ ...draft, unitSystem: u })}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize ${
                    draft.unitSystem === u ? 'bg-white text-[#0F1F1B] shadow-xs' : 'text-[#4D5E59]'
                  }`}
                >
                  {u === 'metric' ? 'kg/cm' : 'lb/mi'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-medium text-[#4D5E59]">
              Age
              <input
                type="number"
                min={13}
                max={120}
                value={draft.age}
                onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs font-medium text-[#4D5E59]">
              Biological Sex
              <select
                value={draft.sex}
                onChange={(e) => setDraft({ ...draft, sex: e.target.value as Sex })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] text-sm"
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="text-xs font-medium text-[#4D5E59]">
              Height (cm)
              <input
                type="number"
                min={100}
                max={250}
                value={draft.heightCm}
                onChange={(e) => setDraft({ ...draft, heightCm: Number(e.target.value) })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs font-medium text-[#4D5E59]">
              Target Weight (kg)
              <input
                type="number"
                step="0.1"
                min={25}
                max={300}
                value={draft.targetWeightKg}
                onChange={(e) => setDraft({ ...draft, targetWeightKg: Number(e.target.value) })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs font-medium text-[#4D5E59]">
              Daily Step Target
              <input
                type="number"
                step="500"
                min={1000}
                max={50000}
                value={draft.dailyStepTarget}
                onChange={(e) => setDraft({ ...draft, dailyStepTarget: Number(e.target.value) })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs font-medium text-[#4D5E59]">
              Sleep Target (hrs)
              <input
                type="number"
                step="0.5"
                min={4}
                max={12}
                value={draft.dailySleepTargetHours}
                onChange={(e) => setDraft({ ...draft, dailySleepTargetHours: Number(e.target.value) })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs font-medium text-[#4D5E59]">
              Stride Length (cm)
              <input
                type="number"
                min={40}
                max={120}
                value={draft.strideLengthCm}
                onChange={(e) => setDraft({ ...draft, strideLengthCm: Number(e.target.value) })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums"
              />
            </label>
            <label className="text-xs font-medium text-[#4D5E59]">
              Calorie Target
              <input
                type="number"
                step="50"
                min={1000}
                max={6000}
                value={draft.dailyCalorieTarget}
                onChange={(e) => setDraft({ ...draft, dailyCalorieTarget: Number(e.target.value) })}
                className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-sm tabular-nums"
              />
            </label>
          </div>

          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
          >
            {savedNotice ? 'Profile Saved' : 'Save Preferences'}
          </button>
        </form>
      </div>
    </div>
  );
};
