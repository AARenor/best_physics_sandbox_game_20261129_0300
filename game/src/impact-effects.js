// Collision feedback: sparks, shock rings, dust, floating numbers and camera shake.

export class ImpactEffects {
  constructor() {
    this.reset();
  }

  reset() {
    this.sparks = [];
    this.rings = [];
    this.puffs = [];
    this.labels = [];
    this.shake = 0;
  }

  burst(x, y, power = 8, color = '#ffd271', count = 14) {
    const n = Math.min(34, Math.max(6, Math.round(count + power * 0.7)));
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.7 + Math.random() * (2.5 + power * 0.22);
      this.sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1,
        life: 0.5 + Math.random() * 0.45, max: 0.95, color, size: 2 + Math.random() * 3.5,
      });
    }
    this.shake = Math.min(15, this.shake + power * 0.42);
  }

  shock(x, y, color = '#fff1ae', size = 1) {
    this.rings.push({ x, y, radius: 8, life: 0.55, max: 0.55, color, size });
  }

  dust(x, y, count = 8) {
    for (let i = 0; i < count; i++) {
      this.puffs.push({
        x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 2.5, vy: -0.5 - Math.random() * 1.8,
        radius: 8 + Math.random() * 13, life: 0.7 + Math.random() * 0.5, max: 1.2,
      });
    }
  }

  label(x, y, text, color = '#fff3b2', size = 26) {
    this.labels.push({ x, y, text, color, size, life: 1.1, max: 1.1 });
  }

  tick(dt) {
    for (const s of this.sparks) {
      s.x += s.vx * dt * 60;
      s.y += s.vy * dt * 60;
      s.vy += 0.16 * dt * 60;
      s.life -= dt;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
    for (const r of this.rings) {
      r.radius += 190 * dt * r.size;
      r.life -= dt;
    }
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const p of this.puffs) {
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      p.radius += 18 * dt;
      p.life -= dt;
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    for (const l of this.labels) {
      l.y -= 42 * dt;
      l.life -= dt;
    }
    this.labels = this.labels.filter((l) => l.life > 0);
    this.shake = Math.max(0, this.shake - dt * 28);
  }

  paint(ctx, clock) {
    for (const p of this.puffs) {
      ctx.globalAlpha = Math.max(0, p.life / p.max) * 0.42;
      ctx.fillStyle = '#f7deb0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const r of this.rings) {
      ctx.globalAlpha = Math.max(0, r.life / r.max) * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 6 * (r.life / r.max) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const s of this.sparks) {
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size * 0.7);
    }
    for (const l of this.labels) {
      ctx.globalAlpha = Math.min(1, l.life * 2);
      ctx.font = `900 ${l.size}px Impact, "Arial Black", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#4b2417';
      ctx.lineWidth = 6;
      ctx.strokeText(l.text, l.x, l.y);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, l.x, l.y);
    }
    ctx.globalAlpha = 1;
  }
}
