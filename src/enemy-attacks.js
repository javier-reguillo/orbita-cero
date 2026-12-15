import { CAPSULE_CARRIERS } from './levels.js';

const FIRST_SPECIAL_DELAY_MS = 1900;
const GUARD_START_OFFSET_MS = 350;
const REGULAR_SHOT_GRACE_MS = 600;
const REGULAR_SHOT_SPEED = 154;
const MUZZLE_OFFSET = 13;

const SPECIAL_ATTACKS = {
  sniper: { cooldownMs: 3200, windupMs: 900, trackingMs: 400, shotSpeed: 245 },
  splitter: { cooldownMs: 3600, windupMs: 1050, shotSpeed: 145, splitHeightRatio: 0.6, fragmentSpeedX: 66, fragmentSpeedY: 150 },
  guard: { cooldownMs: 2400, windupMs: 350, shieldDurationMs: 1750, maxProtected: 3 },
  flanker: { cooldownMs: 3200, windupMs: 600, approachMs: 700, sweepMs: 1600, returnMs: 650, shotCount: 3, shotSpeed: 158 },
  bomber: { cooldownMs: 4200, windupMs: 1650, blastDurationMs: 250 },
};
const SPECIAL_TYPES = Object.keys(SPECIAL_ATTACKS);
const OFFENSIVE_TYPES = SPECIAL_TYPES.filter(type => type !== 'guard');

export class EnemyAttacks {
  reset(readyAt, shotInterval) {
    this.lastEnemyIds = {};
    this.schedule(readyAt, shotInterval, FIRST_SPECIAL_DELAY_MS);
  }

  schedule(time, shotInterval, specialDelay) {
    this.cancel();
    this.nextOrdinaryShot = time + shotInterval;
    this.readyAt = Object.fromEntries(SPECIAL_TYPES.map(type => [type, time + specialDelay]));
    this.readyAt.guard += GUARD_START_OFFSET_MS;
  }

  cancel() {
    this.active = null;
    this.guard = null;
  }

  position(enemy, x, y, time) {
    const special = this.active;
    if (special?.enemyId !== enemy.id || special.type !== 'flanker' || special.stage === 'warning') return { x, y };

    const progress = Math.min(1, (time - special.since) / (special.until - special.since));
    if (special.stage === 'sweep') {
      return { x: special.startX + (special.endX - special.startX) * progress, y: special.sweepY };
    }
    const travel = special.stage === 'return' ? 1 - progress : progress;
    const sideX = special.stage === 'return' ? special.endX : special.startX;
    const eased = travel * travel * (3 - 2 * travel);
    return { x: x + (sideX - x) * eased, y: y + (special.sweepY - y) * eased };
  }

  protects(enemy) {
    return this.guard?.stage === 'shield' && this.guard.protectedIds.includes(enemy.id);
  }

  update(arena) {
    this.updateGuard(arena);
    if (this.active) {
      this.advance(arena);
    } else if (!arena.enemyShots.some(shot => shot.type !== 'regular')
      && arena.enemyShots.length < arena.level.enemyShotLimit) {
      OFFENSIVE_TYPES.filter(type => arena.time >= this.readyAt[type])
        .sort((a, b) => this.readyAt[a] - this.readyAt[b])
        .some(type => this.startNext(arena, type));
    }

    // Pausa los disparos normales para dejar espacio a los tres proyectiles del Flanqueador.
    const flankerWaiting = arena.time >= this.readyAt.flanker && arena.enemies.some(enemy => enemy.type === 'flanker');
    if (arena.phase === 'active' && !this.active && !flankerWaiting && arena.time >= this.nextOrdinaryShot) {
      this.fireOrdinaryShot(arena);
    }
  }

  updateGuard(arena) {
    const { guard } = this;
    if (!guard) {
      if (arena.time >= this.readyAt.guard) this.startNext(arena, 'guard');
      return;
    }
    const alive = arena.enemies.some(enemy => enemy.id === guard.enemyId);
    if (!alive || (guard.stage === 'shield' && arena.time >= guard.until)) {
      this.guard = null;
      this.readyAt.guard = arena.time + SPECIAL_ATTACKS.guard.cooldownMs;
    } else if (arena.time >= guard.until) {
      guard.stage = 'shield';
      guard.until = arena.time + SPECIAL_ATTACKS.guard.shieldDurationMs;
    }
  }

  startNext(arena, type) {
    // Reserve room for the whole sweep before the flanker leaves its slot.
    if (type === 'flanker' && arena.enemyShots.length + SPECIAL_ATTACKS.flanker.shotCount > arena.level.enemyShotLimit) return false;
    const candidates = arena.enemies.filter(enemy => enemy.type === type);
    const previous = this.lastEnemyIds[type] ?? -1;
    const enemy = candidates.find(candidate => candidate.id > previous) ?? candidates[0];
    if (!enemy) return false;
    this.start(arena, enemy);
    return true;
  }

