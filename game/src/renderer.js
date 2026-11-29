// Custom canvas art for Rivetbreaker: foundry backdrop, riveted parts, strained blocks,
// glowing cores, impact sparks and force cues. No external images or fonts.

import { GRID, PART_BY_ID, hammerGeometry } from './parts.js';
import { SIEGES } from './missions.js';

const WORLD_W = 980;
const WORLD_H = 786;

function polygon(ctx, vertices) {
  ctx.beginPath();
  ctx.moveTo(vertices[0].x, vertices[0].y);
  for (let i = 1; i < vertices.length; i++) ctx.lineTo(vertices[i].x, vertices[i].y);
  ctx.closePath();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rivets(ctx, x, y, w, h, color = '#ffd08a') {
  ctx.fillStyle = color;
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + dx * (w / 2 - 6), y + dy * (h / 2 - 5), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(game) {
    const ctx = this.ctx;
    // The build view shows the whole grid; the running view pushes in on the impact zone.
    const running = game.mode !== 'build';
    const viewWidth = running ? 820 : WORLD_W;
    const viewX = running ? 150 : 0;
    const viewY = running ? 128 : 0;
    const scale = this.canvas.width / viewWidth;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    const shake = game.effects.shake;
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * scale, (Math.random() - 0.5) * shake * scale);
    ctx.scale(scale, scale);
    ctx.translate(-viewX, -viewY);

    this.drawBackdrop(game);
    if (game.mode === 'build') this.drawBuildGrid(game);
    this.drawTerrain(game);
    if (game.world) {
      this.drawJoints(game.world);
      this.drawBlocks(game.world);
      this.drawCores(game.world, game.clock);
      this.drawMachine(game.world, game.clock);
      this.drawDebris(game.world);
    } else {
      this.drawPreviewMachine(game);
      this.drawCitadelPreview(game);
    }
    game.effects.draw(ctx);
    this.drawForceCues(game);
    if (game.flash > 0) {
      ctx.globalAlpha = Math.min(0.24, game.flash * 0.2);
      ctx.fillStyle = '#ffe2b0';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  drawBackdrop(game) {
    const ctx = this.ctx;
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, '#20535a');
    sky.addColorStop(0.42, '#163742');
    sky.addColorStop(1, '#102731');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Cold moon and haze.
    ctx.fillStyle = '#d7efe4';
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(792, 116, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.09;
    ctx.fillStyle = '#bdeee4';
    ctx.beginPath();
    ctx.arc(792, 116, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Foundry skyline: chimneys, towers, hanging lamps.
    ctx.fillStyle = '#0e222a';
    const stacks = [[14, 340, 46, 300], [70, 400, 32, 240], [250, 370, 38, 270], [320, 430, 28, 210],
      [420, 350, 44, 290], [500, 412, 30, 228], [650, 380, 36, 260], [742, 430, 26, 210], [930, 365, 40, 275]];
    for (const [x, top, w, h] of stacks) {
      ctx.fillRect(x, top, w, h);
      ctx.fillStyle = '#17343c';
      ctx.fillRect(x - 4, top, w + 8, 9);
      ctx.fillStyle = '#0e222a';
    }
    ctx.strokeStyle = '#1e4048';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 452); ctx.lineTo(980, 452);
    ctx.stroke();
    ctx.fillStyle = '#f3be72';
    for (const x of [34, 268, 434, 664, 948]) {
      ctx.globalAlpha = 0.5 + 0.2 * Math.sin(game.clock * 2 + x);
      ctx.beginPath();
      ctx.arc(x, 470, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Warm furnace light behind the target gives the far side of the frame a focal point.
    const furnace = ctx.createRadialGradient(810, 545, 20, 810, 545, 270);
    furnace.addColorStop(0, 'rgba(255,176,86,0.28)');
    furnace.addColorStop(0.55, 'rgba(218,119,54,0.10)');
    furnace.addColorStop(1, 'rgba(218,119,54,0)');
    ctx.fillStyle = furnace;
    ctx.fillRect(540, 300, 440, 390);

    // Floor haze and vignette.
    const haze = ctx.createLinearGradient(0, 530, 0, 740);
    haze.addColorStop(0, '#12313900');
    haze.addColorStop(1, '#0b1d2480');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 500, WORLD_W, 250);
  }

  drawBuildGrid(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#3e7d7a55';
    ctx.lineWidth = 1;
    for (let c = 0; c <= GRID.cols; c++) {
      const x = GRID.x + c * GRID.step;
      ctx.beginPath(); ctx.moveTo(x, GRID.y - 10); ctx.lineTo(x, GRID.y + GRID.step * GRID.rows + 10); ctx.stroke();
    }
    for (let r = 0; r <= GRID.rows; r++) {
      const y = GRID.y + r * GRID.step;
      ctx.beginPath(); ctx.moveTo(GRID.x - 10, y); ctx.lineTo(GRID.x + GRID.step * GRID.rows + 10, y); ctx.stroke();
    }
    ctx.strokeStyle = '#76e8dc88';
    ctx.lineWidth = 2;
    ctx.strokeRect(GRID.x - 12, GRID.y - 12, GRID.step * GRID.cols + 24, GRID.step * GRID.rows + 24);
    ctx.fillStyle = '#76e8dccc';
    ctx.font = '700 12px "Trebuchet MS", sans-serif';
    ctx.fillText('ASSEMBLY GRID', GRID.x - 10, GRID.y - 22);
    ctx.restore();

    // Ghost of the part under the cursor.
    if (game.preview) {
      const part = game.preview;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = game.previewValid ? '#9dfbe9' : '#ff7464';
      ctx.fillStyle = game.previewValid ? '#53d9cb33' : '#ff746433';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      this.drawPartShape(ctx, part);
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  drawPartShape(ctx, part) {
    const kind = part.type;
    if (kind === 'wheel') {
      ctx.beginPath(); ctx.arc(part.x, part.y, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (kind === 'hammer') {
      const geo = hammerGeometry(part);
      ctx.beginPath(); ctx.moveTo(part.x, part.y); ctx.lineTo(geo.ballX, geo.ballY); ctx.stroke();
      ctx.beginPath(); ctx.arc(geo.ballX, geo.ballY, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      const dims = { frame: [120, 16], armor: [50, 28], rocket: [32, 16], brace: [8, 72], spring: [10, 54],
        motor: [30, 20], lift: [24, 28], grapple: [18, 14] }[kind] ?? [40, 16];
      ctx.save();
      ctx.translate(part.x, part.y);
      ctx.rotate(part.angle);
      roundRect(ctx, -dims[0] / 2, -dims[1] / 2, dims[0], dims[1], 3);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  drawTerrain(game) {
    const ctx = this.ctx;
    const siege = game.world?.siege ?? SIEGES[game.siegeIndex] ?? SIEGES[0];
    const floorY = siege.floorY ?? 690;
    ctx.fillStyle = '#203d42';
    ctx.fillRect(0, 523, 260, 40);
    ctx.fillStyle = '#c68b4c';
    ctx.fillRect(0, 510, 260, 13);
    ctx.fillStyle = '#2c4a50';
    for (let x = 8; x < 260; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 563); ctx.lineTo(x + 12, 542); ctx.lineTo(x + 24, 563); ctx.fill();
    }
    ctx.save();
    ctx.translate(305, 600);
    ctx.rotate(1.107);
    ctx.fillStyle = '#6c8b8b';
    ctx.fillRect(-101, -10, 202, 20);
    ctx.fillStyle = '#d79d55';
    ctx.fillRect(-101, -10, 202, 5);
    ctx.fillStyle = '#1a3338';
    for (let x = -96; x < 100; x += 22) {
      ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x + 11, -10); ctx.lineTo(x + 19, -10); ctx.lineTo(x + 8, 10); ctx.fill();
    }
    ctx.restore();
    if (siege.sky) {
      const trench = ctx.createLinearGradient(0, 660, 0, 786);
      trench.addColorStop(0, '#071319');
      trench.addColorStop(1, '#02090d');
      ctx.fillStyle = trench;
      ctx.fillRect(340, 660, 640, 126);
      ctx.strokeStyle = '#d68b4b';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(340, 660); ctx.lineTo(660, floorY); ctx.stroke();
      ctx.fillStyle = '#b6d8d3';
      ctx.font = '700 13px "Trebuchet MS", sans-serif';
      ctx.fillText('FURNACE TRENCH · LIFT OR GRAPPLE', 412, 754);
    }
    ctx.fillStyle = '#1c3439';
    ctx.fillRect(siege.sky ? 660 : 340, floorY, 640, 786 - floorY);
    ctx.fillStyle = '#8b6a45';
    ctx.fillRect(siege.sky ? 660 : 340, floorY, 640, 7);
    ctx.strokeStyle = '#2c4b50';
    ctx.lineWidth = 2;
    for (let x = 670; x < 980; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, floorY + 8); ctx.lineTo(x - 18, floorY + 40); ctx.stroke();
    }
    ctx.fillStyle = '#0d1d23';
    ctx.fillRect(968, siege.sky ? 120 : floorY - 160, 12, siege.sky ? floorY - 120 : 160);
  }

  drawJoints(world) {
    const ctx = this.ctx;
    ctx.lineWidth = 3;
    for (const joint of world.glue) {
      if (!joint.bodyA || !joint.bodyB) continue;
      const pa = joint.bodyA.position;
      const pb = joint.bodyB.position;
      ctx.strokeStyle = joint.label === 'walkway' ? '#a97a4b' : '#487277';
      ctx.beginPath();
      ctx.moveTo(pa.x + (joint.pointB?.x ?? 0) * 0.2, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
    for (const joint of world.wheelJoints) {
      ctx.strokeStyle = '#dba462';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(joint.bodyA.position.x + joint.pointA.x, joint.bodyA.position.y + joint.pointA.y);
      ctx.lineTo(joint.bodyB.position.x, joint.bodyB.position.y);
      ctx.stroke();
    }
  }

  drawBlocks(world) {
    const ctx = this.ctx;
    for (const block of world.blocks) {
      const info = world.blockInfo.get(block.id);
      const wear = info ? 1 - info.hp / info.max : 0;
      ctx.save();
      polygon(ctx, block.vertices);
      const grad = ctx.createLinearGradient(block.bounds.min.x, block.bounds.min.y, block.bounds.max.x, block.bounds.max.y);
      grad.addColorStop(0, wear > 0.6 ? '#b26c4c' : '#95adb0');
      grad.addColorStop(0.5, wear > 0.6 ? '#754634' : '#5d797f');
      grad.addColorStop(1, wear > 0.6 ? '#482f2b' : '#37545b');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = wear > 0.45 ? '#ffb070' : '#c7d7d2';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.translate(block.position.x, block.position.y);
      ctx.rotate(block.angle);
      ctx.strokeStyle = '#ffffff22';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-24, -12); ctx.lineTo(24, -12); ctx.stroke();
      rivets(ctx, 0, 0, 56, 34, '#dfb477');
      if (wear > 0.22) {
        ctx.strokeStyle = `rgba(28,14,10,${Math.min(0.8, wear)})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-12, -18); ctx.lineTo(-3, -2); ctx.lineTo(-10, 8); ctx.lineTo(2, 18); ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawCores(world, clock) {
    const ctx = this.ctx;
    for (const core of world.cores) {
      const info = world.coreInfo.get(core.id);
      const hp = info ? info.hp / info.max : 0;
      const pulse = 0.7 + 0.3 * Math.sin(clock * 5 + core.id);
      const glow = ctx.createRadialGradient(core.position.x, core.position.y, 2, core.position.x, core.position.y, 56);
      glow.addColorStop(0, `rgba(129,255,240,${0.8 * pulse})`);
      glow.addColorStop(0.45, `rgba(64,193,204,${0.35 * pulse})`);
      glow.addColorStop(1, 'rgba(40,120,140,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(core.position.x, core.position.y, 56, 0, Math.PI * 2); ctx.fill();
      ctx.save();
      ctx.translate(core.position.x, core.position.y);
      ctx.rotate(clock * 0.7);
      ctx.fillStyle = '#16464f';
      ctx.strokeStyle = '#b3fff0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -20); ctx.lineTo(16, 0); ctx.lineTo(0, 20); ctx.lineTo(-16, 0); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e5fffb';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = hp < 0.4 ? '#ff7c60' : '#79e9db';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(core.position.x, core.position.y, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hp);
      ctx.stroke();
      ctx.fillStyle = '#a8fff0';
      ctx.font = '700 10px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CORE', core.position.x, core.position.y - 36);
    }
  }

  drawMachine(world, clock) {
    const ctx = this.ctx;
    const chassis = world.chassis;
    // Rocket flames first, behind the body.
    if (world.boosting) {
      for (const part of chassis.parts.slice(1)) {
        if (part.label !== 'rocket') continue;
        const length = 44 + Math.random() * 22;
        ctx.save();
        ctx.translate(part.position.x, part.position.y);
        ctx.rotate(part.angle);
        const flame = ctx.createLinearGradient(16, 0, 16 + length, 0);
        flame.addColorStop(0, '#fff1bb');
        flame.addColorStop(0.4, '#ff9c46');
        flame.addColorStop(1, '#ff4b2a00');
        ctx.fillStyle = flame;
        ctx.beginPath(); ctx.moveTo(16, -7); ctx.lineTo(16 + length, 0); ctx.lineTo(16, 7); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    for (const part of chassis.parts.slice(1)) {
      const style = {
        frame: ['#b98049', '#5d4027'], armor: ['#d89b5d', '#77472a'],
        rocket: ['#a9c3c3', '#405f63'], brace: ['#c4b09a', '#6d6053'], spring: ['#86d8cf', '#315f62'],
        motor: ['#e1b369', '#6a492d'], lift: ['#91d9c7', '#315f62'], grapple: ['#c99557', '#58422d'],
      }[part.label] ?? ['#9bb5b4', '#40585d'];
      polygon(ctx, part.vertices);
      const grad = ctx.createLinearGradient(part.bounds.min.x, part.bounds.min.y, part.bounds.max.x, part.bounds.max.y);
      grad.addColorStop(0, style[0]); grad.addColorStop(1, style[1]);
      ctx.fillStyle = grad; ctx.fill();
      ctx.strokeStyle = '#f1d2a2'; ctx.lineWidth = 1.6; ctx.stroke();
      rivets(ctx, part.position.x, part.position.y, part.bounds.max.x - part.bounds.min.x,
        part.bounds.max.y - part.bounds.min.y, '#ffe0a8');
      ctx.restore();
    }

    for (const bag of world.liftBodies) {
      ctx.save();
      ctx.translate(bag.position.x, bag.position.y - 23);
      ctx.rotate(bag.angle);
      const g = ctx.createRadialGradient(-6, -7, 2, 0, 0, 27);
      g.addColorStop(0, '#d9fff0'); g.addColorStop(0.55, '#68bfb0'); g.addColorStop(1, '#234d54');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 27, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c3fff0'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = '#9de3d2';
      ctx.beginPath(); ctx.moveTo(0, 27); ctx.lineTo(0, 42); ctx.stroke();
      ctx.restore();
    }
    if (world.grapple) {
      const anchor = world.anchorBodies[0].position;
      const target = world.grappleTarget.position;
      ctx.save();
      ctx.strokeStyle = '#ffd08a'; ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 4]);
      ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y); ctx.lineTo(target.x, target.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffe2aa';
      ctx.beginPath(); ctx.arc(target.x, target.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    for (const hammer of world.hammers) {
      ctx.save();
      polygon(ctx, hammer.arm.vertices);
      ctx.fillStyle = '#5a7478'; ctx.fill();
      ctx.strokeStyle = '#dbc297'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      const ball = hammer.ball;
      for (let i = 3; i >= 1; i--) {
        ctx.globalAlpha = 0.12 * (4 - i);
        ctx.fillStyle = '#ffd08a';
        ctx.beginPath();
        ctx.arc(ball.position.x - ball.velocity.x * i * 0.8, ball.position.y - ball.velocity.y * i * 0.8, 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(ball.position.x - 8, ball.position.y - 9, 2, ball.position.x, ball.position.y, 27);
      g.addColorStop(0, '#ffe0aa'); g.addColorStop(0.55, '#a87543'); g.addColorStop(1, '#3f2b1e');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ball.position.x, ball.position.y, 24, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffdca2'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#332619';
      for (const a of [0, 1.5, 3, 4.5]) {
        ctx.beginPath();
        ctx.arc(ball.position.x + Math.cos(a + ball.angle) * 12, ball.position.y + Math.sin(a + ball.angle) * 12, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const wheel of world.wheels) {
      const g = ctx.createRadialGradient(wheel.position.x - 6, wheel.position.y - 6, 2, wheel.position.x, wheel.position.y, 22);
      g.addColorStop(0, '#56767a'); g.addColorStop(0.7, '#20383d'); g.addColorStop(1, '#0d1c21');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(wheel.position.x, wheel.position.y, 20, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c9965b'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#8db0ae'; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const a = wheel.angle + i * Math.PI * 2 / 5;
        ctx.beginPath(); ctx.moveTo(wheel.position.x, wheel.position.y);
        ctx.lineTo(wheel.position.x + Math.cos(a) * 16, wheel.position.y + Math.sin(a) * 16); ctx.stroke();
      }
    }
  }

  drawDebris(world) {
    const ctx = this.ctx;
    for (const piece of world.debris) {
      const body = piece.body;
      ctx.save();
      polygon(ctx, body.vertices);
      ctx.fillStyle = body.debrisColor ?? '#8a9b98';
      ctx.fill();
      ctx.strokeStyle = '#23383a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  drawPreviewMachine(game) {
    const ctx = this.ctx;
    for (const part of game.blueprint) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = PART_BY_ID[part.type]?.id === 'rocket' ? '#86b6b2' : '#b58452';
      ctx.strokeStyle = '#ffe0a8';
      ctx.lineWidth = 1.5;
      this.drawPartShape(ctx, part);
      ctx.restore();
    }
  }

  // The target is visible while building: three stacks with their cores still intact.
  drawCitadelPreview(game) {
    const ctx = this.ctx;
    const siege = SIEGES[game.siegeIndex] ?? SIEGES[0];
    const baseY = siege.floorY ?? 690;
    ctx.save();
    ctx.globalAlpha = 0.82;
    for (let tower = 0; tower < 3; tower++) {
      const cx = 706 + tower * siege.gap;
      const rows = Math.min(6, siege.towerHeight + (tower === 1 ? 1 : 0));
      const width = siege.gap - 14;
      for (let row = 0; row < rows; row++) {
        const y = baseY - 21 - row * 42;
        const grad = ctx.createLinearGradient(cx - width / 2, y - 20, cx + width / 2, y + 20);
        grad.addColorStop(0, '#9bb5b3');
        grad.addColorStop(1, '#435f66');
        ctx.fillStyle = grad;
        ctx.strokeStyle = '#c4d8d2';
        ctx.lineWidth = 2;
        ctx.fillRect(cx - width / 2, y - 20, width, 40);
        ctx.strokeRect(cx - width / 2, y - 20, width, 40);
        rivets(ctx, cx, y, width, 35, '#dfb477');
      }
      const coreY = baseY - rows * 42 - 22;
      const glow = ctx.createRadialGradient(cx, coreY, 2, cx, coreY, 48);
      glow.addColorStop(0, '#a5fff0');
      glow.addColorStop(0.5, '#3eabb3aa');
      glow.addColorStop(1, '#3eabb300');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(cx, coreY, 48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#174b54';
      ctx.strokeStyle = '#c4fff3';
      ctx.beginPath();
      ctx.moveTo(cx, coreY - 20); ctx.lineTo(cx + 16, coreY);
      ctx.lineTo(cx, coreY + 20); ctx.lineTo(cx - 16, coreY); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  drawForceCues(game) {
    const world = game.world;
    if (!world || !world.boosting) return;
    const ctx = this.ctx;
    const pos = world.chassis.position;
    ctx.save();
    ctx.strokeStyle = '#9dfbe9';
    ctx.lineWidth = 2;
    ctx.setLineDash([9, 6]);
    ctx.beginPath(); ctx.moveTo(pos.x + 45, pos.y - 8); ctx.lineTo(pos.x + 155, pos.y - 8); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(pos.x + 155, pos.y - 8);
    ctx.lineTo(pos.x + 138, pos.y - 16);
    ctx.lineTo(pos.x + 138, pos.y);
    ctx.closePath(); ctx.fillStyle = '#9dfbe9'; ctx.fill();
    ctx.fillStyle = '#d9fff8';
    ctx.font = '800 13px "Trebuchet MS", sans-serif';
    ctx.fillText('THRUST', pos.x + 70, pos.y - 18);
    ctx.restore();
  }
}
