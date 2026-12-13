export type GraphicsQuality = 'performance' | 'high' | 'ultra';

const storageKey = 'tokyo-drift-gt:graphics-quality:v1';
const modes: Record<GraphicsQuality, { pixels: number; ratio: number; scale: number; shadows: number }> = {
  performance: { pixels: 1_300_000, ratio: 1, scale: 0.85, shadows: 1024 },
  high: { pixels: 3_700_000, ratio: 1.6, scale: 1.1, shadows: 2048 },
  ultra: { pixels: 6_000_000, ratio: 2, scale: 1.6, shadows: 3072 },
};

export const isGraphicsQuality = (v: unknown): v is GraphicsQuality =>
  v === 'performance' || v === 'high' || v === 'ultra';

export function loadGraphicsQuality(fallback: GraphicsQuality): GraphicsQuality {
  try {
    const stored = localStorage.getItem(storageKey);
    if (isGraphicsQuality(stored)) return stored;
  } catch {
    // Private or restricted storage does not prevent playing.
  }
  return fallback;
}

export function saveGraphicsQuality(value: GraphicsQuality): void {
  try { localStorage.setItem(storageKey, value); } catch { /* settings still apply this session */ }
}

export function getGraphicsSettings(mode: GraphicsQuality, width: number, height: number, dpr: number, gpuLimit: number) {
  const p = modes[mode];
  return {
    pixelRatio: Math.min(
      Math.max(1, dpr) * p.scale, p.ratio,
      Math.sqrt(p.pixels / Math.max(1, width * height)),
      gpuLimit / Math.max(1, width, height),
    ),
    shadowSize: Math.min(p.shadows, gpuLimit),
    antialias: mode !== 'performance',
  };
}
