import { PhysicsWorld, PARTS, GRID, Composite, Body, Constraint } from './physics.js';
import { WorldRenderer } from './renderer.js';
import { Contract } from './contract.js';
import { FlightAudio } from './audio.js';
import { MISSIONS, MissionDirector } from './missions.js';
import { BLUEPRINTS } from './blueprints.js';

const $ = (id) => document.getElementById(id);
const toolIcons = {
  beam: '<svg viewBox="0 0 40 28"><path d="M2 19L38 9" stroke="#bb8d58" stroke-width="8"/><path d="M2 19L38 9" stroke="#e1bb7b" stroke-width="1" stroke-dasharray="4 5"/><circle cx="6" cy="18" r="2" fill="#f1d49a"/><circle cx="34" cy="10" r="2" fill="#f1d49a"/></svg>',
  wheel: '<svg viewBox="0 0 40 28"><circle cx="20" cy="14" r="12" fill="#182930" stroke="#61767a" stroke-width="5"/><circle cx="20" cy="14" r="4" fill="#d6a25c"/><path d="M20 5V23M11 14H29M14 8L26 20M26 8L14 20" stroke="#a4ae98"/></svg>',
  balloon: '<svg viewBox="0 0 40 28"><ellipse cx="20" cy="11" rx="12" ry="13" fill="#709b8e" stroke="#c4d6b7"/><path d="M16 22L18 27H22L24 22M20 1V24" stroke="#d1c08d" fill="none"/></svg>',
  thruster: '<svg viewBox="0 0 40 28"><path d="M14 2H26L29 19L23 24H17L11 19Z" fill="#6c7b70" stroke="#b5b08e"/><path d="M13 8H27V15H13Z" fill="#d97843"/><path d="M17 24L20 28L23 24" fill="#ffb145"/></svg>',
  sail: '<svg viewBox="0 0 40 28"><path d="M6 2H34V25H6Z" fill="#c8b995" stroke="#75664e"/><path d="M18 2V25M6 11H34" stroke="#807258"/><path d="M6 2H18V12L6 18Z" fill="#d87842"/></svg>',
  rotor: '<svg viewBox="0 0 40 28"><path d="M20 14V3M20 14L4 21M20 14L36 21" stroke="#91c8b8" stroke-width="5"/><circle cx="20" cy="14" r="6" fill="#d9a65c"/><circle cx="20" cy="14" r="2" fill="#26383e"/></svg>',
  stabilizer: '<svg viewBox="0 0 40 28"><path d="M8 7H32L36 21H4Z" fill="#74889a" stroke="#b9c9c5"/><path d="M12 12H28M10 17H30" stroke="#354c58"/><circle cx="20" cy="17" r="4" fill="#d3a05a"/></svg>',
  bumper: '<svg viewBox="0 0 40 28"><circle cx="20" cy="14" r="11" fill="#9a5d4c" stroke="#e0a17e" stroke-width="3"/><path d="M15 9L25 19M25 9L15 19" stroke="#f1c18f"/></svg>',
  rope: '<svg viewBox="0 0 40 28"><path d="M3 21Q20 1 37 15" fill="none" stroke="#ab9366" stroke-width="4"/><path d="M3 21Q20 1 37 15" fill="none" stroke="#e1c68b" stroke-dasharray="3 4"/></svg>',
  erase: '<svg viewBox="0 0 40 28"><path d="M9 22L23 5L34 14L20 25Z" fill="#d07c67" stroke="#efad96"/><path d="M9 22L4 26H17L20 25" fill="#bdbea4"/></svg>',
};
const toolOrder = ['beam', 'wheel', 'balloon', 'thruster', 'sail', 'rotor', 'stabilizer', 'bumper', 'rope', 'erase'];
const director = new MissionDirector();
const canvas = $('world');
const world = new PhysicsWorld(director.current);
const renderer = new WorldRenderer(canvas, world);
renderer.mission = director.current;
const contract = new Contract(director.current);
const audio = new FlightAudio();
let history = [], historyIndex = -1, selected = null, dragging = null, panning = null;
let slow = false, paused = false, toastTimer, calloutTimer, launchBlueprint = null, activeBlueprint = 'kestrel';

function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2200);
}

function callout(title, detail, tone = 'mint') {
  $('flight-callout').innerHTML = `<b>${title}</b><span>${detail}</span>`;
  $('flight-callout').dataset.tone = tone;
  $('flight-callout').classList.add('show');
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => $('flight-callout').classList.remove('show'), 2600);
}

