// Rivetbreaker: workshop input, siege state, scoring and the frame loop.

import { BLUEPRINTS, GRID, PART_BY_ID, PART_TYPES, budgetOf, inBuildGrid, snapToGrid } from './parts.js';
import { SIEGES, formatTime, goalsFor, starsFor } from './missions.js';
import { SiegeWorld } from './physics.js';
import { Renderer } from './renderer.js';
import { Effects } from './effects.js';
import { SoundBank } from './audio.js';
import { WorkshopRecords } from './progress.js';

const canvas = document.getElementById('world');
const renderer = new Renderer(canvas);
const sound = new SoundBank();
const ui = {};
for (const id of ['siege-label', 'siege-name', 'objective-label', 'timer-label', 'score-label', 'best-label',
  'budget-label', 'budget-fill', 'parts-list', 'blueprint-list', 'goal-list', 'speed-value', 'speed-fill',
  'impact-value', 'impact-fill', 'stress-value', 'stress-fill', 'combo-value', 'flavour', 'phase-caption',
  'hint-caption', 'banner', 'banner-title', 'banner-detail', 'banner-action', 'build-button', 'launch-button',
  'reset-button', 'sound-button', 'order-progress', 'mission-tabs', 'save-button', 'sandbox-button']) ui[id] = document.getElementById(id);

const query = new URLSearchParams(location.search);
const game = {
  mode: 'build',
  clock: 0,
  effects: new Effects(),
  siegeIndex: Math.max(0, Math.min(SIEGES.length - 1, Number(query.get('siege') ?? 1) - 1)),
  blueprintIndex: 0,
  blueprint: BLUEPRINTS[0].parts.map((part) => ({ ...part })),
  selected: 'hammer',
  rotation: 0,
  preview: null,
  previewValid: true,
  world: null,
  score: 0,
  best: 0,
  combo: 1,
  chainPeak: 1,
  comboTimer: 0,
  timeLeft: SIEGES[0].seconds,
  impactReadout: 0,
  flash: 0,
  reached: false,
  sandbox: false,
  records: new WorkshopRecords(),
  grappleWanted: false,
  winPending: 0,
  newBest: false,
  paused: false,
  goals: [false, false, false],
  lastTextAt: -10,

};
game.timeLeft = SIEGES[game.siegeIndex].seconds;

game.best = game.records.bestOverall();
const currentSiege = () => SIEGES[game.siegeIndex];
const maxBudget = () => (game.sandbox ? 999 : currentSiege().budget);

function buildMissionTabs() {
  ui['mission-tabs'].innerHTML = SIEGES.map((siege, index) =>
    `<button type="button" data-siege="${index}" class="${!game.sandbox && game.siegeIndex === index ? 'active' : ''}${game.records.bestFor(index) ? ' saved' : ''}" title="${siege.name}">${index + 1}</button>`
  ).join('') + `<button type="button" data-siege="free" class="${game.sandbox ? 'active' : ''}">FREE</button>`;
  for (const button of ui['mission-tabs'].querySelectorAll('button')) {
    button.addEventListener('click', () => {
      if (button.dataset.siege === 'free') enterSandbox();
      else enterSiege(Number(button.dataset.siege));
    });
  }
}

function enterSiege(index) {
  game.siegeIndex = Math.max(0, Math.min(SIEGES.length - 1, index));
  game.sandbox = false;
  game.timeLeft = currentSiege().seconds;
  game.score = 0;
  game.best = game.records.bestFor(game.siegeIndex);
  ui['flavour'].textContent = currentSiege().note;
  enterBuild();
  buildBlueprintList();
  buildMissionTabs();
}

function enterSandbox() {
  game.sandbox = true;
  game.timeLeft = 999;
  game.score = 0;
  game.best = game.records.bestFor('free');
  ui['flavour'].textContent = 'FREE BUILD · unlimited rivets. Save your rig and break anything you like.';
  enterBuild();
  buildBlueprintList();
  buildMissionTabs();
}

function saveRig() {
  game.records.saveMachine(game.blueprint);
  const saved = game.records.savedMachine();
  if (saved) game.blueprint = saved;
  ui['hint-caption'].textContent = `RIG SAVED · ${saved.length} PARTS`;
  sound.unlock();
}

