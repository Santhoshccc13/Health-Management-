import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Activity,
  Camera,
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  Target,
  Utensils,
} from 'lucide-react';
import {
  auth,
  deleteMealFromCloud,
  fetchDailyActivities,
  fetchDailySummary,
  fetchGoalRecommendations,
  fetchMeals,
  fetchSleepLogs,
  fetchUserProfile,
  fetchWeightLogs,
  markGoalRecApplied,
  saveDailySummaryToCloud,
  saveGoalRecToCloud,
  saveMealToCloud,
  saveSleepLogToCloud,
  saveWeightLogToCloud,
  signInWithGoogle,
  signOutUser,
  testConnection,
  upsertDailyActivity,
  upsertUserProfile,
} from './lib/firebase';
import {
  createDefaultProfile,
  loadLocalWorkspace,
  saveLocalWorkspace,
  type LocalWorkspace,
} from './lib/storage';
import { createId, getDateKey, offsetDateKey } from './lib/utils';
import { useStepTracker } from './hooks/useStepTracker';
import { useSleepMonitor } from './hooks/useSleepMonitor';
import type {
  AppSection,
  DailyActivity,
  DailySummary,
  GoalRecommendation,
  MealEntry,
  SleepLog,
  UserProfile,
  WeightLog,
} from './types/health';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { MealPhotoModal } from './components/MealPhotoModal';
import { OverviewView } from './components/OverviewView';
import { NutritionView } from './components/NutritionView';
import { ActivityView } from './components/ActivityView';
import { SleepView } from './components/SleepView';
import { GoalsView } from './components/GoalsView';

const NAV_ITEMS: Array<{ id: AppSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'nutrition', label: 'Nutrition', icon: Utensils },
  { id: 'activity', label: 'Activity', icon: Activity },
  { id: 'sleep', label: 'Sleep', icon: Moon },
  { id: 'goals', label: 'Goals', icon: Target },
];

