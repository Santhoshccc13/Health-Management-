import React, { useState } from 'react';
import { Camera, Search, ChevronDown, ChevronUp, Trash2, Loader2, RefreshCw } from 'lucide-react';
import type { DailySummary, MealEntry, MealFoodItem, MealType, UserProfile } from '../types/health';
import { createId, formatShortDate, formatWeekdayShort, offsetDateKey } from '../lib/utils';
import { UsdaSearchModal } from './UsdaSearchModal';

interface NutritionViewProps {
  profile: UserProfile;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
  meals: MealEntry[];
  summary: DailySummary | null;
  summaryLoading: boolean;
  summaryError: string | null;
  onGenerateSummary: () => void;
  onOpenPhotoModal: () => void;
  onAddMeal: (meal: MealEntry) => void;
  onDeleteMeal: (mealId: string) => void;
}

export const NutritionView: React.FC<NutritionViewProps> = ({
  profile,
  selectedDate,
  onSelectDate,
  meals,
  summary,
  summaryLoading,
  summaryError,
  onGenerateSummary,
  onOpenPhotoModal,
  onAddMeal,
  onDeleteMeal,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showUsdaModal, setShowUsdaModal] = useState(false);

  const dayDates = [6, 5, 4, 3, 2, 1, 0].map((dAgo) => offsetDateKey(dAgo));
  const dayMeals = meals.filter((m) => m.dateKey === selectedDate);

  const totals = dayMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      proteinG: Math.round((acc.proteinG + m.proteinG) * 10) / 10,
      carbsG: Math.round((acc.carbsG + m.carbsG) * 10) / 10,
      fatG: Math.round((acc.fatG + m.fatG) * 10) / 10,
      fiberG: Math.round((acc.fiberG + m.fiberG) * 10) / 10,
      sugarG: Math.round((acc.sugarG + m.sugarG) * 10) / 10,
      sodiumMg: Math.round(acc.sodiumMg + m.sodiumMg),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 }
  );

  const handleLogUsdaFood = (name: string, mealType: MealType, item: MealFoodItem) => {
    const meal: MealEntry = {
      id: createId('meal'),
      userId: profile.userId,
      dateKey: selectedDate,
      name,
      mealType,
      source: 'usda_search',
      calories: item.calories,
      proteinG: item.proteinG,
      carbsG: item.carbsG,
      fatG: item.fatG,
      fiberG: item.fiberG,
      sugarG: item.sugarG,
      sodiumMg: item.sodiumMg,
      items: [item],
      createdAtMs: Date.now(),
    };
    onAddMeal(meal);
  };

  const nutrientRows = [
    { label: 'Calories', value: totals.calories, target: profile.dailyCalorieTarget, unit: 'kcal', color: '#0F4C45' },
    { label: 'Protein', value: totals.proteinG, target: profile.dailyProteinTargetG, unit: 'g', color: '#0F4C45' },
    { label: 'Carbohydrates', value: totals.carbsG, target: profile.dailyCarbsTargetG, unit: 'g', color: '#C87A19' },
    { label: 'Total Fat', value: totals.fatG, target: profile.dailyFatTargetG, unit: 'g', color: '#2E6A8E' },
    { label: 'Fiber', value: totals.fiberG, target: 28, unit: 'g', color: '#4D7C5F' },
    { label: 'Sugar', value: totals.sugarG, target: 50, unit: 'g', color: '#B87A40' },
    { label: 'Sodium', value: totals.sodiumMg, target: 2300, unit: 'mg', color: '#B84A3E' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#0F1F1B]">Nutrition &amp; Calorie Log</h1>
          <p className="text-sm text-[#4D5E59] mt-0.5">
            {formatShortDate(selectedDate)} · Photo analysis grounded in USDA FoodData Central
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowUsdaModal(true)}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#DFE6E3] bg-white text-sm font-medium text-[#0F1F1B] hover:bg-[#EEF2F0] transition-colors whitespace-nowrap"
          >
            <Search className="w-4 h-4 text-[#0F4C45]" aria-hidden="true" />
            Search USDA
          </button>
          <button
            type="button"
            onClick={onOpenPhotoModal}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors whitespace-nowrap"
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
            Scan Meal Photo
          </button>
        </div>
      </div>

      {/* Horizontal 7-day date selector */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {dayDates.map((dk) => {
          const active = dk === selectedDate;
          const isToday = dk === dayDates[dayDates.length - 1];
          return (
            <button
              key={dk}
              type="button"
              onClick={() => onSelectDate(dk)}
              className={`min-h-[48px] min-w-[74px] px-3 py-2 rounded-xl border text-center transition-colors shrink-0 ${
                active
                  ? 'bg-[#0F4C45] border-[#0F4C45] text-white'
                  : 'bg-white border-[#DFE6E3] text-[#0F1F1B] hover:bg-[#EEF2F0]'
              }`}
            >
              <span className={`block text-[11px] ${active ? 'text-white/80' : 'text-[#4D5E59]'}`}>
                {isToday ? 'Today' : formatWeekdayShort(dk)}
              </span>
              <span className="block font-mono text-xs font-medium mt-0.5 tabular-nums">
                {dk.slice(5)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Logged Meals */}
        <div className="lg:col-span-7 bg-white border border-[#DFE6E3] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EEF2F0] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Logged Meals</h2>
            <span className="text-xs font-mono text-[#4D5E59] tabular-nums">
              {totals.calories} kcal total
            </span>
          </div>

          {dayMeals.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-[#4D5E59]">No meals logged for {formatShortDate(selectedDate)}.</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={onOpenPhotoModal}
                  className="min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
                >
                  Scan Meal Photo
                </button>
                <button
                  type="button"
                  onClick={() => setShowUsdaModal(true)}
                  className="min-h-[44px] px-4 rounded-xl border border-[#DFE6E3] bg-white text-sm font-medium text-[#0F1F1B] hover:bg-[#EEF2F0] transition-colors"
                >
                  Add from USDA Database
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F0]">
              {dayMeals.map((meal) => {
                const isOpen = expandedId === meal.id;
                return (
                  <div key={meal.id} className="px-6 py-4">
                    <div className="flex items-start justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isOpen ? null : meal.id)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-[#0F1F1B] truncate">{meal.name}</p>
                          {isOpen ? (
                            <ChevronUp className="w-4 h-4 text-[#4D5E59] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#4D5E59] shrink-0" />
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#4D5E59] capitalize tabular-nums">
                          {meal.mealType} · {meal.items.length} USDA item(s) · P {meal.proteinG}g · C {meal.carbsG}g · F {meal.fatG}g
                        </p>
                      </button>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-semibold text-[#0F1F1B] tabular-nums">
                          {meal.calories} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteMeal(meal.id)}
                          className="p-2 rounded-lg text-[#7A8A85] hover:text-[#B84A3E] hover:bg-[#FBF2F1] transition-colors"
                          aria-label={`Delete ${meal.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="mt-4 pt-3 border-t border-[#EEF2F0] space-y-2">
                        {meal.items.map((item, idx) => (
                          <div key={`${item.name}-${idx}`} className="flex items-start justify-between gap-4 text-xs">
                            <div className="min-w-0">
                              <p className="font-medium text-[#0F1F1B]">
                                {item.name} · <span className="font-mono font-normal text-[#4D5E59] tabular-nums">{item.portionGrams} g</span>
                              </p>
                              <p className="text-[11px] text-[#4D5E59] mt-0.5 tabular-nums">
                                {item.fdcId ? `USDA FDC #${item.fdcId} · ` : 'AI estimate · '}
                                {item.usdaDescription}
                              </p>
                            </div>
                            <div className="text-right shrink-0 font-mono text-[#0F1F1B] tabular-nums">
                              {item.calories} kcal
                            </div>
                          </div>
                        ))}
                        <p className="pt-2 text-[11px] text-[#4D5E59] tabular-nums">
                          Fiber {meal.fiberG}g · Sugar {meal.sugarG}g · Sodium {meal.sodiumMg}mg
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right column: Full macro/micro breakdown + Daily AI Summary */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <h2 className="text-base font-semibold text-[#0F1F1B]">Macronutrient &amp; Micronutrient Balance</h2>
            <div className="mt-4 space-y-3.5">
              {nutrientRows.map((row) => {
                const pct = Math.min(100, Math.round((row.value / Math.max(1, row.target)) * 100));
                const over = row.value > row.target && (row.label === 'Sodium' || row.label === 'Sugar');
                return (
                  <div key={row.label}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-[#0F1F1B]">{row.label}</span>
                      <span className={`font-mono tabular-nums ${over ? 'text-[#B84A3E] font-medium' : 'text-[#4D5E59]'}`}>
                        {row.value} / {row.target} {row.unit}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#EEF2F0] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: over ? '#B84A3E' : row.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white border border-[#DFE6E3] rounded-2xl p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-[#0F1F1B]">AI Nutritional Summary</h2>
              <button
                type="button"
                onClick={onGenerateSummary}
                disabled={summaryLoading}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#DFE6E3] text-xs font-medium text-[#0F1F1B] hover:bg-[#EEF2F0] disabled:opacity-60 transition-colors"
              >
                {summaryLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5 text-[#0F4C45]" />}
                {summary ? 'Refresh' : 'Generate'}
              </button>
            </div>
            {summaryError && (
              <p className="mt-3 text-xs text-[#8F352B]">{summaryError}</p>
            )}
            {summary ? (
              <div className="mt-4 space-y-3 text-sm">
                <p className="font-semibold text-[#0F4C45]">{summary.headline}</p>
                <p className="text-[#0F1F1B] leading-relaxed">{summary.overview}</p>
                <p className="text-xs text-[#4D5E59] pt-2 border-t border-[#EEF2F0]">
                  <strong className="text-[#0F1F1B]">Next meal idea:</strong> {summary.nextMealSuggestion}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#4D5E59] leading-relaxed">
                Click Generate to review calorie pacing, protein quality, fiber, and sodium balance for {formatShortDate(selectedDate)}.
              </p>
            )}
          </div>
        </div>
      </div>

      <UsdaSearchModal
        open={showUsdaModal}
        onClose={() => setShowUsdaModal(false)}
        mode="log_meal"
        onLogMeal={handleLogUsdaFood}
      />
    </div>
  );
};
