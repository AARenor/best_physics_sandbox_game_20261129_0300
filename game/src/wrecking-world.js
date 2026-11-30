// Rigid-body simulation for a trial: ramp, bolted rig, breakable silos and beacon cores.
// The renderer only reads bodies and the damage tables; nothing here draws.

import { maulGeometry } from './part-catalog.js';

const M = globalThis.Matter;
const { Bodies, Body, Composite, Constraint, Engine, Events, Vector } = M;
const box = (x, y, w, h, options = {}) => Bodies.rectangle(x, y, w, h, options);
const localPoint = (body, worldPoint) => ({ x: worldPoint.x - body.position.x, y: worldPoint.y - body.position.y });
const worldPoint = (body, point) => Vector.add(body.position, Vector.rotate(point, body.angle));

function unhook(store, joint) {
  const i = store.indexOf(joint);
  if (i === -1) return false;
  store.splice(i, 1);
  Composite.remove(joint.world ?? store.world, joint);
  return true;
}

export class WreckYardWorld {
  constructor(trial, parts) {
    this.trial = trial;
    this.blueprint = parts.map((part) => ({ ...part }));
    this.engine = Engine.create({ enableSleeping: false });
    this.engine.gravity.y = 1;
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 8;
    this.world = this.engine.world;
    this.time = 0;
    this.mauls = [];
    this.axles = [];
    this.joints = [];
    this.blockInfo = new Map();
    this.coreInfo = new Map();
    this.cores = [];
    this.blocks = [];
    this.debris = [];
    this.canopies = [];
    this.hooks = [];
    this.motors = [];
    this.integrity = 100;
    this.boosting = false;
    this.finished = false;
    this.onImpact = () => {};
    this.onDestroy = () => {};
    this.onBreak = () => {};
    this.onHook = () => {};
    this.buildTerrain();
    this.buildSilos();
    this.buildRig();
    Events.on(this.engine, 'collisionStart', (event) => this.resolveCollisions(event.pairs));
  }

  buildTerrain() {
    const solid = { isStatic: true, friction: 0.92, restitution: 0.02, label: 'ground' };
    const floorY = this.trial.floorY ?? 690;
    this.pad = box(130, 523, 260, 26, solid);
    this.ramp = box(305, 600, 202, 20, { ...solid, angle: 1.107 });
    this.floor = box(660, floorY + 40, 640, 80, solid);
    this.backstop = box(978, this.trial.sky ? (120 + floorY) / 2 : floorY - 80, 18,
      this.trial.sky ? floorY - 120 : 160, solid);
    const terrain = [this.pad, this.ramp, this.floor, this.backstop];
    if (this.trial.sky) terrain.push(box(500, 90, 1100, 20, solid));
    Composite.add(this.world, terrain);
  }

  buildSilos() {
    const t = this.trial;
    const blocks = [];
    const cores = [];
    const baseY = t.floorY ?? 690;
    for (let tower = 0; tower < 3; tower++) {
      const cx = 706 + tower * t.gap;
      const rows = Math.min(6, t.towerHeight + (tower === 1 ? 1 : 0));
      const width = t.gap - 14;
      let previous = null;
      for (let row = 0; row < rows; row++) {
        const block = box(cx, baseY - 21 - row * 42, width, 40, {
          friction: 0.85, frictionStatic: 1, restitution: 0.03, density: 0.0022, label: 'silo',
          render: { tower, row },
        });
        const hp = t.blockHp + row * 2;
        this.blockInfo.set(block.id, { hp, max: hp, tower, row });
        blocks.push(block);
        if (previous !== null) {
          const mortar = Constraint.create({
            bodyA: previous, bodyB: block,
            pointA: { x: 0, y: -20 }, pointB: { x: 0, y: 20 },
            stiffness: 0.7, damping: 0.12, length: 0, label: 'mortar',
          });
          mortar.world = this.world;
          this.joints.push(mortar);
        }
        previous = block;
      }
      const core = Bodies.circle(cx, baseY - rows * 42 - 22, 22, {
        friction: 0.6, restitution: 0.16, density: 0.0014, label: 'beacon',
      });
      this.coreInfo.set(core.id, { hp: t.coreHp, max: t.coreHp, tower });
      cores.push(core);
      if (previous !== null) {
        const mount = Constraint.create({
          bodyA: previous, bodyB: core,
          pointA: { x: 0, y: -20 }, pointB: { x: 0, y: 20 },
          stiffness: 0.5, damping: 0.1, length: 0, label: 'core-mount',
        });
        mount.world = this.world;
        this.joints.push(mount);
      }
    }
    // Weak catwalks tie the stacks: breaking one starts a cascade.
    for (const row of [1, 2]) {
      for (let tower = 0; tower < 2; tower++) {
        const left = blocks.find((b) => b.render.tower === tower && b.render.row === row);
        const right = blocks.find((b) => b.render.tower === tower + 1 && b.render.row === row);
        if (!left || !right) continue;
        const walkway = Constraint.create({
          bodyA: left, bodyB: right,
          pointA: { x: (t.gap - 14) / 2, y: 0 }, pointB: { x: -(t.gap - 14) / 2, y: 0 },
          stiffness: 0.32, damping: 0.08, length: 0, label: 'catwalk',
        });
        walkway.world = this.world;
        this.joints.push(walkway);
      }
    }
    Composite.add(this.world, [...blocks, ...cores, ...this.joints]);
    this.blocks = blocks;
    this.cores = cores;
  }

