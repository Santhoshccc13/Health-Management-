export const HERO_IMAGE = '/src/assets/images/healthpulse_hero_1798811946379.jpg';
export const SAMPLE_MEAL_PHOTOS = [
  {
    id: 'sample_salmon',
    label: 'Salmon Quinoa Bowl',
    mealType: 'dinner' as const,
    url: '/src/assets/images/meal_salmon_bowl_1798811946641.jpg',
    hint: 'Grilled wild salmon, quinoa, avocado, broccoli, edamame',
  },
  {
    id: 'sample_oatmeal',
    label: 'Berry Steel-Cut Oats',
    mealType: 'breakfast' as const,
    url: '/src/assets/images/meal_oatmeal_berries_1798811946226.jpg',
    hint: 'Steel-cut oatmeal, blueberries, banana, walnuts, chia seeds',
  },
  {
    id: 'sample_med',
    label: 'Mediterranean Chicken Plate',
    mealType: 'lunch' as const,
    url: '/src/assets/images/meal_mediterranean_plate_1798811947655.jpg',
    hint: 'Grilled herb chicken, hummus, cucumber-tomato salad, pita, olives',
  },
];

export function getDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getDateKey(d);
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatWeekdayShort(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

export function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatWeight(kg: number, unit: 'metric' | 'imperial'): string {
  if (unit === 'imperial') {
    return `${(kg * 2.20462).toFixed(1)} lb`;
  }
  return `${kg.toFixed(1)} kg`;
}

export function formatDistance(km: number, unit: 'metric' | 'imperial'): string {
  if (unit === 'imperial') {
    return `${(km * 0.621371).toFixed(2)} mi`;
  }
  return `${km.toFixed(2)} km`;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function urlToCompressedBase64(url: string): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  const response = await fetch(url);
  const blob = await response.blob();
  return fileToCompressedBase64(blob);
}

export async function fileToCompressedBase64(
  file: Blob,
  maxDimension = 1024,
  quality = 0.82
): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode meal image.'));
    el.src = dataUrl;
  });

  const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * ratio));
  const height = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');
  ctx.drawImage(img, 0, 0, width, height);

  const jpegUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    base64: jpegUrl.replace(/^data:image\/jpeg;base64,/, ''),
    mimeType: 'image/jpeg',
  };
}
