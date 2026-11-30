// BRASSQUAKE: workshop input, trial state, scoring and the animation frame loop.

import { PARTS, PART_BY_ID, RIGS, rivetCost, snapToGrid, inAssemblyGrid } from './part-catalog.js';
import { TRIALS, goalsFor, starsFor, formatClock } from './trial-ladder.js';
import { WreckYardWorld } from './wrecking-world.js';
import { SceneRenderer } from './scene-renderer.js';
import { ImpactEffects } from './impact-effects.js';
import { SoundBank } from './sound-bank.js';

const canvas = document.getElementById('world');
const renderer = new SceneRenderer(canvas);
const sound = new SoundBank();
const ui = {};
for (const id of ['trial-label', 'trial-name', 'objective-label', 'timer-label', 'score-label', 'best-label',
  'budget-label', 'budget-fill', 'parts-list', 'blueprint-list', 'goal-list', 'trial-rail', 'speed-value',
  'speed-fill', 'impact-value', 'impact-fill', 'stress-value', 'stress-fill', 'chain-value', 'flavour',
  'phase-caption', 'hint-caption', 'result-card', 'result-title', 'result-detail', 'result-stars',
  'result-button', 'build-button', 'launch-button', 'reset-button', 'sound-button', 'order-label',
  'save-button', 'free-button']) ui[id] = document.getElementById(id);

const query = new URLSearchParams(location.search);
const STORE_BEST = 'brassquake.bests.v1';
const STORE_RIG = 'brassquake.rig.v1';

function loadStore(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is optional */ }
}

const game = {
  trial: TRIALS[0],
  mode: 'build',
  clock: 0,
  trialIndex: Math.max(0, Math.min(TRIALS.length - 1, Number(query.get('trial') ?? 1) - 1)),
  freeBuild: false,
  rigIndex: 0,
  blueprint: RIGS[0].parts.map((part) => ({ ...part })),
  selected: 'hammer',
  rotation: 0,
  preview: null,
  previewValid: true,
  world: null,
  effects: new ImpactEffects(),
  score: 0,
  best: 0,
  combo: 1,
  chainPeak: 1,
  comboTimer: 0,
  timeLeft: TRIALS[0].seconds,
  impact: 0,
  flash: 0,
  reached: false,
  callout: null,
  paused: false,
  bests: loadStore(STORE_BEST, {}),
  keys: { boost: false, left: false, right: false, hook: false },
  savedRig: loadStore(STORE_RIG, null),
  lastFrame: performance.now(),
};

const currentTrial = () => TRIALS[game.trialIndex];
const budgetLimit = () => game.freeBuild ? 9999 : currentTrial().budget;

function refreshBest() {
  game.best = Math.max(0, ...Object.values(game.bests).map(Number), 0);
}

function buildPartList() {
  ui['parts-list'].innerHTML = PARTS.map((part) => `
    <div class="part${part.id === game.selected ? ' selected' : ''}" data-part="${part.id}">
      <span class="part-icon">${part.icon}</span>
      <span class="part-copy"><b>${part.name}</b><small>${part.note} · ${part.cost}</small></span>
      <span class="part-key">${part.key}</span>
    </div>`).join('');
  for (const row of ui['parts-list'].querySelectorAll('[data-part]')) {
    row.addEventListener('click', () => {
      game.selected = row.dataset.part;
      sound.click();
      buildPartList();
    });
  }
}

function buildRigList() {
  const options = RIGS.map((rig, index) =>
    `<button class="blueprint${!game.savedRig && index === game.rigIndex ? ' selected' : ''}" data-rig="${index}" title="${rig.hint}">${rig.name}</button>`).join('');
  ui['blueprint-list'].innerHTML = options + (game.savedRig ? '<button class="blueprint" id="my-rig">MY RIG</button>' : '');
  for (const button of ui['blueprint-list'].querySelectorAll('[data-rig]')) {
    button.addEventListener('click', () => loadRig(Number(button.dataset.rig)));
  }
  document.getElementById('my-rig')?.addEventListener('click', () => {
    game.blueprint = game.savedRig.map((part) => ({ ...part }));
    game.rigIndex = -1;
    if (game.mode !== 'build') enterBuild();
    buildRigList();
    ui['hint-caption'].textContent = 'LOADED YOUR SAVED RIG';
    sound.click();
  });
}

