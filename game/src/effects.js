// Sparks, dust, shock rings, floating score text and camera shake.

export class Effects {
  constructor() {
    this.particles = [];
    this.rings = [];
    this.texts = [];
    this.shake = 0;
    this.flash = 0;
  }

  reset() {
    this.particles.length = 0;
    this.rings.length = 0;
    this.texts.length = 0;
    this.shake = 0;
    this.flash = 0;
  }

  burst(x, y, power, color = '#ffcf80', count = 14) {
    const n = Math.min(34, Math.round(count + power));
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 60 + Math.random() * (90 + power * 16);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        life: 0.35 + Math.random() * 0.5,
        max: 0.85,
        size: 1.5 + Math.random() * 2.6,
        color,
      });
    }
  }

  dust(x, y, count = 7) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 30,
        y: y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 45,
        vy: -12 - Math.random() * 34,
        life: 0.5 + Math.random() * 0.6,
        max: 1.1,
        size: 4 + Math.random() * 7,
        color: '#70858a',
        soft: true,
      });
    }
  }

  ring(x, y, radius, color = '#ffd08a') {
    this.rings.push({ x, y, radius, life: 0.42, max: 0.42, color });
  }

  text(x, y, label, color = '#ffe0a0', size = 26) {
    this.texts.push({ x, y, label, color, size, life: 1.1, max: 1.1 });
  }

  kick(power) {
    this.shake = Math.min(18, this.shake + power);
    this.flash = Math.min(1, this.flash + power / 14);
  }

  update(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.soft ? 30 : 330) * dt;
      p.vx *= 0.99;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= 34 * dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
    this.shake = Math.max(0, this.shake - dt * 34);
    this.flash = Math.max(0, this.flash - dt * 2.6);
  }

  draw(ctx) {
    for (const p of this.particles) {
      const alpha = Math.max(0, Math.min(1, p.life / p.max));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      if (p.soft) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(p.x, p.y, p.size, p.size * 0.7);
      }
    }
    ctx.globalAlpha = 1;
    for (const r of this.rings) {
      const t = 1 - r.life / r.max;
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius + t * 60, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      const alpha = Math.min(1, t.life / 0.35);
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${t.size}px "Trebuchet MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#0a151a';
      ctx.strokeText(t.label, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.label, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