function snapshot() {
  return {
    parts: world.parts.map((body) => ({ kind: body.plugin.part.kind, x: body.position.x, y: body.position.y, angle: body.angle, material: body.plugin.part.material })),
    joints: world.joints.map((joint) => ({ a: world.parts.indexOf(joint.bodyA), b: world.parts.indexOf(joint.bodyB), pointA: joint.pointA, pointB: joint.pointB, length: joint.length })),
  };
}

function record() {
  history = history.slice(0, historyIndex + 1);
  history.push(snapshot());
  if (history.length > 50) history.shift();
  historyIndex = history.length - 1;
}

function rebuild(saved) {
  world.clearParts();
  world.addTerrain(390, 650, 900, 300, 'launch island');
  world.addTerrain(2050, 650, 1100, 300, 'receiver island');
  world.addTerrain(2460, 530, 120, 120, 'cliff');
  for (const hazard of director.current.hazards) world.addTerrain(hazard.x, hazard.y, hazard.w, hazard.h, 'watchtower');
  const parts = Array.isArray(saved) ? saved : saved.parts;
  for (const item of parts) world.addPart(item.kind, item.x, item.y, item.angle, item.material, false);
  for (const link of saved.joints || []) world.connect(link.a, link.b, link.pointA, link.pointB, link.length);
  world.initialJoints = world.joints.length;
  world.coreDamage = 0;
  world.freeze(true);
}

function loadBlueprint(id, notify = true) {
  const blueprint = BLUEPRINTS.find((item) => item.id === id) || BLUEPRINTS[0];
  activeBlueprint = blueprint.id;
  rebuild(blueprint.build());
  record();
  document.querySelectorAll('.blueprint').forEach((button) => button.classList.toggle('active', button.dataset.blueprint === blueprint.id));
  $('blueprint-name').textContent = blueprint.name;
  if (notify) toast(`${blueprint.name} loaded · ${blueprint.tag.toLowerCase()} frame`);
}

function reset() {
  contract.reset();
  world.time = 0;
  world.events = [];
  world.keys.clear();
  world.rotorOn = true;
  renderer.particles = [];
  renderer.trails = [];
  renderer.running = false;
  renderer.paused = false;
  renderer.camera = { x: 790, y: 390, zoom: .84 };
  slow = false;
  paused = false;
  launchBlueprint = null;
  loadBlueprint(activeBlueprint, false);
  $('result').classList.add('hidden');
  $('launch').classList.remove('hidden');
  $('launch').disabled = false;
  $('slow').classList.remove('active');
  $('pause').classList.remove('active');
  updateMode();
  updateMissionUI();
}

function selectMission(id) {
  if (renderer.running) stopTest();
  director.select(id);
  renderer.camera = { x: 790, y: 390, zoom: .84 };
  contract.setMission(director.current);
  renderer.mission = director.current;
  reset();
  callout(`CONTRACT ${director.current.code}`, director.current.name, 'amber');
}

function setTool(tool) {
  renderer.tool = tool;
  document.querySelectorAll('.tool').forEach((element) => element.classList.toggle('active', element.dataset.tool === tool));
  renderer.ghostAngle = 0;
  selected = null;
}

function updateMode() {
  $('build-mode').classList.toggle('active', !renderer.running);
  $('test-mode').classList.toggle('active', renderer.running);
  $('launch').classList.toggle('hidden', renderer.running || contract.status !== 'build');
  $('pause').textContent = paused ? '▶' : 'Ⅱ';
  document.body.classList.toggle('flying', renderer.running);
}

function launch() {
  if (renderer.running || contract.status !== 'build') return;
  launchBlueprint = snapshot();
  world.freeze(false);
  renderer.running = true;
  renderer.paused = false;
  paused = false;
  contract.status = 'flying';
  contract.stable = 0;
  world.rotorOn = true;
  updateMode();
  audio.launch();
  callout('HAUL RELEASED', 'X rotor · W rocket · A D steer', 'amber');
}

function stopTest() {
  if (!renderer.running) return;
  renderer.running = false;
  renderer.paused = false;
  paused = false;
  world.keys.clear();
  contract.status = 'build';
  renderer.trails = [];
  renderer.camera = { x: 790, y: 390, zoom: .84 };
  if (launchBlueprint) rebuild(launchBlueprint);
  updateMode();
  toast('Returned to the launch frame');
}

function togglePause() {
  if (!renderer.running) return;
  paused = !paused;
  renderer.paused = paused;
  world.keys.clear();
  updateMode();
  callout(paused ? 'SIMULATION PAUSED' : 'SIMULATION RESUMED', paused ? 'SPACE to continue' : 'Flight systems live', paused ? 'amber' : 'mint');
}

