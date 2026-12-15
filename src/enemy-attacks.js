const FIRST_SPECIAL_DELAY_MS = 1900;
const DEFAULT_SPECIAL_COOLDOWN_MS = 2050;
const REGULAR_SHOT_GRACE_MS = 600;
const REGULAR_SHOT_SPEED = 154;
const MUZZLE_OFFSET = 13;

const SPECIAL_ATTACKS = {
  sniper: { windupMs: 900, trackingMs: 400, shotSpeed: 245 },
  splitter: { windupMs: 1050, shotSpeed: 145, splitHeightRatio: 0.6, fragmentSpeedX: 66, fragmentSpeedY: 150 },
  guard: { windupMs: 350, shieldDurationMs: 1750, cooldownMs: 1150, maxProtected: 3 },
  raider: { windupMs: 600, diveMs: 550, returnMs: 500, shotSpeed: 158 },
  bomber: { windupMs: 1650, blastDurationMs: 250 },
};

export class EnemyAttacks {
  reset(readyAt, shotInterval) {
    this.turn = 0;
    this.schedule(readyAt, shotInterval, FIRST_SPECIAL_DELAY_MS);
  }

  schedule(time, shotInterval, specialDelay) {
    this.cancel();
    this.nextOrdinaryShot = time + shotInterval;
    this.nextSpecial = time + specialDelay;
  }

  cancel() {
    this.active = null;
  }

  position(enemy, x, y, time) {
    const special = this.active;
    if (special?.enemyId !== enemy.id || special.type !== 'raider' || special.stage === 'warning') return { x, y };

    const progress = Math.min(1, (time - special.since) / (special.until - special.since));
    const travel = special.stage === 'return' ? 1 - progress : progress;
    const eased = travel * travel * (3 - 2 * travel);
    return { x: x + (special.targetX - x) * eased, y: y + (special.diveY - y) * eased };
  }

  protects(enemy) {
    return this.active?.type === 'guard' && this.active.stage === 'shield'
      && this.active.protectedIds.includes(enemy.id);
  }

  update(arena) {
    if (this.active) {
      this.advance(arena);
    } else if (arena.time >= this.nextSpecial && !arena.enemyShots.some(shot => shot.type !== 'regular')
      && arena.enemyShots.length < arena.level.enemyShotLimit) {
      this.choose(arena);
    }

    if (arena.phase === 'active' && !this.active && arena.time >= this.nextOrdinaryShot) {
      this.fireOrdinaryShot(arena);
    }
  }

  choose(arena) {
    const guards = arena.enemies.filter(enemy => enemy.type === 'guard');
    const attackers = arena.enemies.filter(enemy => enemy.type !== 'guard' && SPECIAL_ATTACKS[enemy.type]);
    const alternating = guards.length > 0 && attackers.length > 0;
    const takeGuardTurn = guards.length > 0 && (!alternating || this.turn % 2 === 1);
    const specialists = takeGuardTurn ? guards : attackers;
    if (!specialists.length) return;

    const groupTurn = alternating ? Math.floor(this.turn / 2) : this.turn;
    this.turn++;
    this.start(arena, specialists[groupTurn % specialists.length]);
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
    if (enemy.type === 'raider') special.diveY = Math.max(origin.y, height - 172);
    if (enemy.type === 'bomber') special.radius = Math.max(24, Math.min(48, width * 0.09));
    if (enemy.type === 'guard') {
      const distance = candidate => Math.hypot(candidate.offsetX - enemy.offsetX, candidate.offsetY - enemy.offsetY);
      special.protectedIds = arena.enemies.filter(candidate => candidate.id !== enemy.id && candidate.type !== 'capsule'
        && Math.abs(candidate.column - enemy.column) <= 1 && Math.abs(candidate.offsetY - enemy.offsetY) <= 64)
        .sort((a, b) => distance(a) - distance(b))
        .slice(0, tuning.maxProtected).map(candidate => candidate.id);
    }
    this.active = special;
    arena.emit('warning', { ...origin, type: enemy.type });
  }

  finish(time) {
    const { cooldownMs = DEFAULT_SPECIAL_COOLDOWN_MS } = SPECIAL_ATTACKS[this.active.type];
    this.cancel();
    this.nextSpecial = time + cooldownMs;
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
    if (special.type === 'sniper' && time < special.lockAt) special.targetX = player.x;
    if (time < special.until) return;

    if (special.stage === 'dive') {
      arena.spawnEnemyShot({ x: special.targetX, y: special.diveY + MUZZLE_OFFSET }, 0, tuning.shotSpeed, 'raider');
      special.stage = 'return';
      special.since = time;
      special.until = time + tuning.returnMs;
      return;
    }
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
      case 'guard':
        special.stage = 'shield';
        special.until = time + tuning.shieldDurationMs;
        break;
      case 'raider':
        special.stage = 'dive';
        special.since = time;
        special.until = time + tuning.diveMs;
        break;
      case 'bomber':
        special.stage = 'blast';
        special.until = time + tuning.blastDurationMs;
        arena.emit('blast', { x: special.targetX, y: player.y });
        if (time >= arena.invulnerableUntil && Math.abs(player.x - special.targetX) < special.radius + 10) arena.loseLife(false);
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