function buildPartList() {
  ui['parts-list'].innerHTML = PART_TYPES.map((part) => `
    <div class="part${part.id === game.selected ? ' selected' : ''}" data-part="${part.id}">
      <div class="part-icon">${part.icon}</div>
      <div class="part-copy"><b>${part.name}</b><small>${part.note} · ${part.cost} rivets</small></div>
      <div class="part-key">${part.key}</div>
    </div>`).join('');
  for (const row of ui['parts-list'].querySelectorAll('.part')) {
    row.addEventListener('click', () => {
      game.selected = row.dataset.part;
      sound.unlock();
      buildPartList();
    });
  }
}
function buildBlueprintList() {
  const saved = game.records.savedMachine();
  ui['blueprint-list'].innerHTML = BLUEPRINTS.map((bp, index) =>
    `<button class="blueprint${index === game.blueprintIndex ? ' selected' : ''}" data-bp="${index}" type="button" title="${bp.hint}">${bp.name}</button>`
  ).join('') + (saved ? '<button class="blueprint" id="saved-rig" type="button" title="Your locally saved machine">MY RIG</button>' : '');
  for (const button of ui['blueprint-list'].querySelectorAll('[data-bp]')) {
    button.addEventListener('click', () => loadBlueprint(Number(button.dataset.bp)));
  }
  document.getElementById('saved-rig')?.addEventListener('click', () => {
    game.blueprint = game.records.savedMachine();
    if (game.mode !== 'build') enterBuild();
    buildBlueprintList();
    ui['hint-caption'].textContent = 'LOADED: MY SAVED RIG';
  });
}

function loadBlueprint(index) {
  game.blueprintIndex = (index + BLUEPRINTS.length) % BLUEPRINTS.length;
  game.blueprint = BLUEPRINTS[game.blueprintIndex].parts.map((part) => ({ ...part }));
  game.rotation = 0;
  if (game.mode !== 'build') enterBuild();
  buildBlueprintList();
  ui['hint-caption'].textContent = `LOADED: ${BLUEPRINTS[game.blueprintIndex].name}`;
}

function enterBuild() {
  game.world = null;
  game.mode = 'build';
  game.effects.reset();
  game.score = 0;
  game.best = game.records.bestFor(game.sandbox ? 'free' : game.siegeIndex);
  game.newBest = false;
  game.timeLeft = game.sandbox ? 999 : currentSiege().seconds;
  game.combo = 1;
  game.chainPeak = 1;
  game.reached = false;
  game.paused = false;
  game.winPending = 0;
  game.grappleWanted = false;
  game.goals = [false, false, false];
  ui.banner.classList.add('hidden');
  ui['launch-button'].disabled = false;
  ui['phase-caption'].textContent = 'BUILD MODE · FIT YOUR BREAKING MACHINE';
}

function launch() {
  if (game.mode !== 'build') return;
  const parts = game.blueprint;
  const hasFrame = parts.some((part) => part.type === 'frame');
  const hasWheel = parts.some((part) => part.type === 'wheel');
  if (!hasFrame || !hasWheel) {
    ui['hint-caption'].textContent = 'BOLT AT LEAST ONE FRAME AND ONE WHEEL';
    return;
  }
  if (budgetOf(parts) > maxBudget()) {
    ui['hint-caption'].textContent = 'OVER BUDGET · REMOVE A PART';
    return;
  }
  sound.unlock();
  game.world = new SiegeWorld(currentSiege(), parts);
  game.world.onImpact = handleImpact;
  game.world.onDestroy = handleDestroy;
  game.world.onBreak = (where) => {
    game.effects.burst(where.x, where.y, 5, '#ffc37e', 9);
    game.effects.kick(2);
  };
  game.world.onGrapple = (where) => {
    game.effects.ring(where.x, where.y, 12, '#ffd08a');
    game.effects.text(where.x, where.y - 30, 'HOOKED', '#ffd08a', 18, true);
    sound.impact(5);
  };
  game.mode = 'run';
  game.score = 0;
  game.combo = 1;
  game.chainPeak = 1;
  game.impactReadout = 0;
  game.timeLeft = game.sandbox ? 999 : currentSiege().seconds;
  game.reached = false;
  game.grappleWanted = false;
  game.goals = [false, false, false];
  game.preview = null;
  ui.banner.classList.add('hidden');
  ui['launch-button'].disabled = true;
  ui['phase-caption'].textContent = 'MACHINE RELEASED · SPACE BOOST · E GRAPPLE · A/D TILT';
  sound.launch();
}

