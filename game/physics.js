import { BLUEPRINTS, installBlueprint } from './blueprints.js';

const { Engine, Bodies, Body, Composite, Constraint, Events, Vector } = window.Matter;
export { Engine, Bodies, Body, Composite, Constraint, Events, Vector };
export const GRID = 30;

export const PARTS = {
  beam: { name: 'Iron beam', key: '1', cost: 2, mass: 8, color: '#bd8955' },
  wheel: { name: 'Drive wheel', key: '2', cost: 3, mass: 12, color: '#526672' },
  core: { name: 'Sun-core', key: '3', cost: 0, mass: 30, color: '#ffbd58' },
  balloon: { name: 'Lift cell', key: '4', cost: 5, mass: 5, color: '#8ec6b5' },
  thruster: { name: 'Rocket', key: '5', cost: 6, mass: 14, color: '#d9703f' },
  sail: { name: 'Wind sail', key: '6', cost: 4, mass: 4, color: '#d5c59d' },
  rotor: { name: 'Lift rotor', key: '7', cost: 7, mass: 10, color: '#79b7ad' },
  stabilizer: { name: 'Stabilizer', key: '8', cost: 4, mass: 6, color: '#8e9eb4' },
  bumper: { name: 'Shock bumper', key: '9', cost: 3, mass: 5, color: '#d88b69' },
  rope: { name: 'Tow line', key: '0', cost: 1, mass: 1, color: '#a99672' },
  erase: { name: 'Cut / erase', key: 'Backspace', cost: 0, mass: 0, color: '#e17b62' },
};

export class PhysicsWorld {
  constructor(mission = null) {
    this.engine = Engine.create({ enableSleeping: true });
    this.engine.gravity.x = 0;
    this.engine.gravity.y = 0.48;
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 7;
    this.engine.constraintIterations = 5;
    this.parts = [];
    this.joints = [];
    this.terrain = [];
    this.core = null;
    this.time = 0;
    this.wind = 0.00028;
    this.thrust = 0;
    this.rotorOn = true;
    this.keys = new Set();
    this.impactCooldown = 0;
    this.events = [];
    this.mission = mission;
    this.initialJoints = 0;
    this.coreDamage = 0;
    Events.on(this.engine, 'collisionStart', (event) => this.collisions(event));
  }

  bodyStyle(body) { return body.plugin.part || {}; }

  static body(label, kind, x, y, options = {}) {
    const spec = PARTS[kind];
    const common = {
      label, friction: 0.65, frictionStatic: 1, frictionAir: 0.014,
      restitution: 0.12, density: 0.0012, sleepThreshold: 90,
      plugin: { part: { kind, x0: x, y0: y, angle0: options.angle || 0, material: options.material || (kind === 'beam' ? 'iron' : '') } },
    };
    let shape;
    if (kind === 'wheel') shape = Bodies.circle(x, y, 23, { ...common, friction: 1, restitution: 0.08, density: 0.0018 });
    else if (kind === 'balloon') shape = Bodies.circle(x, y, 38, { ...common, frictionAir: 0.035, restitution: 0.3, density: 0.00025 });
    else if (kind === 'core') shape = Bodies.polygon(x, y, 6, 33, { ...common, friction: 0.8, density: 0.0019, restitution: 0.08 });
    else if (kind === 'thruster') shape = Bodies.trapezoid(x, y, 34, 52, 0.45, { ...common, chamfer: { radius: 3 } });
    else if (kind === 'sail') shape = Bodies.rectangle(x, y, 86, 94, { ...common, frictionAir: 0.055, density: 0.0005, chamfer: { radius: 5 } });
    else if (kind === 'rotor') shape = Bodies.rectangle(x, y, 110, 14, { ...common, frictionAir: 0.02, density: 0.00065, chamfer: { radius: 5 } });
    else if (kind === 'stabilizer') shape = Bodies.rectangle(x, y, 58, 42, { ...common, frictionAir: 0.05, density: 0.0008, chamfer: { radius: 8 } });
    else if (kind === 'bumper') shape = Bodies.circle(x, y, 25, { ...common, restitution: 0.76, friction: 0.35, density: 0.0014 });
    else if (kind === 'rope') shape = Bodies.rectangle(x, y, 150, 7, { ...common, frictionAir: 0.025, density: 0.0004 });
    else shape = Bodies.rectangle(x, y, 120, 16, { ...common, chamfer: { radius: 2 } });
    Body.setAngle(shape, options.angle || 0);
    shape.plugin.part = { ...common.plugin.part, id: label, color: spec.color };
    return shape;
  }

