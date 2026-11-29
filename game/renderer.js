import { Vector, GRID, PARTS } from './physics.js';
const TAU = Math.PI * 2;
export class WorldRenderer {
  constructor(canvas, world) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.world = world;
    this.camera = { x: 790, y: 390, zoom: .84 };
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    this.particles = []; this.trails = []; this.tool = 'beam'; this.material = 'iron'; this.rotorSpin = 0;
    this.running = false; this.showForces = true; this.hover = null; this.ghostAngle = 0;
    this.w = 1280; this.h = 720; this.dpr = 1;
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() {
    this.dpr = Math.min(devicePixelRatio, 2);
    this.w = innerWidth; this.h = innerHeight;
    this.canvas.width = this.w * this.dpr; this.canvas.height = this.h * this.dpr;
    this.canvas.style.width = `${this.w}px`; this.canvas.style.height = `${this.h}px`;
  }
  toScreen(p) { return { x: (p.x - this.camera.x) * this.camera.zoom + this.w / 2, y: (p.y - this.camera.y) * this.camera.zoom + this.h / 2 }; }
  toWorld(p) { return { x: (p.x - this.w / 2) / this.camera.zoom + this.camera.x, y: (p.y - this.h / 2) / this.camera.zoom + this.camera.y }; }
  pan(dx, dy) { this.camera.x -= dx / this.camera.zoom; this.camera.y -= dy / this.camera.zoom; this.camera.y = Math.max(270, Math.min(710, this.camera.y)); }
  zoomAt(px, py, delta) {
    const before = this.toWorld({ x: px, y: py }), old = this.camera.zoom;
    this.camera.zoom = Math.max(0.32, Math.min(1.45, old * Math.exp(-delta * 0.001)));
    const after = this.toWorld({ x: px, y: py });
    this.camera.x += before.x - after.x; this.camera.y += before.y - after.y;
  }
  emit(type, x, y, speed = 1) {
    const colors = type === 'impact' ? ['#ffdc8a','#ffad45','#d96536','#b8ac8d'] : type === 'thrust' ? ['#fff1a4','#ffb047','#ee6438','#73b6c3'] : type === 'break' ? ['#ffb257','#dce6d6','#789da2'] : ['#f8cf78','#fff2b0','#7bdac0'];
    const count = Math.min(30, Math.ceil(7 + speed * 2));
    for (let i = 0; i < count; i++) {
      const a = type === 'thrust' ? Math.PI / 2 + (Math.random() - .5) * .7 : Math.random() * TAU;
      const s = (type === 'thrust' ? 2 + Math.random() * 5 : 1 + Math.random() * 4) * speed;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: type === 'thrust' ? 2 + Math.random() * 5 : Math.sin(a) * s, life: .3 + Math.random() * .65, max: 1, size: 1.5 + Math.random() * 4, color: colors[i % colors.length], type });
    }
  }
  update(dt) {
    this.rotorSpin += dt * 20;
    for (const p of this.particles) { p.x += p.vx; p.y += p.vy; p.vy += p.type === 'thrust' ? -0.025 : 0.09; p.vx *= .99; p.life -= dt * 1.5; }
    this.particles = this.particles.filter((p) => p.life > 0).slice(-500);
    if (this.running && this.world.core) {
      const p = this.world.core.position;
      this.trails.push({ x: p.x, y: p.y, life: 1 });
      if (this.trails.length > 60) this.trails.shift();
      for (const t of this.trails) t.life -= dt * .45;
      this.trails = this.trails.filter((t) => t.life > 0);
      const targetX = p.x > 1050 ? p.x + 160 : 1110;
      this.camera.x += (targetX - this.camera.x) * dt * 1.3;
      const targetY = Math.max(350, Math.min(590, p.y - 40));
      this.camera.y += (targetY - this.camera.y) * dt * .8;
      if (this.world.thrust) {
        for (const body of this.world.parts.filter((b) => b.plugin.part.kind === 'thruster')) {
          const tip = Vector.add(body.position, Vector.rotate({ x: 0, y: 39 }, body.angle));
          this.emit('thrust', tip.x, tip.y, .7);
        }
      }
    }
    for (const e of this.world.events.splice(0)) this.emit(e.type, e.x, e.y, Math.min(2, e.speed / 4));
  }
  drawSky() {
    const c = this.ctx, w = this.w, h = this.h;
    const tint = c.createLinearGradient(0, 0, 0, h);
    tint.addColorStop(0, this.mission?.id === 'storm-anvil' ? 'rgba(56,35,79,.35)' : this.mission?.id === 'needle-pass' ? 'rgba(27,77,89,.2)' : 'rgba(20,55,68,.08)');
    tint.addColorStop(1, 'rgba(20,30,40,0)'); c.fillStyle = tint; c.fillRect(0, 0, w, h);
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#182f40'); sky.addColorStop(.42, '#3c6170'); sky.addColorStop(.75, '#82928a'); sky.addColorStop(1, '#c4a47c');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    const glow = c.createRadialGradient(w * .7, h * .19, 10, w * .7, h * .19, w * .55);
    glow.addColorStop(0, 'rgba(255,216,150,.35)'); glow.addColorStop(.45, 'rgba(234,190,132,.08)'); glow.addColorStop(1, 'rgba(234,190,132,0)');
    c.fillStyle = glow; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(245,218,163,.52)'; c.beginPath(); c.arc(w * .72, h * .22, 31, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(245,230,192,.12)'; c.lineWidth = 1;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(w * .72, h * .22, 55 + i * 16, 8 + i * 4, -.12, 0, TAU); c.stroke(); }
    this.drawCloudLayer(.14, h * .62, 130, 'rgba(206,215,199,.12)', .08);
    this.drawCloudLayer(.28, h * .77, 190, 'rgba(208,214,197,.2)', -.05);
    for (let i = 0; i < 9; i++) {
      const x = ((i * 317 - this.camera.x * .08) % (w + 300) + w + 300) % (w + 300) - 100;
      const y = h * (.45 + (i % 4) * .12);
      this.distantIsland(x, y, 70 + (i % 3) * 40, i);
    }
    const haze = c.createLinearGradient(0, h * .55, 0, h);
    haze.addColorStop(0, 'rgba(195,184,157,0)'); haze.addColorStop(1, 'rgba(207,174,132,.22)'); c.fillStyle = haze; c.fillRect(0, 0, w, h);
  }
  drawCloudLayer(parallax, y, size, color, drift) {
    const c = this.ctx, offset = -this.camera.x * parallax + this.world.time * drift * 60;
    c.fillStyle = color;
    for (let i = -2; i < Math.ceil(this.w / size) + 3; i++) {
      const x = i * size + offset % size, yy = y + Math.sin(i * 4.3) * 35;
      c.beginPath(); c.ellipse(x, yy, size * .58, size * .12, 0, 0, TAU); c.ellipse(x + size * .22, yy - 8, size * .35, size * .16, 0, 0, TAU); c.ellipse(x - size * .18, yy + 5, size * .3, size * .1, 0, 0, TAU); c.fill();
    }
  }
  distantIsland(x, y, s, seed) {
    const c = this.ctx; c.save(); c.translate(x, y); c.globalAlpha = .22;
    c.fillStyle = '#263c43'; c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.lineTo(s * .45, s * .75); c.lineTo(0, s); c.lineTo(-s * .4, s * .63); c.closePath(); c.fill();
    c.fillStyle = '#53665f'; c.fillRect(-s, -3, s * 2, 6);
    for (let i = 0; i < 4; i++) { const bx = (i - 1.5) * s * .35; c.fillStyle = '#283e45'; c.fillRect(bx, -18 - (i % 2) * 9, 7, 20); c.fillRect(bx - 2, -23 - (i % 2) * 9, 11, 4); }
    c.restore();
  }
  drawGrid() {
    if (this.running) return;
    const c = this.ctx, a = this.toWorld({ x: 220, y: 80 }), b = this.toWorld({ x: this.w - 250, y: this.h - 95 });
    c.save(); c.lineWidth = .7; c.strokeStyle = 'rgba(133,207,195,.1)';
    for (let x = Math.floor(a.x / GRID) * GRID; x < b.x; x += GRID) { const p = this.toScreen({ x, y: a.y }); c.beginPath(); c.moveTo(p.x, 80); c.lineTo(p.x, this.h - 80); c.stroke(); }
    for (let y = Math.floor(a.y / GRID) * GRID; y < b.y; y += GRID) { const p = this.toScreen({ x: a.x, y }); c.beginPath(); c.moveTo(220, p.y); c.lineTo(this.w - 250, p.y); c.stroke(); }
    c.fillStyle = 'rgba(142,209,193,.17)';
    for (let x = Math.floor(a.x / 150) * 150; x < b.x; x += 150) for (let y = Math.floor(a.y / 150) * 150; y < b.y; y += 150) { const p = this.toScreen({ x, y }); c.fillRect(p.x - 1, p.y - 1, 2, 2); }
    c.restore();
  }
  drawTerrain() {
    const c = this.ctx;
    for (const body of this.world.terrain) {
      const p = this.toScreen(body.position), w = body.bounds.max.x - body.bounds.min.x, h = body.bounds.max.y - body.bounds.min.y;
      c.save(); c.translate(p.x, p.y); c.scale(this.camera.zoom, this.camera.zoom);
      const tower = body.label === 'watchtower';
      const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, tower ? '#69756d' : '#3f4e48'); g.addColorStop(.12, tower ? '#465853' : '#2a3938'); g.addColorStop(1, '#111f28');
      c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
      c.fillStyle = tower ? '#a6a180' : '#859073'; c.fillRect(-w / 2, -h / 2 - 8, w, 10);
      c.fillStyle = tower ? '#d0b27d' : '#b4a176'; c.fillRect(-w / 2, -h / 2 - 12, w, 5);
      c.strokeStyle = 'rgba(10,20,24,.65)'; c.lineWidth = 3;
      for (let x = -w / 2 + 30; x < w / 2; x += 58) { c.beginPath(); c.moveTo(x, -h / 2 + 5); c.lineTo(x + 18, -h / 2 + 48); c.lineTo(x - 9, -h / 2 + 85); c.stroke(); }
      for (let y = -h / 2 + 40; y < h / 2; y += 55) { c.beginPath(); c.moveTo(-w / 2, y); c.bezierCurveTo(-w / 4, y + 20, w / 5, y - 25, w / 2, y + 9); c.stroke(); }
      if (tower) {
        c.fillStyle = '#d99b55'; c.fillRect(-w / 2 + 15, -h / 2 + 35, w - 30, 6);
        c.fillStyle = '#263b3f'; c.fillRect(-w / 2 + 21, -h / 2 + 41, w - 42, 14);
      }
      c.fillStyle = 'rgba(215,192,126,.25)';
      for (let i = 0; i < w / 40; i++) { const xx = -w / 2 + ((i * 79) % w); c.fillRect(xx, -h / 2 + 30 + (i * 37 % 110), 3, 3); }
      c.restore();
    }
    this.drawScenery(350, 487, false); this.drawScenery(1785, 487, true);
    const launch = this.toScreen({ x: 730, y: 470 });
    const targetX = this.mission?.targetX ?? 1810;
    const receiver = this.toScreen({ x: targetX, y: 470 });
    const targetName = this.mission?.id === 'needle-pass' ? 'EAST BEACON' : this.mission?.id === 'storm-anvil' ? 'STORM ANVIL' : 'THE FAR LIGHT';
    this.worldLabel(launch.x, launch.y - 65, 'LAUNCH GANTRY', '#c4d1c5', 'left');
    this.worldLabel(receiver.x, receiver.y - 95, targetName, '#ffd089', 'center');
    c.strokeStyle = 'rgba(255,206,125,.32)'; c.setLineDash([3, 7]); c.lineWidth = 1; c.beginPath(); c.moveTo(launch.x + 95, launch.y - 42); c.lineTo(receiver.x - 70, receiver.y - 42); c.stroke(); c.setLineDash([]);
    const mid = { x: (launch.x + receiver.x) / 2, y: (launch.y + receiver.y) / 2 - 42 };
    c.fillStyle = '#b8a57f'; c.font = '9px "Courier New"'; c.textAlign = 'center'; c.fillText(`FOUNDRY GAP  ·  ${Math.round((targetX - 730) / 10)} m`, mid.x, mid.y - 8);
    for (const hazard of this.mission?.hazards || []) {
      const p = this.toScreen({ x: hazard.x, y: hazard.y - hazard.h / 2 });
      c.fillStyle = '#d8b078'; c.font = '8px "Courier New"'; c.textAlign = 'center'; c.fillText('WATCHTOWER', p.x, p.y - 12);
    }
  }
  drawScenery(x, y, receiver) {
    const c = this.ctx, p = this.toScreen({ x, y }); c.save(); c.translate(p.x, p.y); c.scale(this.camera.zoom, this.camera.zoom);
    if (!receiver) {
      c.strokeStyle = '#263c42'; c.lineWidth = 10; c.beginPath(); c.moveTo(-220, 0); c.lineTo(-220, -170); c.lineTo(-45, -215); c.lineTo(45, -180); c.stroke();
      c.lineWidth = 4; c.beginPath(); c.moveTo(-220, -155); c.lineTo(-30, -195); c.moveTo(-215, -170); c.lineTo(-160, -70); c.stroke();
      c.strokeStyle = '#806346'; c.lineWidth = 3; c.beginPath(); c.moveTo(-45, -215); c.lineTo(-45, -40); c.stroke(); c.fillStyle = '#d29a4f'; c.fillRect(-60, -36, 30, 22);
      c.fillStyle = '#1b2a30'; c.fillRect(-18, -205, 55, 65); c.fillStyle = '#cf9d56'; c.fillRect(-9, -194, 12, 8); c.fillRect(14, -194, 12, 8);
    } else {
      c.fillStyle = '#263a40'; c.fillRect(-86, -126, 172, 22); c.fillRect(-70, -146, 140, 22);
      c.fillStyle = '#a27a49'; c.fillRect(-64, -164, 128, 18);
      c.strokeStyle = '#293c41'; c.lineWidth = 9; c.beginPath(); c.moveTo(-68, 0); c.lineTo(-68, -130); c.lineTo(68, -130); c.lineTo(68, 0); c.stroke();
      c.fillStyle = '#263a40'; c.fillRect(-88, -11, 176, 12);
      c.strokeStyle = '#d6b977'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -90); c.lineTo(0, -155); c.stroke();
      const glow = c.createRadialGradient(0, -78, 2, 0, -78, 55); glow.addColorStop(0, '#ffd77c'); glow.addColorStop(.18, '#ef9f47'); glow.addColorStop(1, 'rgba(240,153,57,0)'); c.fillStyle = glow; c.beginPath(); c.arc(0, -78, 55, 0, TAU); c.fill();
      c.fillStyle = '#ffe5a0'; c.beginPath(); c.arc(0, -78, 11, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(255,211,118,.45)'; c.lineWidth = 2; c.beginPath(); c.arc(0, -78, 26 + Math.sin(this.world.time * 2) * 3, 0, TAU); c.stroke();
    }
    c.restore();
  }
  worldLabel(x, y, text, color, align = 'left') {
    const c = this.ctx; c.font = 'bold 9px "Courier New"'; c.textAlign = align; c.fillStyle = color; c.fillText(text, x, y);
    c.strokeStyle = color; c.globalAlpha = .4; c.beginPath(); c.moveTo(x, y + 7); c.lineTo(x, y + 25); c.stroke(); c.globalAlpha = 1;
  }
  drawJoints() {
    const c = this.ctx; c.lineCap = 'round';
    for (const joint of this.world.joints) {
      const a = Vector.add(joint.bodyA.position, Vector.rotate(joint.pointA, joint.bodyA.angle));
      const b = Vector.add(joint.bodyB.position, Vector.rotate(joint.pointB, joint.bodyB.angle));
      const pa = this.toScreen(a), pb = this.toScreen(b), load = joint.plugin.load || 0;
      c.strokeStyle = 'rgba(29,39,39,.8)'; c.lineWidth = 7 * this.camera.zoom; c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); c.stroke();
      c.strokeStyle = load > .78 ? '#ef8968' : load > .48 ? '#ffb34d' : '#c5aa75';
      c.lineWidth = (3 + load * 2) * this.camera.zoom; c.beginPath(); c.moveTo(pa.x, pa.y); c.lineTo(pb.x, pb.y); c.stroke();
      c.fillStyle = load > .78 ? '#ffd0b4' : '#e3c58a'; c.beginPath(); c.arc(pa.x, pa.y, 2.5 * this.camera.zoom + .8 + load, 0, TAU); c.fill();
      if (load > .72 && this.running) { c.fillStyle = '#efad8f'; c.font = '7px "Courier New"'; c.textAlign = 'center'; c.fillText(`${Math.round(load * 100)}%`, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2 - 7); }
    }
  }
  drawBody(body, ghost = false) {
    const c = this.ctx, p = this.toScreen(body.position), z = this.camera.zoom, kind = body.plugin.part.kind;
    c.save(); c.translate(p.x, p.y); c.scale(z, z); c.rotate(body.angle);
    if (ghost) c.globalAlpha = .52;
    c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 8; c.shadowOffsetY = 5;
    if (kind === 'beam') {
      const wooden = body.plugin.part.material === 'wood';
      const g = c.createLinearGradient(0, -8, 0, 8); g.addColorStop(0, wooden ? '#b98d56' : '#a87647'); g.addColorStop(.45, wooden ? '#886440' : '#6c5036'); g.addColorStop(1, wooden ? '#5b4732' : '#3a3530');
      c.fillStyle = g; c.fillRect(-60, -8, 120, 16); c.shadowBlur = 0;
      c.strokeStyle = wooden ? 'rgba(58,43,29,.55)' : 'rgba(225,181,110,.48)'; c.lineWidth = 1;
      for (let x = -46; x < 50; x += 23) { c.beginPath(); c.moveTo(x, -6); c.lineTo(x + 10, 6); c.stroke(); }
      c.fillStyle = '#d2b780'; for (const x of [-51, 51]) { c.beginPath(); c.arc(x, 0, 3, 0, TAU); c.fill(); c.fillStyle = '#53432f'; c.beginPath(); c.arc(x, 0, 1.2, 0, TAU); c.fill(); c.fillStyle = '#d2b780'; }
    } else if (kind === 'wheel') {
      c.fillStyle = '#15242b'; c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.fill(); c.shadowBlur = 0;
      c.strokeStyle = '#52656a'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.stroke();
      c.strokeStyle = '#9c9b82'; c.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = i * TAU / 6; c.beginPath(); c.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); c.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); c.stroke(); }
      c.fillStyle = '#c99a58'; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.fillStyle = '#26373c'; c.beginPath(); c.arc(0, 0, 2, 0, TAU); c.fill();
    } else if (kind === 'core') {
      const g = c.createRadialGradient(-7, -10, 1, 0, 0, 35); g.addColorStop(0, '#fff2af'); g.addColorStop(.3, '#ffc05a'); g.addColorStop(.72, '#e77c36'); g.addColorStop(1, '#9a4b30'); c.fillStyle = g; c.beginPath();
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 - Math.PI / 6; const x = Math.cos(a) * 33, y = Math.sin(a) * 33; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); c.fill(); c.shadowBlur = 0;
      c.strokeStyle = '#6c4330'; c.lineWidth = 5; c.stroke(); c.strokeStyle = '#f4d591'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 23, 0, TAU); c.stroke();
      c.fillStyle = '#fff4bb'; c.beginPath(); c.arc(0, 0, 9 + Math.sin(this.world.time * 4), 0, TAU); c.fill();
      c.fillStyle = '#9b5d37'; c.fillRect(-28, -5, 8, 10); c.fillRect(20, -5, 8, 10);
    } else if (kind === 'balloon') {
      const g = c.createRadialGradient(-12, -17, 2, 0, 0, 40); g.addColorStop(0, 'rgba(221,242,214,.8)'); g.addColorStop(.3, '#91bda9'); g.addColorStop(.75, '#537c75'); g.addColorStop(1, '#2b4d52'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 34, 40, 0, 0, TAU); c.fill(); c.shadowBlur = 0;
      c.strokeStyle = 'rgba(218,224,184,.6)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -38); c.bezierCurveTo(-20, -18, -20, 19, 0, 38); c.moveTo(0, -38); c.bezierCurveTo(20, -18, 20, 19, 0, 38); c.stroke();
      c.strokeStyle = '#3b504b'; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, 34); c.lineTo(-7, 47); c.lineTo(7, 47); c.lineTo(13, 34); c.stroke(); c.fillStyle = '#b69a68'; c.fillRect(-8, 46, 16, 5);
    } else if (kind === 'thruster') {
      c.fillStyle = '#5f716d'; c.beginPath(); c.moveTo(-15, -26); c.lineTo(15, -26); c.lineTo(22, 18); c.lineTo(12, 27); c.lineTo(-12, 27); c.lineTo(-22, 18); c.closePath(); c.fill(); c.shadowBlur = 0;
      c.fillStyle = '#d36b3c'; c.fillRect(-17, -15, 34, 16); c.fillStyle = '#283b40'; c.beginPath(); c.moveTo(-12, 19); c.lineTo(12, 19); c.lineTo(9, 30); c.lineTo(-9, 30); c.closePath(); c.fill();
      c.strokeStyle = '#b9a37a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, -21); c.lineTo(13, -21); c.stroke();
      if (this.running && this.world.thrust) { const g = c.createLinearGradient(0, 25, 0, 80); g.addColorStop(0, '#fff4b0'); g.addColorStop(.3, '#ffae47'); g.addColorStop(1, 'rgba(231,83,35,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(-9, 27); c.quadraticCurveTo(-15, 50, 0, 78 + Math.random() * 12); c.quadraticCurveTo(15, 50, 9, 27); c.fill(); }
    } else if (kind === 'sail') {
      const g = c.createLinearGradient(-40, -45, 40, 45); g.addColorStop(0, '#dacaa4'); g.addColorStop(1, '#8c846a'); c.fillStyle = g; c.fillRect(-43, -47, 86, 94); c.shadowBlur = 0;
      c.strokeStyle = '#6f6048'; c.lineWidth = 3; c.strokeRect(-43, -47, 86, 94); c.lineWidth = 1;
      for (let x = -25; x < 45; x += 23) { c.beginPath(); c.moveTo(x, -46); c.lineTo(x, 46); c.stroke(); }
      c.fillStyle = '#d87942'; c.beginPath(); c.moveTo(-40, -43); c.lineTo(0, -43); c.lineTo(0, -22); c.lineTo(-40, -5); c.closePath(); c.fill();
    } else if (kind === 'rope') {
      c.fillStyle = '#9b8159'; c.fillRect(-75, -3.5, 150, 7); c.shadowBlur = 0; c.strokeStyle = '#d1b982'; c.setLineDash([4, 5]); c.beginPath(); c.moveTo(-70, 0); c.lineTo(70, 0); c.stroke(); c.setLineDash([]);
    } else if (kind === 'rotor') {
      c.fillStyle = '#36545a'; c.fillRect(-55, -6, 110, 12); c.shadowBlur = 0;
      c.save(); c.rotate(this.rotorSpin);
      c.fillStyle = this.world.rotorOn ? '#8ac8b7' : '#63787a';
      c.beginPath(); c.moveTo(-5, -4); c.quadraticCurveTo(-35, -11, -55, -3); c.lineTo(-51, 4); c.quadraticCurveTo(-25, 1, -5, 5); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(5, -4); c.quadraticCurveTo(35, -11, 55, -3); c.lineTo(51, 4); c.quadraticCurveTo(25, 1, 5, 5); c.closePath(); c.fill();
      c.restore();
      c.fillStyle = '#d4a25d'; c.beginPath(); c.arc(0, 0, 10, 0, TAU); c.fill(); c.fillStyle = '#26383e'; c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill();
      c.strokeStyle = '#243d43'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 7); c.lineTo(0, 30); c.stroke();
    } else if (kind === 'stabilizer') {
      const g = c.createLinearGradient(-25, -20, 25, 20); g.addColorStop(0, '#9bafb4'); g.addColorStop(1, '#4d6878'); c.fillStyle = g;
      c.beginPath(); c.moveTo(-26, -17); c.lineTo(26, -17); c.lineTo(31, 15); c.lineTo(18, 22); c.lineTo(-18, 22); c.lineTo(-31, 15); c.closePath(); c.fill(); c.shadowBlur = 0;
      c.strokeStyle = '#2d4754'; c.lineWidth = 3; c.beginPath(); c.moveTo(-18, -8); c.lineTo(18, -8); c.moveTo(-20, 3); c.lineTo(20, 3); c.stroke();
      c.fillStyle = '#d2a05a'; c.beginPath(); c.arc(0, 10, 5, 0, TAU); c.fill();
    } else if (kind === 'bumper') {
      const g = c.createRadialGradient(-8, -10, 2, 0, 0, 26); g.addColorStop(0, '#dca17e'); g.addColorStop(.5, '#9e6250'); g.addColorStop(1, '#4a3837'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 25, 0, TAU); c.fill(); c.shadowBlur = 0;
      c.strokeStyle = '#efb48b'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.stroke();
      c.strokeStyle = '#f1c18f'; c.lineWidth = 2; c.beginPath(); c.moveTo(-8, -8); c.lineTo(8, 8); c.moveTo(8, -8); c.lineTo(-8, 8); c.stroke();
    }
    c.restore();
    if (this.hover === body && !this.running) { c.strokeStyle = '#ffcf7a'; c.lineWidth = 2; c.setLineDash([4, 4]); c.strokeRect(body.bounds.min.x * z + (this.w / 2 - this.camera.x * z) - 5, body.bounds.min.y * z + (this.h / 2 - this.camera.y * z) - 5, (body.bounds.max.x - body.bounds.min.x) * z + 10, (body.bounds.max.y - body.bounds.min.y) * z + 10); c.setLineDash([]); }
  }
  drawForces() {
    if (!this.running || !this.showForces) return;
    const c = this.ctx; c.save(); c.font = '8px "Courier New"'; c.lineWidth = 1.4;
    for (const b of this.world.parts) {
      const kind = b.plugin.part.kind; if (!['balloon','thruster','sail','rotor'].includes(kind)) continue;
      const p = this.toScreen(b.position), up = kind === 'balloon' || kind === 'rotor' || (kind === 'thruster' && this.world.thrust), right = kind === 'sail';
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + (right ? 40 : 0), p.y - (up ? 46 : 0)); c.stroke();
      const ex = p.x + (right ? 40 : 0), ey = p.y - (up ? 46 : 0); c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + (right ? -7 : -4), ey + (up ? 6 : -4)); c.lineTo(ex + (right ? -7 : 4), ey + (up ? 6 : -4)); c.fill();
      if (right) c.fillText('WIND', ex - 7, ey - 7); else if (up) c.fillText('LIFT', p.x + 7, ey + 2);
    }
    c.restore();
  }
  drawTrail() {
    if (this.trails.length < 2) return; const c = this.ctx;
    c.save(); c.lineWidth = 2; for (let i = 1; i < this.trails.length; i++) { const a = this.toScreen(this.trails[i - 1]), b = this.toScreen(this.trails[i]); c.strokeStyle = `rgba(255,191,93,${this.trails[i].life * .28})`; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); } c.restore();
  }
  drawParticles() {
    const c = this.ctx; c.save();
    for (const p of this.particles) { const s = this.toScreen(p); c.globalAlpha = Math.max(0, p.life); c.fillStyle = p.color; c.translate(s.x, s.y); c.rotate(p.x); c.fillRect(-p.size / 2, -p.size / 2, p.size * this.camera.zoom, p.size * this.camera.zoom); c.rotate(-p.x); c.translate(-s.x, -s.y); }
    c.restore();
  }
  drawGhost() {
    if (this.running || this.tool === 'erase') { if (this.tool === 'erase' && !this.running) { const p = this.toScreen(this.pointer); this.ctx.strokeStyle = '#ef8a6a'; this.ctx.lineWidth = 1.5; this.ctx.beginPath(); this.ctx.arc(p.x, p.y, 22, 0, TAU); this.ctx.moveTo(p.x - 8, p.y - 8); this.ctx.lineTo(p.x + 8, p.y + 8); this.ctx.moveTo(p.x + 8, p.y - 8); this.ctx.lineTo(p.x - 8, p.y + 8); this.ctx.stroke(); } return; }
    const wp = this.toWorld(this.pointer), fine = this.pointer.shift ? 5 : GRID; const x = Math.round(wp.x / fine) * fine, y = Math.round(wp.y / fine) * fine;
    const fake = { position: { x, y }, angle: this.ghostAngle, plugin: { part: { kind: this.tool, material: this.material } }, bounds: { min: { x: x - 60, y: y - 50 }, max: { x: x + 60, y: y + 50 } } };
    this.ctx.save(); this.ctx.setLineDash([4, 5]); this.drawBody(fake, true); this.ctx.restore();
    const p = this.toScreen(fake.position); this.ctx.fillStyle = '#c8d8cd'; this.ctx.font = '9px "Courier New"'; this.ctx.textAlign = 'center'; this.ctx.fillText(`${x}  ${y}`, p.x, p.y + 38 * this.camera.zoom);
  }
  drawHUD() {
    const c = this.ctx;
    if (!this.running) {
      const p = this.toScreen({ x: 690, y: 120 });
      c.textAlign = 'center'; c.fillStyle = 'rgba(236,231,212,.86)'; c.font = 'bold 11px "Courier New"';
      c.fillText('YOUR HAUL  /  READY TO RELEASE', p.x, p.y);
      c.fillStyle = '#78d8bd'; c.fillRect(p.x - 26, p.y + 8, 52, 2);
      c.fillStyle = 'rgba(151,190,181,.7)'; c.font = '8px "Courier New"'; c.fillText(`${this.world.parts.length} PARTS  ·  ${this.world.joints.length} WELDS  ·  DRAG TO REFINE`, p.x, p.y + 25);
    }
    if (this.running && this.world.core) {
      const p = this.toScreen(this.world.core.position), v = this.world.core.velocity;
      c.strokeStyle = 'rgba(255,223,156,.65)'; c.fillStyle = '#ffe2a3'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(p.x + 42, p.y - 15); c.lineTo(p.x + 42 + v.x * 5, p.y - 15 + v.y * 5); c.stroke();
      c.font = '8px "Courier New"'; c.fillText('VELOCITY VECTOR', p.x + 46, p.y - 22);
      if (this.paused) { c.fillStyle = 'rgba(9,20,28,.78)'; c.fillRect(this.w / 2 - 95, 120, 190, 38); c.fillStyle = '#ffcf7a'; c.textAlign = 'center'; c.font = 'bold 12px "Courier New"'; c.fillText('SIMULATION PAUSED', this.w / 2, 144); }
    }
    const grad = c.createLinearGradient(0, this.h - 80, 0, this.h); grad.addColorStop(0, 'rgba(9,18,23,0)'); grad.addColorStop(1, 'rgba(9,18,23,.75)'); c.fillStyle = grad; c.fillRect(0, this.h - 80, this.w, 80);
  }
  render() {
    const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.h);
    this.drawSky(); this.drawGrid(); this.drawTerrain(); this.drawTrail();
    for (const b of this.world.parts) if (b.plugin.part.kind === 'rope') this.drawBody(b);
    this.drawJoints(); for (const b of this.world.parts) if (b.plugin.part.kind !== 'rope') this.drawBody(b);
    this.drawForces(); this.drawParticles(); this.drawGhost(); this.drawHUD();
  }
}
