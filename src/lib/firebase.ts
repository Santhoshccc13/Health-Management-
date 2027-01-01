import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  UserProfile,
  MealEntry,
  DailyActivity,
  SleepLog,
  WeightLog,
  GoalRecommendation,
  DailySummary,
} from '../types/health';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // A permission denied response still confirms live server connectivity.
    return true;
  }
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(Math.max(n, min), max);
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  return Date.now();
}

function cleanStr(val: string | undefined, maxLen: number, fallback = ''): string {
  return (val ?? fallback).trim().slice(0, maxLen);
}

function sanitizeProfilePayload(uid: string, email: string, p: UserProfile) {
  return {
    userId: uid,
    displayName: cleanStr(p.displayName, 100, 'Member'),
    email: cleanStr(email || p.email, 160, 'member@healthpulse.app'),
    age: Math.round(clamp(p.age, 13, 120)),
    sex: p.sex === 'male' || p.sex === 'female' ? p.sex : 'other',
    heightCm: clamp(Math.round(p.heightCm * 10) / 10, 100, 250),
    weightKg: clamp(Math.round(p.weightKg * 10) / 10, 25, 300),
    targetWeightKg: clamp(Math.round(p.targetWeightKg * 10) / 10, 25, 300),
    goalType: p.goalType === 'loss' || p.goalType === 'gain' ? p.goalType : 'maintain',
    dailyCalorieTarget: Math.round(clamp(p.dailyCalorieTarget, 1000, 6000)),
    dailyProteinTargetG: Math.round(clamp(p.dailyProteinTargetG, 20, 400)),
    dailyCarbsTargetG: Math.round(clamp(p.dailyCarbsTargetG, 20, 800)),
    dailyFatTargetG: Math.round(clamp(p.dailyFatTargetG, 15, 300)),
    dailyStepTarget: Math.round(clamp(p.dailyStepTarget, 1000, 50000)),
    dailySleepTargetHours: clamp(Math.round(p.dailySleepTargetHours * 10) / 10, 4, 12),
    strideLengthCm: Math.round(clamp(p.strideLengthCm, 40, 120)),
    unitSystem: p.unitSystem === 'imperial' ? 'imperial' : 'metric',
  };
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      userId: d.userId,
      displayName: d.displayName,
      email: d.email,
      age: d.age,
      sex: d.sex,
      heightCm: d.heightCm,
      weightKg: d.weightKg,
      targetWeightKg: d.targetWeightKg,
      goalType: d.goalType,
      dailyCalorieTarget: d.dailyCalorieTarget,
      dailyProteinTargetG: d.dailyProteinTargetG,
      dailyCarbsTargetG: d.dailyCarbsTargetG,
      dailyFatTargetG: d.dailyFatTargetG,
      dailyStepTarget: d.dailyStepTarget,
      dailySleepTargetHours: d.dailySleepTargetHours,
      strideLengthCm: d.strideLengthCm,
      unitSystem: d.unitSystem,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function upsertUserProfile(uid: string, email: string, profile: UserProfile): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const payload = sanitizeProfilePayload(uid, email, profile);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { userId: _u, email: _e, ...mutableFields } = payload;
      await updateDoc(ref, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchMeals(uid: string): Promise<MealEntry[]> {
  const path = `users/${uid}/meals`;
  try {
    const q = query(
      collection(db, 'users', uid, 'meals'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        userId: d.userId,
        dateKey: d.dateKey,
        name: d.name,
        mealType: d.mealType,
        source: d.source,
        calories: d.calories,
        proteinG: d.proteinG,
        carbsG: d.carbsG,
        fatG: d.fatG,
        fiberG: d.fiberG,
        sugarG: d.sugarG,
        sodiumMg: d.sodiumMg,
        items: Array.isArray(d.items) ? d.items : [],
        notes: d.notes,
        createdAtMs: toMillis(d.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMealToCloud(uid: string, meal: MealEntry): Promise<void> {
  const path = `users/${uid}/meals/${meal.id}`;
  try {
    const safeItems = meal.items.slice(0, 20).map((item) => ({
      name: cleanStr(item.name, 100, 'Food item'),
      fdcId: typeof item.fdcId === 'number' ? item.fdcId : null,
      usdaDescription: cleanStr(item.usdaDescription, 140, item.name),
      matchSource: item.matchSource,
      portionGrams: Math.round(clamp(item.portionGrams, 1, 5000)),
      portionLabel: cleanStr(item.portionLabel, 60, `${item.portionGrams} g`),
      calories: Math.round(clamp(item.calories, 0, 6000)),
      proteinG: Math.round(clamp(item.proteinG, 0, 500) * 10) / 10,
      carbsG: Math.round(clamp(item.carbsG, 0, 800) * 10) / 10,
      fatG: Math.round(clamp(item.fatG, 0, 400) * 10) / 10,
      fiberG: Math.round(clamp(item.fiberG, 0, 200) * 10) / 10,
      sugarG: Math.round(clamp(item.sugarG, 0, 500) * 10) / 10,
      sodiumMg: Math.round(clamp(item.sodiumMg, 0, 15000)),
      ...(item.confidence ? { confidence: item.confidence } : {}),
    }));

    const payload: Record<string, unknown> = {
      userId: uid,
      dateKey: meal.dateKey,
      name: cleanStr(meal.name, 140, 'Meal'),
      mealType: meal.mealType,
      source: meal.source,
      calories: Math.round(clamp(meal.calories, 0, 6000)),
      proteinG: Math.round(clamp(meal.proteinG, 0, 500) * 10) / 10,
      carbsG: Math.round(clamp(meal.carbsG, 0, 800) * 10) / 10,
      fatG: Math.round(clamp(meal.fatG, 0, 400) * 10) / 10,
      fiberG: Math.round(clamp(meal.fiberG, 0, 200) * 10) / 10,
      sugarG: Math.round(clamp(meal.sugarG, 0, 500) * 10) / 10,
      sodiumMg: Math.round(clamp(meal.sodiumMg, 0, 15000)),
      items: safeItems,
      createdAt: serverTimestamp(),
    };
    if (meal.notes) {
      payload.notes = cleanStr(meal.notes, 500);
    }

    await setDoc(doc(db, 'users', uid, 'meals', meal.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteMealFromCloud(uid: string, mealId: string): Promise<void> {
  const path = `users/${uid}/meals/${mealId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'meals', mealId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchDailyActivities(uid: string): Promise<DailyActivity[]> {
  const path = `users/${uid}/dailyActivity`;
  try {
    const q = query(
      collection(db, 'users', uid, 'dailyActivity'),
      where('userId', '==', uid),
      orderBy('dateKey', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        userId: d.userId,
        dateKey: d.dateKey,
        steps: d.steps,
        distanceKm: d.distanceKm,
        activeCalories: d.activeCalories,
        activeMinutes: d.activeMinutes,
        waterMl: d.waterMl,
        hourlySteps: Array.isArray(d.hourlySteps) ? d.hourlySteps : new Array(24).fill(0),
        trackingMode: d.trackingMode,
        updatedAtMs: toMillis(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function upsertDailyActivity(uid: string, act: DailyActivity): Promise<void> {
  const path = `users/${uid}/dailyActivity/${act.dateKey}`;
  const ref = doc(db, 'users', uid, 'dailyActivity', act.dateKey);
  const hourly = (act.hourlySteps || []).slice(0, 24).map((n) => Math.max(0, Math.round(n)));
  while (hourly.length < 24) hourly.push(0);

  const mutable = {
    steps: Math.round(clamp(act.steps, 0, 150000)),
    distanceKm: Math.round(clamp(act.distanceKm, 0, 200) * 100) / 100,
    activeCalories: Math.round(clamp(act.activeCalories, 0, 10000)),
    activeMinutes: Math.round(clamp(act.activeMinutes, 0, 1440)),
    waterMl: Math.round(clamp(act.waterMl, 0, 15000)),
    hourlySteps: hourly,
    trackingMode: act.trackingMode,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        dateKey: act.dateKey,
        ...mutable,
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchSleepLogs(uid: string): Promise<SleepLog[]> {
  const path = `users/${uid}/sleepLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sleepLogs'),
      where('userId', '==', uid),
      orderBy('dateKey', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        userId: d.userId,
        dateKey: d.dateKey,
        startTimeIso: d.startTimeIso,
        endTimeIso: d.endTimeIso,
        durationMinutes: d.durationMinutes,
        deepMinutes: d.deepMinutes,
        remMinutes: d.remMinutes,
        lightMinutes: d.lightMinutes,
        awakeMinutes: d.awakeMinutes,
        qualityScore: d.qualityScore,
        source: d.source,
        notes: d.notes,
        createdAtMs: toMillis(d.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSleepLogToCloud(uid: string, log: SleepLog): Promise<void> {
  const path = `users/${uid}/sleepLogs/${log.id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      dateKey: log.dateKey,
      startTimeIso: cleanStr(log.startTimeIso, 40),
      endTimeIso: cleanStr(log.endTimeIso, 40),
      durationMinutes: Math.round(clamp(log.durationMinutes, 15, 1440)),
      deepMinutes: Math.round(clamp(log.deepMinutes, 0, 1440)),
      remMinutes: Math.round(clamp(log.remMinutes, 0, 1440)),
      lightMinutes: Math.round(clamp(log.lightMinutes, 0, 1440)),
      awakeMinutes: Math.round(clamp(log.awakeMinutes, 0, 720)),
      qualityScore: Math.round(clamp(log.qualityScore, 0, 100)),
      source: log.source,
      createdAt: serverTimestamp(),
    };
    if (log.notes) payload.notes = cleanStr(log.notes, 300);
    await setDoc(doc(db, 'users', uid, 'sleepLogs', log.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchWeightLogs(uid: string): Promise<WeightLog[]> {
  const path = `users/${uid}/weightLogs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'weightLogs'),
      where('userId', '==', uid),
      orderBy('dateKey', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        userId: d.userId,
        dateKey: d.dateKey,
        weightKg: d.weightKg,
        notes: d.notes,
        createdAtMs: toMillis(d.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveWeightLogToCloud(uid: string, entry: WeightLog): Promise<void> {
  const path = `users/${uid}/weightLogs/${entry.id}`;
  try {
    const payload: Record<string, unknown> = {
      userId: uid,
      dateKey: entry.dateKey,
      weightKg: Math.round(clamp(entry.weightKg, 25, 300) * 10) / 10,
      createdAt: serverTimestamp(),
    };
    if (entry.notes) payload.notes = cleanStr(entry.notes, 200);
    await setDoc(doc(db, 'users', uid, 'weightLogs', entry.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function fetchGoalRecommendations(uid: string): Promise<GoalRecommendation[]> {
  const path = `users/${uid}/goalRecommendations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'goalRecommendations'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((dSnap) => {
      const d = dSnap.data();
      return {
        id: dSnap.id,
        userId: d.userId,
        recommendedGoal: d.recommendedGoal,
        dailyCalorieTarget: d.dailyCalorieTarget,
        proteinG: d.proteinG,
        carbsG: d.carbsG,
        fatG: d.fatG,
        weeklyRateKg: d.weeklyRateKg,
        estimatedBmr: d.estimatedBmr,
        estimatedTdee: d.estimatedTdee,
        summary: d.summary,
        actions: Array.isArray(d.actions) ? d.actions : [],
        applied: Boolean(d.applied),
        createdAtMs: toMillis(d.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveGoalRecToCloud(uid: string, rec: GoalRecommendation): Promise<void> {
  const path = `users/${uid}/goalRecommendations/${rec.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'goalRecommendations', rec.id), {
      userId: uid,
      recommendedGoal: rec.recommendedGoal,
      dailyCalorieTarget: Math.round(clamp(rec.dailyCalorieTarget, 1000, 6000)),
      proteinG: Math.round(clamp(rec.proteinG, 20, 400)),
      carbsG: Math.round(clamp(rec.carbsG, 20, 800)),
      fatG: Math.round(clamp(rec.fatG, 15, 300)),
      weeklyRateKg: clamp(rec.weeklyRateKg, -1.5, 1.5),
      estimatedBmr: Math.round(clamp(rec.estimatedBmr, 800, 4000)),
      estimatedTdee: Math.round(clamp(rec.estimatedTdee, 1000, 7000)),
      summary: cleanStr(rec.summary, 1000),
      actions: rec.actions.slice(0, 8).map((a) => cleanStr(a, 240)),
      applied: Boolean(rec.applied),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markGoalRecApplied(uid: string, recId: string): Promise<void> {
  const path = `users/${uid}/goalRecommendations/${recId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'goalRecommendations', recId), { applied: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchDailySummary(uid: string, dateKey: string): Promise<DailySummary | null> {
  const path = `users/${uid}/dailySummaries/${dateKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'dailySummaries', dateKey));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      userId: d.userId,
      dateKey: d.dateKey,
      headline: d.headline,
      overview: d.overview,
      highlights: Array.isArray(d.highlights) ? d.highlights : [],
      gaps: Array.isArray(d.gaps) ? d.gaps : [],
      nextMealSuggestion: d.nextMealSuggestion,
      updatedAtMs: toMillis(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveDailySummaryToCloud(uid: string, s: DailySummary): Promise<void> {
  const path = `users/${uid}/dailySummaries/${s.dateKey}`;
  const ref = doc(db, 'users', uid, 'dailySummaries', s.dateKey);
  const mutable = {
    headline: cleanStr(s.headline, 200),
    overview: cleanStr(s.overview, 1200),
    highlights: s.highlights.slice(0, 8).map((x) => cleanStr(x, 220)),
    gaps: s.gaps.slice(0, 8).map((x) => cleanStr(x, 220)),
    nextMealSuggestion: cleanStr(s.nextMealSuggestion, 500),
    updatedAt: serverTimestamp(),
  };
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        userId: uid,
        dateKey: s.dateKey,
        ...mutable,
      });
    } else {
      await updateDoc(ref, mutable);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