function HealthPulseApp() {
  const todayKey = useMemo(() => getDateKey(), []);
  const [section, setSection] = useState<AppSection>('overview');
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [workspace, setWorkspace] = useState<LocalWorkspace>(() => loadLocalWorkspace());

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);

  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestError, setSuggestError] = useState<string | null>(null);

  const pendingActivitySyncRef = useRef<number | null>(null);
  const latestActivityRef = useRef<DailyActivity | null>(null);

  // Persist local workspace whenever state updates
  useEffect(() => {
    saveLocalWorkspace(workspace);
  }, [workspace]);

  // Verify Firestore connectivity on boot & subscribe to auth state
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setCloudNotice(null);
        return;
      }

      setCloudLoading(true);
      setCloudNotice(null);
      try {
        let profile = await fetchUserProfile(nextUser.uid);
        if (!profile) {
          const initial = createDefaultProfile(
            nextUser.uid,
            nextUser.displayName || 'HealthPulse Member',
            nextUser.email || ''
          );
          await upsertUserProfile(nextUser.uid, nextUser.email || '', initial);
          profile = initial;
        }
        const [meals, activities, sleepLogs, weightLogs, recommendations, todaySummary] =
          await Promise.all([
            fetchMeals(nextUser.uid),
            fetchDailyActivities(nextUser.uid),
            fetchSleepLogs(nextUser.uid),
            fetchWeightLogs(nextUser.uid),
            fetchGoalRecommendations(nextUser.uid),
            fetchDailySummary(nextUser.uid, todayKey),
          ]);

        setWorkspace((prev) => ({
          profile: profile || prev.profile,
          meals: meals.length > 0 ? meals : prev.meals.map((m) => ({ ...m, userId: nextUser.uid })),
          activities:
            activities.length > 0
              ? activities
              : prev.activities.map((a) => ({ ...a, userId: nextUser.uid })),
          sleepLogs:
            sleepLogs.length > 0
              ? sleepLogs
              : prev.sleepLogs.map((s) => ({ ...s, userId: nextUser.uid })),
          weightLogs:
            weightLogs.length > 0
              ? weightLogs
              : prev.weightLogs.map((w) => ({ ...w, userId: nextUser.uid })),
          recommendations,
          summaries: todaySummary ? { ...prev.summaries, [todayKey]: todaySummary } : prev.summaries,
        }));
      } catch (err) {
        setCloudNotice(
          err instanceof Error
            ? 'Cloud sync encountered an issue. Local records remain active.'
            : 'Cloud sync unavailable.'
        );
      } finally {
        setCloudLoading(false);
      }
    });
    return unsub;
  }, [todayKey]);

  const scheduleCloudActivitySync = useCallback(
    (act: DailyActivity) => {
      if (!user) return;
      latestActivityRef.current = act;
      if (pendingActivitySyncRef.current !== null) return;
      pendingActivitySyncRef.current = window.setTimeout(() => {
        pendingActivitySyncRef.current = null;
        const latest = latestActivityRef.current;
        if (latest && user) {
          void upsertDailyActivity(user.uid, latest).catch(() => undefined);
        }
      }, 5000);
    },
    [user]
  );

  const addSteps = useCallback(
    (count: number, mode: 'sensor' | 'manual') => {
      if (count <= 0) return;
      const hour = new Date().getHours();
      setWorkspace((prev) => {
        const existing = prev.activities.find((a) => a.dateKey === todayKey) ?? {
          userId: prev.profile.userId,
          dateKey: todayKey,
          steps: 0,
          distanceKm: 0,
          activeCalories: 0,
          activeMinutes: 0,
          waterMl: 0,
          hourlySteps: new Array(24).fill(0),
          trackingMode: mode,
          updatedAtMs: Date.now(),
        };
        const hourly = [...existing.hourlySteps];
        while (hourly.length < 24) hourly.push(0);
        hourly[hour] = (hourly[hour] || 0) + count;
        const nextSteps = existing.steps + count;
        const updated: DailyActivity = {
          ...existing,
          steps: nextSteps,
          distanceKm: Math.round(((nextSteps * prev.profile.strideLengthCm) / 100000) * 100) / 100,
          activeCalories: Math.round(nextSteps * 0.042),
          activeMinutes: Math.round(nextSteps / 105),
          hourlySteps: hourly,
          trackingMode: existing.trackingMode === mode ? mode : 'hybrid',
          updatedAtMs: Date.now(),
        };
        scheduleCloudActivitySync(updated);
        const others = prev.activities.filter((a) => a.dateKey !== todayKey);
        return { ...prev, activities: [updated, ...others] };
      });
    },
    [todayKey, scheduleCloudActivitySync]
  );

  const handleAdjustWater = useCallback(
    (deltaMl: number) => {
      setWorkspace((prev) => {
        const existing = prev.activities.find((a) => a.dateKey === todayKey) ?? {
          userId: prev.profile.userId,
          dateKey: todayKey,
          steps: 0,
          distanceKm: 0,
          activeCalories: 0,
          activeMinutes: 0,
          waterMl: 0,
          hourlySteps: new Array(24).fill(0),
          trackingMode: 'manual' as const,
          updatedAtMs: Date.now(),
        };
        const updated: DailyActivity = {
          ...existing,
          waterMl: Math.max(0, Math.min(15000, existing.waterMl + deltaMl)),
          updatedAtMs: Date.now(),
        };
        scheduleCloudActivitySync(updated);
        const others = prev.activities.filter((a) => a.dateKey !== todayKey);
        return { ...prev, activities: [updated, ...others] };
      });
    },
    [todayKey, scheduleCloudActivitySync]
  );

  const stepTracker = useStepTracker(
    useCallback((n: number) => addSteps(n, 'sensor'), [addSteps])
  );
  const sleepMonitor = useSleepMonitor(user?.uid || workspace.profile.userId);

  const handleAddMeal = useCallback(
    (meal: MealEntry) => {
      const scoped: MealEntry = {
        ...meal,
        userId: user?.uid || workspace.profile.userId,
      };
      setWorkspace((prev) => ({
        ...prev,
        meals: [scoped, ...prev.meals],
      }));
      if (user) {
        void saveMealToCloud(user.uid, scoped).catch(() => {
          setCloudNotice('Meal saved locally; cloud sync will retry after sign-in.');
        });
      }
    },
    [user, workspace.profile.userId]
  );

  const handleDeleteMeal = useCallback(
    (mealId: string) => {
      setWorkspace((prev) => ({
        ...prev,
        meals: prev.meals.filter((m) => m.id !== mealId),
      }));
      if (user && !mealId.startsWith('starter_')) {
        void deleteMealFromCloud(user.uid, mealId).catch(() => undefined);
      }
    },
    [user]
  );

  const handleSaveSleepLog = useCallback(
    (log: SleepLog) => {
      const scoped: SleepLog = {
        ...log,
        userId: user?.uid || workspace.profile.userId,
      };
      setWorkspace((prev) => ({
        ...prev,
        sleepLogs: [scoped, ...prev.sleepLogs].sort((a, b) => b.dateKey.localeCompare(a.dateKey)),
      }));
      if (user) {
        void saveSleepLogToCloud(user.uid, scoped).catch(() => undefined);
      }
    },
    [user, workspace.profile.userId]
  );

  const handleUpdateProfile = useCallback(
    (next: UserProfile) => {
      const scoped: UserProfile = {
        ...next,
        userId: user?.uid || next.userId,
        email: user?.email || next.email,
      };
      setWorkspace((prev) => ({ ...prev, profile: scoped }));
      if (user) {
        void upsertUserProfile(user.uid, user.email || '', scoped).catch(() => undefined);
      }
    },
    [user]
  );

  const handleLogWeight = useCallback(
    (weightKg: number, notes?: string) => {
      const entry: WeightLog = {
        id: createId('weight'),
        userId: user?.uid || workspace.profile.userId,
        dateKey: todayKey,
        weightKg,
        notes,
        createdAtMs: Date.now(),
      };
      setWorkspace((prev) => ({
        ...prev,
        profile: { ...prev.profile, weightKg },
        weightLogs: [entry, ...prev.weightLogs],
      }));
      if (user) {
        void saveWeightLogToCloud(user.uid, entry).catch(() => undefined);
        void upsertUserProfile(user.uid, user.email || '', {
          ...workspace.profile,
          weightKg,
        }).catch(() => undefined);
      }
    },
    [user, todayKey, workspace.profile]
  );

  const todayMeals = useMemo(
    () => workspace.meals.filter((m) => m.dateKey === todayKey),
    [workspace.meals, todayKey]
  );

  const activeDateMeals = useMemo(
    () => workspace.meals.filter((m) => m.dateKey === selectedDate),
    [workspace.meals, selectedDate]
  );

  const avgDailySteps = useMemo(() => {
    const last7 = workspace.activities.slice(0, 7);
    if (last7.length === 0) return 0;
    return Math.round(last7.reduce((sum, a) => sum + a.steps, 0) / last7.length);
  }, [workspace.activities]);

  const avgSleepHours = useMemo(() => {
    const last7 = workspace.sleepLogs.slice(0, 7);
    if (last7.length === 0) return 7.0;
    const avgMin = last7.reduce((sum, s) => sum + s.durationMinutes, 0) / last7.length;
    return Math.round((avgMin / 60) * 10) / 10;
  }, [workspace.sleepLogs]);

  const avgDailyCalories = useMemo(() => {
    const recentKeys = new Set([0, 1, 2, 3, 4, 5, 6].map((d) => offsetDateKey(d)));
    const byDate = new Map<string, number>();
    workspace.meals.forEach((m) => {
      if (recentKeys.has(m.dateKey)) {
        byDate.set(m.dateKey, (byDate.get(m.dateKey) || 0) + m.calories);
      }
    });
    if (byDate.size === 0) return workspace.profile.dailyCalorieTarget;
    let sum = 0;
    byDate.forEach((v) => {
      sum += v;
    });
    return Math.round(sum / byDate.size);
  }, [workspace.meals, workspace.profile.dailyCalorieTarget]);

  const handleGenerateSummary = useCallback(
    async (dateKey: string) => {
      setSummaryLoading(true);
      setSummaryError(null);
      try {
        const mealsForDay = workspace.meals.filter((m) => m.dateKey === dateKey);
        const act = workspace.activities.find((a) => a.dateKey === dateKey);
        const sleep = workspace.sleepLogs.find((s) => s.dateKey === dateKey) ?? workspace.sleepLogs[0];
        const res = await fetch('/api/nutrition/summary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dateKey,
            goalType: workspace.profile.goalType,
            calorieTarget: workspace.profile.dailyCalorieTarget,
            proteinTargetG: workspace.profile.dailyProteinTargetG,
            carbsTargetG: workspace.profile.dailyCarbsTargetG,
            fatTargetG: workspace.profile.dailyFatTargetG,
            steps: act?.steps ?? 0,
            stepTarget: workspace.profile.dailyStepTarget,
            waterMl: act?.waterMl ?? 0,
            sleepMinutes: sleep?.durationMinutes ?? 0,
            meals: mealsForDay.map((m) => ({
              name: m.name,
              mealType: m.mealType,
              calories: m.calories,
              proteinG: m.proteinG,
              carbsG: m.carbsG,
              fatG: m.fatG,
              fiberG: m.fiberG,
              sugarG: m.sugarG,
              sodiumMg: m.sodiumMg,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setSummaryError(data.error || 'Could not generate daily nutritional summary.');
          return;
        }
        const summary: DailySummary = {
          userId: user?.uid || workspace.profile.userId,
          dateKey,
          headline: data.headline,
          overview: data.overview,
          highlights: data.highlights || [],
          gaps: data.gaps || [],
          nextMealSuggestion: data.nextMealSuggestion,
          updatedAtMs: Date.now(),
        };
        setWorkspace((prev) => ({
          ...prev,
          summaries: { ...prev.summaries, [dateKey]: summary },
        }));
        if (user) {
          void saveDailySummaryToCloud(user.uid, summary).catch(() => undefined);
        }
      } catch {
        setSummaryError('Network error generating daily summary.');
      } finally {
        setSummaryLoading(false);
      }
    },
    [workspace, user]
  );

  const handleRequestGoalSuggestion = useCallback(async () => {
    setSuggestLoading(true);
    setSuggestError(null);
    try {
      const res = await fetch('/api/goals/suggest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          age: workspace.profile.age,
          sex: workspace.profile.sex,
          heightCm: workspace.profile.heightCm,
          weightKg: workspace.profile.weightKg,
          targetWeightKg: workspace.profile.targetWeightKg,
          currentGoal: workspace.profile.goalType,
          avgDailySteps,
          avgDailyCalories,
          avgSleepHours,
          weightHistory: workspace.weightLogs.slice(0, 20).map((w) => ({
            dateKey: w.dateKey,
            weightKg: w.weightKg,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSuggestError(data.error || 'Could not generate weight goal recommendation.');
        return;
      }
      const rec: GoalRecommendation = {
        id: createId('goalrec'),
        userId: user?.uid || workspace.profile.userId,
        recommendedGoal: data.recommendedGoal,
        dailyCalorieTarget: data.dailyCalorieTarget,
        proteinG: data.proteinG,
        carbsG: data.carbsG,
        fatG: data.fatG,
        weeklyRateKg: data.weeklyRateKg,
        estimatedBmr: data.estimatedBmr,
        estimatedTdee: data.estimatedTdee,
        summary: data.summary,
        actions: data.actions || [],
        applied: false,
        createdAtMs: Date.now(),
      };
      setWorkspace((prev) => ({
        ...prev,
        recommendations: [rec, ...prev.recommendations],
      }));
      if (user) {
        void saveGoalRecToCloud(user.uid, rec).catch(() => undefined);
      }
    } catch {
      setSuggestError('Network error generating weight goal recommendation.');
    } finally {
      setSuggestLoading(false);
    }
  }, [workspace, avgDailySteps, avgDailyCalories, avgSleepHours, user]);

  const handleApplyRecommendation = useCallback(
    (rec: GoalRecommendation) => {
      const updatedProfile: UserProfile = {
        ...workspace.profile,
        goalType: rec.recommendedGoal,
        dailyCalorieTarget: rec.dailyCalorieTarget,
        dailyProteinTargetG: rec.proteinG,
        dailyCarbsTargetG: rec.carbsG,
        dailyFatTargetG: rec.fatG,
      };
      setWorkspace((prev) => ({
        ...prev,
        profile: updatedProfile,
        recommendations: prev.recommendations.map((r) =>
          r.id === rec.id ? { ...r, applied: true } : r
        ),
      }));
      if (user) {
        void upsertUserProfile(user.uid, user.email || '', updatedProfile).catch(() => undefined);
        void markGoalRecApplied(user.uid, rec.id).catch(() => undefined);
      }
    },
    [workspace.profile, user]
  );

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch (err) {
      setCloudNotice(err instanceof Error ? err.message : 'Sign-in was cancelled.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#0F1F1B] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#DFE6E3] z-30">
        <div className="h-16 px-6 flex items-center gap-2.5 border-b border-[#EEF2F0]">
          <img
            src="/icon.svg"
            alt="HealthPulse emblem"
            className="w-7 h-7 rounded-lg shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-[#0F1F1B] whitespace-nowrap">
            HealthPulse
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`w-full flex items-center gap-3 min-h-[44px] px-3.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E6F0EE] text-[#0F4C45]'
                    : 'text-[#4D5E59] hover:bg-[#F6F8F7] hover:text-[#0F1F1B]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 space-y-2.5 border-t border-[#EEF2F0]">
          <button
            type="button"
            onClick={() => setPhotoModalOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            Log Meal Photo
          </button>

          <PWAInstallButton />

          {authReady && (
            <div className="pt-2">
              {user ? (
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#0F1F1B] truncate">
                      {user.displayName || 'Member'}
                    </p>
                    <p className="text-[11px] text-[#4D5E59] truncate">
                      {cloudLoading ? 'Syncing...' : 'Cloud synced'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void signOutUser()}
                    className="p-2 rounded-lg text-[#4D5E59] hover:bg-[#EEF2F0] hover:text-[#0F1F1B] transition-colors"
                    aria-label="Sign out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[40px] px-3 rounded-xl border border-[#DFE6E3] bg-white text-xs font-medium text-[#0F1F1B] hover:bg-[#EEF2F0] transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#0F4C45]" aria-hidden="true" />
                  Sign in with Google
                </button>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Mobile Top Bar (compact <= 52px) */}
        <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-white/95 backdrop-blur-md border-b border-[#DFE6E3] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <img src="/icon.svg" alt="HealthPulse" className="w-6 h-6 rounded-md shrink-0" />
            <span className="font-display text-base font-bold tracking-tight text-[#0F1F1B] whitespace-nowrap">
              HealthPulse
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!user && authReady && (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="min-h-[36px] px-3 rounded-lg border border-[#DFE6E3] text-xs font-medium text-[#0F1F1B] whitespace-nowrap"
              >
                Sign in
              </button>
            )}
            <button
              type="button"
              onClick={() => setPhotoModalOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-lg bg-[#0F4C45] text-white text-xs font-medium whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              Log Meal
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {cloudNotice && (
            <div className="mb-5 rounded-xl bg-[#FBF6EE] border border-[#E7D8BE] px-4 py-2.5 text-xs text-[#7A5114]">
              {cloudNotice}
            </div>
          )}

          {section === 'overview' && (
            <OverviewView
              profile={workspace.profile}
              todayKey={todayKey}
              todayMeals={todayMeals}
              activities={workspace.activities}
              sleepLogs={workspace.sleepLogs}
              summary={workspace.summaries[todayKey] ?? null}
              summaryLoading={summaryLoading}
              summaryError={summaryError}
              stepTrackingActive={stepTracker.isTracking}
              sleepMonitoringActive={sleepMonitor.isMonitoring}
              onGenerateSummary={() => void handleGenerateSummary(todayKey)}
              onOpenPhotoModal={() => setPhotoModalOpen(true)}
              onNavigate={setSection}
            />
          )}

          {section === 'nutrition' && (
            <NutritionView
              profile={workspace.profile}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              meals={workspace.meals}
              summary={workspace.summaries[selectedDate] ?? null}
              summaryLoading={summaryLoading}
              summaryError={summaryError}
              onGenerateSummary={() => void handleGenerateSummary(selectedDate)}
              onOpenPhotoModal={() => setPhotoModalOpen(true)}
              onAddMeal={handleAddMeal}
              onDeleteMeal={handleDeleteMeal}
            />
          )}

          {section === 'activity' && (
            <ActivityView
              profile={workspace.profile}
              todayKey={todayKey}
              activities={workspace.activities}
              stepTracker={stepTracker}
              onAddManualSteps={(steps) => addSteps(steps, 'manual')}
              onAdjustWater={handleAdjustWater}
            />
          )}

          {section === 'sleep' && (
            <SleepView
              profile={workspace.profile}
              sleepLogs={workspace.sleepLogs}
              monitor={sleepMonitor}
              onSaveSleepLog={handleSaveSleepLog}
            />
          )}

          {section === 'goals' && (
            <GoalsView
              profile={workspace.profile}
              weightLogs={workspace.weightLogs}
              recommendations={workspace.recommendations}
              avgDailySteps={avgDailySteps}
              avgDailyCalories={avgDailyCalories}
              avgSleepHours={avgSleepHours}
              suggestLoading={suggestLoading}
              suggestError={suggestError}
              onUpdateProfile={handleUpdateProfile}
              onLogWeight={handleLogWeight}
              onRequestGoalSuggestion={() => void handleRequestGoalSuggestion()}
              onApplyRecommendation={handleApplyRecommendation}
            />
          )}

          <p className="mt-10 text-xs text-[#7A8A85]">
            HealthPulse provides wellness tracking and USDA-referenced nutrition estimates for informational purposes. Consult a qualified healthcare professional before making medical dietary changes.
          </p>
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (<= 64px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DFE6E3] grid grid-cols-5 pb-safe"
      >
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`flex flex-col items-center justify-center min-h-[56px] gap-1 transition-colors ${
                active ? 'text-[#0F4C45]' : 'text-[#4D5E59]'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[10px] font-medium whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>

      <MealPhotoModal
        open={photoModalOpen}
        dateKey={section === 'nutrition' ? selectedDate : todayKey}
        userId={user?.uid || workspace.profile.userId}
        onClose={() => setPhotoModalOpen(false)}
        onSaveMeal={handleAddMeal}
      />

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <HealthPulseApp />
    </ErrorBoundary>
  );
}
