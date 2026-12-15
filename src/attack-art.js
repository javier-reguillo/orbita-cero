import { BOSS, ENEMY_COLORS, diamond } from './ship-art.js';

export function drawMothershipWarning(g, arena) {
  const boss = arena.mothership;
  const { attack } = boss;
  const floor = arena.player.y;
  if (attack?.type === 'volley') {
    for (const [index, target] of attack.targets.entries()) {
      const source = boss.volleyOrigin(index);
      g.lineStyle(7, BOSS, 0.13).lineBetween(source.x, source.y, target, floor);
      g.lineStyle(1.3, BOSS, 0.78).lineBetween(source.x, source.y, target, floor);
      g.strokeCircle(target, floor, 8);
    }
  }
  if (attack?.type === 'pulse') {
    const progress = attack.fired ? 1 : Math.min(1, (arena.time - attack.since) / (attack.until - attack.since));
    for (const target of attack.targets) {
      const left = target - attack.radius;
      g.fillStyle(BOSS, attack.fired ? 0.48 : 0.12).fillRoundedRect(left, floor - 26, attack.radius * 2, 52, 5);
      g.lineStyle(attack.fired ? 3 : 1.5, BOSS, 0.83).strokeRoundedRect(left, floor - 26, attack.radius * 2, 52, 5);
      g.fillStyle(BOSS, 0.84).fillRect(left, floor + 22, attack.radius * 2 * progress, 3);
    }
  }
}

export function drawSpecialWarning(g, arena) {
  const special = arena.special;
  if (!special) return;
  const source = arena.enemies.find(enemy => enemy.id === special.enemyId);
  const origin = source && arena.enemyPosition(source);
  const color = ENEMY_COLORS[special.type];
  const { targetX, stage } = special;
  const floor = arena.player.y;

  if (special.type === 'bomber') {
    const { radius } = special;
    g.fillStyle(color, stage === 'blast' ? 0.48 : 0.11).fillRoundedRect(targetX - radius, floor - 25, radius * 2, 50, 5);
    g.lineStyle(stage === 'blast' ? 3 : 1.5, color, 0.85).strokeRoundedRect(targetX - radius, floor - 25, radius * 2, 50, 5);
    if (stage === 'warning' && origin) {
      const progress = Math.min(1, (arena.time - special.since) / (special.until - special.since));
      const x = origin.x + (targetX - origin.x) * progress;
      const y = origin.y + (floor - origin.y) * progress;
      diamond(g, x, y, 7, color);
      g.fillStyle(color, 0.9).fillRect(targetX - radius, floor + 22, radius * 2 * progress, 3);
    }
  }
  if (!origin) return;
  if (special.type === 'splitter' || special.type === 'raider') {
    if (stage === 'warning') {
      g.fillStyle(color, 0.18).fillCircle(origin.x, origin.y, 22);
      g.lineStyle(2, color, 0.95).strokeCircle(origin.x, origin.y, 22);
    }
    return;
  }

  g.lineStyle(2, color, 0.95).strokeCircle(origin.x, origin.y, 22);
  switch (special.type) {
    case 'sniper': {
      const locked = arena.time >= special.lockAt;
      g.lineStyle(locked ? 10 : 4, color, locked ? 0.17 : 0.10).lineBetween(origin.x, origin.y, targetX, floor);
      g.lineStyle(locked ? 2 : 1, color, locked ? 0.95 : 0.62).lineBetween(origin.x, origin.y, targetX, floor);
      g.strokeCircle(targetX, floor, locked ? 11 : 15);
      break;
    }
    case 'guard':
      for (const enemy of arena.enemies) {
        if (!special.protectedIds.includes(enemy.id)) continue;
        const target = arena.enemyPosition(enemy);
        g.lineStyle(stage === 'shield' ? 2 : 1, color, stage === 'shield' ? 0.60 : 0.25)
          .lineBetween(origin.x, origin.y, target.x, target.y);
      }
      break;
  }
}
