import type {
  UserProfile,
  MealEntry,
  DailyActivity,
  SleepLog,
  WeightLog,
  GoalRecommendation,
  DailySummary,
} from '../types/health';
import { getDateKey, offsetDateKey } from './utils';

const STORAGE_KEY = 'healthpulse_workspace_v1';

export interface LocalWorkspace {
  profile: UserProfile;
  meals: MealEntry[];
  activities: DailyActivity[];
  sleepLogs: SleepLog[];
  weightLogs: WeightLog[];
  recommendations: GoalRecommendation[];
  summaries: Record<string, DailySummary>;
}

export function createDefaultProfile(userId = 'local_user', displayName = 'HealthPulse Member', email = ''): UserProfile {
  return {
    userId,
    displayName,
    email,
    age: 29,
    sex: 'female',
    heightCm: 168,
    weightKg: 66.4,
    targetWeightKg: 62.5,
    goalType: 'loss',
    dailyCalorieTarget: 1850,
    dailyProteinTargetG: 120,
    dailyCarbsTargetG: 195,
    dailyFatTargetG: 62,
    dailyStepTarget: 9000,
    dailySleepTargetHours: 7.5,
    strideLengthCm: 72,
    unitSystem: 'metric',
  };
}

export function createStarterWorkspace(): LocalWorkspace {
  const today = getDateKey();
  const profile = createDefaultProfile();

  const hourlyToday = [
    0, 0, 0, 0, 0, 0, 140, 620, 1180, 740, 520, 890, 1020, 480, 390, 640, 290, 0, 0, 0, 0, 0, 0, 0,
  ];
  const todaySteps = hourlyToday.reduce((a, b) => a + b, 0);

  const activities: DailyActivity[] = [
    {
      userId: 'local_user',
      dateKey: today,
      steps: todaySteps,
      distanceKm: Math.round(((todaySteps * profile.strideLengthCm) / 100000) * 100) / 100,
      activeCalories: Math.round(todaySteps * 0.042),
      activeMinutes: Math.round(todaySteps / 105),
      waterMl: 1500,
      hourlySteps: hourlyToday,
      trackingMode: 'hybrid',
      updatedAtMs: Date.now(),
    },
    ...[1, 2, 3, 4, 5, 6].map((dAgo, idx) => {
      const counts = [8420, 10310, 6890, 9540, 7820, 11140];
      const s = counts[idx];
      return {
        userId: 'local_user',
        dateKey: offsetDateKey(dAgo),
        steps: s,
        distanceKm: Math.round(((s * profile.strideLengthCm) / 100000) * 100) / 100,
        activeCalories: Math.round(s * 0.042),
        activeMinutes: Math.round(s / 105),
        waterMl: 1800 + (idx % 3) * 250,
        hourlySteps: new Array(24).fill(Math.round(s / 14)),
        trackingMode: 'sensor' as const,
        updatedAtMs: Date.now() - dAgo * 86400000,
      };
    }),
  ];

  const meals: MealEntry[] = [
    {
      id: 'starter_meal_1',
      userId: 'local_user',
      dateKey: today,
      name: 'Steel-Cut Oatmeal with Berries & Walnuts',
      mealType: 'breakfast',
      source: 'photo_ai',
      calories: 448,
      proteinG: 13.8,
      carbsG: 67.2,
      fatG: 15.1,
      fiberG: 10.4,
      sugarG: 18.6,
      sodiumMg: 14,
      notes: 'Estimated from morning bowl photo and matched with USDA SR Legacy records.',
      items: [
        {
          name: 'Cooked steel-cut oats',
          fdcId: 173905,
          usdaDescription: 'Cereals, oats, regular and quick, unenriched, cooked with water',
          matchSource: 'usda_fdc',
          portionGrams: 220,
          portionLabel: '1 cup cooked',
          calories: 156,
          proteinG: 5.5,
          carbsG: 26.4,
          fatG: 3.1,
          fiberG: 3.7,
          sugarG: 0.4,
          sodiumMg: 9,
          confidence: 'high',
        },
        {
          name: 'Fresh blueberries',
          fdcId: 171711,
          usdaDescription: 'Blueberries, raw',
          matchSource: 'usda_fdc',
          portionGrams: 75,
          portionLabel: '1/2 cup',
          calories: 43,
          proteinG: 0.6,
          carbsG: 10.9,
          fatG: 0.2,
          fiberG: 1.8,
          sugarG: 7.5,
          sodiumMg: 1,
          confidence: 'high',
        },
        {
          name: 'Sliced banana',
          fdcId: 173944,
          usdaDescription: 'Bananas, raw',
          matchSource: 'usda_fdc',
          portionGrams: 80,
          portionLabel: '1 small banana',
          calories: 71,
          proteinG: 0.9,
          carbsG: 18.2,
          fatG: 0.3,
          fiberG: 2.1,
          sugarG: 9.8,
          sodiumMg: 1,
          confidence: 'high',
        },
        {
          name: 'Walnuts & chia seeds',
          fdcId: 170187,
          usdaDescription: 'Nuts, walnuts, english',
          matchSource: 'usda_fdc',
          portionGrams: 28,
          portionLabel: '1 oz combined',
          calories: 178,
          proteinG: 6.8,
          carbsG: 11.7,
          fatG: 11.5,
          fiberG: 2.8,
          sugarG: 0.9,
          sodiumMg: 3,
          confidence: 'medium',
        },
      ],
      createdAtMs: Date.now() - 4 * 3600000,
    },
    {
      id: 'starter_meal_2',
      userId: 'local_user',
      dateKey: today,
      name: 'Mediterranean Herb Chicken Plate',
      mealType: 'lunch',
      source: 'photo_ai',
      calories: 592,
      proteinG: 48.6,
      carbsG: 46.8,
      fatG: 23.4,
      fiberG: 8.2,
      sugarG: 6.4,
      sodiumMg: 620,
      notes: 'Matched protein, hummus, vegetables, and whole wheat pita to USDA FoodData Central.',
      items: [
        {
          name: 'Grilled chicken breast',
          fdcId: 171477,
          usdaDescription: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
          matchSource: 'usda_fdc',
          portionGrams: 145,
          portionLabel: '5 oz cooked',
          calories: 239,
          proteinG: 44.9,
          carbsG: 0,
          fatG: 5.2,
          fiberG: 0,
          sugarG: 0,
          sodiumMg: 107,
          confidence: 'high',
        },
        {
          name: 'Hummus with olive oil',
          fdcId: 174289,
          usdaDescription: 'Hummus, commercial',
          matchSource: 'usda_fdc',
          portionGrams: 60,
          portionLabel: '4 tbsp',
          calories: 132,
          proteinG: 4.5,
          carbsG: 11.1,
          fatG: 8.1,
          fiberG: 3.2,
          sugarG: 0.4,
          sodiumMg: 265,
          confidence: 'high',
        },
        {
          name: 'Whole wheat pita & salad',
          fdcId: 172800,
          usdaDescription: 'Bread, pita, whole-wheat',
          matchSource: 'usda_fdc',
          portionGrams: 165,
          portionLabel: '1 pita + 1 cup salad',
          calories: 221,
          proteinG: 7.2,
          carbsG: 35.7,
          fatG: 10.1,
          fiberG: 5.0,
          sugarG: 6.0,
          sodiumMg: 248,
          confidence: 'medium',
        },
      ],
      createdAtMs: Date.now() - 1 * 3600000,
    },
  ];

  const sleepLogs: SleepLog[] = [
    [456, 98, 112, 224, 22, 86],
    [418, 82, 94, 212, 30, 77],
    [474, 106, 118, 232, 18, 91],
    [402, 74, 88, 206, 34, 72],
    [448, 95, 106, 222, 25, 84],
    [462, 101, 115, 226, 20, 88],
  ].map(([dur, deep, rem, light, awake, score], idx) => {
    const dk = offsetDateKey(idx);
    const end = new Date();
    end.setDate(end.getDate() - idx);
    end.setHours(6, 52 - (idx % 3) * 8, 0, 0);
    const start = new Date(end.getTime() - dur * 60000);
    return {
      id: `starter_sleep_${idx}`,
      userId: 'local_user',
      dateKey: dk,
      startTimeIso: start.toISOString(),
      endTimeIso: end.toISOString(),
      durationMinutes: dur,
      deepMinutes: deep,
      remMinutes: rem,
      lightMinutes: light,
      awakeMinutes: awake,
      qualityScore: score,
      source: 'background_monitor',
      notes: idx === 0 ? 'Continuous overnight session' : undefined,
      createdAtMs: end.getTime(),
    };
  });

  const weightLogs: WeightLog[] = [
    [20, 68.1],
    [15, 67.6],
    [10, 67.2],
    [6, 66.9],
    [3, 66.6],
    [0, 66.4],
  ].map(([daysAgo, wt], idx) => ({
    id: `starter_weight_${idx}`,
    userId: 'local_user',
    dateKey: offsetDateKey(daysAgo),
    weightKg: wt,
    createdAtMs: Date.now() - daysAgo * 86400000,
  }));

  return {
    profile,
    meals,
    activities,
    sleepLogs,
    weightLogs,
    recommendations: [],
    summaries: {},
  };
}

export function loadLocalWorkspace(): LocalWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createStarterWorkspace();
    const parsed = JSON.parse(raw) as Partial<LocalWorkspace>;
    if (!parsed.profile || !Array.isArray(parsed.meals)) {
      return createStarterWorkspace();
    }
    return {
      profile: parsed.profile,
      meals: parsed.meals,
      activities: Array.isArray(parsed.activities) ? parsed.activities : [],
      sleepLogs: Array.isArray(parsed.sleepLogs) ? parsed.sleepLogs : [],
      weightLogs: Array.isArray(parsed.weightLogs) ? parsed.weightLogs : [],
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
      summaries: parsed.summaries ?? {},
    };
  } catch {
    return createStarterWorkspace();
  }
}

export function saveLocalWorkspace(ws: LocalWorkspace): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ws));
  } catch {
    // Ignore storage quota issues
  }
}
