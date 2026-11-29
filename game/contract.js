export class Contract {
  constructor() { this.reset(); }
  reset() { this.time = 90; this.elapsed = 0; this.status = 'build'; this.stable = 0; this.reason = ''; this.score = 0; this.free = false; }
  update(dt, world, running) {
    if (!running || this.free) return;
    this.time = Math.max(0, this.time - dt); this.elapsed += dt;
    const core = world.core; if (!core) return;
    const landed = core.position.x > 1450 && core.position.x < 2250 && core.position.y > 360 && core.position.y < 570 && core.speed < 8;
    this.stable = landed ? this.stable + dt : 0;
    if (this.stable >= .65) { this.status = 'won'; this.score = Math.round(1500 + this.time * 12 + world.joints.length * 6); return; }
    if (this.time <= 0) { this.status = 'lost'; this.reason = 'The beacon went dark before your haul arrived.'; return; }
    if (core.position.y > 940) { this.status = 'lost'; this.reason = 'Your sun-core fell into the cloud sea. Reinforce the frame and try again.'; }
  }
  progress(world) {
    return Math.max(0, Math.min(1, (world.core.position.x - 690) / 1095));
  }
}
