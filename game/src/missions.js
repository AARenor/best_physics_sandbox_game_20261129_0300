// Siege definitions: short, winnable challenges that turn the sandbox into a game.

export const SIEGES = [
  {
    name: 'THE COPPER GATE',
    note: 'Break all three furnace cores. A light wall, a short run-up, plenty of rivets.',
    budget: 100,
    seconds: 75,
    rows: 3,
    coreHp: 44,
    blockHp: 20,
    gap: 84,
    towerHeight: 3,
  },
  {
    name: 'THE GLASS FOUNDRY',
    note: 'Taller stacks and hardened cores. Bring a heavier hammer or more boost.',
    budget: 115,
    seconds: 70,
    rows: 4,
    coreHp: 60,
    blockHp: 26,
    gap: 80,
    towerHeight: 4,
  },
  {
    name: 'THE IRON CITADEL',
    note: 'Three armoured stacks. Break the joints, drop the cores, cash the chain.',
    budget: 135,
    seconds: 70,
    rows: 5,
    coreHp: 78,
    blockHp: 34,
    gap: 78,
    towerHeight: 5,
  },
  {
    name: 'THE SKY FOUNDRY',
    note: 'The furnace stands across a trench. Use lift bags or a grapple to cross and strike from above.',
    budget: 135,
    seconds: 70,
    rows: 4,
    coreHp: 54,
    blockHp: 25,
    gap: 88,
    towerHeight: 4,
    floorY: 600,
    sky: true,
  },
];

export function goalsFor(siege) {
  return [
    'Shatter all 3 furnace cores',
    siege.sky ? 'Cross the trench and reach the sky forge' : 'Reach the citadel in one run',
    'Finish with a chain of ×3 or better',
  ];
}

export function starsFor(score, secondsUsed) {
  let stars = 1;
  if (secondsUsed < 34) stars = 2;
  if (secondsUsed < 22 && score > 1800) stars = 3;
  return stars;
}

export function formatTime(value) {
  return Math.max(0, value).toFixed(1);
}