  start(arena, enemy) {
    const origin = arena.enemyPosition(enemy);
    const { time, height, width, player } = arena;
    const tuning = SPECIAL_ATTACKS[enemy.type];
    const special = {
      enemyId: enemy.id,
      type: enemy.type,
      stage: 'warning',
      since: time,
      until: time + tuning.windupMs,
      targetX: player.x,
    };
    if (enemy.type === 'sniper') special.lockAt = time + tuning.trackingMs;
    if (enemy.type === 'splitter') special.splitY = Math.max(height * tuning.splitHeightRatio, origin.y + 60);
    if (enemy.type === 'bomber') special.radius = Math.max(24, Math.min(48, width * 0.09));
    if (enemy.type === 'guard') {
      const distance = candidate => Math.hypot(candidate.offsetX - enemy.offsetX, candidate.offsetY - enemy.offsetY);
      special.protectedIds = arena.enemies.filter(candidate => candidate.id !== enemy.id && !CAPSULE_CARRIERS.includes(candidate.type)
        && Math.abs(candidate.column - enemy.column) <= 1 && Math.abs(candidate.offsetY - enemy.offsetY) <= 64)
        .sort((a, b) => distance(a) - distance(b))
        .slice(0, tuning.maxProtected).map(candidate => candidate.id);
      this.guard = special;
    } else {
      this.active = special;
    }
    this.lastEnemyIds[enemy.type] = enemy.id;
    arena.emit('warning', { ...origin, type: enemy.type });
  }

  finish(time) {
    const { type } = this.active;
    this.active = null;
    this.readyAt[type] = time + SPECIAL_ATTACKS[type].cooldownMs;
    this.nextOrdinaryShot = Math.max(this.nextOrdinaryShot, time + REGULAR_SHOT_GRACE_MS);
  }

  advance(arena) {
    const special = this.active;
    const { time, player } = arena;
    const tuning = SPECIAL_ATTACKS[special.type];
    const enemy = arena.enemies.find(candidate => candidate.id === special.enemyId);
    if (!enemy && special.stage !== 'blast') {
      this.finish(time);
      return;
    }
    if (special.type === 'flanker') {
      this.advanceFlanker(arena, enemy);
      return;
    }
    if (special.type === 'sniper' && time < special.lockAt) special.targetX = player.x;
    if (time < special.until) return;

    if (special.stage !== 'warning') {
      this.finish(time);
      return;
    }

    const origin = arena.enemyPosition(enemy);
    const muzzle = { x: origin.x, y: origin.y + MUZZLE_OFFSET };
    switch (special.type) {
      case 'sniper': {
        const distance = player.y - muzzle.y;
        const vx = (special.targetX - muzzle.x) * (tuning.shotSpeed / Math.max(1, distance));
        arena.spawnEnemyShot(muzzle, vx, tuning.shotSpeed, 'sniper');
        this.finish(time);
        break;
      }
      case 'splitter':
        // Leave room for both branches when the projectile divides.
        if (arena.enemyShots.length > arena.level.enemyShotLimit - 2) return;
        arena.spawnEnemyShot(muzzle, 0, tuning.shotSpeed, 'splitter', Math.max(special.splitY, muzzle.y));
        this.finish(time);
        break;
      case 'bomber':
        special.stage = 'blast';
        special.until = time + tuning.blastDurationMs;
        arena.emit('blast', { x: special.targetX, y: player.y });
        if (time >= arena.invulnerableUntil && Math.abs(player.x - special.targetX) < special.radius + 10) arena.loseLife(false);
        break;
    }
  }

  advanceFlanker(arena, enemy) {
    const special = this.active;
    const { time, width, height } = arena;
    const tuning = SPECIAL_ATTACKS.flanker;
    if (special.stage === 'sweep' && special.shotsFired < tuning.shotCount) {
      const nextShot = special.since + tuning.sweepMs * (special.shotsFired + 1) / (tuning.shotCount + 1);
      if (time >= nextShot) {
        const { x, y } = arena.enemyPosition(enemy);
        arena.spawnEnemyShot({ x, y: y + MUZZLE_OFFSET }, 0, tuning.shotSpeed, 'flanker');
        special.shotsFired++;
      }
    }
    if (time < special.until) return;

    special.since = time;
    switch (special.stage) {
      case 'warning': {
        const { x, y } = arena.enemyPosition(enemy);
        const margin = 42;
        special.startX = x < width / 2 ? margin : width - margin;
        special.endX = width - special.startX;
        special.sweepY = Math.max(y, height * 0.58);
        special.stage = 'approach';
        special.until = time + tuning.approachMs;
        break;
      }
      case 'approach':
        special.stage = 'sweep';
        special.shotsFired = 0;
        special.until = time + tuning.sweepMs;
        break;
      case 'sweep':
        special.stage = 'return';
        special.until = time + tuning.returnMs;
        break;
      case 'return':
        this.finish(time);
        break;
    }
  }

  splitShot(arena, shot) {
    const { fragmentSpeedX, fragmentSpeedY } = SPECIAL_ATTACKS.splitter;
    arena.spawnEnemyShot({ x: shot.x - 4, y: shot.y }, -fragmentSpeedX, fragmentSpeedY, 'fragment');
    arena.spawnEnemyShot({ x: shot.x + 4, y: shot.y }, fragmentSpeedX, fragmentSpeedY, 'fragment');
  }

  fireOrdinaryShot(arena) {
    const bottom = new Map();
    for (const enemy of arena.enemies) {
      if ((bottom.get(enemy.column)?.offsetY ?? -1) < enemy.offsetY) bottom.set(enemy.column, enemy);
    }
    const shooters = [...bottom.values()];
    const origin = arena.enemyPosition(shooters[Math.floor(arena.level.random() * shooters.length)]);
    arena.spawnEnemyShot({ x: origin.x, y: origin.y + MUZZLE_OFFSET }, 0, REGULAR_SHOT_SPEED, 'regular');
    this.nextOrdinaryShot = arena.time + arena.level.shotInterval;
  }
}
