import React, { useState } from 'react';
import { Search, X, Plus } from 'lucide-react';
import type { MealFoodItem, MealType, UsdaFoodResult } from '../types/health';

interface UsdaSearchModalProps {
  open: boolean;
  onClose: () => void;
  mode: 'log_meal' | 'pick_item';
  defaultMealType?: MealType;
  onLogMeal?: (name: string, mealType: MealType, item: MealFoodItem) => void;
  onPickItem?: (item: MealFoodItem) => void;
}

export const UsdaSearchModal: React.FC<UsdaSearchModalProps> = ({
  open,
  onClose,
  mode,
  defaultMealType = 'lunch',
  onLogMeal,
  onPickItem,
}) => {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<UsdaFoodResult[]>([]);
  const [selected, setSelected] = useState<UsdaFoodResult | null>(null);
  const [grams, setGrams] = useState(100);
  const [mealType, setMealType] = useState<MealType>(defaultMealType);

  if (!open) return null;

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setError('Enter at least 2 characters to search USDA FoodData Central.');
      return;
    }
    setLoading(true);
    setError(null);
    setSelected(null);
    try {
      const res = await fetch(`/api/usda/search?q=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'USDA search failed.');
        setResults([]);
        return;
      }
      setResults(data.foods || []);
      if ((data.foods || []).length === 0) {
        setError('No USDA FoodData Central matches found for that term. Try a simpler ingredient name.');
      }
    } catch {
      setError('Network error reaching USDA FoodData Central.');
    } finally {
      setLoading(false);
    }
  };

  const buildItem = (food: UsdaFoodResult, portionG: number): MealFoodItem => {
    const f = portionG / 100;
    return {
      name: food.description.split(',')[0].trim().slice(0, 80),
      fdcId: food.fdcId,
      usdaDescription: food.description,
      matchSource: 'usda_fdc',
      portionGrams: portionG,
      portionLabel: `${portionG} g`,
      calories: Math.round(food.caloriesPer100g * f),
      proteinG: Math.round(food.proteinPer100g * f * 10) / 10,
      carbsG: Math.round(food.carbsPer100g * f * 10) / 10,
      fatG: Math.round(food.fatPer100g * f * 10) / 10,
      fiberG: Math.round(food.fiberPer100g * f * 10) / 10,
      sugarG: Math.round(food.sugarPer100g * f * 10) / 10,
      sodiumMg: Math.round(food.sodiumMgPer100g * f),
      confidence: 'high',
    };
  };

  const handleConfirm = () => {
    if (!selected) return;
    const item = buildItem(selected, Math.max(5, Math.min(2000, grams)));
    if (mode === 'pick_item' && onPickItem) {
      onPickItem(item);
      onClose();
      return;
    }
    if (mode === 'log_meal' && onLogMeal) {
      onLogMeal(item.name, mealType, item);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F1F1B]/45 p-0 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-[#DFE6E3] rounded-t-3xl sm:rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#DFE6E3]">
          <div>
            <h2 className="text-lg font-semibold text-[#0F1F1B]">USDA FoodData Central Search</h2>
            <p className="text-xs text-[#4D5E59] mt-0.5">Look up verified per-100g nutrition records by FDC ID</p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#4D5E59] hover:bg-[#EEF2F0] transition-colors"
            aria-label="Close USDA search"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="px-6 py-4 border-b border-[#DFE6E3] flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#4D5E59] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search e.g. grilled salmon, avocado, brown rice..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] text-sm text-[#0F1F1B] placeholder:text-[#7A8A85] focus:outline-none focus:ring-2 focus:ring-[#0F4C45]/25 focus:border-[#0F4C45]"
              autoFocus
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? 'Searching...' : 'Search'}
          </button>
        </form>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {error && (
            <div className="rounded-xl bg-[#FBF2F1] border border-[#E7CFCB] px-4 py-3 text-sm text-[#8F352B]">
              {error}
            </div>
          )}

          {!loading && results.length === 0 && !error && (
            <div className="py-10 text-center">
              <p className="text-sm text-[#4D5E59]">
                Search Foundation, SR Legacy, and Survey foods from the USDA database.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {['Greek yogurt', 'Salmon Atlantic', 'Quinoa cooked', 'Egg whole'].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setQuery(sample);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#EEF2F0] text-xs font-medium text-[#0F1F1B] hover:bg-[#DFE6E3] transition-colors"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="divide-y divide-[#EEF2F0]">
            {results.map((food) => {
              const isSelected = selected?.fdcId === food.fdcId;
              return (
                <button
                  key={food.fdcId}
                  type="button"
                  onClick={() => {
                    setSelected(food);
                    setGrams(food.servingSizeG || 100);
                  }}
                  className={`w-full text-left py-3.5 px-3 rounded-xl transition-colors ${
                    isSelected ? 'bg-[#E6F0EE]' : 'hover:bg-[#F6F8F7]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0F1F1B] leading-snug">{food.description}</p>
                      <p className="mt-1 text-xs text-[#4D5E59] tabular-nums">
                        FDC #{food.fdcId} · {food.dataType}
                        {food.brandOwner ? ` · ${food.brandOwner}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <p className="text-sm font-semibold text-[#0F1F1B]">{food.caloriesPer100g} kcal</p>
                      <p className="text-[11px] text-[#4D5E59]">per 100 g</p>
                    </div>
                  </div>
                  <div className="mt-2 flex gap-4 text-xs text-[#4D5E59] tabular-nums">
                    <span>P {food.proteinPer100g}g</span>
                    <span>C {food.carbsPer100g}g</span>
                    <span>F {food.fatPer100g}g</span>
                    <span>Fiber {food.fiberPer100g}g</span>
                    <span>Na {food.sodiumMgPer100g}mg</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {selected && (
          <div className="px-6 py-4 bg-[#F6F8F7] border-t border-[#DFE6E3] flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-medium text-[#4D5E59]">
                Portion (g)
                <input
                  type="number"
                  min={5}
                  max={2000}
                  value={grams}
                  onChange={(e) => setGrams(Math.max(5, Number(e.target.value) || 0))}
                  className="ml-2 w-24 min-h-[40px] px-3 rounded-lg bg-white border border-[#DFE6E3] font-mono text-sm text-[#0F1F1B] tabular-nums focus:outline-none focus:border-[#0F4C45]"
                />
              </label>
              {mode === 'log_meal' && (
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as MealType)}
                  className="min-h-[40px] px-3 rounded-lg bg-white border border-[#DFE6E3] text-sm text-[#0F1F1B] focus:outline-none focus:border-[#0F4C45]"
                >
                  <option value="breakfast">Breakfast</option>
                  <option value="lunch">Lunch</option>
                  <option value="dinner">Dinner</option>
                  <option value="snack">Snack</option>
                </select>
              )}
              <span className="text-xs font-mono font-medium text-[#0F4C45] tabular-nums">
                {Math.round((selected.caloriesPer100g * grams) / 100)} kcal
              </span>
            </div>
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {mode === 'pick_item' ? 'Add to Meal' : 'Log Food'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
