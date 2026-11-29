// Matter.js rigid bodies: launch ramp, breakable citadel, bolted machine, lift and grapple.
// Nothing here draws; the renderer reads the bodies and damage tables.

import { hammerGeometry } from './parts.js';

const M = globalThis.Matter;
const { Bodies, Body, Composite, Constraint, Engine, Events, Vector } = M;
const rect = (x, y, w, h, options = {}) => Bodies.rectangle(x, y, w, h, options);
const localPoint = (body, worldPoint) => ({ x: worldPoint.x - body.position.x, y: worldPoint.y - body.position.y });
const worldPoint = (body, point) => Vector.add(body.position, Vector.rotate(point, body.angle));

function releaseJoint(store, joint) {
  const i = store.indexOf(joint);
  if (i === -1) return false;
  store.splice(i, 1);
  Composite.remove(joint.world ?? store.world, joint);
  return true;
}

export class SiegeWorld {
  constructor(siege, blueprint) {
    this.siege = siege;
    this.blueprint = blueprint.map((part) => ({ ...part }));
    this.engine = Engine.create({ enableSleeping: false });
    this.engine.gravity.y = 1;
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 8;
    this.world = this.engine.world;
    this.time = 0;
    this.hammers = [];
    this.wheelJoints = [];
    this.glue = [];
    this.blockInfo = new Map();
    this.coreInfo = new Map();
    this.cores = [];
    this.blocks = [];
    this.debris = [];
    this.rigParts = [];
    this.liftBodies = [];
    this.anchorBodies = [];
    this.motorParts = [];
    this.grapple = null;
    this.grappleTarget = null;
    this.integrity = 100;
    this.boosting = false;
    this.finished = false;
    this.onImpact = () => {};
    this.onDestroy = () => {};
    this.onBreak = () => {};
    this.onGrapple = () => {};
    this.createTerrain();
    this.createCitadel();
    this.createMachine();
    Events.on(this.engine, 'collisionStart', (event) => this.handleCollisions(event.pairs));
  }

  createTerrain() {
    const groundOptions = { isStatic: true, friction: 0.92, restitution: 0.02, label: 'ground' };
    const floorY = this.siege.floorY ?? 690;
    this.pad = rect(130, 523, 260, 26, groundOptions);
    this.ramp = rect(305, 600, 202, 20, { ...groundOptions, angle: 1.107 });
    this.floor = rect(660, floorY + 40, 640, 80, groundOptions);
    this.backstop = rect(978, this.siege.sky ? (120 + floorY) / 2 : floorY - 80, 18,
      this.siege.sky ? floorY - 120 : 160, groundOptions);
    const terrain = [this.pad, this.ramp, this.floor, this.backstop];
    if (this.siege.sky) terrain.push(rect(500, 90, 1100, 20, groundOptions));
    Composite.add(this.world, terrain);
  }

  createCitadel() {
    const s = this.siege;
    const blocks = [];
    const cores = [];
    const joints = [];
    const baseY = s.floorY ?? 690;
    for (let tower = 0; tower < 3; tower++) {
      const cx = 706 + tower * s.gap;
      const rows = Math.min(6, s.towerHeight + (tower === 1 ? 1 : 0));
      const width = s.gap - 14;
      let previous = null;
      for (let row = 0; row < rows; row++) {
        const block = rect(cx, baseY - 21 - row * 42, width, 40, {
          friction: 0.85, frictionStatic: 1, restitution: 0.03, density: 0.0022, label: 'block',
          render: { tower, row },
        });
        const hp = s.blockHp + row * 2;
        this.blockInfo.set(block.id, { hp, max: hp, tower, row });
        blocks.push(block);
        if (previous !== null) {
          const glue = Constraint.create({
            bodyA: previous, bodyB: block,
            pointA: { x: 0, y: -20 }, pointB: { x: 0, y: 20 },
            stiffness: 0.7, damping: 0.12, length: 0, label: 'mortar',
          });
          glue.world = this.world;
          joints.push(glue);
        }
        previous = block;
      }
      const core = Bodies.circle(cx, baseY - rows * 42 - 22, 20, {
        friction: 0.6, restitution: 0.16, density: 0.0014, label: 'core',
      });
      this.coreInfo.set(core.id, { hp: s.coreHp, max: s.coreHp, tower });
      cores.push(core);
      if (previous !== null) {
        const cap = Constraint.create({
          bodyA: previous, bodyB: core,
          pointA: { x: 0, y: -20 }, pointB: { x: 0, y: 20 },
          stiffness: 0.5, damping: 0.1, length: 0, label: 'core-mount',
        });
        cap.world = this.world;
        joints.push(cap);
      }
    }
    // Brittle walkways tie stacks together: breaking one starts a cascade.
    for (const row of [1, 2]) {
      for (let tower = 0; tower < 2; tower++) {
        const left = blocks.find((b) => b.render.tower === tower && b.render.row === row);
        const right = blocks.find((b) => b.render.tower === tower + 1 && b.render.row === row);
        if (!left || !right) continue;
        const tie = Constraint.create({
          bodyA: left, bodyB: right,
          pointA: { x: (s.gap - 14) / 2, y: 0 }, pointB: { x: -(s.gap - 14) / 2, y: 0 },
          stiffness: 0.32, damping: 0.08, length: 0, label: 'walkway',
        });
        tie.world = this.world;
        joints.push(tie);
      }
    }
    Composite.add(this.world, [...blocks, ...cores, ...joints]);
    this.blocks = blocks;
    this.cores = cores;
    this.glue = joints;
  }