function place() {
  const wp = renderer.toWorld(renderer.pointer);
  const fine = renderer.pointer.shift ? 5 : GRID;
  const x = Math.round(wp.x / fine) * fine;
  const y = Math.round(wp.y / fine) * fine;
  if (x < 120 || x > 950 || y < 90 || y > 500) { toast('Build inside the launch gantry zone'); return; }
  if (renderer.tool === 'erase') {
    const body = world.nearest(wp.x, wp.y, 52);
    if (body && world.removePart(body)) { audio.erase(); selected = null; record(); }
    return;
  }
  if (world.parts.length >= 70) { toast('Fabricator limit: 70 parts'); return; }
  let angle = renderer.ghostAngle;
  if (renderer.tool === 'beam') {
    const step = renderer.pointer.shift ? Math.PI / 36 : Math.PI / 12;
    angle = Math.round(angle / step) * step;
  }
  const body = world.addPart(renderer.tool, x, y, angle, renderer.material, true);
  if (body) { selected = body; audio.place(); record(); }
}

function finish(status) {
  renderer.running = false;
  renderer.paused = false;
  paused = false;
  contract.status = status;
  world.keys.clear();
  $('result').classList.remove('hidden');
  if (status === 'won') {
    contract.score = director.complete(contract.score);
    audio.win();
    $('result-kicker').textContent = `CONTRACT ${director.current.code} COMPLETE`;
    $('result-title').textContent = director.current.id === 'far-light' ? 'The Far Light burns again.' : director.current.id === 'needle-pass' ? 'Needle threaded. Core intact.' : 'The Storm Anvil answers.';
    $('result-copy').textContent = 'Your welded machine survived the crossing. Refine the frame or take the next contract.';
    $('result-stats').innerHTML = `<div><b>${contract.score.toLocaleString()}</b><span>HAUL VALUE</span></div><div><b>${Math.ceil(contract.elapsed)}s</b><span>FLIGHT TIME</span></div><div><b>${world.joints.length}</b><span>JOINTS HELD</span></div>`;
    document.querySelectorAll('.objectives>div').forEach((element) => element.classList.add('done'));
    $('next-contract').classList.toggle('hidden', director.index === MISSIONS.length - 1);
  } else {
    audio.fail();
    $('result-kicker').textContent = 'CONTRACT FAILED';
    $('result-title').textContent = world.coreDamage >= 1 ? 'The core fractured.' : 'Lost to the cloud sea.';
    $('result-copy').textContent = contract.reason;
    $('result-stats').innerHTML = `<div><b>${Math.round(contract.progress(world) * 100)}%</b><span>GAP CROSSED</span></div><div><b>${world.parts.length}</b><span>PARTS BUILT</span></div><div><b>${world.joints.length}</b><span>JOINTS HELD</span></div>`;
    $('next-contract').classList.add('hidden');
  }
  $('launch').classList.add('hidden');
  updateMode();
}