function showImpactText(x, y, label, color, size, force = false) {
  if (!force && game.clock - game.lastTextAt < 0.34) return;
  if (force && game.clock - game.lastTextAt < 0.35) y -= 30;
  game.lastTextAt = game.clock;
  game.effects.text(x, y, label, color, size);
}
function handleImpact(hit) {
  const power = hit.power;
  game.impactReadout = Math.max(game.impactReadout, power);
  const structural = hit.kind === 'core' || hit.kind === 'block';
  if (structural) game.goals[1] = true;
  if (structural && power > 4.5) {
    game.combo = Math.min(9, game.combo + (power > 9 ? 1 : 0));
    game.chainPeak = Math.max(game.chainPeak, game.combo);
    game.comboTimer = 2.2;
    game.score += Math.round(power * 5 * game.combo);
  }
  const color = hit.kind === 'core' ? '#a5fff0' : '#ffc981';
  game.effects.burst(hit.x, hit.y, power, color, hit.kind === 'rig' ? 7 : 15);
  game.effects.kick(Math.min(11, power * 0.55));
  game.flash = Math.min(1, game.flash + power / 18);
  sound.impact(power);
  if (power > 8 && structural) {
    showImpactText(hit.x, hit.y - 22, hit.kind === 'core' ? 'CORE HIT' : 'CRACK', '#ffe0a0', 24);
  }
}
function handleDestroy(event) {
  if (event.kind === 'core') {
    game.score += 400 * game.combo;
    game.combo = Math.min(9, game.combo + 1);
    game.chainPeak = Math.max(game.chainPeak, game.combo);
    game.effects.burst(event.x, event.y, 20, '#9dfff0', 30);
    game.effects.burst(event.x, event.y, 12, '#ffd08a', 18);
    game.effects.ring(event.x, event.y, 20, '#b6fff3');
    showImpactText(event.x, event.y - 32, 'CORE SHATTERED +400', '#c4fff5', 25, true);
    game.effects.kick(14);
    sound.shatter();
    if (game.world.cores.length === 0 && game.winPending === 0) game.winPending = 0.9;
  } else {
    game.score += 40 * game.combo;
    game.effects.burst(event.x, event.y, 9, '#c79b6f', 14);
    game.effects.dust(event.x, event.y, 5);
  }
}
function finish(won) {
  if (game.mode !== 'run') return;
  const duration = (game.sandbox ? 999 : currentSiege().seconds) - game.timeLeft;
  const stars = won ? starsFor(game.score, duration) : 0;
  game.newBest = game.records.record(game.sandbox ? 'free' : game.siegeIndex, game.score);
  game.best = game.records.bestFor(game.sandbox ? 'free' : game.siegeIndex);
  game.mode = won ? 'win' : 'lose';
  game.goals[0] = won;
  game.goals[1] = game.reached || game.goals[1];
  game.goals[2] = game.chainPeak >= 3;
  ui['phase-caption'].textContent = won ? 'TRIAL COMPLETE · CITADEL BREACHED' : 'SIEGE FAILED · REBUILD AND RETRY';
  ui['banner-title'].textContent = won ? (game.sandbox ? 'FOUNDRY CLEARED' : 'CITADEL BREACHED') : 'MACHINE STALLED';
  const mark = stars > 0 ? '◆'.repeat(stars) + '◇'.repeat(3 - stars) : '◇◇◇';
  ui['banner-detail'].textContent = won
    ? `${mark} · ${game.score.toLocaleString()} points · ${formatTime(duration)}s${game.newBest ? ' · NEW BEST' : ''}`
    : `Cores left: ${game.world.cores.length} · score ${game.score.toLocaleString()}`;
  ui['banner-action'].textContent = won
    ? (game.sandbox ? 'BACK TO TRIALS' : game.siegeIndex < SIEGES.length - 1 ? 'NEXT SIEGE' : 'FREE BUILD')
    : 'REBUILD MACHINE';
  ui.banner.classList.remove('hidden');
  buildMissionTabs();
  if (won) sound.win();
}

function nextStep() {
  if (game.mode === 'win') {
    if (game.sandbox) enterSiege(0);
    else if (game.siegeIndex < SIEGES.length - 1) enterSiege(game.siegeIndex + 1);
    else enterSandbox();
  } else {
    enterBuild();
    buildBlueprintList();
  }
}