  createMachine() {
    const parts = this.blueprint;
    const structural = [];
    const shapeOptions = {
      frame: { w: 120, h: 16, density: 0.0018 },
      armor: { w: 50, h: 28, density: 0.004 },
      rocket: { w: 32, h: 16, density: 0.001 },
      brace: { w: 8, h: 72, density: 0.0012 },
      spring: { w: 10, h: 54, density: 0.0008 },
      motor: { w: 30, h: 20, density: 0.0022 },
      lift: { w: 24, h: 28, density: 0.00025 },
      grapple: { w: 18, h: 14, density: 0.0012 },
    };
    for (const part of parts) {
      const shape = shapeOptions[part.type];
      if (!shape) continue;
      const body = rect(part.x, part.y, shape.w, shape.h, {
        angle: part.angle, density: shape.density, friction: 0.7, label: part.type,
      });
      structural.push(body);
      if (part.type === 'lift') this.liftBodies.push(body);
      if (part.type === 'grapple') this.anchorBodies.push(body);
      if (part.type === 'motor') this.motorParts.push(part);
      this.rigParts.push(part);
    }
    if (structural.length === 0) structural.push(rect(132, 470, 100, 16, { density: 0.0018, label: 'frame' }));
    this.chassis = Body.create({ parts: structural, friction: 0.7, frictionAir: 0.001, label: 'rig' });
    this.liftBodies = this.chassis.parts.filter((body) => body.label === 'lift');
    this.anchorBodies = this.chassis.parts.filter((body) => body.label === 'grapple');
    Composite.add(this.world, this.chassis);

    this.wheels = [];
    for (const part of parts.filter((p) => p.type === 'wheel')) {
      const wheel = Bodies.circle(part.x, part.y, 20, {
        density: 0.003, friction: 1, frictionStatic: 1, restitution: 0.05, label: 'wheel',
      });
      const joint = Constraint.create({
        bodyA: this.chassis, pointA: localPoint(this.chassis, part), bodyB: wheel,
        pointB: { x: 0, y: 0 }, stiffness: 1, damping: 0.1, length: 0, label: 'axle',
      });
      joint.world = this.world;
      this.wheelJoints.push(joint);
      this.wheels.push(wheel);
    }
    Composite.add(this.world, [...this.wheels, ...this.wheelJoints]);

    for (const part of parts.filter((p) => p.type === 'hammer')) {
      const geo = hammerGeometry(part);
      const arm = rect(geo.armX, geo.armY, 10, 90, {
        angle: part.angle, density: 0.0012, frictionAir: 0.02, label: 'flail-arm',
      });
      const ball = Bodies.circle(geo.ballX, geo.ballY, 24, {
        density: 0.016, friction: 0.5, restitution: 0.12, label: 'hammer',
      });
      const hinge = Constraint.create({
        bodyA: this.chassis, pointA: localPoint(this.chassis, part), bodyB: arm,
        pointB: { x: 0, y: 45 }, stiffness: 1, damping: 0.06, length: 0, label: 'hinge',
      });
      const pin = Constraint.create({
        bodyA: arm, pointA: { x: 0, y: -45 }, bodyB: ball,
        pointB: { x: 0, y: 0 }, stiffness: 1, damping: 0.04, length: 0, label: 'flail-pin',
      });
      hinge.world = this.world;
      pin.world = this.world;
      this.glue.push(hinge, pin);
      this.hammers.push({ arm, ball, hinge, pin, phase: this.hammers.length * 1.8, part });
      Composite.add(this.world, [arm, ball, hinge, pin]);
    }
  }

