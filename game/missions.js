export const MISSIONS = [
  {
    id: 'far-light', code: '01', name: 'The Far Light', weather: 'CALM AIR',
    brief: 'Carry the sun-core across the Foundry Gap and settle it on the receiver.',
    time: 90, wind: 0.000035, gust: 0.000012, targetX: 1810, targetMinY: 260, targetMaxY: 585,
    targetWidth: 470, color: '#ffb34d', reward: 1500, hazards: [],
  },
  {
    id: 'needle-pass', code: '02', name: 'Needle Pass', weather: 'CROSSWIND',
    brief: 'Thread the watchtowers in a hard westerly. Keep the core clear of the stone.',
    time: 75, wind: 0.000055, gust: 0.000022, targetX: 1940, targetMinY: 230, targetMaxY: 555,
    targetWidth: 380, color: '#78d8bd', reward: 2200,
    hazards: [{ x: 1230, y: 700, w: 130, h: 220 }, { x: 1510, y: 740, w: 120, h: 160 }],
  },
  {
    id: 'storm-anvil', code: '03', name: 'Storm Anvil', weather: 'GUST FRONT',
    brief: 'Deliver a heavy core through rolling gusts. A light frame may not hold.',
    time: 70, wind: 0.000025, gust: 0.000018, targetX: 1780, targetMinY: 220, targetMaxY: 520,
    hazards: [{ x: 1150, y: 760, w: 110, h: 180 }, { x: 1430, y: 800, w: 110, h: 140 }],
    targetWidth: 380, color: '#d99cff', reward: 3000,
  },
];

export class MissionDirector {
  constructor() { this.index = 0; this.completed = new Set(); }
  get current() { return MISSIONS[this.index]; }
  select(id) { const index = MISSIONS.findIndex((mission) => mission.id === id); if (index >= 0) this.index = index; }
  cycle(delta) { this.index = (this.index + delta + MISSIONS.length) % MISSIONS.length; }
  complete(score) { this.completed.add(this.current.id); return Math.round(score + this.current.reward); }
  progress(world) {
    const core = world.core;
    if (!core) return 0;
    return Math.max(0, Math.min(1, (core.position.x - 690) / (this.current.targetX - 690)));
  }
}
