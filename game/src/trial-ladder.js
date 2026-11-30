// Five short wreck-yard trials. Each is winnable in under ninety seconds.

export const TRIALS = [
  {
    name: 'THE COPPER SILO',
    note: 'Three soft silos on a short run-up. A swinging maul does the work.',
    budget: 100, seconds: 90, gap: 84, towerHeight: 3, coreHp: 40, blockHp: 18,
  },
  {
    name: 'THE GLASS WINCH',
    note: 'Taller stacks and glassy cores. Add mass or a second maul.',
    budget: 112, seconds: 90, gap: 82, towerHeight: 4, coreHp: 56, blockHp: 24,
  },
  {
    name: 'THE IRON RANGE',
    note: 'Hardened brick and heavy caps. Break the joints to start a collapse.',
    budget: 130, seconds: 90, gap: 78, towerHeight: 5, coreHp: 72, blockHp: 32,
  },
  {
    name: 'THE CHASM YARD',
    note: 'A trench before the silos. Lift canopies or a hook get you across.',
    budget: 135, seconds: 90, gap: 88, towerHeight: 4, coreHp: 52, blockHp: 23, floorY: 600, chasm: true,
  },
  {
    name: 'THE SKY CRUCIBLE',
    note: 'The final gantry sits high. Boost, lift and hook to reach it.',
    budget: 145, seconds: 90, gap: 86, towerHeight: 4, coreHp: 48, blockHp: 22, floorY: 600, chasm: true, sky: true,
  },
];

export function goalsFor(trial) {
  return [
    'Shatter all 3 beacon cores',
    trial.chasm ? 'Cross the open trench' : 'Reach the yard in one run',
    'Finish a chain of ×3 or better',
  ];
}

export function starsFor(score, secondsUsed) {
  if (secondsUsed < 28 && score > 2400) return 3;
  if (secondsUsed < 52) return 2;
  return 1;
}

export function formatClock(value) {
  return Math.max(0, value).toFixed(1);
}
