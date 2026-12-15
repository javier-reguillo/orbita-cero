import { hits } from './collision.js';
import { EnemyAttacks } from './enemy-attacks.js';
import { CAPSULE_CARRIERS, createWave, FIRE_INTERVAL, MAX_LIVES } from './levels.js';
import { Mothership, MOTHERSHIP_INTERVAL, MOTHERSHIP_POINTS } from './mothership.js';

export const PIERCING_SHOTS = 3;
export const STARTING_AMMO = 40;

const PLAYER_SPEED = 245;
const AMMO_PICKUP = 25;
const RELOAD_AMMO = 10;
const RELOAD_DURATION_MS = 1500;
const FLEET_MAX_SPEED = 86;
const ENEMY_HALF_WIDTH = 13;
const ENEMY_HALF_HEIGHT = 10;
export class Arena {
  constructor(width, height, emit = () => {}, { completed = 0, score = 0 } = {}) {
    this.width = width;
    this.height = height;
    this.emit = emit;
    this.player = { x: width / 2, y: height - 46 };
    this.defenseY = height - 85;
    this.time = 0;
    this.score = score;
    this.completed = completed;
    this.checkpointScore = score;
    this.wave = completed + 1;
    this.lives = MAX_LIVES;
    this.piercingShots = 0;
    this.capsules = [];
    this.attacks = new EnemyAttacks();
    this.beginWave();
  }

  beginWave() {
    this.level = createWave(this.wave, this.width);
    this.enemies = this.level.enemies;
    this.initialEnemies = this.enemies.length;
    this.fleetX = this.width / 2;
    this.fleetY = this.level.startY;
    this.direction = 1;
    this.player.x = this.width / 2;
    this.lives = MAX_LIVES;
    this.ammo = STARTING_AMMO;
    this.reloadEndsAt = null;
    this.playerShots = [];
    this.enemyShots = [];
    this.mothership = null;
    this.invulnerableUntil = 0;
    this.phase = 'ready';
    this.phaseUntil = this.time + 850;
    this.nextPlayerShot = this.phaseUntil;
    this.attacks.reset(this.phaseUntil, this.level.shotInterval);
    this.emit('wave');
  }

  get special() {
    return this.attacks.active;
  }

  get guardAbility() {
    return this.attacks.guard;
  }

  get progress() {
    // Al reanudar, se empieza la oleada pendiente con la puntuación de la última oleada superada.
    return { completed: this.completed, score: this.checkpointScore };
  }

  get reloadProgress() {
    if (this.phase !== 'active' || this.reloadEndsAt === null) return null;
    return 1 - (this.reloadEndsAt - this.time) / RELOAD_DURATION_MS;
  }

  enemyPosition(enemy) {
    return this.attacks.position(enemy, this.fleetX + enemy.offsetX, this.fleetY + enemy.offsetY, this.time);
  }

  step(delta, input) {
    if (this.phase === 'over') return;
    this.time += delta;
    const seconds = delta / 1000;

    if (this.phase === 'clear' && this.time >= this.phaseUntil) {
      this.wave++;
      this.beginWave();
    }
    if ((this.phase === 'ready' || this.phase === 'boss-ready') && this.time >= this.phaseUntil) this.phase = 'active';
    const direction = Number(input.right) - Number(input.left);
    this.player.x = Math.max(19, Math.min(this.width - 19, this.player.x + direction * PLAYER_SPEED * seconds));
    this.updateCapsules(seconds);
    if (this.phase !== 'active') return;

    this.updatePlayerWeapons(input.fire);
    if (this.mothership) this.stepMothership(seconds);
    else this.stepFormation(seconds);
  }

  updatePlayerWeapons(firing) {
    // Account for rounding error when a timer expires on a frame boundary.
    const time = this.time + 0.000001;
    if (firing && time >= this.nextPlayerShot) this.fire();
    if (this.reloadEndsAt !== null && time >= this.reloadEndsAt) {
      this.ammo = RELOAD_AMMO;
      this.reloadEndsAt = null;
    }
  }

  stepFormation(seconds) {
    this.moveFleet(seconds);
    this.updatePlayerShots(seconds);
    if (this.enemies.length === 0) {
      if (this.wave % MOTHERSHIP_INTERVAL === 0) this.beginMothership();
      else this.completeWave();
      return;
    }
    if (this.enemies.some(enemy => this.fleetY + enemy.offsetY + ENEMY_HALF_HEIGHT >= this.defenseY)) {
      this.loseLife(true);
      return;
    }
    this.attacks.update(this);
    if (this.phase === 'active') this.updateEnemyShots(seconds);
  }

  fire() {
    if (this.ammo === 0) return;
    this.ammo--;
    if (this.ammo === 0) this.reloadEndsAt = this.time + RELOAD_DURATION_MS;
    const piercing = this.piercingShots > 0;
    if (piercing) this.piercingShots--;
    this.playerShots.push({ x: this.player.x, y: this.player.y - 14, piercing, hitIds: new Set() });
    this.nextPlayerShot = this.time + FIRE_INTERVAL;
    this.emit(piercing ? 'piercing' : 'fire', this.player);
  }

  moveFleet(seconds) {
    const cleared = 1 - this.enemies.length / this.initialEnemies;
    const speed = Math.min(FLEET_MAX_SPEED, this.level.speed + 25 * cleared ** 2);
    const move = this.direction * speed * seconds;
    const reachesEdge = this.enemies.some(enemy => {
      const nextX = this.fleetX + enemy.offsetX + move;
      return nextX < 24 || nextX > this.width - 24;
    });
    if (reachesEdge) {
      this.direction *= -1;
      this.fleetY += 15;
    } else {
      this.fleetX += move;
    }
  }

