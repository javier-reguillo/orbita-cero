export const CYAN = 0x66f4ff;
export const VIOLET = 0xa184ff;
export const AMBER = 0xffdc76;
export const ORANGE = 0xff895d;
export const BOSS = 0xf887df;
export const ENEMY_COLORS = { regular: VIOLET, sniper: 0xff70bc, splitter: ORANGE, guard: 0x69ffd5, flanker: 0xff647c, bomber: 0xa2e876, capsule: AMBER, ammoCapsule: CYAN, boss: BOSS };

const capsuleHull = [[-9, -10], [9, -10], [12, -6], [7, 0], [12, 6], [9, 10], [-9, 10], [-12, 6], [-7, 0], [-12, -6]];
const alienHulls = {
  regular: [[-13, -5], [-8, -10], [8, -10], [13, -5], [9, 9], [4, 4], [-4, 4], [-9, 9]],
  sniper: [[-4, -10], [4, -10], [4, -5], [13, -2], [13, 2], [4, 1], [2, 10], [-2, 10], [-4, 1], [-13, 2], [-13, -2], [-4, -5]],
  splitter: [[-13, -9], [-6, -6], [6, -6], [13, -9], [12, 4], [8, 9], [5, 9], [3, 1], [-3, 1], [-5, 9], [-8, 9], [-12, 4]],
  guard: [[-13, -8], [-7, -10], [7, -10], [13, -8], [12, 3], [7, 7], [0, 10], [-7, 7], [-12, 3]],
  flanker: [[-13, -8], [-4, -5], [0, -9], [4, -5], [13, -8], [9, 1], [0, 10], [-9, 1]],
  bomber: [[-13, -7], [-8, -10], [-4, -6], [4, -6], [8, -10], [13, -7], [13, 3], [8, 6], [4, 6], [4, 10], [-4, 10], [-4, 6], [-8, 6], [-13, 3]],
  capsule: capsuleHull,
  ammoCapsule: capsuleHull,
};
const mothershipHull = [[-59, 2], [-50, -15], [-28, -21], [-17, -15], [-11, -25], [11, -25], [17, -15], [28, -21], [50, -15], [59, 2], [48, 20], [23, 16], [11, 25], [-11, 25], [-23, 16], [-48, 20]];

export function diamond(graphics, x, y, radius, color, alpha = 1) {
  graphics.fillStyle(color, alpha);
  graphics.fillPoints([{ x, y: y - radius }, { x: x + radius, y }, { x, y: y + radius }, { x: x - radius, y }], true);
}

export function ship(g, x, y, alpha) {
  const hull = [
    { x, y: y - 16 }, { x: x + 17, y: y + 11 }, { x: x + 7, y: y + 7 },
    { x, y: y + 12 }, { x: x - 7, y: y + 7 }, { x: x - 17, y: y + 11 },
  ];
  g.fillStyle(CYAN, alpha * 0.1).fillCircle(x, y, 24);
  g.fillStyle(0x144666, alpha).fillPoints(hull, true);
  g.lineStyle(2, CYAN, alpha).strokePoints(hull, true);
  g.fillStyle(0xe8feff, alpha).fillTriangle(x, y - 9, x + 4, y + 1, x - 4, y + 1);
  g.fillStyle(CYAN, alpha * 0.75).fillTriangle(x - 5, y + 13, x + 5, y + 13, x, y + 21);
}

export function alien(g, x, y, type, alpha = 1) {
  const color = ENEMY_COLORS[type];
  const hull = alienHulls[type].map(([dx, dy]) => ({ x: x + dx, y: y + dy }));
  g.lineStyle(6, color, alpha * 0.12).strokePoints(hull, true);
  g.fillStyle(color, alpha * 0.27).fillPoints(hull, true);
  g.lineStyle(1.65, color, alpha).strokePoints(hull, true);
  g.fillStyle(color, alpha);
  switch (type) {
    case 'sniper':
      g.fillRect(x - 1, y - 6, 2, 11);
      break;
    case 'splitter':
      g.fillRect(x - 9, y - 2, 3, 6).fillRect(x + 6, y - 2, 3, 6);
      break;
    case 'guard':
      g.lineBetween(x - 7, y - 3, x, y + 2).lineBetween(x, y + 2, x + 7, y - 3);
      break;
    case 'flanker':
      g.fillTriangle(x - 4, y - 3, x + 4, y - 3, x, y + 4);
      break;
    case 'bomber':
      g.fillRect(x - 10, y - 5, 3, 6).fillRect(x + 7, y - 5, 3, 6);
      g.strokeRect(x - 3, y - 2, 6, 7);
      break;
    case 'capsule':
      g.strokeRoundedRect(x - 3, y - 6, 6, 12, 3);
      g.lineBetween(x - 3, y, x + 3, y);
      break;
    case 'ammoCapsule':
      g.fillRect(x - 5, y - 1, 10, 2).fillRect(x - 1, y - 5, 2, 10);
      break;
    default:
      g.fillRect(x - 6, y - 4, 3, 3).fillRect(x + 3, y - 4, 3, 3);
      break;
  }
}

export function drawMothership(g, boss) {
  const { x, y, scale } = boss;
  const hull = mothershipHull.map(([dx, dy]) => ({ x: x + dx * scale, y: y + dy * scale }));
  g.lineStyle(9, BOSS, 0.14).strokePoints(hull, true);
  g.fillStyle(0x261437, 1).fillPoints(hull, true);
  g.lineStyle(2, BOSS, 1).strokePoints(hull, true);
  g.lineStyle(1.5, VIOLET, 1).lineBetween(x - 48 * scale, y - 6, x - 16 * scale, y - 9)
    .lineBetween(x + 48 * scale, y - 6, x + 16 * scale, y - 9);

  const shielded = boss.generators.length > 0;
  for (const part of boss.parts) {
    const pos = boss.position(part);
    const isCore = part.id === 'core';
    const color = isCore ? BOSS : AMBER;
    if (part.hp === 0) {
      g.lineStyle(1, 0x6a587a, 0.7).strokeCircle(pos.x, pos.y, 6 * scale);
      continue;
    }
    if (isCore) {
      if (shielded) g.lineStyle(1, CYAN, 0.72).strokeCircle(pos.x, pos.y, 14 * scale);
      diamond(g, pos.x, pos.y, 10 * scale, color, shielded ? 0.36 : 0.94);
      diamond(g, pos.x, pos.y, 4 * scale, 0xffe6f4, shielded ? 0.5 : 1);
    } else {
      g.fillStyle(color, 0.32).fillRoundedRect(pos.x - 9 * scale, pos.y - 7 * scale, 18 * scale, 14 * scale, 3);
      g.lineStyle(1, color, 0.9).strokeRoundedRect(pos.x - 9 * scale, pos.y - 7 * scale, 18 * scale, 14 * scale, 3);
      diamond(g, pos.x, pos.y, 4 * scale, color);
    }
    const barWidth = (isCore ? 24 : 17) * scale;
    const barY = pos.y + (isCore ? 16 : 12) * scale;
    g.fillStyle(color, 0.22).fillRect(pos.x - barWidth / 2, barY, barWidth, 2);
    g.fillStyle(color, 0.96).fillRect(pos.x - barWidth / 2, barY, barWidth * part.hp / part.maxHp, 2);
  }
}
