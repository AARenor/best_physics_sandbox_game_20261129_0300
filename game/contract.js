export class Contract {
  constructor(mission) { this.mission = mission; this.reset(); }
  reset() {
    this.time = this.mission?.time ?? 90;
    this.elapsed = 0;
    this.status = 'build';
    this.stable = 0;
    this.reason = '';
    this.score = 0;
    this.free = false;
    this.stage = 0;
  }
  setMission(mission) { this.mission = mission; this.reset(); }
  update(dt, world, running) {
    if (!running || this.free) return;
    this.time = Math.max(0, this.time - dt);
    this.elapsed += dt;
    const core = world.core;
    if (!core) return;
    const mission = this.mission;
    const progress = this.progress(world);
    this.stage = progress > .98 ? 2 : progress > .35 ? 1 : 0;
    const landed = Math.abs(core.position.x - mission.targetX) < mission.targetWidth / 2 &&
      core.position.y > mission.targetMinY && core.position.y < mission.targetMaxY &&
      core.speed < 6 && Math.abs(core.angularVelocity) < .1;
    this.stable = landed ? this.stable + dt : 0;
    if (this.stable >= .65) {
      this.status = 'won';
      this.score = Math.round(this.time * 12 + world.joints.length * 8 - world.coreDamage * 500);
      return;
    }
    if (world.coreDamage >= 1) { this.status = 'lost'; this.reason = 'The sun-core cracked under impact. Add bumpers and soften the landing.'; return; }
    if (this.time <= 0) { this.status = 'lost'; this.reason = 'The receiver beacon went dark. Try a lighter blueprint or use the rotor earlier.'; return; }
    if (core.position.y > 940) { this.status = 'lost'; this.reason = 'Your sun-core fell into the cloud sea. Reinforce the frame and add lift.'; }
    if (core.position.y < -650) { this.status = 'lost'; this.reason = 'The haul rode the jet stream past the works. Release the thrusters earlier.'; }
    if (core.position.x > mission.targetX + mission.targetWidth) { this.status = 'lost'; this.reason = 'You overshot the receiver. Brake with S before the beacon.'; }
  }
  progress(world) {
    const core = world.core;
    if (!core) return 0;
    return Math.max(0, Math.min(1, (core.position.x - 690) / (this.mission.targetX - 690)));
  }
}