  isProtected(enemy) {
    return this.attacks.protects(enemy)
      && this.enemies.some(guard => guard.id === this.guardAbility.enemyId && !guard.destroyed);
  }

  updatePlayerShots(seconds) {
    // Check lower invaders first, in the order an upward shot crosses the fleet.
    const targets = this.enemies.map(enemy => ({ enemy, position: this.enemyPosition(enemy) }))
      .sort((a, b) => b.position.y - a.position.y);
    for (const shot of this.playerShots) {
      shot.previousY = shot.y;
      shot.y -= 430 * seconds;
      this.hitEnemies(shot, targets);
      if (this.mothership && !shot.spent) this.mothership.hit(shot, this);
    }
    this.playerShots = this.playerShots.filter(shot => !shot.spent && shot.y > -20);
    this.enemies = this.enemies.filter(enemy => !enemy.destroyed);
  }

  hitEnemies(shot, targets) {
    for (const { enemy, position } of targets) {
      if (enemy.destroyed || shot.hitIds.has(enemy.id)) continue;
      if (!hits(shot, position, ENEMY_HALF_WIDTH, ENEMY_HALF_HEIGHT)) continue;
      shot.hitIds.add(enemy.id);
      if (!shot.piercing && this.isProtected(enemy)) {
        this.emit('shield', position);
        shot.spent = true;
        return;
      }
      enemy.destroyed = true;
      this.score += enemy.type === 'regular' ? 10 : 20;
      this.emit('hit', position);
      if (CAPSULE_CARRIERS.includes(enemy.type)) this.capsules.push({ ...position, type: enemy.type });
      if (!shot.piercing) {
        shot.spent = true;
        return;
      }
    }
  }

  updateCapsules(seconds) {
    this.capsules = this.capsules.filter(capsule => {
      capsule.y += 150 * seconds;
      if (Math.abs(capsule.x - this.player.x) < 19 && Math.abs(capsule.y - this.player.y) < 19) {
        if (capsule.type === 'ammoCapsule') {
          this.ammo += AMMO_PICKUP;
          this.reloadEndsAt = null;
        } else {
          this.piercingShots = PIERCING_SHOTS;
        }
        this.emit('pickup', capsule);
        return false;
      }
      return capsule.y < this.height + 16;
    });
  }

  beginMothership() {
    this.ammo = STARTING_AMMO;
    this.reloadEndsAt = null;
    this.phase = 'boss-ready';
    this.phaseUntil = this.time + 1200;
    this.nextPlayerShot = this.phaseUntil;
    this.playerShots = [];
    this.enemyShots = [];
    this.attacks.cancel();
    this.mothership = new Mothership(this.wave, this.width, this.phaseUntil);
    this.emit('boss');
  }

  stepMothership(seconds) {
    const boss = this.mothership;
    boss.move(seconds);
    this.updatePlayerShots(seconds);
    if (boss.core.hp === 0) {
      this.score += MOTHERSHIP_POINTS;
      this.emit('boss-down', boss);
      this.mothership = null;
      this.completeWave();
      return;
    }

    boss.updateAttack(this);
    if (this.phase === 'active') this.updateEnemyShots(seconds);
  }

  spawnEnemyShot(position, vx, vy, type, splitY) {
    const reserved = Number(type === 'regular' && this.enemyShots.some(shot => shot.type === 'splitter'));
    const limit = this.mothership ? Math.max(3, this.level.enemyShotLimit) : this.level.enemyShotLimit;
    if (this.enemyShots.length >= limit - reserved) return;
    this.enemyShots.push({ ...position, vx, vy, type, splitY });
  }

  updateEnemyShots(seconds) {
    const splits = [];
    let playerHit = false;
    this.enemyShots = this.enemyShots.filter(shot => {
      shot.previousX = shot.x;
      shot.previousY = shot.y;
      shot.x += shot.vx * seconds;
      shot.y += shot.vy * seconds;
      if (shot.type === 'splitter' && shot.y >= shot.splitY) {
        splits.push(shot);
        return false;
      }
      if (this.time >= this.invulnerableUntil && hits(shot, this.player, 13, 8)) {
        playerHit = true;
        return false;
      }
      return shot.y < this.height + 16 && shot.x > -16 && shot.x < this.width + 16;
    });

    for (const shot of splits) {
      this.attacks.splitShot(this, shot);
    }
    if (playerHit) this.loseLife(false);
  }

  completeWave() {
    this.completed = this.wave;
    this.lastBonus = 50 + 25 * this.lives;
    this.score += this.lastBonus;
    this.checkpointScore = this.score;
    this.phase = 'clear';
    this.phaseUntil = this.time + 1300;
    this.attacks.cancel();
    this.playerShots = [];
    this.enemyShots = [];
    this.emit('clear');
  }

  loseLife(invasion) {
    this.lives--;
    this.invulnerableUntil = this.time + 1600;
    this.emit('damage', this.player);
    if (this.lives === 0) {
      this.phase = 'over';
      this.attacks.cancel();
      if (this.mothership) this.mothership.attack = null;
      this.emit('over');
      return;
    }

    if (invasion) {
      this.fleetX = this.width / 2;
      this.fleetY = this.level.startY;
      this.direction = 1;
      this.playerShots = [];
      this.enemyShots = [];
      this.attacks.schedule(this.time, this.level.shotInterval, 2000);
      this.emit('invasion');
    }
  }
}