function buildTrialRail() {
  ui['trial-rail'].innerHTML = TRIALS.map((trial, index) =>
    `<i class="${index < game.trialIndex ? 'won' : index === game.trialIndex && !game.freeBuild ? 'on' : ''}" title="${trial.name}"></i>`).join('');
  ui['goal-list'].innerHTML = goalsFor(currentTrial()).map((goal) => `<li>${goal}</li>`).join('');
}

function loadRig(index) {
  game.rigIndex = (index + RIGS.length) % RIGS.length;
  game.blueprint = RIGS[game.rigIndex].parts.map((part) => ({ ...part }));
  game.savedRig = null;
  if (game.mode !== 'build') enterBuild();
  buildRigList();
  ui['hint-caption'].textContent = `BLUEPRINT: ${RIGS[game.rigIndex].name}`;
  sound.click();
}

function chooseTrial(index) {
  game.trialIndex = Math.max(0, Math.min(TRIALS.length - 1, index));
  game.trial = currentTrial();
  game.freeBuild = false;
  game.best = Number(game.bests[game.trialIndex] ?? 0);
  ui['flavour'].textContent = currentTrial().note;
  enterBuild();
  buildTrialRail();
  buildRigList();
}

function enterFreeBuild() {
  game.freeBuild = true;
  game.best = Number(game.bests.free ?? 0);
  ui['flavour'].textContent = 'FREE WRECK · unlimited rivets. Bolt anything and break the whole yard.';
  enterBuild();
  buildTrialRail();
  buildRigList();
}

function enterBuild() {
  game.world = null;
  game.mode = 'build';
  game.effects.reset();
  game.score = 0;
  game.combo = 1;
  game.chainPeak = 1;
  game.comboTimer = 0;
  game.timeLeft = game.freeBuild ? 999 : currentTrial().seconds;
  game.impact = 0;
  game.flash = 0;
  game.reached = false;
  game.paused = false;
  game.callout = null;
  game.preview = null;
  game.keys.boost = game.keys.left = game.keys.right = game.keys.hook = false;
  ui['result-card'].classList.add('hidden');
  ui['launch-button'].disabled = false;
  ui['phase-caption'].textContent = 'BUILD MODE · BOLT TOGETHER A WRECKING MACHINE';
  ui['hint-caption'].textContent = 'CHOOSE A PART AND CLICK THE GRID';
}

function announce(text, color, x, y, font) {
  game.callout = { text, color, x, y, font, life: 1.25, rotate: -0.035 };
}

function launch() {
  if (game.mode !== 'build') return;
  const parts = game.blueprint;
  if (!parts.some((p) => p.type === 'frame') || !parts.some((p) => p.type === 'wheel')) {
    ui['hint-caption'].textContent = 'BOLT AT LEAST ONE IRON SPAR AND ONE ROLLER';
    return;
  }
  if (rivetCost(parts) > budgetLimit()) {
    ui['hint-caption'].textContent = 'OVER BUDGET · UNBOLT A PART';
    return;
  }
  sound.unlock();
  sound.click();
  game.world = new WreckYardWorld(currentTrial(), parts);
  game.world.onImpact = ({ x, y, power, kind }) => {
    game.impact = Math.max(game.impact, power);
    if (kind === 'rig' && power > 8) {
      game.effects.burst(x, y, power * 0.5, '#ffd271', 5);
      sound.thud(power);
    }
  };
  game.world.onDestroy = ({ kind, x, y }) => {
    game.combo = game.comboTimer > 0 ? Math.min(9, game.combo + 1) : 1;
    game.chainPeak = Math.max(game.chainPeak, game.combo);
    game.comboTimer = 2.4;
    const points = (kind === 'core' ? 520 : 90) * game.combo;
    game.score += points;
    game.flash = 0.8;
    if (kind === 'core') {
      game.effects.burst(x, y, 20, '#7dffe0', 22);
      game.effects.shock(x, y, '#e8fff0', 1.5);
      game.effects.dust(x, y, 9);
      game.effects.label(x, y - 36, `+${points}`, '#b6ffe6', 32);
      announce(`CORE DOWN ×${game.combo}`, '#a9ffe2', 490, 320);
      sound.chime();
    } else {
      game.effects.burst(x, y, 12, '#ffcc79', 16);
      game.effects.shock(x, y, '#fff2b7', 1);
      game.effects.dust(x, y, 6);
      game.effects.label(x, y - 26, `+${points}`, '#ffe39a', 23);
      sound.crack();
    }
    updateGoals();
  };
  game.world.onBreak = ({ x, y }) => {
    game.effects.burst(x, y, 7, '#ffe5a3', 7);
    sound.crack();
  };
  game.world.onHook = () => sound.click();
  game.mode = 'run';
  ui['launch-button'].disabled = true;
  ui['phase-caption'].textContent = 'RUN MODE · SPACE BOOST · A/D TILT · E HOOK';
  ui['hint-caption'].textContent = 'BREAK ALL THREE BEACON CORES BEFORE THE CLOCK ENDS';
}