function updateHUD() {
  const core = world.core;
  const stats = world.stats();
  const seconds = Math.ceil(contract.time);
  $('timer').textContent = contract.free ? 'FREE' : `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  $('integrity').textContent = `${Math.round(stats.integrity * 100)}%`;
  $('integrity').style.color = stats.integrity < .55 ? '#ef8968' : stats.integrity < .8 ? '#ffb34d' : '';
  $('score').textContent = renderer.running || contract.status === 'won' ? Math.round(contract.progress(world) * director.current.reward + world.joints.length * 8).toLocaleString() : '0';
  $('mass').textContent = `${Math.round(stats.mass)} kg`;
  $('mass-fill').style.width = `${Math.min(100, stats.mass / 2.4)}%`;
  $('budget-note').textContent = stats.mass > 260 ? 'Heavy frame · twin rockets recommended' : stats.mass < 95 ? 'Light frame · watch the crosswind' : 'Balanced lift-to-mass ratio';
  $('altitude').textContent = core ? `${Math.max(0, Math.round((500 - core.position.y) / 10))} m` : '0 m';
  $('velocity').textContent = core ? `${core.speed.toFixed(1)} m/s` : '0.0 m/s';
  const wind = 3.2 + Math.sin((world.time % 8) / 8 * Math.PI * 2) * (director.current.gust * 8500);
  $('wind').textContent = `→ ${Math.abs(wind).toFixed(1)}`;
  $('thrust').textContent = `${world.thrust ? 100 : 0}%`;
  $('rotor-status').textContent = world.rotorOn ? 'ON' : 'OFF';
  $('joint-count').textContent = `${world.joints.length}/${world.initialJoints}`;
  $('stress-fill').style.width = `${Math.round(stats.load * 100)}%`;
  $('stress-value').textContent = `${Math.round(stats.load * 100)}%`;
  $('stress-fill').style.background = stats.load > .75 ? '#ef8968' : stats.load > .45 ? '#ffb34d' : '#78d8bd';
  const progress = contract.progress(world);
  document.querySelectorAll('.objectives>div').forEach((element, index) => element.classList.toggle('done', contract.status === 'won' || (index === 0 && !!core) || (index === 1 && progress > .98) || (index === 2 && contract.stable > .15)));
  document.querySelectorAll('.route-node').forEach((element, index) => element.classList.toggle('active', index <= contract.stage));
  document.querySelectorAll('.mission-choice').forEach((element) => {
    element.classList.toggle('active', element.dataset.mission === director.current.id);
    element.classList.toggle('complete', director.completed.has(element.dataset.mission));
  });
}

function updateMissionUI() {
  const mission = director.current;
  $('mission-code').textContent = `CONTRACT ${mission.code}`;
  $('difficulty').textContent = mission.weather;
  $('objective-title').textContent = mission.name;
  $('objective-copy').textContent = mission.brief;
  $('mission-select').value = mission.id;
  $('target-name').textContent = mission.id === 'far-light' ? 'FAR LIGHT' : mission.id === 'needle-pass' ? 'E. BEACON' : 'ANVIL';
}

function undo() {
  if (renderer.running) return;
  if (historyIndex > 0) { historyIndex--; rebuild(history[historyIndex]); selected = null; toast('Undo'); }
}
function redo() {
  if (renderer.running) return;
  if (historyIndex < history.length - 1) { historyIndex++; rebuild(history[historyIndex]); selected = null; toast('Redo'); }
}

function bindUI() {
  $('toolbox').innerHTML = toolOrder.map((key) => `<button class="tool ${key === 'beam' ? 'active' : ''}" data-tool="${key}" title="${PARTS[key].name}"><kbd>${PARTS[key].key}</kbd>${toolIcons[key]}<span>${PARTS[key].name}</span>${PARTS[key].cost ? `<i class="cost">${PARTS[key].cost}</i>` : ''}</button>`).join('');
  document.querySelectorAll('.tool').forEach((element) => element.addEventListener('click', () => setTool(element.dataset.tool)));
  document.querySelectorAll('[data-material]').forEach((element) => element.addEventListener('click', () => {
    renderer.material = element.dataset.material;
    document.querySelectorAll('[data-material]').forEach((button) => button.classList.toggle('active', button === element));
    if (!['beam', 'erase'].includes(renderer.tool)) setTool('beam');
  }));
  document.querySelectorAll('.blueprint').forEach((element) => element.addEventListener('click', () => { if (!renderer.running) loadBlueprint(element.dataset.blueprint); }));
  document.querySelectorAll('.mission-choice').forEach((element) => element.addEventListener('click', () => selectMission(element.dataset.mission)));
  $('mission-select').onchange = (event) => selectMission(event.target.value);
  $('build-mode').onclick = stopTest;
  $('test-mode').onclick = launch;
  $('launch').onclick = launch;
  $('pause').onclick = togglePause;
  $('undo').onclick = undo;
  $('redo').onclick = redo;
  $('slow').onclick = () => { slow = !slow; $('slow').classList.toggle('active', slow); toast(slow ? 'Slow motion · 0.28×' : 'Real time · 1×'); };
  $('reset').onclick = reset;
  $('clear').onclick = () => {
    rebuild({ parts: [{ kind: 'core', x: 690, y: 385, angle: 0, material: '' }], joints: [] });
    record(); toast('Frame cleared · sun-core retained');
  };
  $('again').onclick = reset;
  $('next-contract').onclick = () => { director.cycle(1); selectMission(director.current.id); };
  $('free-play').onclick = () => {
    contract.free = true; contract.status = 'build'; renderer.running = false; paused = false;
    $('result').classList.add('hidden'); $('difficulty').textContent = 'FREE BUILD';
    $('mission-code').textContent = 'SANDBOX';
    toast('Free build · no timer, no failure');
  };
  $('sound').onclick = () => {
    audio.enabled = !audio.enabled;
    $('sound').textContent = audio.enabled ? '♪' : '×';
    $('sound').style.color = audio.enabled ? '' : '#e17b62';
  };
}

function pointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  renderer.pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, sx: event.clientX, sy: event.clientY, shift: event.shiftKey };
}

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  pointerPosition(event);
  if (event.button === 2 || event.button === 1) {
    panning = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    return;
  }
  if (event.button !== 0 || renderer.running) return;
  const wp = renderer.toWorld(renderer.pointer);
  const body = world.nearest(wp.x, wp.y, 58);
  if (body && renderer.tool !== 'erase') {
    dragging = { body, dx: body.position.x - wp.x, dy: body.position.y - wp.y };
    selected = body;
    canvas.setPointerCapture(event.pointerId);
  } else place();
});

canvas.addEventListener('pointermove', (event) => {
  pointerPosition(event);
  const wp = renderer.toWorld(renderer.pointer);
  renderer.hover = world.nearest(wp.x, wp.y, 80);
  if (panning) {
    renderer.pan(event.clientX - panning.x, event.clientY - panning.y);
    panning = { x: event.clientX, y: event.clientY };
  }
  if (dragging) {
    const fine = renderer.pointer.shift ? 5 : GRID;
    const x = Math.round((wp.x + dragging.dx) / fine) * fine;
    const y = Math.round((wp.y + dragging.dy) / fine) * fine;
    Body.setPosition(dragging.body, { x, y });
    Body.setVelocity(dragging.body, { x: 0, y: 0 });
  }
});

canvas.addEventListener('pointerup', (event) => {
  if (dragging) { record(); dragging = null; }
  panning = null;
  if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
});
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('wheel', (event) => { event.preventDefault(); renderer.zoomAt(event.clientX, event.clientY, event.deltaY); }, { passive: false });

addEventListener('keydown', (event) => {
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'F1', 'F2', 'F3'].includes(event.code)) event.preventDefault();
  world.keys.add(event.code);
  audio.unlock();
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  const tool = toolOrder.find((item) => PARTS[item].key === key);
  if (tool) setTool(tool);
  if (event.code === 'Backspace' || event.code === 'Delete') setTool('erase');
  if (event.code === 'KeyB') stopTest();
  if (event.code === 'KeyT' || event.code === 'Enter') launch();
  if (event.code === 'Space') renderer.running ? togglePause() : launch();
  if (event.code === 'KeyR') reset();
  if (event.code === 'KeyZ') undo();
  if (event.code === 'KeyY') redo();
  if (event.code === 'KeyF') $('slow').click();
  if (event.code === 'KeyX') { world.rotorOn = !world.rotorOn; callout(world.rotorOn ? 'ROTOR ONLINE' : 'ROTOR OFFLINE', world.rotorOn ? 'Lift and trim active' : 'Balloons and rocket only', world.rotorOn ? 'mint' : 'amber'); }
  if (event.code === 'F1') loadBlueprint('kestrel');
  if (event.code === 'F2') loadBlueprint('draft');
  if (event.code === 'F3') loadBlueprint('mule');
  if ((event.code === 'KeyQ' || event.code === 'KeyE') && !renderer.running) {
    const delta = event.code === 'KeyQ' ? -Math.PI / 12 : Math.PI / 12;
    if (selected) world.rotatePart(selected, delta);
    else renderer.ghostAngle += delta;
    renderer.ghostAngle = selected?.angle ?? renderer.ghostAngle;
    record();
  }
  if (event.code === 'Delete' && selected) { world.removePart(selected); selected = null; record(); }
});
addEventListener('keyup', (event) => world.keys.delete(event.code));
addEventListener('blur', () => world.keys.clear());

bindUI();
reset();
let last = performance.now(), accumulator = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  accumulator += dt;
  if (renderer.running && !paused) {
    while (accumulator >= 1 / 60) {
      world.step(1 / 60, true, slow);
      contract.update(1 / 60, world, true);
      accumulator -= 1 / 60;
      if (contract.status !== 'flying') break;
    }
    for (const event of world.events.splice(0)) {
      if (event.type === 'impact') audio.impact(event.speed);
      if (event.type === 'break') callout('WELD FAILURE', `Load ${Math.round(event.load * 100)}% · reinforce the frame`, 'red');
      if (event.type === 'damage') callout('CORE IMPACT', 'Add bumpers · reduce landing speed', 'red');
    }
    if (contract.status === 'won' || contract.status === 'lost') finish(contract.status);
  } else accumulator = 0;
  renderer.update(dt);
  renderer.render();
  updateHUD();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.aetherhaul = { world, renderer, contract, director, launch, reset, setTool, loadBlueprint, selectMission, snapshot };