  addPart(kind, x, y, angle = 0, material = 'iron', weld = true) {
    if (this.parts.length >= 70 && kind !== 'core') return null;
    const body = PhysicsWorld.body(`part-${this.parts.length}`, kind, x, y, { angle, material });
    Composite.add(this.engine.world, body);
    this.parts.push(body);
    if (weld && kind !== 'core') this.weldNear(body);
    if (kind === 'core') this.core = body;
    return body;
  }

  clearParts() {
    for (const joint of [...this.joints]) Composite.remove(this.engine.world, joint);
    for (const body of this.parts) Composite.remove(this.engine.world, body);
    this.parts = [];
    this.joints = [];
    this.core = null;
  }

  nearest(x, y, radius = 95, excluding = null) {
    let best = null;
    let distance = radius;
    for (const body of this.parts) {
      if (body === excluding || body === this.core) continue;
      const d = Vector.magnitude(Vector.sub(body.position, { x, y }));
      if (d < distance) { best = body; distance = d; }
    }
    return best;
  }

  connect(a, b, pointA = { x: 45, y: 0 }, pointB = { x: -45, y: 0 }, length = null) {
    const bodyA = this.parts[a], bodyB = this.parts[b];
    if (!bodyA || !bodyB || this.joints.length >= 100) return null;
    const pa = Vector.add(bodyA.position, Vector.rotate(pointA, bodyA.angle));
    const pb = Vector.add(bodyB.position, Vector.rotate(pointB, bodyB.angle));
    const constraint = Constraint.create({
      bodyA, bodyB, pointA, pointB,
      length: length ?? Math.max(5, Vector.magnitude(Vector.sub(pa, pb))),
      stiffness: bodyA.plugin.part.material === 'wood' || bodyB.plugin.part.material === 'wood' ? 0.72 : 0.86,
      damping: 0.16,
    });
    constraint.plugin.breakable = true;
    constraint.plugin.weld = true;
    constraint.plugin.fatigue = 0;
    constraint.plugin.load = 0;
    Composite.add(this.engine.world, constraint);
    this.joints.push(constraint);
    return constraint;
  }

  weld(body, target = null) {
    if (!target || this.joints.length >= 100) return;
    const anchors = [{ x: -45, y: 0 }, { x: 45, y: 0 }, { x: 0, y: -8 }, { x: 0, y: 8 }];
    let a = anchors[0], b = anchors[0], best = Infinity;
    for (const aa of anchors) for (const bb of anchors) {
      const pa = Vector.rotate(aa, body.angle), pb = Vector.rotate(bb, target.angle);
      const d = Vector.magnitude(Vector.sub(Vector.add(body.position, pa), Vector.add(target.position, pb)));
      if (d < best) { best = d; a = aa; b = bb; }
    }
    const indexA = this.parts.indexOf(body), indexB = this.parts.indexOf(target);
    this.connect(indexA, indexB, a, b, Math.max(4, best));
  }

  weldNear(body) {
    if (!this.core) { if (this.parts.length) this.weld(body, this.parts[0]); return; }
    const d = Vector.magnitude(Vector.sub(body.position, this.core.position));
    if (d < 140) this.weld(body, this.core);
    else {
      const target = this.nearest(body.position.x, body.position.y, 115, body);
      if (target) this.weld(body, target);
    }
  }

  removePart(body) {
    if (!body || body === this.core) return false;
    this.parts = this.parts.filter((part) => part !== body);
    for (const joint of [...this.joints]) {
      if (joint.bodyA === body || joint.bodyB === body) this.breakJoint(joint, false);
    }
    Composite.remove(this.engine.world, body);
    return true;
  }

  rotatePart(body, delta) {
    Body.rotate(body, delta);
    Body.setVelocity(body, { x: 0, y: 0 });
    Body.setAngularVelocity(body, 0);
  }

