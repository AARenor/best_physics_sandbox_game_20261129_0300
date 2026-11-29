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
  rope: { name: 'Tow line', key: '7', cost: 1, mass: 1, color: '#a99672' },
  erase: { name: 'Cut / erase', key: '8', cost: 0, mass: 0, color: '#e17b62' },
};

export class PhysicsWorld {
  constructor() {
    this.engine = Engine.create({ enableSleeping: true });
    this.engine.gravity.x = 0;
    this.engine.gravity.y = 0.48;
    this.engine.positionIterations = 8;
    this.engine.velocityIterations = 6;
    this.engine.constraintIterations = 4;
    this.parts = [];
    this.joints = [];
    this.terrain = [];
    this.core = null;
    this.time = 0;
    this.wind = 0.00032;
    this.thrust = 0;
    this.keys = new Set();
    this.impactCooldown = 0;
    this.events = [];
    Events.on(this.engine, 'collisionStart', (e) => this.collisions(e));
  }
  bodyStyle(body) { return body.plugin.part || {}; }
  static body(label, kind, x, y, options = {}) {
    const p = PARTS[kind];
    let shape;
    const common = {
      label, friction: 0.65, frictionStatic: 1, frictionAir: 0.014,
      restitution: 0.12, density: 0.0012, sleepThreshold: 90,
      plugin: { part: { kind, x0: x, y0: y, angle0: options.angle || 0, material: options.material || (kind === 'beam' ? 'iron' : '') } },
    };
    if (kind === 'wheel') shape = Bodies.circle(x, y, 23, { ...common, friction: 1, restitution: 0.08, density: 0.0018 });
    else if (kind === 'balloon') shape = Bodies.circle(x, y, 38, { ...common, frictionAir: 0.035, restitution: 0.3, density: 0.00025 });
    else if (kind === 'core') shape = Bodies.polygon(x, y, 6, 33, { ...common, friction: 0.8, density: 0.0022, restitution: 0.08 });
    else if (kind === 'thruster') shape = Bodies.trapezoid(x, y, 34, 52, 0.45, { ...common, chamfer: { radius: 3 } });
    else if (kind === 'sail') shape = Bodies.rectangle(x, y, 86, 94, { ...common, frictionAir: 0.055, density: 0.0005, chamfer: { radius: 5 } });
    else if (kind === 'rope') shape = Bodies.rectangle(x, y, 150, 7, { ...common, frictionAir: 0.025, density: 0.0004 });
    else shape = Bodies.rectangle(x, y, 120, 16, { ...common, chamfer: { radius: 2 } });
    Body.setAngle(shape, options.angle || 0);
    shape.plugin.part = { ...common.plugin.part, id: label, color: p.color };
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
  nearest(x, y, radius = 95, excluding = null) {
    let best = null, distance = radius;
    for (const body of this.parts) {
      if (body === excluding || body === this.core) continue;
      const d = Vector.magnitude(Vector.sub(body.position, { x, y }));
      if (d < distance) { best = body; distance = d; }
    }
    return best;
  }
  weld(body, target = null) {
    if (!target || this.joints.length >= 90) return;
    const anchors = [{ x: -45, y: 0 }, { x: 45, y: 0 }, { x: 0, y: -8 }, { x: 0, y: 8 }];
    let a = anchors[0], b = anchors[0], best = Infinity;
    for (const aa of anchors) for (const bb of anchors) {
      const pa = Vector.rotate(aa, body.angle), pb = Vector.rotate(bb, target.angle);
      const d = Vector.magnitude(Vector.sub(Vector.add(body.position, pa), Vector.add(target.position, pb)));
      if (d < best) { best = d; a = aa; b = bb; }
    }
    const c = Constraint.create({ bodyA: body, pointA: a, bodyB: target, pointB: b, length: Math.max(4, best), stiffness: 0.82, damping: 0.14 });
    c.plugin.breakable = true;
    c.plugin.weld = true;
    Composite.add(this.engine.world, c);
    this.joints.push(c);
  }
  weldNear(body) {
    if (!this.core) { if (this.parts.length) this.weld(body, this.parts[0]); return; }
    const d = Vector.magnitude(Vector.sub(body.position, this.core.position));
    if (d < 125) this.weld(body, this.core);
    else {
      const target = this.nearest(body.position.x, body.position.y, 100, body);
      if (target) this.weld(body, target);
    }
  }
  removePart(body) {
    if (!body || body === this.core) return false;
    this.parts = this.parts.filter((p) => p !== body);
    for (const c of [...this.joints]) {
      if (c.bodyA === body || c.bodyB === body) { Composite.remove(this.engine.world, c); this.joints = this.joints.filter((j) => j !== c); }
    }
    Composite.remove(this.engine.world, body);
    return true;
  }
  rotatePart(body, delta) {
    Body.rotate(body, delta);
    Body.setPosition(body, { x: body.position.x + Math.sin(delta) * 10, y: body.position.y - Math.cos(delta) * 10 });
  }
  addTerrain(x, y, w, h, label = 'island') {
    const body = Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.95, restitution: 0.05, label });
    this.terrain.push(body); Composite.add(this.engine.world, body); return body;
  }
  buildLevel() {
    this.addTerrain(390, 650, 900, 300, 'launch island');
    this.addTerrain(2050, 650, 1100, 300, 'receiver island');
    this.addTerrain(2460, 530, 120, 120, 'cliff');
    this.buildDemo();
  }
  buildDemo() {
    this.addPart('core', 690, 385, 0, '', false);
    this.addPart('beam', 625, 445, 0);
    this.addPart('beam', 745, 445, 0);
    this.addPart('beam', 565, 395, Math.PI / 2);
    this.addPart('beam', 815, 395, Math.PI / 2);
    this.addPart('beam', 625, 345, 0);
    this.addPart('beam', 745, 345, 0);
    this.addPart('wheel', 585, 475, 0, '', false);
    this.addPart('wheel', 785, 475, 0, '', false);
    this.weld(this.parts[6], this.parts[1]); this.weld(this.parts[7], this.parts[2]);
    this.addPart('balloon', 645, 235, 0, '', false);
    this.addPart('balloon', 775, 235, 0, '', false);
    this.weld(this.parts[8], this.parts[4]); this.weld(this.parts[9], this.parts[5]);
    this.addPart('thruster', 855, 390, 0, '', false);
    this.weld(this.parts[10], this.parts[3]);
    this.addPart('sail', 870, 255, 0.2, '', false);
    this.weld(this.parts[11], this.parts[10]);
  }
  freeze(value) {
    for (const body of this.parts) {
      if (value) { body.plugin.saved = { x: body.position.x, y: body.position.y, angle: body.angle, vx: body.velocity.x, vy: body.velocity.y }; Body.setStatic(body, true); Body.setVelocity(body, { x: 0, y: 0 }); }
      else { Body.setStatic(body, false); Body.setPosition(body, body.plugin.saved || body.position); Body.setVelocity(body, body.plugin.saved ? { x: body.plugin.saved.vx, y: body.plugin.saved.vy } : { x: 0, y: 0 }); }
    }
  }
  collisions(event) {
    if (this.impactCooldown > 0) return;
    for (const pair of event.pairs) {
      if (!pair.bodyA.plugin.part && !pair.bodyB.plugin.part) continue;
      const speed = Math.max(pair.bodyA.speed, pair.bodyB.speed);
      if (speed > 3.2) {
        this.impactCooldown = 0.12;
        this.events.push({ type: 'impact', x: pair.collision.supports[0]?.x || pair.bodyA.position.x, y: pair.collision.supports[0]?.y || pair.bodyA.position.y, speed });
        const joint = this.joints.find((j) => (j.bodyA === pair.bodyA || j.bodyB === pair.bodyA) && speed > 16 && Math.random() < 0.02);
        if (joint) { Composite.remove(this.engine.world, joint); this.joints = this.joints.filter((j) => j !== joint); this.events.push({ type: 'break', x: joint.bodyA.position.x, y: joint.bodyA.position.y }); }
        break;
      }
    }
  }
  step(dt, running, slow = false) {
    this.time += dt;
    this.impactCooldown -= dt;
    const cycle = this.time % 8;
    this.wind = 0.0003 + Math.sin(cycle / 8 * Math.PI * 2) * 0.0001;
    this.thrust = this.keys.has('KeyW') ? 1 : 0;
    if (!running) return;
    const bodies = this.parts.filter((b) => !b.isStatic);
    for (const body of bodies) {
      const kind = body.plugin.part.kind;
      const mass = body.mass;
      Body.applyForce(body, body.position, { x: this.wind * mass * (kind === 'sail' ? 2 : kind === 'balloon' ? 2 : 1), y: 0 });
      if (kind === 'balloon') Body.applyForce(body, body.position, { x: 0, y: -mass * (this.keys.has('KeyS') ? 0.00055 : 0.0048 + Math.sin(this.time * 2) * 0.0001) });
      if (kind === 'thruster' && this.thrust) Body.applyForce(body, Vector.add(body.position, Vector.rotate({ x: 0, y: 32 }, body.angle)), { x: -Math.sin(body.angle) * mass * 0.006, y: -Math.cos(body.angle) * mass * 0.006 });
      if (kind === 'wheel') body.torque += (this.keys.has('KeyD') ? 0.34 : 0) - (this.keys.has('KeyA') ? 0.34 : 0);
      if (kind === 'sail') Body.applyForce(body, body.position, { x: 0, y: -mass * 0.0001 });
      if (this.keys.has('KeyS')) Body.setVelocity(body, { x: body.velocity.x * 0.88, y: body.velocity.y * 0.94 });
      if (this.keys.has('KeyA')) body.torque -= mass * 0.00035;
      if (this.keys.has('KeyD')) body.torque += mass * 0.00035;
      const v = body.velocity;
      if (v.x * v.x + v.y * v.y > 625) Body.setVelocity(body, Vector.mult(Vector.normalise(v), 25));
      if (body.position.y > 1150 || Math.abs(body.position.x - 1250) > 1700) Body.setPosition(body, { x: body.plugin.part.x0, y: 150 });
    }
    const scale = slow ? 0.28 : 1;
    Engine.update(this.engine, 1000 / 60 * scale);
  }
  stats() {
    const mass = this.parts.reduce((s, b) => s + b.mass, 0);
    const damaged = this.joints.length < this.plugin?.initialJoints ? 1 : 0;
    return { mass, damaged, thrust: this.thrust };
  }
}
