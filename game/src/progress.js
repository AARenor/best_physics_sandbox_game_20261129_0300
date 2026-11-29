// Local-only workshop records: per-siege bests and one player-owned machine layout.

const BEST_KEY = 'rivetbreaker.bests.v2';
const BLUEPRINT_KEY = 'rivetbreaker.blueprint.v2';

function parse(value, fallback) {
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
}

export class WorkshopRecords {
  constructor() {
    this.bests = parse(localStorage.getItem(BEST_KEY), {});
    this.custom = parse(localStorage.getItem(BLUEPRINT_KEY), []);
  }

  bestFor(index) { return Number(this.bests[index] ?? 0); }
  bestOverall() { return Math.max(0, ...Object.values(this.bests).map(Number)); }

  record(index, score) {
    if (score <= this.bestFor(index)) return false;
    this.bests[index] = score;
    try { localStorage.setItem(BEST_KEY, JSON.stringify(this.bests)); } catch { /* storage is optional */ }
    return true;
  }

  saveMachine(parts) {
    this.custom = parts.map(({ type, x, y, angle }) => ({ type, x, y, angle }));
    try { localStorage.setItem(BLUEPRINT_KEY, JSON.stringify(this.custom)); } catch { /* storage is optional */ }
  }

  savedMachine() {
    return this.custom.length ? this.custom.map((part) => ({ ...part })) : null;
  }
}
