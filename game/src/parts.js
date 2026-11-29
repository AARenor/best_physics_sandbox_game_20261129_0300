// Part catalogue and the workshop's saved machine layouts.
// Each blueprint is a list of {type, x, y, angle} placements in world coordinates.

export const GRID = { x: 32, y: 360, step: 20, cols: 11, rows: 7 };

export const PART_TYPES = [
  { id: 'frame', key: '1', name: 'IRON FRAME', note: 'rigid chassis beam', cost: 8, icon: '▤' },
  { id: 'wheel', key: '2', name: 'ROLLER WHEEL', note: 'grip for the ramp', cost: 6, icon: '◎' },
  { id: 'hammer', key: '3', name: 'FLAIL HAMMER', note: 'automatic mass breaker', cost: 14, icon: '✦' },
  { id: 'rocket', key: '4', name: 'BOOST ROCKET', note: 'hold SPACE for thrust', cost: 10, icon: '▲' },
  { id: 'brace', key: '5', name: 'STEEL BRACE', note: 'stiffens the frame', cost: 4, icon: '║' },
  { id: 'armor', key: '6', name: 'COPPER PLATE', note: 'absorbs a hard hit', cost: 7, icon: '▣' },
  { id: 'spring', key: '7', name: 'LEAF SPRING', note: 'softens the landing', cost: 5, icon: '≋' },
  { id: 'motor', key: '8', name: 'DRIVE MOTOR', note: 'powered wheel torque', cost: 9, icon: '✥' },
  { id: 'lift', key: '9', name: 'LIFT BAG', note: 'upward buoyant force', cost: 10, icon: '◉' },
  { id: 'grapple', key: '0', name: 'GRAPPLE ANCHOR', note: 'E fires a reeling line', cost: 9, icon: '⌁' },
];
export const PART_BY_ID = Object.fromEntries(PART_TYPES.map((part) => [part.id, part]));

const frame = (x, y, angle = 0) => ({ type: 'frame', x, y, angle });
const motor = (x, y, angle = 0) => ({ type: 'motor', x, y, angle });
const lift = (x, y, angle = 0) => ({ type: 'lift', x, y, angle });
const grapple = (x, y, angle = 0) => ({ type: 'grapple', x, y, angle });
const wheel = (x, y) => ({ type: 'wheel', x, y, angle: 0 });
const hammer = (x, y, angle = 0.4) => ({ type: 'hammer', x, y, angle });
const rocket = (x, y, angle = 0) => ({ type: 'rocket', x, y, angle });
const brace = (x, y, angle = 0) => ({ type: 'brace', x, y, angle });
const armor = (x, y, angle = 0) => ({ type: 'armor', x, y, angle });
const spring = (x, y, angle = 0) => ({ type: 'spring', x, y, angle });

export const BLUEPRINTS = [
  {
    name: 'BREAKER',
    hint: 'balanced hammer rig',
    parts: [frame(132, 470), frame(132, 446), wheel(82, 490), wheel(182, 490), armor(112, 452),
      rocket(62, 452), brace(152, 416), hammer(146, 470, 0.35)],
  },
  {
    name: 'BATTERING RAM',
    hint: 'mass over speed',
    parts: [frame(132, 470), frame(132, 446), frame(132, 422), wheel(78, 490), wheel(186, 490),
      armor(110, 448), armor(160, 448), brace(132, 392), rocket(60, 452)],
  },
  {
    name: 'VAULT FLAIL',
    hint: 'twin hammers',
    parts: [frame(132, 470), wheel(82, 490), wheel(182, 490), brace(132, 426),
      hammer(96, 470, -0.5), hammer(172, 470, 0.65), spring(132, 448, Math.PI / 2)],
  },
  {
    name: 'ROCKET SLED',
    hint: 'speed over mass',
    parts: [frame(132, 470), wheel(82, 490), wheel(182, 490), rocket(62, 450), rocket(62, 430),
      armor(150, 450), hammer(140, 470, 0.6)],
  },
  {
    name: 'SKY CRANE',
    hint: 'lift bags and a reeling anchor',
    parts: [frame(132, 470), frame(132, 446), wheel(82, 490), wheel(182, 490),
      motor(152, 452), lift(112, 422), lift(172, 422), grapple(72, 448), hammer(152, 470, 0.45)],
  },
  {
    name: 'GRAPPLER',
    hint: 'hook, haul, then hammer',
    parts: [frame(132, 470), frame(132, 446), wheel(82, 490), wheel(182, 490),
      motor(172, 452), grapple(72, 448), armor(152, 448), hammer(182, 470, 0.55), spring(112, 450)],
  },
  { name: 'EMPTY BENCH', hint: 'build from scratch', parts: [] },
];

export function budgetOf(parts) {
  return parts.reduce((sum, part) => sum + (PART_BY_ID[part.type]?.cost ?? 0), 0);
}

export function snapToGrid(x, y) {
  return {
    x: Math.round((x - GRID.x) / GRID.step) * GRID.step + GRID.x,
    y: Math.round((y - GRID.y) / GRID.step) * GRID.step + GRID.y,
  };
}

export function inBuildGrid(x, y) {
  return x >= GRID.x - 6 && x <= GRID.x + GRID.step * (GRID.cols - 1) + 6 &&
    y >= GRID.y - 6 && y <= GRID.y + GRID.step * (GRID.rows - 1) + 6;
}

// The flail's anchor stays on the chassis; its arm points up and rotates with `angle`.
export function hammerGeometry(part) {
  const dx = Math.sin(part.angle);
  const dy = -Math.cos(part.angle);
  return {
    armX: part.x + dx * 44,
    armY: part.y + dy * 44,
    ballX: part.x + dx * 88,
    ballY: part.y + dy * 88,
  };
}