function updateGoals() {
  if (!game.world) return;
  const items = ui['goal-list'].querySelectorAll('li');
  const cleared = game.world.cleared;
  if (items[0]) items[0].classList.toggle('done', cleared >= 3);
  if (items[1]) items[1].classList.toggle('done', game.reached);
  if (items[2]) items[2].classList.toggle('done', game.chainPeak >= 3);
  ui['order-label'].textContent = `${cleared} / 3`;
}

function finishTrial(won) {
  if (game.mode !== 'run') return;
  game.world.finished = true;
  game.mode = won ? 'won' : 'lost';
  ui['launch-button'].disabled = true;
  const used = (game.freeBuild ? 0 : currentTrial().seconds) - game.timeLeft;
  if (won) {
    const bonus = Math.round(game.timeLeft * 22) + (game.chainPeak - 1) * 240;
    game.score += bonus;
    const stars = game.freeBuild ? 3 : starsFor(game.score, used);
    const key = game.freeBuild ? 'free' : game.trialIndex;
    if (!game.freeBuild && game.score > Number(game.bests[key] ?? 0)) {
      game.bests[key] = game.score;
      saveStore(STORE_BEST, game.bests);
    }
    refreshBest();
    const last = game.trialIndex === TRIALS.length - 1 && !game.freeBuild;
    ui['result-title'].textContent = last ? 'YARD CONQUERED' : 'YARD CLEARED';
    ui['result-detail'].textContent = last
      ? 'All five wreck-yard trials complete'
      : `${Math.round(game.score).toLocaleString()} points · ${formatClock(used)}s · chain ×${game.chainPeak}`;
    ui['result-stars'].textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    ui['result-button'].textContent = last ? 'PLAY AGAIN →' : 'NEXT TRIAL →';
    game.effects.burst(700, 400, 20, '#fff0a8', 24);
    sound.fanfare();
  } else {
    ui['result-title'].textContent = 'YARD HELD';
    ui['result-detail'].textContent = 'The beacons survived. Rebuild and try again.';
    ui['result-stars'].textContent = '☆ ☆ ☆';
    ui['result-button'].textContent = 'RETRY TRIAL →';
    sound.fail();
  }
  ui['result-card'].classList.remove('hidden');
  ui['phase-caption'].textContent = won ? 'TRIAL COMPLETE' : 'OUT OF TIME';
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: (event.clientX - rect.left) * canvas.width / rect.width,
    y: (event.clientY - rect.top) * canvas.height / rect.height };
}

