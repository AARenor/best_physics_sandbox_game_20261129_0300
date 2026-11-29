const part = (kind, x, y, angle = 0, material = kind === 'beam' ? 'iron' : '') => ({ kind, x, y, angle, material });
const joint = (a, b, pointA = { x: 45, y: 0 }, pointB = { x: -45, y: 0 }) => ({ a, b, pointA, pointB, length: null });
export const BLUEPRINTS = [
  {
    id: 'kestrel', name: 'Kestrel', tag: 'BALANCED', key: 'F1',
    description: 'Twin lift cells, one rotor and a steering rocket.',
    build() {
      return {
        parts: [
          part('core', 690, 385), part('beam', 625, 445), part('beam', 745, 445),
          part('beam', 565, 395, Math.PI / 2), part('beam', 815, 395, Math.PI / 2),
          part('beam', 625, 345), part('beam', 745, 345), part('wheel', 585, 475),
          part('wheel', 785, 475), part('balloon', 645, 225), part('balloon', 775, 225),
          part('rotor', 690, 285), part('thruster', 875, 390), part('sail', 890, 245, .18),
          part('stabilizer', 555, 305), part('bumper', 855, 485),
        ],
        joints: [
          joint(0, 1, { x: -40, y: -35 }, { x: 45, y: 0 }), joint(0, 2, { x: 40, y: -35 }, { x: -45, y: 0 }),
          joint(1, 3, { x: -45, y: 0 }, { x: 0, y: 45 }), joint(2, 4, { x: 45, y: 0 }, { x: 0, y: 45 }),
          joint(1, 5, { x: 0, y: -8 }, { x: -45, y: 0 }), joint(2, 6, { x: 0, y: -8 }, { x: 45, y: 0 }),
          joint(5, 6), joint(7, 1, { x: 0, y: -18 }, { x: -30, y: 8 }), joint(8, 2, { x: 0, y: -18 }, { x: 30, y: 8 }),
          joint(9, 5, { x: 0, y: 40 }, { x: -45, y: 0 }), joint(10, 6, { x: 0, y: 40 }, { x: 45, y: 0 }),
          joint(11, 5, { x: -45, y: 0 }, { x: 45, y: 0 }), joint(12, 4, { x: -15, y: 0 }, { x: 0, y: 45 }),
          joint(13, 12, { x: -35, y: 40 }, { x: 0, y: -24 }), joint(14, 3, { x: 25, y: 0 }, { x: 0, y: -45 }),
          joint(15, 2, { x: -20, y: 0 }, { x: 45, y: 8 }),
        ],
      };
    },
  },
  {
    id: 'draft', name: 'Draft Hare', tag: 'FAST', key: 'F2',
    description: 'A light cedar frame with twin lift cells, a rotor and a broad bumper.',
    build() {
      return {
        parts: [
          part('core', 690, 390), part('beam', 625, 445, 0, 'wood'), part('beam', 755, 445, 0, 'wood'),
          part('beam', 625, 330, 0, 'wood'), part('wheel', 585, 475), part('wheel', 785, 475),
          part('balloon', 650, 225), part('sail', 790, 275, -.12), part('thruster', 855, 410),
          part('stabilizer', 565, 330), part('bumper', 850, 490), part('beam', 745, 330, 0, 'wood'), part('balloon', 760, 180), part('rotor', 720, 250),
        ],
        joints: [
          joint(0, 1, { x: -40, y: -35 }, { x: 45, y: 0 }), joint(0, 2, { x: 40, y: -35 }, { x: -45, y: 0 }),
          joint(1, 3, { x: 0, y: -8 }, { x: 0, y: 8 }), joint(2, 11, { x: 0, y: -8 }, { x: 0, y: 8 }),
          joint(3, 11), joint(4, 1, { x: 0, y: -18 }, { x: -30, y: 8 }), joint(5, 2, { x: 0, y: -18 }, { x: 30, y: 8 }),
          joint(6, 3, { x: 0, y: 40 }, { x: 45, y: 0 }), joint(7, 11, { x: -35, y: 40 }, { x: 45, y: 0 }),
          joint(8, 2, { x: -15, y: 0 }, { x: 45, y: 0 }), joint(9, 3, { x: 25, y: 0 }, { x: -45, y: 0 }),
          joint(10, 2, { x: -20, y: 0 }, { x: 45, y: 8 }), joint(12, 11, { x: 0, y: 40 }, { x: 45, y: 0 }), joint(13, 11, { x: -45, y: 0 }, { x: 45, y: 0 }),
        ],
      };
    },
  },
  {
    id: 'mule', name: 'Storm Mule', tag: 'HEAVY', key: 'F3',
    description: 'A reinforced iron hull, twin rockets and shock bumpers.',
    build() {
      return {
        parts: [
          part('core', 690, 400), part('beam', 600, 455), part('beam', 720, 455), part('beam', 840, 455),
          part('beam', 600, 325), part('beam', 720, 325), part('beam', 840, 325),
          part('wheel', 560, 485), part('wheel', 690, 485), part('wheel', 820, 485),
          part('balloon', 650, 205), part('balloon', 790, 205), part('thruster', 900, 370),
          part('thruster', 900, 455), part('stabilizer', 550, 330), part('bumper', 930, 515), part('rotor', 720, 245),
        ],
        joints: [
          joint(0, 1, { x: -40, y: -40 }, { x: 45, y: 0 }), joint(0, 2, { x: 0, y: -40 }, { x: 0, y: 8 }),
          joint(1, 2), joint(2, 3), joint(1, 4, { x: 0, y: -8 }, { x: 0, y: 8 }),
          joint(2, 5, { x: 0, y: -8 }, { x: 0, y: 8 }), joint(3, 6, { x: 0, y: -8 }, { x: 0, y: 8 }),
          joint(4, 5), joint(5, 6), joint(7, 1, { x: 0, y: -18 }, { x: -30, y: 8 }),
          joint(8, 2, { x: 0, y: -18 }, { x: 0, y: 8 }), joint(9, 3, { x: 0, y: -18 }, { x: 30, y: 8 }),
          joint(10, 4, { x: 0, y: 40 }, { x: 30, y: 0 }), joint(11, 6, { x: 0, y: 40 }, { x: -30, y: 0 }),
          joint(12, 6, { x: -15, y: 0 }, { x: 45, y: 0 }), joint(13, 3, { x: -15, y: 0 }, { x: 45, y: 0 }),
          joint(14, 4, { x: 25, y: 0 }, { x: -45, y: 0 }), joint(15, 3, { x: -20, y: 0 }, { x: 45, y: 8 }),
          joint(16, 5, { x: -45, y: 0 }, { x: 45, y: 0 }),
        ],
      };
    },
  },
];

export function installBlueprint(world, blueprint) {
  const saved = blueprint.build();
  world.clearParts();
  world.addTerrain(390, 650, 900, 300, 'launch island');
  world.addTerrain(2050, 650, 1100, 300, 'receiver island');
  world.addTerrain(2460, 530, 120, 120, 'cliff');
  for (const mission of world.mission?.hazards || []) world.addTerrain(mission.x, mission.y, mission.w, mission.h, 'watchtower');
  for (const item of saved.parts) world.addPart(item.kind, item.x, item.y, item.angle, item.material, false);
  for (const link of saved.joints) world.connect(link.a, link.b, link.pointA, link.pointB, link.length);
  world.initialJoints = world.joints.length;
  return saved;
}
