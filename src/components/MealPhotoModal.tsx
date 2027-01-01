import React, { useRef, useState } from 'react';
import { Camera, Upload, X, Trash2, Plus, Loader2 } from 'lucide-react';
import type { AnalyzedMealDraft, MealEntry, MealFoodItem, MealType } from '../types/health';
import {
  SAMPLE_MEAL_PHOTOS,
  createId,
  fileToCompressedBase64,
  urlToCompressedBase64,
} from '../lib/utils';
import { UsdaSearchModal } from './UsdaSearchModal';

interface MealPhotoModalProps {
  open: boolean;
  dateKey: string;
  userId: string;
  onClose: () => void;
  onSaveMeal: (meal: MealEntry) => void;
}

function recomputeTotals(items: MealFoodItem[]) {
  return items.reduce(
    (acc, cur) => ({
      calories: acc.calories + Math.round(cur.calories),
      proteinG: Math.round((acc.proteinG + cur.proteinG) * 10) / 10,
      carbsG: Math.round((acc.carbsG + cur.carbsG) * 10) / 10,
      fatG: Math.round((acc.fatG + cur.fatG) * 10) / 10,
      fiberG: Math.round((acc.fiberG + cur.fiberG) * 10) / 10,
      sugarG: Math.round((acc.sugarG + cur.sugarG) * 10) / 10,
      sodiumMg: Math.round(acc.sodiumMg + cur.sodiumMg),
    }),
    { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, sugarG: 0, sodiumMg: 0 }
  );
}