  buildRig() {
    const shapes = {
      frame: { w: 120, h: 16, density: 0.0018 },
      armor: { w: 50, h: 28, density: 0.004 },
      rocket: { w: 32, h: 16, density: 0.001 },
      brace: { w: 8, h: 72, density: 0.0012 },
      lift: { w: 24, h: 28, density: 0.00025 },
      grapple: { w: 18, h: 14, density: 0.0012 },
    };
    const structural = [];
    for (const part of this.blueprint) {
      const shape = shapes[part.type];
      if (!shape) continue;
      const body = box(part.x, part.y, shape.w, shape.h, {
        angle: part.angle, density: shape.density, friction: 0.7, label: part.type,
      });
      structural.push(body);
      if (part.type === 'lift') this.canopies.push(body);
      if (part.type === 'grapple') this.hooks.push(body);
      if (part.type === 'rocket' || part.type === 'motor') this.motors.push(part);
    }
    if (structural.length === 0) structural.push(box(132, 470, 100, 16, { density: 0.0018, label: 'frame' }));
    this.chassis = Body.create({ parts: structural, friction: 0.7, frictionAir: 0.001, label: 'rig' });
    this.canopies = this.chassis.parts.filter((body) => body.label === 'lift');
    this.hooks = this.chassis.parts.filter((body) => body.label === 'grapple');
    Composite.add(this.world, this.chassis);

    this.wheels = [];
    for (const part of this.blueprint.filter((p) => p.type === 'wheel')) {
      const wheel = Bodies.circle(part.x, part.y, 20, {
        density: 0.003, friction: 1, frictionStatic: 1, restitution: 0.05, label: 'wheel',
      });
      const axle = Constraint.create({
        bodyA: this.chassis, pointA: localPoint(this.chassis, part), bodyB: wheel,
        pointB: { x: 0, y: 0 }, stiffness: 1, damping: 0.1, length: 0, label: 'axle',
      });
      axle.world = this.world;
      this.axles.push(axle);
      this.wheels.push(wheel);
    }
    Composite.add(this.world, [...this.wheels, ...this.axles]);

    for (const part of this.blueprint.filter((p) => p.type === 'hammer')) {
      const geo = maulGeometry(part);
      const arm = box(geo.armX, geo.armY, 10, 90, {
        angle: part.angle, density: 0.0012, frictionAir: 0.02, label: 'maul-arm',
      });
      const ball = Bodies.circle(geo.ballX, geo.ballY, 25, {
        density: 0.018, friction: 0.5, restitution: 0.12, label: 'maul',
      });
      const hinge = Constraint.create({
        bodyA: this.chassis, pointA: localPoint(this.chassis, part), bodyB: arm,
        pointB: { x: 0, y: 45 }, stiffness: 1, damping: 0.06, length: 0, label: 'hinge',
      });
      const pin = Constraint.create({
        bodyA: arm, pointA: { x: 0, y: -45 }, bodyB: ball,
        pointB: { x: 0, y: 0 }, stiffness: 1, damping: 0.04, length: 0, label: 'maul-pin',
      });
      hinge.world = this.world;
      pin.world = this.world;
      this.joints.push(hinge, pin);
      this.mauls.push({ arm, ball, hinge, pin, phase: this.mauls.length * 1.8, part });
      Composite.add(this.world, [arm, ball, hinge, pin]);
    }
  }