  addTerrain(x, y, w, h, label = 'island') {
    const body = Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.95, restitution: 0.05, label });
    this.terrain.push(body);
    Composite.add(this.engine.world, body);
    return body;
  }

  buildLevel() {
    this.clearParts();
    this.addTerrain(390, 650, 900, 300, 'launch island');
    this.addTerrain(2050, 650, 1100, 300, 'receiver island');
    this.addTerrain(2460, 530, 120, 120, 'cliff');
    for (const hazard of this.mission?.hazards || []) this.addTerrain(hazard.x, hazard.y, hazard.w, hazard.h, 'watchtower');
    installBlueprint(this, BLUEPRINTS[0]);
  }

  buildDemo() { this.buildLevel(); }
  setMission(mission) { this.mission = mission; this.buildLevel(); }

  freeze(value) {
    for (const body of this.parts) {
      if (value) {
        body.plugin.saved = { x: body.position.x, y: body.position.y, angle: body.angle, vx: body.velocity.x, vy: body.velocity.y, mass: body.mass };
        Body.setStatic(body, true);
        Body.setVelocity(body, { x: 0, y: 0 });
      } else {
        Body.setStatic(body, false);
        if (body.plugin.saved) {
          Body.setPosition(body, { x: body.plugin.saved.x, y: body.plugin.saved.y });
          Body.setAngle(body, body.plugin.saved.angle);
          Body.setVelocity(body, { x: body.plugin.saved.vx, y: body.plugin.saved.vy });
        }
      }
    }
  }

  breakJoint(joint, audible = true) {
    if (!this.joints.includes(joint)) return;
    Composite.remove(this.engine.world, joint);
    this.joints = this.joints.filter((item) => item !== joint);
    if (audible) this.events.push({ type: 'break', x: joint.bodyA.position.x, y: joint.bodyA.position.y, load: joint.plugin.load || 0 });
  }

  collisions(event) {
    if (this.impactCooldown > 0) return;
    for (const pair of event.pairs) {
      if (!pair.bodyA.plugin.part && !pair.bodyB.plugin.part) continue;
      const speed = Math.max(pair.bodyA.speed, pair.bodyB.speed);
      if (speed > 3.2) {
        this.impactCooldown = 0.12;
        const x = pair.collision.supports[0]?.x ?? pair.bodyA.position.x;
        const y = pair.collision.supports[0]?.y ?? pair.bodyA.position.y;
        this.events.push({ type: 'impact', x, y, speed });
        if ((pair.bodyA === this.core || pair.bodyB === this.core) && speed > 14) {
          this.coreDamage = Math.min(1, this.coreDamage + (speed - 12) * 0.022);
          this.events.push({ type: 'damage', x: this.core.position.x, y: this.core.position.y });
        }
        for (const joint of this.joints) {
          if ((joint.bodyA === pair.bodyA || joint.bodyA === pair.bodyB) && speed > 17) {
            joint.plugin.fatigue += Math.min(.4, (speed - 15) * .025);
          }
        }
        break;
      }
    }
  }

  updateWelds(dt) {
    for (const joint of [...this.joints]) {
      const a = Vector.add(joint.bodyA.position, Vector.rotate(joint.pointA, joint.bodyA.angle));
      const b = Vector.add(joint.bodyB.position, Vector.rotate(joint.pointB, joint.bodyB.angle));
      const strain = Math.abs(Vector.magnitude(Vector.sub(a, b)) - joint.length) / Math.max(8, joint.length);
      const relative = Vector.magnitude(Vector.sub(joint.bodyA.velocity, joint.bodyB.velocity));
      joint.plugin.load = Math.max(0, Math.min(1, strain * 4.5 + relative * .006 + joint.plugin.fatigue * .12));
      if (joint.plugin.load > .84) joint.plugin.fatigue += dt * (joint.plugin.load - .78) * 1.15;
      else joint.plugin.fatigue = Math.max(0, joint.plugin.fatigue - dt * .16);
      if (joint.plugin.fatigue > 4 || (strain > .8 && relative > 28)) this.breakJoint(joint);
    }
  }

  applyRotorTrim() {
    if (!this.rotorOn || !this.core) return;
    const correction = -this.core.angle * .02;
    for (const body of this.parts) {
      Body.rotate(body, correction, this.core.position);
      Body.setAngularVelocity(body, body.angularVelocity * .94);
    }
  }

  step(dt, running, slow = false) {
    this.time += dt;
    this.impactCooldown -= dt;
    const cycle = this.time % 8;
    const base = this.mission?.wind ?? .00016;
    const gust = this.mission?.gust ?? .00011;
    this.wind = base + Math.sin(cycle / 8 * Math.PI * 2) * gust;
    this.thrust = this.keys.has('KeyW') ? 1 : 0;
    if (!running) return;
    const scale = slow ? .28 : 1;
    for (const body of this.parts) {
      if (body.isStatic) continue;
      const kind = body.plugin.part.kind;
      const mass = body.mass;
      const sailFactor = kind === 'sail' ? 2 : kind === 'balloon' ? 1.6 : 1;
      Body.applyForce(body, body.position, { x: this.wind * mass * sailFactor, y: 0 });
      if (kind === 'balloon') Body.applyForce(body, body.position, { x: 0, y: -mass * (this.keys.has('KeyS') ? .0004 : .0008 + Math.sin(this.time * 2) * .00004) });
      if (kind === 'rotor' && this.rotorOn) {
        Body.applyForce(body, body.position, { x: mass * .00001, y: -mass * .00165 });
        Body.setAngularVelocity(body, 0);
      }
      if (this.rotorOn) body.torque += -body.angle * mass * .00016 - body.angularVelocity * mass * .0011;
      if (kind === 'wheel') body.torque += (this.keys.has('KeyD') ? .3 : 0) - (this.keys.has('KeyA') ? .3 : 0);
      if (kind === 'stabilizer') {
        Body.setAngularVelocity(body, body.angularVelocity * .84);
        Body.setVelocity(body, { x: body.velocity.x * .992, y: body.velocity.y });
      }
      if (this.keys.has('KeyS')) Body.setVelocity(body, { x: body.velocity.x * .88, y: body.velocity.y * .94 });
      if (this.keys.has('KeyA')) { body.torque += mass * .000004; Body.applyForce(body, body.position, { x: -mass * .000008, y: 0 }); }
      if (this.keys.has('KeyD')) { body.torque -= mass * .000004; Body.applyForce(body, body.position, { x: mass * .000008, y: 0 }); }
      const velocity = body.velocity;
      if (velocity.x * velocity.x + velocity.y * velocity.y > 196) Body.setVelocity(body, Vector.mult(Vector.normalise(velocity), 14));
      if (body.position.y > 1120 || Math.abs(body.position.x - 1250) > 1750) {
        const anchor = this.core?.position || { x: 690, y: 300 };
        Body.setPosition(body, { x: anchor.x, y: Math.max(90, anchor.y - 80) });
        Body.setVelocity(body, { x: 0, y: 0 });
      }
    }
    this.applyRotorTrim();
    Engine.update(this.engine, 1000 / 60 * scale);
    if (this.thrust && this.core) {
      const connected = new Set([this.core]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const joint of this.joints) {
          if (connected.has(joint.bodyA) && !connected.has(joint.bodyB)) { connected.add(joint.bodyB); grew = true; }
          if (connected.has(joint.bodyB) && !connected.has(joint.bodyA)) { connected.add(joint.bodyA); grew = true; }
        }
      }
      const rocketMass = this.parts.filter((body) => connected.has(body) && body.plugin.part.kind === 'thruster').reduce((sum, body) => sum + body.mass, 0);
      if (rocketMass > 0) {
        const desired = this.core.position.y > 330 ? -.8 : this.core.position.y < 240 ? .35 : 0;
        for (const body of connected) {
          const delta = Math.max(-.12, Math.min(.12, desired - body.velocity.y));
          Body.setVelocity(body, { x: body.velocity.x, y: body.velocity.y + delta });
        }
      }
    }
    this.updateWelds(dt * scale);
  }


  stats() {
    const mass = this.parts.reduce((sum, body) => sum + (body.plugin.saved?.mass ?? body.mass), 0);
    const held = this.joints.length / Math.max(1, this.initialJoints || this.joints.length);
    const load = this.joints.reduce((sum, joint) => sum + (joint.plugin.load || 0), 0) / Math.max(1, this.joints.length);
    return { mass, held, load, integrity: Math.max(0, Math.min(1, held * .65 + (1 - this.coreDamage) * .35)), thrust: this.thrust, rotorOn: this.rotorOn };
  }
}
