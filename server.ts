import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getUsdaKey(): string {
  return process.env.USDA_API_KEY?.trim() || 'DEMO_KEY';
}

interface RawUsdaNutrient {
  nutrientId?: number;
  nutrientNumber?: string;
  nutrientName?: string;
  unitName?: string;
  value?: number;
}

interface RawUsdaFood {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: RawUsdaNutrient[];
}

export interface NormalizedUsdaFood {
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

function extractNutrient(nutrients: RawUsdaNutrient[], ids: number[], numbers: string[]): number {
  for (const n of nutrients) {
    if (typeof n.value !== 'number' || !Number.isFinite(n.value)) continue;
    if (n.nutrientId && ids.includes(n.nutrientId)) return n.value;
    if (n.nutrientNumber && numbers.includes(n.nutrientNumber)) return n.value;
  }
  return 0;
}

function normalizeUsdaFood(food: RawUsdaFood): NormalizedUsdaFood {
  const nutrients = food.foodNutrients ?? [];
  const calories = extractNutrient(nutrients, [1008, 2047, 2048], ['208', '957', '958']);
  const protein = extractNutrient(nutrients, [1003], ['203']);
  const carbs = extractNutrient(nutrients, [1005], ['205']);
  const fat = extractNutrient(nutrients, [1004], ['204']);
  const fiber = extractNutrient(nutrients, [1079], ['291']);
  const sugar = extractNutrient(nutrients, [2000, 1063], ['269']);
  const sodium = extractNutrient(nutrients, [1093], ['307']);

  const rawServing = typeof food.servingSize === 'number' && food.servingSize > 0 ? food.servingSize : 100;
  const servingUnit = (food.servingSizeUnit || 'g').toLowerCase();
  const servingSizeG = servingUnit === 'g' || servingUnit === 'ml' ? Math.round(rawServing) : 100;

  return {
    fdcId: food.fdcId,
    description: food.description,
    dataType: food.dataType || 'USDA',
    brandOwner: food.brandOwner,
    servingSizeG,
    servingLabel: food.householdServingFullText || `${servingSizeG} g`,
    caloriesPer100g: round1(Math.max(0, calories)),
    proteinPer100g: round1(Math.max(0, protein)),
    carbsPer100g: round1(Math.max(0, carbs)),
    fatPer100g: round1(Math.max(0, fat)),
    fiberPer100g: round1(Math.max(0, fiber)),
    sugarPer100g: round1(Math.max(0, sugar)),
    sodiumMgPer100g: Math.round(Math.max(0, sodium)),
  };
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

async function queryUsdaFoods(queryText: string, pageSize = 8): Promise<{ foods: NormalizedUsdaFood[]; rateLimited: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const url = new URL(`${USDA_BASE_URL}/foods/search`);
    url.searchParams.set('api_key', getUsdaKey());
    url.searchParams.set('query', queryText.slice(0, 80));
    url.searchParams.set('pageSize', String(Math.min(Math.max(pageSize, 1), 20)));
    url.searchParams.set('dataType', 'Foundation,SR Legacy,Survey (FNDDS)');

    const res = await fetch(url.toString(), { signal: controller.signal });
    if (res.status === 429) {
      return { foods: [], rateLimited: true };
    }
    if (!res.ok) {
      // Fallback search without restrictive dataType filter (e.g., branded items)
      const fallbackUrl = new URL(`${USDA_BASE_URL}/foods/search`);
      fallbackUrl.searchParams.set('api_key', getUsdaKey());
      fallbackUrl.searchParams.set('query', queryText.slice(0, 80));
      fallbackUrl.searchParams.set('pageSize', String(Math.min(Math.max(pageSize, 1), 15)));
      const fbRes = await fetch(fallbackUrl.toString(), { signal: controller.signal });
      if (fbRes.status === 429) return { foods: [], rateLimited: true };
      if (!fbRes.ok) return { foods: [], rateLimited: false };
      const fbData = (await fbRes.json()) as { foods?: RawUsdaFood[] };
      return {
        foods: (fbData.foods ?? []).map(normalizeUsdaFood).filter((f) => f.caloriesPer100g > 0 || f.proteinPer100g > 0 || f.carbsPer100g > 0),
        rateLimited: false,
      };
    }
    const data = (await res.json()) as { foods?: RawUsdaFood[] };
    const normalized = (data.foods ?? [])
      .map(normalizeUsdaFood)
      .filter((f) => f.caloriesPer100g > 0 || f.proteinPer100g > 0 || f.carbsPer100g > 0);
    return { foods: normalized, rateLimited: false };
  } catch {
    return { foods: [], rateLimited: false };
  } finally {
    clearTimeout(timer);
  }
}

function mapAiErrorStatus(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return { status: 503, message: 'AI service key is not configured. Check Settings > Secrets.' };
  }
  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || msg.includes('403')) {
    return { status: 403, message: 'AI service access denied. Verify your API key in Settings > Secrets.' };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return { status: 429, message: 'AI quota reached. Please wait a moment and try again.' };
  }
  return { status: 500, message: `AI request failed: ${msg.slice(0, 180)}` };
}

