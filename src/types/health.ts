export type Sex = 'female' | 'male' | 'other';
export type GoalType = 'loss' | 'maintain' | 'gain';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type UnitSystem = 'metric' | 'imperial';

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  age: number;
  sex: Sex;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  goalType: GoalType;
  dailyCalorieTarget: number;
  dailyProteinTargetG: number;
  dailyCarbsTargetG: number;
  dailyFatTargetG: number;
  dailyStepTarget: number;
  dailySleepTargetHours: number;
  strideLengthCm: number;
  unitSystem: UnitSystem;
}

export interface MealFoodItem {
  name: string;
  fdcId: number | null;
  usdaDescription: string;
  matchSource: 'usda_fdc' | 'ai_estimate' | 'manual';
  portionGrams: number;
  portionLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  confidence?: 'high' | 'medium' | 'low';
}

export interface MealEntry {
  id: string;
  userId: string;
  dateKey: string;
  name: string;
  mealType: MealType;
  source: 'photo_ai' | 'usda_search' | 'manual';
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  sugarG: number;
  sodiumMg: number;
  items: MealFoodItem[];
  notes?: string;
  createdAtMs: number;
}

export interface DailyActivity {
  userId: string;
  dateKey: string;
  steps: number;
  distanceKm: number;
  activeCalories: number;
  activeMinutes: number;
  waterMl: number;
  hourlySteps: number[];
  trackingMode: 'sensor' | 'manual' | 'hybrid';
  updatedAtMs: number;
}

export interface SleepLog {
  id: string;
  userId: string;
  dateKey: string;
  startTimeIso: string;
  endTimeIso: string;
  durationMinutes: number;
  deepMinutes: number;
  remMinutes: number;
  lightMinutes: number;
  awakeMinutes: number;
  qualityScore: number;
  source: 'background_monitor' | 'manual';
  notes?: string;
  createdAtMs: number;
}

export interface WeightLog {
  id: string;
  userId: string;
  dateKey: string;
  weightKg: number;
  notes?: string;
  createdAtMs: number;
}

export interface GoalRecommendation {
  id: string;
  userId: string;
  recommendedGoal: GoalType;
  dailyCalorieTarget: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  weeklyRateKg: number;
  estimatedBmr: number;
  estimatedTdee: number;
  summary: string;
  actions: string[];
  applied: boolean;
  createdAtMs: number;
}

export interface DailySummary {
  userId: string;
  dateKey: string;
  headline: string;
  overview: string;
  highlights: string[];
  gaps: string[];
  nextMealSuggestion: string;
  updatedAtMs: number;
}

export interface UsdaFoodResult {
  fdcId: number;
  description: string;
  dataType: string;
  brandOwner?: string;
  servingSizeG: number;
  servingLabel: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  sugarPer100g: number;
  sodiumMgPer100g: number;
}

export interface AnalyzedMealDraft {
  mealName: string;
  notes: string;
  items: MealFoodItem[];
  totals: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    sugarG: number;
    sodiumMg: number;
  };
  usdaMatchedCount: number;
  usdaNotice?: string;
}

export type AppSection = 'overview' | 'nutrition' | 'activity' | 'sleep' | 'goals';