function placePart(event) {
  if (game.mode !== 'build') return;
  const point = canvasPoint(event);
  if (!inAssemblyGrid(point.x, point.y)) {
    ui['hint-caption'].textContent = 'CLICK INSIDE THE ASSEMBLY GRID';
    return;
  }
  const spot = snapToGrid(point.x, point.y);
  const at = game.blueprint.findIndex((part) => part.x === spot.x && part.y === spot.y);
  if (event.button === 2 || at !== -1) {
    if (at !== -1) game.blueprint.splice(at, 1);
    sound.click();
    return;
  }
  if (rivetCost(game.blueprint) + PART_BY_ID[game.selected].cost > budgetLimit()) {
    ui['hint-caption'].textContent = 'NOT ENOUGH RIVETS';
    return;
  }
  game.blueprint.push({ type: game.selected, x: spot.x, y: spot.y, angle: game.rotation });
  sound.click();
  ui['hint-caption'].textContent = `${PART_BY_ID[game.selected].name} BOLTED · ${rivetCost(game.blueprint)} RIVETS`;
}

canvas.addEventListener('mousedown', (event) => {
  event.preventDefault();
  sound.unlock();
  placePart(event);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('mousemove', (event) => {
  const point = canvasPoint(event);
  game.preview = inAssemblyGrid(point.x, point.y) ? snapToGrid(point.x, point.y) : null;
  game.previewValid = rivetCost(game.blueprint) + PART_BY_ID[game.selected].cost <= budgetLimit();
});

const partKeys = Object.fromEntries(PARTS.map((part) => [part.key, part.id]));
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'enter', 'backspace', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
  if (partKeys[key] && game.mode === 'build') {
    game.selected = partKeys[key];
    buildPartList();
    sound.click();
  } else if (key === 'r' && game.mode === 'build') {
    game.rotation = (game.rotation + Math.PI / 8) % (Math.PI * 2);
    ui['hint-caption'].textContent = `PART ROTATION ${Math.round(game.rotation * 180 / Math.PI)}°`;
  } else if (key === 'x' && game.mode === 'build') {
    game.blueprint.pop();
    sound.click();
  } else if (key === 'n') {
    loadRig(game.rigIndex + 1);
  } else if (key === 'enter') {
    if (game.mode === 'build') launch();
    else if (game.mode === 'won' || game.mode === 'lost') ui['result-button'].click();
  } else if (key === 'backspace') {
    enterBuild();
  } else if (key === ' ') {
    game.keys.boost = true;
  } else if (key === 'a' || key === 'arrowleft') {
    game.keys.left = true;
  } else if (key === 'd' || key === 'arrowright') {
    game.keys.right = true;
  } else if (key === 'e') {
    game.keys.hook = true;
  } else if (key === 'p' && game.mode === 'run') {
    game.paused = !game.paused;
    ui['phase-caption'].textContent = game.paused ? 'PAUSED · P TO RESUME' : 'RUN MODE';
  } else if (key === 'm') {
    ui['sound-button'].click();
  }
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') game.keys.boost = false;
  if (key === 'a' || key === 'arrowleft') game.keys.left = false;
  if (key === 'd' || key === 'arrowright') game.keys.right = false;
  if (key === 'e') game.keys.hook = false;
});

ui['launch-button'].addEventListener('click', launch);
ui['build-button'].addEventListener('click', enterBuild);
ui['reset-button'].addEventListener('click', enterBuild);
ui['sound-button'].addEventListener('click', () => {
  const on = sound.toggle();
  ui['sound-button'].textContent = on ? 'SOUND ON' : 'SOUND OFF';
  ui['sound-button'].classList.toggle('off', !on);
});
ui['save-button'].addEventListener('click', () => {
  game.savedRig = game.blueprint.map((part) => ({ ...part }));
  saveStore(STORE_RIG, game.savedRig);
  buildRigList();
  ui['hint-caption'].textContent = `RIG KEPT · ${game.blueprint.length} PARTS`;
  sound.click();
});
ui['free-button'].addEventListener('click', enterFreeBuild);
ui['result-button'].addEventListener('click', () => {
  if (game.mode === 'won') {
    if (game.trialIndex === TRIALS.length - 1 && !game.freeBuild) chooseTrial(0);
    else chooseTrial(game.trialIndex + 1);
  } else enterBuild();
});