export const MealPhotoModal: React.FC<MealPhotoModalProps> = ({
  open,
  dateKey,
  userId,
  onClose,
  onSaveMeal,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [note, setNote] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<AnalyzedMealDraft | null>(null);
  const [showUsdaPicker, setShowUsdaPicker] = useState(false);

  if (!open) return null;

  const resetModal = () => {
    setPreviewUrl(null);
    setNote('');
    setAnalyzing(false);
    setStatusLabel('');
    setError(null);
    setDraft(null);
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  const runAnalysis = async (base64: string, mimeType: 'image/jpeg' | 'image/png' | 'image/webp', noteOverride?: string) => {
    setAnalyzing(true);
    setError(null);
    setStatusLabel('Identifying foods and referencing USDA FoodData Central...');
    try {
      const res = await fetch('/api/meals/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          note: (noteOverride ?? note).trim() || undefined,
          mealType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not analyze meal photo.');
        return;
      }
      setDraft(data as AnalyzedMealDraft);
    } catch {
      setError('Connection failed while analyzing photo. Please try again.');
    } finally {
      setAnalyzing(false);
      setStatusLabel('');
    }
  };

  const handleFileSelected = async (file: File) => {
    try {
      setError(null);
      const localUrl = URL.createObjectURL(file);
      setPreviewUrl(localUrl);
      const compressed = await fileToCompressedBase64(file);
      await runAnalysis(compressed.base64, compressed.mimeType);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSamplePhoto = async (sample: (typeof SAMPLE_MEAL_PHOTOS)[number]) => {
    try {
      setError(null);
      setMealType(sample.mealType);
      setPreviewUrl(sample.url);
      setNote(sample.hint);
      const compressed = await urlToCompressedBase64(sample.url);
      await runAnalysis(compressed.base64, compressed.mimeType, sample.hint);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample image.');
    }
  };

  const updateItemGrams = (idx: number, nextGrams: number) => {
    if (!draft) return;
    const clamped = Math.max(5, Math.min(2000, Math.round(nextGrams) || 0));
    const items = draft.items.map((item, i) => {
      if (i !== idx) return item;
      const ratio = item.portionGrams > 0 ? clamped / item.portionGrams : 1;
      return {
        ...item,
        portionGrams: clamped,
        portionLabel: `${clamped} g`,
        calories: Math.round(item.calories * ratio),
        proteinG: Math.round(item.proteinG * ratio * 10) / 10,
        carbsG: Math.round(item.carbsG * ratio * 10) / 10,
        fatG: Math.round(item.fatG * ratio * 10) / 10,
        fiberG: Math.round(item.fiberG * ratio * 10) / 10,
        sugarG: Math.round(item.sugarG * ratio * 10) / 10,
        sodiumMg: Math.round(item.sodiumMg * ratio),
      };
    });
    setDraft({ ...draft, items, totals: recomputeTotals(items) });
  };

  const removeItem = (idx: number) => {
    if (!draft) return;
    const items = draft.items.filter((_, i) => i !== idx);
    setDraft({ ...draft, items, totals: recomputeTotals(items) });
  };

  const addUsdaItem = (item: MealFoodItem) => {
    if (!draft) return;
    const items = [...draft.items, item];
    setDraft({ ...draft, items, totals: recomputeTotals(items) });
  };

  const handleSave = () => {
    if (!draft || draft.items.length === 0) return;
    const totals = recomputeTotals(draft.items);
    const meal: MealEntry = {
      id: createId('meal'),
      userId,
      dateKey,
      name: draft.mealName.trim() || 'Analyzed Meal',
      mealType,
      source: 'photo_ai',
      calories: totals.calories,
      proteinG: totals.proteinG,
      carbsG: totals.carbsG,
      fatG: totals.fatG,
      fiberG: totals.fiberG,
      sugarG: totals.sugarG,
      sodiumMg: totals.sodiumMg,
      items: draft.items,
      notes: draft.notes || undefined,
      createdAtMs: Date.now(),
    };
    onSaveMeal(meal);
    handleClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0F1F1B]/50 p-0 sm:p-4 backdrop-blur-sm">
        <div className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-white border border-[#DFE6E3] rounded-t-3xl sm:rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#DFE6E3]">
            <div>
              <h2 className="text-lg font-semibold text-[#0F1F1B]">Log Meal from Photo</h2>
              <p className="text-xs text-[#4D5E59] mt-0.5">
                Vision portion analysis cross-referenced with USDA FoodData Central
              </p>
            </div>
            <button
              onClick={handleClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#4D5E59] hover:bg-[#EEF2F0] transition-colors"
              aria-label="Close meal photo analyzer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            {!draft && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-[#4D5E59]">Meal category</label>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#EEF2F0]">
                      {(['breakfast', 'lunch', 'dinner', 'snack'] as MealType[]).map((mt) => (
                        <button
                          key={mt}
                          type="button"
                          onClick={() => setMealType(mt)}
                          className={`min-h-[36px] rounded-lg text-xs font-medium capitalize transition-colors ${
                            mealType === mt ? 'bg-white text-[#0F1F1B] shadow-xs' : 'text-[#4D5E59] hover:text-[#0F1F1B]'
                          }`}
                        >
                          {mt}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-3">
                    <label htmlFor="meal-note" className="block text-xs font-medium text-[#4D5E59]">
                      Optional note (cooking oil, portion clue)
                    </label>
                    <input
                      id="meal-note"
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="e.g., 1 tbsp olive oil, restaurant bowl"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F6F8F7] border border-[#DFE6E3] text-sm text-[#0F1F1B] placeholder:text-[#7A8A85] focus:outline-none focus:border-[#0F4C45]"
                    />
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileSelected(f);
                  }}
                />

                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) void handleFileSelected(f);
                  }}
                  className="border border-dashed border-[#B8C6C1] rounded-2xl bg-[#F6F8F7] p-6 text-center"
                >
                  {previewUrl && analyzing ? (
                    <div className="flex flex-col items-center gap-4">
                      <img
                        src={previewUrl}
                        alt="Meal being analyzed"
                        referrerPolicy="no-referrer"
                        className="h-44 w-64 object-cover rounded-xl"
                      />
                      <div className="inline-flex items-center gap-2 text-sm font-medium text-[#0F4C45]">
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>{statusLabel}</span>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="mx-auto w-12 h-12 rounded-2xl bg-[#E6F0EE] flex items-center justify-center text-[#0F4C45]">
                        <Camera className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-[#0F1F1B]">
                        Take a meal photo or upload from your device
                      </p>
                      <p className="mt-1 text-xs text-[#4D5E59]">
                        Supports JPEG, PNG, and WebP · Automatically compressed before analysis
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] transition-colors"
                        >
                          <Upload className="w-4 h-4" aria-hidden="true" />
                          Choose Photo
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {error && (
                  <div className="rounded-xl bg-[#FBF2F1] border border-[#E7CFCB] px-4 py-3 text-sm text-[#8F352B]">
                    {error}
                  </div>
                )}

                {!analyzing && (
                  <div>
                    <p className="text-xs font-medium text-[#4D5E59] mb-3">
                      Or try a sample meal photo with live AI + USDA matching
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {SAMPLE_MEAL_PHOTOS.map((sample) => (
                        <button
                          key={sample.id}
                          type="button"
                          onClick={() => void handleSamplePhoto(sample)}
                          className="group text-left rounded-xl border border-[#DFE6E3] bg-white overflow-hidden hover:border-[#0F4C45] transition-colors"
                        >
                          <div className="aspect-[4/3] w-full bg-[#EEF2F0] overflow-hidden">
                            <img
                              src={sample.url}
                              alt={sample.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                            />
                          </div>
                          <div className="p-3">
                            <p className="text-xs font-semibold text-[#0F1F1B] truncate">{sample.label}</p>
                            <p className="text-[11px] text-[#4D5E59] capitalize mt-0.5">{sample.mealType}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {draft && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt={draft.mealName}
                      referrerPolicy="no-referrer"
                      className="w-full sm:w-44 aspect-[4/3] object-cover rounded-xl shrink-0 bg-[#EEF2F0]"
                    />
                  )}
                  <div className="flex-1 min-w-0 space-y-2.5 w-full">
                    <input
                      type="text"
                      value={draft.mealName}
                      onChange={(e) => setDraft({ ...draft, mealName: e.target.value })}
                      className="w-full text-lg font-semibold text-[#0F1F1B] bg-[#F6F8F7] border border-[#DFE6E3] rounded-xl px-3 py-2 focus:outline-none focus:border-[#0F4C45]"
                    />
                    {draft.usdaNotice && (
                      <p className="text-xs text-[#4D5E59]">{draft.usdaNotice}</p>
                    )}
                    <div className="grid grid-cols-4 gap-3 pt-1 font-mono tabular-nums">
                      <div>
                        <p className="text-[11px] text-[#4D5E59] font-sans">Calories</p>
                        <p className="text-lg font-semibold text-[#0F1F1B]">{draft.totals.calories}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#4D5E59] font-sans">Protein</p>
                        <p className="text-lg font-semibold text-[#0F4C45]">{draft.totals.proteinG}g</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#4D5E59] font-sans">Carbs</p>
                        <p className="text-lg font-semibold text-[#C87A19]">{draft.totals.carbsG}g</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-[#4D5E59] font-sans">Fat</p>
                        <p className="text-lg font-semibold text-[#2E6A8E]">{draft.totals.fatG}g</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-sm font-semibold text-[#0F1F1B]">Detected ingredients &amp; portions</h3>
                    <button
                      type="button"
                      onClick={() => setShowUsdaPicker(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F4C45] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add USDA Item
                    </button>
                  </div>
                  <div className="overflow-x-auto border border-[#DFE6E3] rounded-xl">
                    <table className="w-full text-sm">
                      <thead className="bg-[#F6F8F7] text-xs text-[#4D5E59] border-b border-[#DFE6E3]">
                        <tr>
                          <th className="text-left font-medium px-3 py-2.5">Food &amp; USDA Reference</th>
                          <th className="text-right font-medium px-3 py-2.5">Grams</th>
                          <th className="text-right font-medium px-3 py-2.5">kcal</th>
                          <th className="text-right font-medium px-3 py-2.5 hidden sm:table-cell">P / C / F</th>
                          <th className="px-2 py-2.5 w-10"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2F0]">
                        {draft.items.map((item, idx) => (
                          <tr key={`${item.name}-${idx}`}>
                            <td className="px-3 py-2.5">
                              <p className="font-medium text-[#0F1F1B] leading-snug">{item.name}</p>
                              <p className="text-[11px] text-[#4D5E59] mt-0.5 tabular-nums">
                                {item.matchSource === 'usda_fdc' && item.fdcId
                                  ? `USDA FDC #${item.fdcId} · ${item.usdaDescription.slice(0, 48)}`
                                  : 'AI estimate · Verify via USDA Search'}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min={5}
                                max={2000}
                                value={item.portionGrams}
                                onChange={(e) => updateItemGrams(idx, Number(e.target.value))}
                                className="w-16 text-right px-2 py-1 rounded-lg bg-[#F6F8F7] border border-[#DFE6E3] font-mono text-xs tabular-nums focus:outline-none focus:border-[#0F4C45]"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-medium text-[#0F1F1B] tabular-nums">
                              {item.calories}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-xs text-[#4D5E59] tabular-nums hidden sm:table-cell">
                              {item.proteinG} / {item.carbsG} / {item.fatG}
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                className="p-1.5 rounded-lg text-[#7A8A85] hover:text-[#B84A3E] hover:bg-[#FBF2F1] transition-colors"
                                aria-label={`Remove ${item.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-2 text-xs text-[#4D5E59] tabular-nums">
                    Fiber {draft.totals.fiberG}g · Sugar {draft.totals.sugarG}g · Sodium {draft.totals.sodiumMg}mg
                  </p>
                </div>
              </div>
            )}
          </div>

          {draft && (
            <div className="px-6 py-4 border-t border-[#DFE6E3] bg-[#F6F8F7] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={resetModal}
                className="min-h-[44px] px-4 rounded-xl border border-[#DFE6E3] bg-white text-sm font-medium text-[#4D5E59] hover:text-[#0F1F1B] transition-colors"
              >
                Scan Another
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={draft.items.length === 0}
                className="min-h-[44px] px-6 rounded-xl bg-[#0F4C45] text-white text-sm font-medium hover:bg-[#0A3A35] disabled:opacity-50 transition-colors"
              >
                Save to {mealType.charAt(0).toUpperCase() + mealType.slice(1)}
              </button>
            </div>
          )}
        </div>
      </div>

      <UsdaSearchModal
        open={showUsdaPicker}
        onClose={() => setShowUsdaPicker(false)}
        mode="pick_item"
        onPickItem={addUsdaItem}
      />
    </>
  );
};
