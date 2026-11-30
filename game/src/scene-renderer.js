// Canvas art for the wreck yard: golden-hour backdrop, riveted rig parts,
// cracked silos, beacon cores and bold force readouts. No external assets.

import { GRID, maulGeometry } from './part-catalog.js';

const WORLD_W = 980;
const WORLD_H = 786;

function trace(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

function outlined(ctx, draw, fill, stroke = '#3d2118', width = 4) {
  ctx.fillStyle = fill;
  draw();
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.stroke();
}

function bolt(ctx, x, y, color = '#ffe9b0') {
  ctx.fillStyle = color;
  for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + dx * 15, y + dy * 9, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export class SceneRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(game) {
    const ctx = this.ctx;
    const running = game.mode !== 'build';
    const viewWidth = running ? 760 : WORLD_W;
    const focus = game.world ? game.world.chassis.position.x : 400;
    const viewX = running ? Math.max(80, Math.min(WORLD_W - viewWidth, focus - 360)) : 0;
    const viewY = running ? 150 : 0;
    const scale = this.canvas.width / viewWidth;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    const shake = game.effects.shake;
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * scale, (Math.random() - 0.5) * shake * scale);
    ctx.scale(scale, scale);
    ctx.translate(-viewX, -viewY);

    this.paintSky(game);
    if (game.mode === 'build') this.paintAssemblyGrid();
    this.paintGround(game);
    if (game.world) {
      this.paintJoints(game.world);
      this.paintSilos(game.world);
      this.paintBeacons(game.world, game.clock);
      this.paintRig(game.world, game.clock);
      this.paintDebris(game.world);
    } else {
      this.paintGhostRig(game);
      this.paintGhostSilos(game);
    }
    game.effects.paint(ctx, game.clock);
    this.paintForceCues(game);
    if (game.flash > 0) {
      ctx.globalAlpha = Math.min(0.34, game.flash * 0.24);
      ctx.fillStyle = '#fff1b8';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.globalAlpha = 1;
    }
    this.paintCallouts(game);
    ctx.restore();
  }

  paintSky(game) {
    const ctx = this.ctx;
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, '#6fc6cf');
    sky.addColorStop(0.3, '#a7d6c5');
    sky.addColorStop(0.58, '#f6d18e');
    sky.addColorStop(0.78, '#ed9760');
    sky.addColorStop(1, '#cf6548');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#fff3c5';
    ctx.beginPath();
    ctx.arc(800, 164, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff0b3';
    ctx.beginPath();
    ctx.arc(800, 164, 59, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffdd82';
    ctx.beginPath();
    ctx.arc(800, 164, 42, 0, Math.PI * 2);
    ctx.fill();

    // Long paper-cut clouds drift across the yard.
    ctx.fillStyle = '#ffe7bd';
    ctx.globalAlpha = 0.55;
    for (const [x, y, w] of [[90, 170, 190], [380, 112, 150], [580, 232, 210], [60, 286, 130]]) {
      const drift = Math.sin(game.clock * 0.18 + x) * 12;
      ctx.beginPath();
      ctx.ellipse(x + drift, y, w, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Far ridge, then the industrial skyline with a gantry crane.
    ctx.fillStyle = '#80617c';
    ctx.beginPath();
    ctx.moveTo(0, 430);
    for (let x = 0; x <= WORLD_W; x += 70) ctx.lineTo(x, 382 + Math.sin(x * 0.011) * 46);
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.lineTo(0, WORLD_H);
    ctx.fill();
    ctx.fillStyle = '#6c445d';
    for (const [x, top, w] of [[20, 392, 42], [96, 420, 34], [262, 374, 46], [348, 424, 30],
      [452, 360, 48], [604, 402, 36], [744, 382, 42], [930, 412, 36]]) ctx.fillRect(x, top, w, 250);
    ctx.fillStyle = '#4d304c';
    ctx.fillRect(480, 318, 470, 12);
    ctx.fillRect(500, 330, 12, 190);
    ctx.fillRect(918, 330, 12, 190);
    ctx.fillRect(600, 318, 8, 74);
    ctx.beginPath();
    ctx.moveTo(605, 390); ctx.lineTo(654, 430); ctx.lineTo(596, 430); ctx.fill();
    ctx.strokeStyle = '#4d304c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 468); ctx.lineTo(WORLD_W, 468);
    ctx.stroke();
    ctx.fillStyle = '#ffcf7d';
    for (const x of [54, 276, 448, 676, 944]) {
      ctx.globalAlpha = 0.42 + 0.25 * Math.sin(game.clock * 3 + x);
      ctx.beginPath();
      ctx.arc(x, 486, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  paintAssemblyGrid() {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#fff3cf';
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    for (let c = 0; c <= GRID.cols; c++) {
      const x = GRID.x - 10 + c * GRID.step;
      ctx.beginPath(); ctx.moveTo(x, GRID.y - 10); ctx.lineTo(x, GRID.y + GRID.step * GRID.rows + 10); ctx.stroke();
    }
    for (let r = 0; r <= GRID.rows; r++) {
      const y = GRID.y - 10 + r * GRID.step;
      ctx.beginPath(); ctx.moveTo(GRID.x - 10, y); ctx.lineTo(GRID.x + GRID.step * GRID.cols + 10, y); ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(34, 332);
    ctx.rotate(-0.04);
    ctx.font = '900 20px Impact, sans-serif';
    ctx.fillStyle = '#3a2017';
    ctx.fillText('ASSEMBLY GRID', 0, 0);
    ctx.restore();
  }

  paintGround(game) {
    const ctx = this.ctx;
    const floorY = game.trial.floorY ?? 690;
    ctx.fillStyle = '#d1884d';
    ctx.fillRect(0, floorY - 8, WORLD_W, WORLD_H - floorY + 8);
    ctx.fillStyle = '#b9673d';
    ctx.fillRect(0, floorY + 30, WORLD_W, WORLD_H);
    ctx.fillStyle = '#e8ad68';
    ctx.fillRect(0, floorY - 8, WORLD_W, 12);
    ctx.strokeStyle = '#6a3527';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, floorY - 8); ctx.lineTo(WORLD_W, floorY - 8); ctx.stroke();
    for (let x = 30; x < WORLD_W; x += 92) {
      ctx.fillStyle = '#8d4c33';
      ctx.beginPath();
      ctx.moveTo(x, floorY + 34);
      ctx.lineTo(x + 26, floorY + 34);
      ctx.lineTo(x + 13, floorY + 62);
      ctx.fill();
    }
    if (game.trial.chasm) {
      ctx.fillStyle = '#3d2b42';
      ctx.fillRect(400, floorY - 8, 260, WORLD_H - floorY + 8);
      ctx.strokeStyle = '#ffe2a0';
      ctx.lineWidth = 7;
      for (const x of [398, 660]) {
        ctx.beginPath(); ctx.moveTo(x, floorY - 6); ctx.lineTo(x, floorY + 54); ctx.stroke();
      }
      ctx.save();
      ctx.translate(524, floorY + 80);
      ctx.rotate(-0.06);
      ctx.font = '900 22px Impact, sans-serif';
      ctx.fillStyle = '#ffd48a';
      ctx.fillText('OPEN TRENCH', -64, 0);
      ctx.restore();
    }
    // Launch pad and ramp: dark iron with bright rivets.
    ctx.save();
    ctx.translate(305, 600);
    ctx.rotate(1.107);
    outlined(ctx, () => ctx.rect(-101, -10, 202, 20), '#6b4937', '#352018', 5);
    ctx.fillStyle = '#d8a36a';
    for (let x = -84; x < 90; x += 28) ctx.fillRect(x, -3, 12, 6);
    ctx.restore();
    outlined(ctx, () => ctx.rect(0, 510, 260, 26), '#72513c', '#352018', 5);
    ctx.fillStyle = '#d8a36a';
    for (let x = 20; x < 260; x += 32) ctx.fillRect(x, 518, 12, 6);
    outlined(ctx, () => ctx.rect(968, game.trial.sky ? 120 : floorY - 160, 12, game.trial.sky ? floorY - 120 : 160), '#6b4937', '#352018', 4);
  }

  paintJoints(world) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#3f2a24';
    ctx.lineWidth = 5;
    for (const joint of world.joints) {
      if (!joint.bodyA || !joint.bodyB) continue;
      const pa = joint.bodyA.position;
      const pb = joint.bodyB.position;
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    }
  }

  paintSilos(world) {
    const ctx = this.ctx;
    for (const block of world.blocks) {
      const info = world.blockInfo.get(block.id);
      const damage = info ? 1 - info.hp / info.max : 0;
      ctx.save();
      ctx.translate(block.position.x, block.position.y);
      ctx.rotate(block.angle);
      outlined(ctx, () => ctx.rect(-34, -20, 68, 40), damage > 0.6 ? '#c07a52' : '#f2d6a2', '#5a2f24', 5);
      ctx.fillStyle = '#c68f58';
      ctx.fillRect(-27, -13, 54, 6);
      ctx.fillRect(-27, 4, 54, 5);
      ctx.fillStyle = '#8a5238';
      for (const x of [-19, 0, 19]) ctx.fillRect(x - 2, -4, 4, 6);
      if (damage > 0.28) {
        ctx.strokeStyle = '#5a2f24';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-22, -14); ctx.lineTo(-9, -2); ctx.lineTo(-16, 12);
        ctx.moveTo(16, -16); ctx.lineTo(6, 0); ctx.lineTo(19, 15);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  paintBeacons(world, clock) {
    const ctx = this.ctx;
    for (const core of world.cores) {
      const info = world.coreInfo.get(core.id);
      const pulse = 0.5 + 0.5 * Math.sin(clock * 4 + core.id);
      ctx.save();
      ctx.translate(core.position.x, core.position.y);
      ctx.globalAlpha = 0.24 + pulse * 0.16;
      ctx.fillStyle = '#66ffe0';
      ctx.beginPath(); ctx.arc(0, 0, 52 + pulse * 8, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      outlined(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); }, '#48d9bd', '#25483f', 5);
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath(); ctx.arc(0, 0, 10 + pulse * 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffefad';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 32, -0.5, 1.5 + pulse); ctx.stroke();
      if (info && info.hp < info.max) {
        ctx.fillStyle = '#3a1d17';
        ctx.fillRect(-26, -31, 52, 6);
        ctx.fillStyle = '#ffd05e';
        ctx.fillRect(-26, -31, 52 * Math.max(0, info.hp / info.max), 6);
      }
      ctx.restore();
    }
  }

  paintRig(world, clock) {
    const ctx = this.ctx;
    const colours = {
      frame: '#3f9c9c', armor: '#e4a44e', rocket: '#dc5940', brace: '#7e8da0',
      lift: '#b8d9ef', grapple: '#ebc457', maul: '#cc5b3c', 'maul-arm': '#8d5a3a',
    };
    const bodies = [world.chassis, ...world.wheels, ...world.mauls.flatMap((m) => [m.arm, m.ball])];
    for (const body of bodies) {
      const label = body.label === 'rig' ? 'frame' : body.label;
      const fill = colours[label] ?? '#f0bd70';
      ctx.save();
      ctx.translate(body.position.x, body.position.y);
      ctx.rotate(body.angle);
      if (body.circleRadius) {
        outlined(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, body.circleRadius, 0, Math.PI * 2); }, fill, '#33201b', 5);
        ctx.strokeStyle = '#ffe4a6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-body.circleRadius + 5, 0); ctx.lineTo(body.circleRadius - 5, 0);
        ctx.moveTo(0, -body.circleRadius + 5); ctx.lineTo(0, body.circleRadius - 5);
        ctx.stroke();
      } else {
        const parts = body.parts && body.parts.length > 1 ? body.parts.slice(1) : [body];
        for (const part of parts) {
          ctx.save();
          ctx.translate(part.position.x - body.position.x, part.position.y - body.position.y);
          ctx.rotate(part.angle - body.angle);
          const w = Math.max(...part.vertices.map((v) => v.x)) - Math.min(...part.vertices.map((v) => v.x));
          const h = Math.max(...part.vertices.map((v) => v.y)) - Math.min(...part.vertices.map((v) => v.y));
          outlined(ctx, () => ctx.rect(-w / 2, -h / 2, w, h), colours[part.label] ?? fill, '#33201b', 4);
          ctx.fillStyle = '#ffe9b4';
          ctx.globalAlpha = 0.75;
          ctx.fillRect(-w / 2 + 4, -h / 2 + 4, Math.max(4, w - 8), 3);
          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }
      ctx.restore();
    }
    for (const canopy of world.canopies) {
      ctx.save();
      ctx.translate(canopy.position.x, canopy.position.y - 25);
      ctx.rotate(canopy.angle);
      outlined(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, 27, Math.PI, 0); ctx.lineTo(27, 5); ctx.lineTo(-27, 5); }, '#e9f4d4', '#3a2a29', 4);
      ctx.strokeStyle = '#d66a4b';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-13, -20); ctx.lineTo(-13, 4); ctx.moveTo(0, -26); ctx.lineTo(0, 4); ctx.moveTo(13, -20); ctx.lineTo(13, 4); ctx.stroke();
      ctx.restore();
    }
    if (world.hookLine) {
      ctx.strokeStyle = '#ffe38a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(world.hooks[0].position.x, world.hooks[0].position.y);
      ctx.lineTo(world.hookTarget.position.x, world.hookTarget.position.y);
      ctx.stroke();
    }
    if (world.boosting) {
      const p = world.chassis.position;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i === 0 ? '#ffe582' : '#ef7643';
        ctx.globalAlpha = 0.85 - i * 0.2;
        ctx.beginPath();
        ctx.moveTo(p.x - 55 - i * 9, p.y - 13 + i * 10);
        ctx.lineTo(p.x - 94 - i * 20 + Math.sin(clock * 30 + i) * 7, p.y - 2 + i * 10);
        ctx.lineTo(p.x - 55 - i * 9, p.y + 9 + i * 10);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  paintDebris(world) {
    const ctx = this.ctx;
    for (const piece of world.debris) {
      const b = piece.body;
      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      outlined(ctx, () => ctx.rect(-7, -5, 14, 10), b.debrisColor, '#4a2a21', 3);
      ctx.restore();
    }
  }

  paintGhostRig(game) {
    const ctx = this.ctx;
    ctx.globalAlpha = 0.95;
    for (const part of game.blueprint) {
      ctx.save();
      ctx.translate(part.x, part.y);
      ctx.rotate(part.angle);
      if (part.type === 'wheel') {
        outlined(ctx, () => { ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); }, '#3f9c9c', '#33201b', 4);
        ctx.beginPath(); ctx.moveTo(-15, 0); ctx.lineTo(15, 0); ctx.strokeStyle = '#ffe4a6'; ctx.lineWidth = 3; ctx.stroke();
      } else if (part.type === 'hammer') {
        const geo = maulGeometry(part);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(geo.ballX - part.x, geo.ballY - part.y);
        ctx.strokeStyle = '#8d5a3a'; ctx.lineWidth = 9; ctx.stroke();
        outlined(ctx, () => { ctx.beginPath(); ctx.arc(geo.ballX - part.x, geo.ballY - part.y, 20, 0, Math.PI * 2); }, '#cc5b3c', '#33201b', 4);
      } else {
        const dims = { frame: [120, 16], armor: [50, 28], rocket: [32, 16], brace: [8, 72], lift: [24, 28], grapple: [18, 14] }[part.type] ?? [30, 16];
        outlined(ctx, () => ctx.rect(-dims[0] / 2, -dims[1] / 2, dims[0], dims[1]),
          { frame: '#3f9c9c', armor: '#e4a44e', rocket: '#dc5940', brace: '#7e8da0', lift: '#e9f4d4', grapple: '#ebc457' }[part.type] ?? '#f0bd70', '#33201b', 4);
      }
      ctx.restore();
    }
    if (game.preview && game.previewValid) {
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = '#fff5cb';
      ctx.lineWidth = 4;
      ctx.strokeRect(game.preview.x - 18, game.preview.y - 18, 36, 36);
    }
    ctx.globalAlpha = 1;
  }

  paintGhostSilos(game) {
    const ctx = this.ctx;
    const t = game.trial;
    const baseY = t.floorY ?? 690;
    ctx.globalAlpha = 0.82;
    for (let tower = 0; tower < 3; tower++) {
      const cx = 706 + tower * t.gap;
      const rows = Math.min(6, t.towerHeight + (tower === 1 ? 1 : 0));
      for (let row = 0; row < rows; row++) {
        outlined(ctx, () => ctx.rect(cx - 34, baseY - 41 - row * 42, 68, 40), '#f2d6a2', '#5a2f24', 5);
        ctx.fillStyle = '#c68f58';
        ctx.fillRect(cx - 27, baseY - 34 - row * 42, 54, 6);
      }
      outlined(ctx, () => { ctx.beginPath(); ctx.arc(cx, baseY - rows * 42 - 22, 22, 0, Math.PI * 2); }, '#48d9bd', '#25483f', 5);
      ctx.fillStyle = '#fff3b8';
      ctx.beginPath(); ctx.arc(cx, baseY - rows * 42 - 22, 9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  paintForceCues(game) {
    const ctx = this.ctx;
    if (!game.world || game.mode === 'build') return;
    const p = game.world.chassis.position;
    const speed = game.world.speed;
    if (speed > 6) {
      ctx.strokeStyle = '#fff4c7';
      ctx.globalAlpha = Math.min(0.6, (speed - 6) / 30);
      ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const y = p.y - 40 + i * 20;
        ctx.beginPath();
        ctx.moveTo(p.x - 60 - i * 9, y);
        ctx.lineTo(p.x - 130 - i * 20 - Math.min(50, speed * 2), y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (const maul of game.world.mauls) {
      const b = maul.ball.position;
      ctx.strokeStyle = '#ffdf89';
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(b.x, b.y, 34, 0.4, 2.4); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  paintCallouts(game) {
    const ctx = this.ctx;
    if (!game.callout || game.callout.life <= 0) return;
    const c = game.callout;
    const t = Math.min(1, c.life * 2.2);
    ctx.save();
    ctx.globalAlpha = t;
    ctx.translate(c.x ?? 490, c.y ?? 330);
    ctx.rotate(c.rotate ?? -0.035);
    ctx.scale(1 + (1 - t) * 0.1, 1 + (1 - t) * 0.1);
    ctx.font = c.font ?? '900 62px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#402016';
    ctx.lineWidth = 12;
    ctx.strokeText(c.text, 0, 0);
    ctx.fillStyle = c.color ?? '#ffd26f';
    ctx.fillText(c.text, 0, 0);
    ctx.restore();
  }
}
