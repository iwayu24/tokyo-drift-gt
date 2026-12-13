import type { StageId, VehicleId } from './types';

type Best = Readonly<{ topSpeedKmh: number; bestDriftCombo: number }>;
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
const empty: Best = { topSpeedKmh: 0, bestDriftCombo: 0 };

function localStore(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // Storage may be blocked even when accessing the getter.
  }
}

function score(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0;
}

function key(stage: StageId, vehicle: VehicleId): string {
  return 'tokyo-drift-gt:pb:v1:' + stage + ':' + vehicle;
}

/** Free-drive records; callers supply current speed and completed drift combos only. */
export class PersonalBests {
  private readonly storage: StorageLike | null;
  private readonly cache = new Map<string, Best>();
  private readonly dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(storage = localStore()) {
    this.storage = storage;
  }

  private read(id: string): Best {
    try {
      const raw = this.storage?.getItem(id);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      return { topSpeedKmh: score(parsed?.topSpeedKmh), bestDriftCombo: score(parsed?.bestDriftCombo) };
    } catch {
      return empty;
    }
  }

  get(stage: StageId, vehicle: VehicleId): Best {
    const id = key(stage, vehicle);
    const cached = this.cache.get(id);
    if (cached) return cached;
    const best = this.read(id);
    this.cache.set(id, best);
    return best;
  }

  recordSpeed(stage: StageId, vehicle: VehicleId, speedKmh: number): boolean {
    const topSpeedKmh = score(Math.round(speedKmh));
    const current = this.get(stage, vehicle);
    if (topSpeedKmh <= current.topSpeedKmh) return false;
    this.update(stage, vehicle, { ...current, topSpeedKmh });
    if (this.storage && this.timer === undefined) {
      this.timer = setTimeout(() => this.flush(), 1000);
    }
    return true;
  }

  bankDrift(stage: StageId, vehicle: VehicleId, points: number): boolean {
    const bestDriftCombo = score(points);
    const current = this.get(stage, vehicle);
    if (bestDriftCombo <= current.bestDriftCombo) return false;
    this.update(stage, vehicle, { ...current, bestDriftCombo });
    this.flush();
    return true;
  }

  private update(stage: StageId, vehicle: VehicleId, best: Best): void {
    const id = key(stage, vehicle);
    this.cache.set(id, best);
    if (this.storage) this.dirty.add(id);
  }

  /** Also call when the page is hidden, before a suspended timer can lose a record. */
  flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    for (const id of this.dirty) {
      const current = this.cache.get(id)!;
      const saved = this.read(id); // Don't replace a higher record from another tab.
      const best = {
        topSpeedKmh: Math.max(current.topSpeedKmh, saved.topSpeedKmh),
        bestDriftCombo: Math.max(current.bestDriftCombo, saved.bestDriftCombo),
      };
      this.cache.set(id, best);
      try {
        this.storage?.setItem(id, JSON.stringify(best));
      } catch {
        // Quota or privacy settings must not interrupt driving; cache remains usable.
      }
    }
    this.dirty.clear();
  }
}