function computeMifflinBmr(weightKg: number, heightCm: number, age: number, sex: 'female' | 'male' | 'other'): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  if (sex === 'male') return Math.round(base + 5);
  if (sex === 'female') return Math.round(base - 161);
  return Math.round(base - 78);
}

function estimateActivityMultiplier(avgSteps: number): number {
  if (avgSteps < 4000) return 1.25;
  if (avgSteps < 7000) return 1.4;
  if (avgSteps < 10000) return 1.55;
  if (avgSteps < 13500) return 1.7;
  return 1.82;
}

const AnalyzeMealSchema = z.object({
  imageBase64: z.string().min(50).max(12_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  note: z.string().max(300).optional(),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack']).optional(),
});

const SummarySchema = z.object({
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  goalType: z.enum(['loss', 'maintain', 'gain']),
  calorieTarget: z.number().min(1000).max(6000),
  proteinTargetG: z.number().min(20).max(400),
  carbsTargetG: z.number().min(20).max(800),
  fatTargetG: z.number().min(15).max(300),
  steps: z.number().min(0).max(150000),
  stepTarget: z.number().min(1000).max(50000),
  waterMl: z.number().min(0).max(15000),
  sleepMinutes: z.number().min(0).max(1440),
  meals: z
    .array(
      z.object({
        name: z.string().max(140),
        mealType: z.string().max(20),
        calories: z.number().min(0).max(6000),
        proteinG: z.number().min(0).max(500),
        carbsG: z.number().min(0).max(800),
        fatG: z.number().min(0).max(400),
        fiberG: z.number().min(0).max(200),
        sugarG: z.number().min(0).max(500),
        sodiumMg: z.number().min(0).max(15000),
      })
    )
    .max(30),
});

const GoalSuggestSchema = z.object({
  age: z.number().min(13).max(120),
  sex: z.enum(['female', 'male', 'other']),
  heightCm: z.number().min(100).max(250),
  weightKg: z.number().min(25).max(300),
  targetWeightKg: z.number().min(25).max(300),
  currentGoal: z.enum(['loss', 'maintain', 'gain']),
  avgDailySteps: z.number().min(0).max(100000),
  avgDailyCalories: z.number().min(0).max(8000),
  avgSleepHours: z.number().min(0).max(16),
  weightHistory: z
    .array(
      z.object({
        dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        weightKg: z.number().min(25).max(300),
      })
    )
    .max(60),
});

const app = express();
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'healthpulse' });
});

app.get('/api/usda/search', async (req: Request, res: Response) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (query.length < 2) {
    res.status(400).json({ error: 'Search query must be at least 2 characters.' });
    return;
  }
  const { foods, rateLimited } = await queryUsdaFoods(query, 10);
  if (rateLimited) {
    res.status(429).json({
      error: 'USDA FoodData Central DEMO_KEY rate limit reached. Try again shortly or add a USDA_API_KEY in Settings > Secrets.',
      foods: [],
    });
    return;
  }
  res.json({ foods, source: 'USDA FoodData Central' });
});