function placeAt(x, y) {
  const snapped = snapToGrid(x, y);
  const part = { type: game.selected, x: snapped.x, y: snapped.y, angle: game.rotation };
  const cost = budgetOf(game.blueprint) + PART_BY_ID[part.type].cost;
  if (!inBuildGrid(snapped.x, snapped.y) || cost > maxBudget()) return false;
  const existing = game.blueprint.findIndex((p) => Math.abs(p.x - snapped.x) < 4 && Math.abs(p.y - snapped.y) < 4);
  if (existing !== -1) game.blueprint[existing] = part;
  else game.blueprint.push(part);
  return true;
}

function removeAt(x, y) {
  let best = -1;
  let bestDistance = 34;
  game.blueprint.forEach((part, index) => {
    const distance = Math.hypot(part.x - x, part.y - y);
    if (distance < bestDistance) { bestDistance = distance; best = index; }
  });
  if (best !== -1) game.blueprint.splice(best, 1);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * canvas.width / rect.width * (980 / canvas.width),
    y: (event.clientY - rect.top) * canvas.height / rect.height * (786 / canvas.height),
  };
}

let dragging = false;
let lastCell = '';
canvas.addEventListener('pointerdown', (event) => {
  sound.unlock();
  if (game.mode !== 'build') return;
  const p = canvasPoint(event);
  if (event.button === 2) { removeAt(p.x, p.y); return; }
  dragging = true;
  lastCell = `${p.x},${p.y}`;
  placeAt(p.x, p.y);
});
canvas.addEventListener('pointermove', (event) => {
  if (game.mode !== 'build') { game.preview = null; return; }
  const p = canvasPoint(event);
  const snapped = snapToGrid(p.x, p.y);
  game.preview = { type: game.selected, x: snapped.x, y: snapped.y, angle: game.rotation };
  game.previewValid = inBuildGrid(snapped.x, snapped.y) &&
    budgetOf(game.blueprint) + PART_BY_ID[game.selected].cost <= maxBudget();
  if (dragging && event.buttons === 1) {
    const cell = `${snapped.x},${snapped.y}`;
    if (cell !== lastCell) { lastCell = cell; placeAt(p.x, p.y); }
  }
});
window.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('wheel', (event) => {
  if (game.mode !== 'build') return;
  event.preventDefault();
  game.rotation += Math.PI / 4 * (event.deltaY > 0 ? 1 : -1);
}, { passive: false });

window.addEventListener('keydown', (event) => {
  if (event.repeat && event.code !== 'Space') return;
  const part = PART_TYPES.find((p) => p.key === event.key);
  if (part) { game.selected = part.id; buildPartList(); return; }
  switch (event.code) {
    case 'Enter': launch(); break;
    case 'Backspace': event.preventDefault(); enterBuild(); break;
    case 'KeyR':
      if (game.mode === 'build') game.rotation += Math.PI / 4;
      else enterBuild();
      break;
    case 'KeyX': if (game.mode === 'build' && game.preview) removeAt(game.preview.x, game.preview.y); break;
    case 'KeyN': loadBlueprint(game.blueprintIndex + 1); break;
    case 'KeyP': if (game.mode === 'run') game.paused = !game.paused; break;
    case 'KeyE': if (game.mode === 'run') game.grappleWanted = !game.grappleWanted; break;
    case 'KeyM': toggleSound(); break;
    case 'Space': event.preventDefault(); break;
    default: break;
  }
});

function toggleSound() {
  sound.enabled = !sound.enabled;
  ui['sound-button'].textContent = sound.enabled ? 'SOUND ON' : 'SOUND OFF';
  ui['sound-button'].classList.toggle('on', sound.enabled);
}
ui['sound-button'].classList.add('on');
ui['sound-button'].addEventListener('click', toggleSound);
ui['build-button'].addEventListener('click', enterBuild);
ui['launch-button'].addEventListener('click', launch);
ui['reset-button'].addEventListener('click', enterBuild);
ui['save-button'].addEventListener('click', saveRig);
ui['sandbox-button'].addEventListener('click', enterSandbox);
ui['banner-action'].addEventListener('click', nextStep);