  updateHook(wanted) {
    if (!wanted || this.hooks.length === 0) return this.releaseHook();
    if (this.hookLine) {
      if (Vector.magnitude(Vector.sub(this.hookTarget.position, this.chassis.position)) > 520) this.releaseHook();
      return;
    }
    const anchor = this.hooks[0].position;
    const targets = [...this.blocks, ...this.cores].filter((body) => body.position.x > anchor.x - 40);
    const score = (body) => Vector.magnitude(Vector.sub(body.position, anchor)) + Math.abs(body.position.y - anchor.y) * 0.08;
    targets.sort((a, b) => score(a) - score(b));
    const target = targets[0];
    if (!target || score(target) > 540) return;
    this.hookLine = Constraint.create({
      bodyA: this.chassis, pointA: localPoint(this.chassis, anchor), bodyB: target, pointB: { x: 0, y: 0 },
      stiffness: 0.028, damping: 0.055, length: 0, label: 'hook-line',
    });
    this.hookTarget = target;
    Composite.add(this.world, this.hookLine);
    this.onHook(target.position);
  }

  releaseHook() {
    if (!this.hookLine) return;
    Composite.remove(this.world, this.hookLine);
    this.hookLine = null;
    this.hookTarget = null;
  }

  resolveCollisions(pairs) {
    if (this.time < 0.6) return;
    for (const pair of pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;
      const speed = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
      if (speed < 1.5) continue;
      const point = pair.collision?.supports?.[0] ?? b.position;
      const power = Math.min(24, speed);
      const aSilo = this.blockInfo.has(a.id) || this.coreInfo.has(a.id);
      const bSilo = this.blockInfo.has(b.id) || this.coreInfo.has(b.id);
      if (aSilo && bSilo && speed < 6) continue;
      let target = null;
      let kind = 'other';
      for (const body of [a, b]) if (this.coreInfo.has(body.id)) { target = body; kind = 'core'; break; }
      if (!target) for (const body of [a, b]) if (this.blockInfo.has(body.id)) { target = body; kind = 'silo'; break; }
      if (target) {
        const info = kind === 'core' ? this.coreInfo.get(target.id) : this.blockInfo.get(target.id);
        info.hp -= power * (kind === 'core' ? 3.1 : 2.6);
        this.onImpact({ x: point.x, y: point.y, power, kind, info, body: target });
        if (info.hp <= 0) {
          if (kind === 'core') this.shatterCore(target);
          else this.shatterSilo(target);
        }
      } else if ([a, b].some((body) => body.parent === this.chassis || body === this.chassis || body.label === 'maul') && power > 5) {
        this.integrity = Math.max(0, this.integrity - power * 0.55);
        this.onImpact({ x: point.x, y: point.y, power, kind: 'rig', info: null, body: null });
      }
    }
  }

  shatterSilo(silo) {
    const info = this.blockInfo.get(silo.id);
    if (!info) return;
    if (this.hookTarget === silo) this.releaseHook();
    this.blockInfo.delete(silo.id);
    Composite.remove(this.world, silo);
    this.blocks = this.blocks.filter((b) => b !== silo);
    for (const joint of [...this.joints]) if (joint.bodyA === silo || joint.bodyB === silo) unhook(this.joints, joint);
    this.scatterDebris(silo.position.x, silo.position.y, 'silo');
    this.onDestroy({ kind: 'silo', x: silo.position.x, y: silo.position.y, info });
    for (const core of [...this.cores]) {
      if (Vector.magnitude(Vector.sub(core.position, silo.position)) > 74) continue;
      const info = this.coreInfo.get(core.id);
      if (!info) continue;
      info.hp -= 24;
      this.onImpact({ x: core.position.x, y: core.position.y, power: 9, kind: 'core', info, body: core });
      if (info.hp <= 0) this.shatterCore(core);
    }
  }