  updateGrapple(wanted) {
    if (!wanted || this.anchorBodies.length === 0) return this.releaseGrapple();
    if (this.grapple) {
      if (Vector.magnitude(Vector.sub(this.grappleTarget.position, this.chassis.position)) > 520) this.releaseGrapple();
      return;
    }
    const anchor = this.anchorBodies[0].position;
    const targets = [...this.blocks, ...this.cores].filter((body) => body.position.x > anchor.x - 40);
    const score = (body) => Vector.magnitude(Vector.sub(body.position, anchor)) + Math.abs(body.position.y - anchor.y) * 0.08;
    targets.sort((a, b) => score(a) - score(b));
    const target = targets[0];
    if (!target || score(target) > 540) return;
    this.grapple = Constraint.create({
      bodyA: this.chassis, pointA: localPoint(this.chassis, anchor), bodyB: target, pointB: { x: 0, y: 0 },
      stiffness: 0.028, damping: 0.055, length: 0, label: 'grapple-line',
    });
    this.grappleTarget = target;
    Composite.add(this.world, this.grapple);
    this.onGrapple(target.position);
  }

  releaseGrapple() {
    if (!this.grapple) return;
    Composite.remove(this.world, this.grapple);
    this.grapple = null;
    this.grappleTarget = null;
  }

  handleCollisions(pairs) {
    if (this.time < 0.6) return;
    for (const pair of pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;
      const speed = Vector.magnitude(Vector.sub(a.velocity, b.velocity));
      if (speed < 1.5) continue;
      const point = pair.collision?.supports?.[0] ?? b.position;
      const power = Math.min(22, speed);
      const aStructure = this.blockInfo.has(a.id) || this.coreInfo.has(a.id);
      const bStructure = this.blockInfo.has(b.id) || this.coreInfo.has(b.id);
      if (aStructure && bStructure && speed < 6) continue;
      let target = null;
      let kind = 'other';
      for (const body of [a, b]) if (this.coreInfo.has(body.id)) { target = body; kind = 'core'; break; }
      if (!target) for (const body of [a, b]) if (this.blockInfo.has(body.id)) { target = body; kind = 'block'; break; }
      if (target) {
        const info = kind === 'core' ? this.coreInfo.get(target.id) : this.blockInfo.get(target.id);
        info.hp -= power * (kind === 'core' ? 3 : 2.5);
        this.onImpact({ x: point.x, y: point.y, power, kind, info, body: target });
        if (info.hp <= 0) {
          if (kind === 'core') this.destroyCore(target);
          else this.destroyBlock(target);
        }
      } else {
        const involvesRig = [a, b].some((body) => body.parent === this.chassis || body === this.chassis || body.label === 'hammer');
        if (involvesRig && power > 5) {
          this.integrity = Math.max(0, this.integrity - power * 0.55);
          this.onImpact({ x: point.x, y: point.y, power, kind: 'rig', info: null, body: null });
        }
      }
    }
  }

  destroyBlock(block) {
    const info = this.blockInfo.get(block.id);
    if (!info) return;
    if (this.grappleTarget === block) this.releaseGrapple();
    this.blockInfo.delete(block.id);
    Composite.remove(this.world, block);
    this.blocks = this.blocks.filter((b) => b !== block);
    for (const joint of [...this.glue]) if (joint.bodyA === block || joint.bodyB === block) releaseJoint(this.glue, joint);
    this.spawnDebris(block.position.x, block.position.y, 'block');
    this.onDestroy({ kind: 'block', x: block.position.x, y: block.position.y, info });
    for (const core of [...this.cores]) {
      if (Vector.magnitude(Vector.sub(core.position, block.position)) > 74) continue;
      const coreInfo = this.coreInfo.get(core.id);
      if (!coreInfo) continue;
      coreInfo.hp -= 20;
      this.onImpact({ x: core.position.x, y: core.position.y, power: 8, kind: 'core', info: coreInfo, body: core });
      if (coreInfo.hp <= 0) this.destroyCore(core);
    }
  }