function updateReadouts(dt) {
  ui['trial-label'].textContent = game.freeBuild ? 'FREE' : `${game.trialIndex + 1} / ${TRIALS.length}`;
  ui['trial-name'].textContent = game.freeBuild ? 'OPEN WRECK YARD' : currentTrial().name;
  ui['objective-label'].textContent = 'SHATTER 3 BEACON CORES';
  ui['timer-label'].textContent = game.freeBuild ? '∞' : formatClock(game.timeLeft);
  ui['score-label'].textContent = Math.round(game.score).toLocaleString();
  ui['best-label'].textContent = Math.round(game.best).toLocaleString();
  ui['budget-label'].textContent = `${rivetCost(game.blueprint)} / ${budgetLimit() === 9999 ? '∞' : budgetLimit()}`;
  ui['budget-fill'].style.width = `${Math.min(100, rivetCost(game.blueprint) / Math.max(1, budgetLimit()) * 100)}%`;
  ui['chain-value'].textContent = `×${game.combo}`;
  const world = game.world;
  const speed = world ? world.speed : 0;
  ui['speed-value'].textContent = `${speed.toFixed(1)} m/s`;
  ui['speed-fill'].style.width = `${Math.min(100, speed / 30 * 100)}%`;
  ui['impact-value'].textContent = `${game.impact.toFixed(1)} kN`;
  ui['impact-fill'].style.width = `${Math.min(100, game.impact / 22 * 100)}%`;
  ui['stress-value'].textContent = `${Math.round(world ? world.stress : 0)}%`;
  ui['stress-fill'].style.width = `${world ? world.stress : 0}%`;
  if (game.impact > 0) game.impact = Math.max(0, game.impact - dt * 12);
  if (game.comboTimer > 0) {
    game.comboTimer -= dt;
    if (game.comboTimer <= 0) game.combo = 1;
  }
  if (game.callout) {
    game.callout.life -= dt;
    if (game.callout.life <= 0) game.callout = null;
  }
  game.flash = Math.max(0, game.flash - dt * 2.4);
}

function frame(now) {
  const dt = Math.min(0.033, Math.max(0, (now - game.lastFrame) / 1000));
  game.lastFrame = now;
  game.clock += dt;
  game.effects.tick(dt);
  if (game.mode === 'run' && !game.paused && game.world) {
    game.world.step(dt, {
      boost: game.keys.boost,
      tilt: (game.keys.left ? -1 : 0) + (game.keys.right ? 1 : 0),
      grapple: game.keys.hook,
    });
    if (game.world.chassis.position.x > 620) game.reached = true;
    if (!game.freeBuild) game.timeLeft -= dt;
    if (game.world.cores.length === 0) finishTrial(true);
    else if (!game.freeBuild && game.timeLeft <= 0) finishTrial(false);
    updateGoals();
  }
  updateReadouts(dt);
  renderer.render(game);
  requestAnimationFrame(frame);
}

// Playtest hook: lets the maker take real in-browser screenshots at chosen moments.
window.__brassApi = {
  state: () => ({
    mode: game.mode, trial: game.trialIndex, cores: game.world?.cores.length ?? 3,
    silos: game.world?.blocks.length ?? null, x: Math.round(game.world?.chassis.position.x ?? 0),
    speed: game.world ? Number(game.world.speed.toFixed(1)) : 0,
    score: game.score, combo: game.combo, time: Number(game.timeLeft.toFixed(1)),
    parts: game.blueprint.length, rivets: rivetCost(game.blueprint),
  }),
  launch,
  setTrial: chooseTrial,
  loadRig,
  boost: (on) => { game.keys.boost = Boolean(on); },
  hook: (on) => { game.keys.hook = Boolean(on); },
  addPart: (type, x, y, angle = 0) => game.blueprint.push({ type, x, y, angle }),
  clearRig: () => { game.blueprint = []; },
  announce: (text, color) => announce(text, color, 490, 320),
};

refreshBest();
game.trial = currentTrial();
ui['flavour'].textContent = currentTrial().note;
buildPartList();
buildRigList();
buildTrialRail();
enterBuild();
requestAnimationFrame(frame);