  shatterCore(core) {
    const info = this.coreInfo.get(core.id);
    if (!info) return;
    if (this.hookTarget === core) this.releaseHook();
    this.coreInfo.delete(core.id);
    Composite.remove(this.world, core);
    this.cores = this.cores.filter((c) => c !== core);
    for (const joint of [...this.joints]) if (joint.bodyA === core || joint.bodyB === core) unhook(this.joints, joint);
    this.scatterDebris(core.position.x, core.position.y, 'core');
    this.onDestroy({ kind: 'core', x: core.position.x, y: core.position.y, info });
  }

  scatterDebris(x, y, kind) {
    for (let i = 0; i < (kind === 'core' ? 6 : 4); i++) {
      const size = kind === 'core' ? 9 + Math.random() * 8 : 12 + Math.random() * 10;
      const shard = box(x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 20,
        size, size * 0.7, { density: 0.0009, friction: 0.7, restitution: 0.3, label: 'debris' });
      Body.setVelocity(shard, { x: (Math.random() - 0.5) * 12, y: -3 - Math.random() * 9 });
      Body.setAngularVelocity(shard, (Math.random() - 0.5) * 0.5);
      shard.debrisColor = kind === 'core' ? '#73f0d0' : '#e8b379';
      this.debris.push({ body: shard, born: this.time });
      Composite.add(this.world, shard);
    }
  }

  step(dt, input) {
    if (this.finished) return;
    this.time += dt;
    for (const wheel of this.wheels) Body.setAngularVelocity(wheel, 0.28);
    const traction = this.chassis.position.x < 850 ? this.chassis.mass * 0.00038 : 0;
    Body.applyForce(this.chassis, this.chassis.position, { x: traction, y: 0 });
    this.boosting = Boolean(input.boost) && this.chassis.position.x < 830;
    if (this.boosting) {
      const force = this.chassis.mass * 0.0012;
      Body.applyForce(this.chassis, this.chassis.position, { x: force, y: -force * 0.14 });
    }
    if (input.tilt) Body.applyForce(this.chassis, this.chassis.position, { x: 0, y: this.chassis.mass * 0.00055 * input.tilt });
    for (const canopy of this.canopies) {
      Body.applyForce(this.chassis, canopy.position, { x: 0, y: -this.chassis.mass * 0.00036 });
    }
    this.updateHook(Boolean(input.grapple));
    for (const maul of this.mauls) {
      const target = Math.sin(this.time * 3.4 + maul.phase) * 0.9 + 0.25;
      let error = target - maul.arm.angle;
      while (error > Math.PI) error -= Math.PI * 2;
      while (error < -Math.PI) error += Math.PI * 2;
      Body.setAngularVelocity(maul.arm, Math.max(-0.24, Math.min(0.24, error * 0.19)));
    }
    Engine.update(this.engine, Math.min(dt * 1000, 32));
    for (const piece of [...this.debris]) {
      if (this.time - piece.born > 5) {
        Composite.remove(this.world, piece.body);
        this.debris.splice(this.debris.indexOf(piece), 1);
      }
    }
    for (const joint of [...this.joints]) {
      if (!joint.bodyA || !joint.bodyB) continue;
      const pa = worldPoint(joint.bodyA, joint.pointA ?? { x: 0, y: 0 });
      const pb = worldPoint(joint.bodyB, joint.pointB ?? { x: 0, y: 0 });
      if (Vector.magnitude(Vector.sub(pa, pb)) > 22) {
        unhook(this.joints, joint);
        this.onBreak({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
      }
    }
    for (const axle of [...this.axles]) {
      const pa = worldPoint(this.chassis, axle.pointA);
      const pb = axle.bodyB.position;
      if (Vector.magnitude(Vector.sub(pa, pb)) > 34) {
        unhook(this.axles, axle);
        this.onBreak({ x: pb.x, y: pb.y });
      }
    }
  }

  get cleared() { return this.trial.towerHeight - this.cores.length; }
  get speed() { return Math.hypot(this.chassis.velocity.x, this.chassis.velocity.y) * 3; }
  get stress() {
    let value = 100 - this.integrity;
    for (const info of this.blockInfo.values()) value = Math.max(value, (1 - info.hp / info.max) * 100);
    for (const info of this.coreInfo.values()) value = Math.max(value, (1 - info.hp / info.max) * 100);
    return Math.min(100, value);
  }
}
