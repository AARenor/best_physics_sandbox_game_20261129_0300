import { PhysicsWorld, PARTS, GRID, Composite, Body, Vector, Constraint } from './physics.js';
import { WorldRenderer } from './renderer.js';
import { Contract } from './contract.js';
import { FlightAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const toolIcons = {
  beam: '<svg viewBox="0 0 40 28"><path d="M2 19L38 9" stroke="#bb8d58" stroke-width="8"/><path d="M2 19L38 9" stroke="#e1bb7b" stroke-width="1" stroke-dasharray="4 5"/><circle cx="6" cy="18" r="2" fill="#f1d49a"/><circle cx="34" cy="10" r="2" fill="#f1d49a"/></svg>',
  wheel: '<svg viewBox="0 0 40 28"><circle cx="20" cy="14" r="12" fill="#182930" stroke="#61767a" stroke-width="5"/><circle cx="20" cy="14" r="4" fill="#d6a25c"/><path d="M20 5V23M11 14H29M14 8L26 20M26 8L14 20" stroke="#a4ae98"/></svg>',
  balloon: '<svg viewBox="0 0 40 28"><ellipse cx="20" cy="11" rx="12" ry="13" fill="#709b8e" stroke="#c4d6b7"/><path d="M16 22L18 27H22L24 22M20 1V24" stroke="#d1c08d" fill="none"/></svg>',
  thruster: '<svg viewBox="0 0 40 28"><path d="M14 2H26L29 19L23 24H17L11 19Z" fill="#6c7b70" stroke="#b5b08e"/><path d="M13 8H27V15H13Z" fill="#d97843"/><path d="M17 24L20 28L23 24" fill="#ffb145"/></svg>',
  sail: '<svg viewBox="0 0 40 28"><path d="M6 2H34V25H6Z" fill="#c8b995" stroke="#75664e"/><path d="M18 2V25M6 11H34" stroke="#807258"/><path d="M6 2H18V12L6 18Z" fill="#d87843"/></svg>',
  rope: '<svg viewBox="0 0 40 28"><path d="M3 21Q20 1 37 15" fill="none" stroke="#ab9366" stroke-width="4"/><path d="M3 21Q20 1 37 15" fill="none" stroke="#e1c68b" stroke-dasharray="3 4"/></svg>',
  erase: '<svg viewBox="0 0 40 28"><path d="M9 22L23 5L34 14L20 25Z" fill="#d07c67" stroke="#efad96"/><path d="M9 22L4 26H17L20 25" fill="#bdbea4"/></svg>',
};
const toolOrder = ['beam', 'wheel', 'balloon', 'thruster', 'sail', 'rope', 'erase'];
const canvas = $('world'), world = new PhysicsWorld(), renderer = new WorldRenderer(canvas, world), contract = new Contract(), audio = new FlightAudio();
let history = [], historyIndex = -1, selected = null, dragging = null, panning = null, lastPointer = null, slow = false, toastTimer;
const inventory = { iron: 999, wood: 999 };

function toast(message) { $('toast').textContent = message; $('toast').classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2200); }
function snapshot() { return { parts: world.parts.map((b) => ({ kind: b.plugin.part.kind, x: b.position.x, y: b.position.y, angle: b.angle, material: b.plugin.part.material })), joints: world.joints.map((c) => ({ a: world.parts.indexOf(c.bodyA), b: world.parts.indexOf(c.bodyB), pointA: c.pointA, pointB: c.pointB, length: c.length })) }; }
function record() { history = history.slice(0, historyIndex + 1); history.push(snapshot()); if (history.length > 40) history.shift(); historyIndex = history.length - 1; }
function rebuild(saved) {
  const parts = Array.isArray(saved) ? saved : saved.parts;
  world.parts = []; world.joints = []; world.core = null; Composite.clear(world.engine.world, false); world.terrain = [];
  world.addTerrain(390, 650, 900, 300, 'launch island'); world.addTerrain(2050, 650, 1100, 300, 'receiver island'); world.addTerrain(2460, 530, 120, 120, 'cliff');
  for (const p of parts) world.addPart(p.kind, p.x, p.y, p.angle, p.material, false);
  for (const j of saved.joints || []) {
    const c = Constraint.create({ bodyA: world.parts[j.a], bodyB: world.parts[j.b], pointA: j.pointA, pointB: j.pointB, length: j.length, stiffness: .82, damping: .14 });
    c.plugin.breakable = true; c.plugin.weld = true; Composite.add(world.engine.world, c); world.joints.push(c);
  }
}
function reset() {
  contract.reset(); world.time = 0; world.events = []; world.keys.clear(); renderer.particles = []; renderer.trails = []; renderer.running = false; renderer.camera = { x: 1110, y: 445, zoom: .64 }; slow = false;
  rebuild([]); world.buildDemo(); world.initialJoints = world.joints.length; record(); updateMode(); $('result').classList.add('hidden'); $('launch').classList.remove('hidden'); $('launch').disabled = false; $('slow').classList.remove('active');
}
function setTool(tool) { renderer.tool = tool; document.querySelectorAll('.tool').forEach((el) => el.classList.toggle('active', el.dataset.tool === tool)); renderer.ghostAngle = 0; selected = null; }
function updateMode() {
  $('build-mode').classList.toggle('active', !renderer.running); $('test-mode').classList.toggle('active', renderer.running);
  $('launch').classList.toggle('hidden', renderer.running || contract.status !== 'build');
}
function launch() {
  if (renderer.running) return; world.freeze(false); renderer.running = true; contract.status = 'flying'; updateMode(); audio.launch(); toast('Haul released — hold W to fire the rocket');
}
function stopTest() {
  if (!renderer.running) return; renderer.running = false; world.keys.clear(); contract.status = 'build'; renderer.trails = []; renderer.camera = { x: 1110, y: 445, zoom: .64 }; updateMode();
}
function place() {
  const wp = renderer.toWorld(renderer.pointer), fine = renderer.pointer.shift ? 5 : GRID, x = Math.round(wp.x / fine) * fine, y = Math.round(wp.y / fine) * fine;
  if (x < 120 || x > 920 || y < 90 || y > 490) { toast('Build inside the launch gantry zone'); return; }
  if (renderer.tool === 'erase') { const body = world.nearest(wp.x, wp.y, 48); if (body && world.removePart(body)) { audio.erase(); record(); } return; }
  const p = PARTS[renderer.tool]; if (world.parts.length >= 70) { toast('Fabricator limit: 70 parts'); return; }
  let angle = renderer.ghostAngle; if (renderer.tool === 'beam') angle = Math.round(angle / (renderer.pointer.shift ? Math.PI / 36 : Math.PI / 12)) * (renderer.pointer.shift ? Math.PI / 36 : Math.PI / 12);
  const body = world.addPart(renderer.tool, x, y, angle, renderer.material, true);
  if (body) { selected = body; audio.place(); record(); }
}
function finish(status) {
  renderer.running = false; contract.status = status; world.keys.clear(); $('result').classList.remove('hidden');
  if (status === 'won') {
    audio.win(); $('result-kicker').textContent = 'CONTRACT COMPLETE'; $('result-title').textContent = 'The Far Light burns again.'; $('result-copy').textContent = 'Sun-core delivered intact. Your welded machine has earned its keep in the sky-foundry.';
    $('result-stats').innerHTML = `<div><b>${contract.score.toLocaleString()}</b><span>HAUL VALUE</span></div><div><b>${Math.ceil(contract.elapsed)}s</b><span>FLIGHT TIME</span></div><div><b>${world.joints.length}</b><span>JOINTS HELD</span></div>`;
    document.querySelectorAll('.objectives>div').forEach((el) => el.classList.add('done'));
  } else {
    audio.fail(); $('result-kicker').textContent = 'CONTRACT FAILED'; $('result-title').textContent = 'Lost to the cloud sea.'; $('result-copy').textContent = contract.reason; $('result-stats').innerHTML = `<div><b>${Math.round(contract.progress(world) * 100)}%</b><span>GAP CROSSED</span></div><div><b>${world.parts.length}</b><span>PARTS BUILT</span></div><div><b>${world.joints.length}</b><span>JOINTS HELD</span></div>`;
  }
  $('launch').classList.add('hidden'); updateMode();
}
function updateHUD() {
  const core = world.core; const sec = Math.ceil(contract.time); $('timer').textContent = contract.free ? 'FREE' : `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  const ratio = Math.min(1, world.joints.length / Math.max(1, world.initialJoints || world.joints.length)); $('integrity').textContent = `${Math.round(ratio * 100)}%`; $('integrity').style.color = ratio < .55 ? '#ef8968' : ratio < .8 ? '#ffb34d' : '';
  $('score').textContent = renderer.running || contract.status === 'won' ? Math.round(contract.progress(world) * 1500).toLocaleString() : '0';
  const mass = world.parts.reduce((s, b) => s + b.mass, 0); $('mass').textContent = `${Math.round(mass)} kg`; $('mass-fill').style.width = `${Math.min(100, mass / 2.2)}%`; $('budget-note').textContent = mass > 220 ? 'Heavy frame — rocket lift recommended' : 'Lighter frames accelerate faster';
  $('altitude').textContent = core ? `${Math.max(0, Math.round((500 - core.position.y) / 10))} m` : '0 m'; $('velocity').textContent = core ? `${core.speed.toFixed(1)} m/s` : '0.0 m/s';
  const wind = 3.2 + Math.sin((world.time % 8) / 8 * Math.PI * 2); $('wind').textContent = `→ ${Math.abs(wind).toFixed(1)}`; $('thrust').textContent = `${world.thrust ? 100 : 0}%`;
  const progress = contract.progress(world); document.querySelectorAll('.objectives>div').forEach((el, i) => el.classList.toggle('done', contract.status === 'won' || (i === 0 && !!core) || (i === 1 && progress > .98) || (i === 2 && contract.stable > .15)));
}
function bindUI() {
  $('toolbox').innerHTML = toolOrder.map((key) => `<button class="tool ${key === 'beam' ? 'active' : ''}" data-tool="${key}" title="${PARTS[key].name}"><kbd>${PARTS[key].key}</kbd>${toolIcons[key]}<span>${PARTS[key].name}</span>${PARTS[key].cost ? `<i class="cost">${PARTS[key].cost}</i>` : ''}</button>`).join('');
  document.querySelectorAll('.tool').forEach((el) => el.addEventListener('click', () => setTool(el.dataset.tool)));
  document.querySelectorAll('[data-material]').forEach((el) => el.addEventListener('click', () => { renderer.material = el.dataset.material; document.querySelectorAll('[data-material]').forEach((b) => b.classList.toggle('active', b === el)); if (renderer.tool !== 'beam' && renderer.tool !== 'erase') setTool('beam'); }));
  $('build-mode').onclick = () => stopTest(); $('test-mode').onclick = launch; $('launch').onclick = launch;
  $('undo').onclick = undo; $('redo').onclick = redo; $('slow').onclick = () => { slow = !slow; $('slow').classList.toggle('active', slow); toast(slow ? 'Slow motion · 0.28×' : 'Real time · 1×'); };
  $('reset').onclick = reset; $('clear').onclick = () => { const core = world.core; const keep = core ? [{ kind: 'core', x: 690, y: 385, angle: 0, material: '' }] : []; rebuild({ parts: keep, joints: [] }); record(); toast('Frame cleared · sun-core retained'); };
  $('again').onclick = reset; $('free-play').onclick = () => { contract.free = true; contract.status = 'build'; renderer.running = false; $('result').classList.add('hidden'); $('difficulty').textContent = 'FREE BUILD'; document.querySelector('.contract-tab strong').textContent = 'Open Foundry'; toast('Free build · no timer, no limits'); };
  $('sound').onclick = () => { audio.enabled = !audio.enabled; $('sound').textContent = audio.enabled ? '♪' : '×'; $('sound').style.color = audio.enabled ? '' : '#e17b62'; };
}
function undo() { if (renderer.running) return; if (historyIndex > 0) { historyIndex--; rebuild(history[historyIndex]); toast('Undo'); } }
function redo() { if (renderer.running) return; if (historyIndex < history.length - 1) { historyIndex++; rebuild(history[historyIndex]); toast('Redo'); } }
function pointerPosition(e) { const r = canvas.getBoundingClientRect(); renderer.pointer = { x: e.clientX - r.left, y: e.clientY - r.top, sx: e.clientX, sy: e.clientY, shift: e.shiftKey }; }
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock(); pointerPosition(e); lastPointer = { x: e.clientX, y: e.clientY };
  if (e.button === 2 || e.button === 1) { panning = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); return; }
  if (e.button !== 0) return;
  if (renderer.running) return;
  const wp = renderer.toWorld(renderer.pointer), body = world.nearest(wp.x, wp.y, 55);
  if (body && renderer.tool !== 'erase' && renderer.tool !== 'beam' && e.altKey) { dragging = body; selected = body; }
  else if (body && renderer.tool !== 'erase' && e.altKey) { dragging = body; selected = body; }
  else place();
});
canvas.addEventListener('pointermove', (e) => {
  pointerPosition(e); const wp = renderer.toWorld(renderer.pointer); renderer.hover = world.nearest(wp.x, wp.y, 80);
  if (panning) { renderer.pan(e.clientX - panning.x, e.clientY - panning.y); panning = { x: e.clientX, y: e.clientY }; }
  if (dragging) { Body.setPosition(dragging, wp); }
  lastPointer = { x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointerup', (e) => { if (dragging) { record(); dragging = null; } panning = null; if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { e.preventDefault(); renderer.zoomAt(e.clientX, e.clientY, e.deltaY); }, { passive: false });
addEventListener('keydown', (e) => {
  if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) e.preventDefault();
  world.keys.add(e.code); audio.unlock();
  if (e.repeat) return;
  const key = e.key.toLowerCase(); const tool = toolOrder.find((t) => PARTS[t].key === key);
  if (tool) setTool(tool);
  if (e.code === 'KeyB') stopTest(); if (e.code === 'KeyT') launch();
  if (e.code === 'Space') renderer.running ? stopTest() : contract.status === 'build' ? launch() : null;
  if (e.code === 'KeyR') reset(); if (e.code === 'KeyZ') undo(); if (e.code === 'KeyY') redo(); if (e.code === 'KeyF') $('slow').click();
  if ((e.code === 'KeyQ' || e.code === 'KeyE') && selected) { world.rotatePart(selected, e.code === 'KeyQ' ? -Math.PI / 12 : Math.PI / 12); renderer.ghostAngle = selected.angle; record(); }
  if (e.code === 'Delete' && selected) { world.removePart(selected); selected = null; record(); }
});
addEventListener('keyup', (e) => world.keys.delete(e.code));
addEventListener('blur', () => world.keys.clear());

bindUI(); reset();
let last = performance.now(), accumulator = 0;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now; accumulator += dt;
  if (renderer.running) {
    while (accumulator >= 1 / 60) { world.step(1 / 60, true, slow); contract.update(1 / 60, world, true); accumulator -= 1 / 60; if (contract.status !== 'flying') break; }
    for (const event of world.events) if (event.type === 'impact') audio.impact(event.speed);
    if (contract.status === 'won' || contract.status === 'lost') finish(contract.status);
  } else accumulator = 0;
  renderer.update(dt); renderer.render(); updateHUD(); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.aetherhaul = { world, renderer, contract, launch, reset, setTool };