function updateUI() {
  const siege = currentSiege();
  const budget = budgetOf(game.blueprint);
  ui['siege-label'].textContent = game.sandbox ? 'FREE' : `${game.siegeIndex + 1} / ${SIEGES.length}`;
  ui['objective-label'].textContent = game.sandbox ? 'FREE BUILD · 10 PART TYPES' : 'BREAK 3 FURNACE CORES';
  ui['siege-name'].textContent = siege.name;
  ui['timer-label'].textContent = game.sandbox ? '∞' : formatTime(game.timeLeft);
  ui['score-label'].textContent = game.score.toLocaleString();
  ui['best-label'].textContent = game.best.toLocaleString();
  ui['budget-label'].textContent = `${budget} / ${maxBudget()}`;
  ui['budget-fill'].style.width = `${Math.min(100, budget / maxBudget() * 100)}%`;
  ui['combo-value'].textContent = `×${game.combo}`;
  ui['order-progress'].textContent = `${game.goals.filter(Boolean).length} / 3`;

  const goals = goalsFor(siege);
  ui['goal-list'].innerHTML = goals.map((goal, i) => `<li class="${game.goals[i] ? 'done' : ''}">${goal}</li>`).join('');

  const world = game.world;
  const speed = world ? world.speed : 0;
  const impact = game.impactReadout;
  const stress = world ? world.maxStress : 0;
  ui['speed-value'].textContent = `${speed.toFixed(1)} m/s`;
  ui['speed-fill'].style.width = `${Math.min(100, speed * 8)}%`;
  ui['impact-value'].textContent = `${impact.toFixed(1)} kN`;
  ui['impact-fill'].style.width = `${Math.min(100, impact * 5)}%`;
  ui['stress-value'].textContent = `${Math.round(stress)}%`;
  ui['stress-fill'].style.width = `${stress}%`;
  ui['hint-caption'].textContent = game.mode === 'build'
    ? `SELECTED: ${PART_BY_ID[game.selected].name} · ${game.blueprint.length} PARTS · ${budget}/${maxBudget()} RIVETS`
    : game.mode === 'run' ? 'SPACE BOOST · E GRAPPLE · A/D TILT · P PAUSE · BACKSPACE REBUILD' : 'PRESS NEXT TO CONTINUE';
}

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.034, Math.max(0, (now - previous) / 1000));
  previous = now;
  game.clock += dt;
  game.effects.update(dt);
  game.flash = Math.max(0, game.flash - dt * 2.5);

  if (game.mode === 'run' && !game.paused && game.world) {
    const input = {
      boost: keys.has('Space'),
      tilt: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
      grapple: game.grappleWanted,
    };
    game.world.step(dt, input);
    game.timeLeft -= dt;
    game.comboTimer -= dt;
    if (game.comboTimer <= 0 && game.combo > 1) game.combo -= 1;
    if (game.world.chassis.position.x > 620) game.goals[1] = true;
    if (game.world.cores.length === 0) game.goals[0] = true;
    if (game.chainPeak >= 3) game.goals[2] = true;
    if (game.winPending > 0) {
      game.winPending -= dt;
      if (game.winPending <= 0) finish(true);
    } else if (game.timeLeft <= 0 || game.world.chassis.position.y > 820) {
      finish(false);
    }
  }

  game.effects.flash = game.flash;
  renderer.render(game);
  updateUI();
  requestAnimationFrame(frame);
}

const keys = new Set();
window.addEventListener('keydown', (event) => keys.add(event.code));
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

buildPartList();
buildMissionTabs();
buildBlueprintList();
ui['flavour'].textContent = currentSiege().note;
window.__rivet = game;
window.__rivetApi = {
  enterSiege,
  enterSandbox,
  saveRig,
  launch,
  enterBuild,
  loadBlueprint,
  setParts(parts) { game.blueprint = parts.map((p) => ({ ...p })); },
  state() {
    return {
      mode: game.mode,
      grapple: game.grappleWanted,
      sandbox: game.sandbox,
      siege: game.siegeIndex,
      cores: game.world ? game.world.cores.length : 3,
      score: game.score,
      time: game.timeLeft,
      x: game.world ? Math.round(game.world.chassis.position.x) : 0,
      combo: game.combo,
      chain: game.chainPeak,
      blocks: game.world ? game.world.blocks.length : 0,
    };
  },
};
requestAnimationFrame(frame);

if (query.get('auto') === '1') setTimeout(launch, 250);