  destroyCore(core) {
    const info = this.coreInfo.get(core.id);
    if (!info) return;
    if (this.grappleTarget === core) this.releaseGrapple();
    this.coreInfo.delete(core.id);
    Composite.remove(this.world, core);
    this.cores = this.cores.filter((c) => c !== core);
    for (const joint of [...this.glue]) if (joint.bodyA === core || joint.bodyB === core) releaseJoint(this.glue, joint);
    this.spawnDebris(core.position.x, core.position.y, 'core');
    this.onDestroy({ kind: 'core', x: core.position.x, y: core.position.y, info });
  }

  spawnDebris(x, y, kind) {
    const count = kind === 'core' ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const size = kind === 'core' ? 8 + Math.random() * 7 : 11 + Math.random() * 9;
      const shard = rect(x + (Math.random() - 0.5) * 24, y + (Math.random() - 0.5) * 20,
        size, size * 0.7, { density: 0.0009, friction: 0.7, restitution: 0.3, label: 'debris' });
      Body.setVelocity(shard, { x: (Math.random() - 0.5) * 11, y: -3 - Math.random() * 8 });
      Body.setAngularVelocity(shard, (Math.random() - 0.5) * 0.5);
      shard.debrisColor = kind === 'core' ? '#75cfc8' : '#8a9b98';
      this.debris.push({ body: shard, born: this.time });
      Composite.add(this.world, shard);
    }
  }

  step(dt, input) {
    if (this.finished) return;
    this.time += dt;
    const drive = 0.28 + this.motorParts.length * 0.18;
    for (const wheel of this.wheels) Body.setAngularVelocity(wheel, drive);
    const engineForce = this.chassis.position.x < 850
      ? this.chassis.mass * (0.00038 + this.motorParts.length * 0.00042) : 0;
    Body.applyForce(this.chassis, this.chassis.position, { x: engineForce, y: 0 });
    this.boosting = Boolean(input.boost) && this.chassis.position.x < 830;
    if (this.boosting) {
      const force = this.chassis.mass * 0.0012;
      Body.applyForce(this.chassis, this.chassis.position, { x: force, y: -force * 0.14 });
    }
    for (const bag of this.liftBodies) {
      Body.applyForce(this.chassis, bag.position, { x: 0, y: -this.chassis.mass * 0.00036 });
    }
    this.updateGrapple(Boolean(input.grapple));
    for (const hammer of this.hammers) {
      const target = Math.sin(this.time * 3.4 + hammer.phase) * 0.9 + 0.25;
      let error = target - hammer.arm.angle;
      while (error > Math.PI) error -= Math.PI * 2;
      while (error < -Math.PI) error += Math.PI * 2;
      Body.setAngularVelocity(hammer.arm, Math.max(-0.24, Math.min(0.24, error * 0.19)));
    }
    Engine.update(this.engine, Math.min(dt * 1000, 32));
    for (const piece of [...this.debris]) {
      if (this.time - piece.born > 5) {
        Composite.remove(this.world, piece.body);
        this.debris.splice(this.debris.indexOf(piece), 1);
      }
    }
    for (const joint of [...this.glue]) {
      if (!joint.bodyA || !joint.bodyB) continue;
      const pa = worldPoint(joint.bodyA, joint.pointA ?? { x: 0, y: 0 });
      const pb = worldPoint(joint.bodyB, joint.pointB ?? { x: 0, y: 0 });
      if (Vector.magnitude(Vector.sub(pa, pb)) > 22) {
        releaseJoint(this.glue, joint);
        this.onBreak({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
      }
    }
    for (const joint of [...this.wheelJoints]) {
      const pa = worldPoint(this.chassis, joint.pointA);
      const pb = joint.bodyB.position;
      if (Vector.magnitude(Vector.sub(pa, pb)) > 34) {
        releaseJoint(this.wheelJoints, joint);
        this.onBreak({ x: pb.x, y: pb.y });
      }
    }
  }

  get progress() { return Math.max(0, this.siege.towerHeight - this.cores.length); }
  get speed() { return Vector.magnitude(this.chassis.velocity) * 3; }
  get maxStress() {
    let stress = 100 - this.integrity;
    for (const info of this.blockInfo.values()) stress = Math.max(stress, (1 - info.hp / info.max) * 100);
    for (const info of this.coreInfo.values()) stress = Math.max(stress, (1 - info.hp / info.max) * 100);
    return Math.min(100, stress);
  }
}