app.post('/api/meals/analyze', async (req: Request, res: Response) => {
  const parsed = AnalyzeMealSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid meal image payload.', details: parsed.error.flatten() });
    return;
  }

  const { imageBase64, mimeType, note } = parsed.data;
  const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a registered dietitian AI. Carefully examine the meal photo, identify each visible food component with realistic gram portion estimates based on standard plate/bowl size, and provide clean generic USDA FoodData Central search queries (e.g., "salmon grilled", "quinoa cooked", "avocado raw"). Include accurate per-100g fallback estimates strictly in case USDA lookup returns no match. Keep mealName concise (2-6 words) and list up to 8 items.',
      input: [
        {
          type: 'image',
          mime_type: mimeType,
          data: cleanBase64,
        },
        {
          type: 'text',
          text: note
            ? `Analyze every food item visible in this meal photo. User note: "${note}". Estimate portion weights in grams and give USDA search queries.`
            : 'Analyze every food item visible in this meal photo. Estimate portion weights in grams and give USDA search queries.',
        },
      ],
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            mealName: { type: 'string' },
            notes: { type: 'string' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  usdaQuery: { type: 'string' },
                  estimatedGrams: { type: 'number' },
                  portionLabel: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                  caloriesPer100g: { type: 'number' },
                  proteinPer100g: { type: 'number' },
                  carbsPer100g: { type: 'number' },
                  fatPer100g: { type: 'number' },
                  fiberPer100g: { type: 'number' },
                  sugarPer100g: { type: 'number' },
                  sodiumMgPer100g: { type: 'number' },
                },
                required: [
                  'name',
                  'usdaQuery',
                  'estimatedGrams',
                  'portionLabel',
                  'confidence',
                  'caloriesPer100g',
                  'proteinPer100g',
                  'carbsPer100g',
                  'fatPer100g',
                  'fiberPer100g',
                  'sugarPer100g',
                  'sodiumMgPer100g',
                ],
              },
            },
          },
          required: ['mealName', 'notes', 'items'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'No analysis returned from AI vision model.' });
      return;
    }

    const aiResult = JSON.parse(rawText) as {
      mealName: string;
      notes: string;
      items: Array<{
        name: string;
        usdaQuery: string;
        estimatedGrams: number;
        portionLabel: string;
        confidence: 'high' | 'medium' | 'low';
        caloriesPer100g: number;
        proteinPer100g: number;
        carbsPer100g: number;
        fatPer100g: number;
        fiberPer100g: number;
        sugarPer100g: number;
        sodiumMgPer100g: number;
      }>;
    };

    const cappedItems = (aiResult.items || []).slice(0, 8);
    let anyRateLimited = false;
    let usdaMatchedCount = 0;

    // Reference USDA FoodData Central concurrently for each identified food
    const enrichedItems = await Promise.all(
      cappedItems.map(async (item) => {
        const grams = Math.min(Math.max(Math.round(item.estimatedGrams || 100), 5), 2000);
        const factor = grams / 100;
        const usdaRes = await queryUsdaFoods(item.usdaQuery || item.name, 3);
        if (usdaRes.rateLimited) anyRateLimited = true;
        const match = usdaRes.foods[0];

        if (match) {
          usdaMatchedCount += 1;
          return {
            name: item.name.slice(0, 100),
            fdcId: match.fdcId,
            usdaDescription: match.description,
            matchSource: 'usda_fdc' as const,
            portionGrams: grams,
            portionLabel: item.portionLabel || `${grams} g`,
            calories: Math.round(match.caloriesPer100g * factor),
            proteinG: round1(match.proteinPer100g * factor),
            carbsG: round1(match.carbsPer100g * factor),
            fatG: round1(match.fatPer100g * factor),
            fiberG: round1(match.fiberPer100g * factor),
            sugarG: round1(match.sugarPer100g * factor),
            sodiumMg: Math.round(match.sodiumMgPer100g * factor),
            confidence: item.confidence,
          };
        }

        return {
          name: item.name.slice(0, 100),
          fdcId: null,
          usdaDescription: item.usdaQuery || item.name,
          matchSource: 'ai_estimate' as const,
          portionGrams: grams,
          portionLabel: item.portionLabel || `${grams} g`,
          calories: Math.round(Math.max(0, item.caloriesPer100g) * factor),
          proteinG: round1(Math.max(0, item.proteinPer100g) * factor),
          carbsG: round1(Math.max(0, item.carbsPer100g) * factor),
          fatG: round1(Math.max(0, item.fatPer100g) * factor),
          fiberG: round1(Math.max(0, item.fiberPer100g) * factor),
          sugarG: round1(Math.max(0, item.sugarPer100g) * factor),
          sodiumMg: Math.round(Math.max(0, item.sodiumMgPer100g) * factor),
          confidence: item.confidence,
        };
      })
    );

    const totals = enrichedItems.reduce(
      (acc, cur) => ({
        calories: acc.calories + cur.calories,
        proteinG: round1(acc.proteinG + cur.proteinG),
        carbsG: round1(acc.carbsG + cur.carbsG),
        fatG: round1(acc.fatG + cur.fatG),
        fiberG: round1(acc.fiberG + cur.fiberG),
        sugarG: round1(acc.sugarG + cur.sugarG),
        sodiumMg: Math.round(acc.sodiumMg + cur.sodiumMg),
      }),
      { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 }
    );

    res.json({
      mealName: (aiResult.mealName || 'Analyzed Meal').slice(0, 120),
      notes: (aiResult.notes || '').slice(0, 400),
      items: enrichedItems,
      totals,
      usdaMatchedCount,
      usdaNotice: anyRateLimited
        ? 'USDA DEMO_KEY hit a temporary rate limit on some items; unmatched items show AI estimates you can swap via USDA Search.'
        : usdaMatchedCount < enrichedItems.length
        ? `${usdaMatchedCount} of ${enrichedItems.length} items matched USDA FoodData Central. You can adjust or replace any item.`
        : `All ${usdaMatchedCount} items matched USDA FoodData Central records.`,
    });
  } catch (err) {
    const mapped = mapAiErrorStatus(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/nutrition/summary', async (req: Request, res: Response) => {
  const parsed = SummarySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid nutrition summary input.' });
    return;
  }

  const data = parsed.data;
  const totals = data.meals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: round1(acc.proteinG + m.proteinG),
      carbsG: round1(acc.carbsG + m.carbsG),
      fatG: round1(acc.fatG + m.fatG),
      fiberG: round1(acc.fiberG + m.fiberG),
      sugarG: round1(acc.sugarG + m.sugarG),
      sodiumMg: Math.round(acc.sodiumMg + m.sodiumMg),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 }
  );

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a practical, evidence-based nutritionist summarizing a single day in HealthPulse. Reference exact numbers from the user log (calories, protein, fiber, sodium, steps, water, sleep). Keep copy crisp, calm, and non-judgmental. Never invent meals the user did not log.',
      input: JSON.stringify({
        date: data.dateKey,
        goal: data.goalType,
        targets: {
          calories: data.calorieTarget,
          proteinG: data.proteinTargetG,
          carbsG: data.carbsTargetG,
          fatG: data.fatTargetG,
          steps: data.stepTarget,
        },
        consumedTotals: totals,
        activity: {
          steps: data.steps,
          waterMl: data.waterMl,
          sleepHours: round1(data.sleepMinutes / 60),
        },
        meals: data.meals.map((m) => ({
          name: m.name,
          mealType: m.mealType,
          calories: m.calories,
          proteinG: m.proteinG,
        })),
      }),
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            overview: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
            gaps: { type: 'array', items: { type: 'string' } },
            nextMealSuggestion: { type: 'string' },
          },
          required: ['headline', 'overview', 'highlights', 'gaps', 'nextMealSuggestion'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty nutrition summary response.' });
      return;
    }

    const summary = JSON.parse(rawText) as {
      headline: string;
      overview: string;
      highlights: string[];
      gaps: string[];
      nextMealSuggestion: string;
    };

    res.json({
      headline: summary.headline.slice(0, 190),
      overview: summary.overview.slice(0, 1150),
      highlights: (summary.highlights || []).slice(0, 5).map((s) => String(s).slice(0, 200)),
      gaps: (summary.gaps || []).slice(0, 5).map((s) => String(s).slice(0, 200)),
      nextMealSuggestion: summary.nextMealSuggestion.slice(0, 480),
      totals,
    });
  } catch (err) {
    const mapped = mapAiErrorStatus(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post('/api/goals/suggest', async (req: Request, res: Response) => {
  const parsed = GoalSuggestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid goal profile input.' });
    return;
  }

  const d = parsed.data;
  const bmr = computeMifflinBmr(d.weightKg, d.heightCm, d.age, d.sex);
  const multiplier = estimateActivityMultiplier(d.avgDailySteps);
  const tdee = Math.round(bmr * multiplier);
  const heightM = d.heightCm / 100;
  const bmi = round1(d.weightKg / (heightM * heightM));
  const diffKg = round1(d.targetWeightKg - d.weightKg);

  const sortedWeights = [...d.weightHistory].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const weightTrendNote =
    sortedWeights.length >= 2
      ? `Change from ${sortedWeights[0].weightKg} kg (${sortedWeights[0].dateKey}) to ${sortedWeights[sortedWeights.length - 1].weightKg} kg (${sortedWeights[sortedWeights.length - 1].dateKey}).`
      : 'Single baseline weight recorded so far.';

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a careful health & metabolic planning advisor inside HealthPulse. Using Mifflin-St Jeor BMR, step-based TDEE, weight trend, target weight gap, and sleep average, recommend whether the user should pursue "loss", "maintain", or "gain" safely (deficits <= 550 kcal/day or surplus <= 400 kcal/day, minimum 1200 kcal female / 1400 kcal male/other). Explain clearly how their daily steps and sleep factor into recovery and targets.',
      input: JSON.stringify({
        age: d.age,
        sex: d.sex,
        heightCm: d.heightCm,
        currentWeightKg: d.weightKg,
        targetWeightKg: d.targetWeightKg,
        weightDeltaToGoalKg: diffKg,
        bmi,
        currentGoalSetting: d.currentGoal,
        estimatedBmrKcal: bmr,
        estimatedTdeeKcal: tdee,
        avgDailySteps: d.avgDailySteps,
        avgLoggedDailyCalories: d.avgDailyCalories,
        avgSleepHours: d.avgSleepHours,
        weightTrend: weightTrendNote,
      }),
      generation_config: { thinking_level: 'medium' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            recommendedGoal: { type: 'string', enum: ['loss', 'maintain', 'gain'] },
            dailyCalorieTarget: { type: 'number' },
            proteinG: { type: 'number' },
            carbsG: { type: 'number' },
            fatG: { type: 'number' },
            weeklyRateKg: { type: 'number' },
            summary: { type: 'string' },
            actions: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'recommendedGoal',
            'dailyCalorieTarget',
            'proteinG',
            'carbsG',
            'fatG',
            'weeklyRateKg',
            'summary',
            'actions',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Empty goal recommendation response.' });
      return;
    }

    const rec = JSON.parse(rawText) as {
      recommendedGoal: 'loss' | 'maintain' | 'gain';
      dailyCalorieTarget: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      weeklyRateKg: number;
      summary: string;
      actions: string[];
    };

    const safeCalories = Math.round(Math.min(Math.max(rec.dailyCalorieTarget, 1200), 5000));
    res.json({
      recommendedGoal: rec.recommendedGoal,
      dailyCalorieTarget: safeCalories,
      proteinG: Math.round(Math.min(Math.max(rec.proteinG, 40), 350)),
      carbsG: Math.round(Math.min(Math.max(rec.carbsG, 50), 700)),
      fatG: Math.round(Math.min(Math.max(rec.fatG, 30), 220)),
      weeklyRateKg: Math.round(Math.min(Math.max(rec.weeklyRateKg, -1.0), 1.0) * 100) / 100,
      estimatedBmr: bmr,
      estimatedTdee: tdee,
      summary: rec.summary.slice(0, 950),
      actions: (rec.actions || []).slice(0, 5).map((a) => String(a).slice(0, 220)),
    });
  } catch (err) {
    const mapped = mapAiErrorStatus(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HealthPulse server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HealthPulse server:', err);
  process.exit(1);
});
