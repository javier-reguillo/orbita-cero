import { hits } from './collision.js';

export const MOTHERSHIP_INTERVAL = 5;
export const MOTHERSHIP_POINTS = 150;

export class Mothership {
  constructor(wave, width, readyAt) {
    const encounters = Math.floor(wave / MOTHERSHIP_INTERVAL);
    const growth = Math.min(4, encounters - 1);
    this.scale = 1 + growth * 0.075;
    this.width = width;
    this.x = width / 2;
    this.y = 105;
    this.direction = encounters % 2 === 0 ? -1 : 1;
    this.parts = [
      { id: 'left-generator', offsetX: -39, offsetY: 7, halfWidth: 10, halfHeight: 8, maxHp: 3 + Math.floor(growth / 2) },
      { id: 'right-generator', offsetX: 39, offsetY: 7, halfWidth: 10, halfHeight: 8, maxHp: 3 + Math.floor(growth / 2) },
      { id: 'core', offsetX: 0, offsetY: 8, halfWidth: 14, halfHeight: 12, maxHp: 9 + growth * 2 },
    ];
    for (const part of this.parts) part.hp = part.maxHp;
    this.attack = null;
    this.attackNumber = 0;
    this.nextAttack = readyAt + 650;
  }

  get generators() {
    return this.parts.filter(part => part.id !== 'core' && part.hp > 0);
  }

  get core() {
    return this.parts.find(part => part.id === 'core');
  }

  position(part) {
    return { x: this.x + part.offsetX * this.scale, y: this.y + part.offsetY * this.scale };
  }

  move(seconds) {
    const margin = 65 * this.scale + 24;
    this.x += this.direction * 32 * seconds;
    if (this.x < margin || this.x > this.width - margin) {
      this.x = Math.min(this.width - margin, Math.max(margin, this.x));
      this.direction *= -1;
    }
  }

  hit(shot, arena) {
    for (const part of this.parts) {
      if (part.hp === 0 || shot.hitIds.has(part.id)) continue;
      const position = this.position(part);
      if (!hits(shot, position, part.halfWidth * this.scale, part.halfHeight * this.scale)) continue;
      shot.hitIds.add(part.id);
      if (part.id === 'core' && this.generators.length) {
        arena.emit('shield', position);
        shot.spent = true;
        return;
      }
      part.hp--;
      arena.emit(part.hp === 0 ? 'boss-part' : 'hit', position);
      if (!shot.piercing) {
        shot.spent = true;
        return;
      }
    }
  }

  updateAttack(arena) {
    if (this.attack && arena.time >= this.attack.until) this.resolveAttack(arena);
    else if (!this.attack && arena.time >= this.nextAttack && arena.enemyShots.length === 0) {
      this.startAttack(arena.time, arena.player.x);
      arena.emit('boss-warning');
    }
  }

  resolveAttack(arena) {
    const attack = this.attack;
    const { time, player } = arena;
    if (attack.fired) {
      this.finishAttack(time);
      return;
    }
    if (attack.type === 'volley') {
      for (const [index, target] of attack.targets.entries()) {
        const origin = this.volleyOrigin(index);
        const speedY = 176;
        const speedX = (target - origin.x) * speedY / (player.y - origin.y);
        arena.spawnEnemyShot(origin, speedX, speedY, 'boss');
      }
      this.finishAttack(time);
      return;
    }

    attack.fired = true;
    attack.until = time + 280;
    for (const target of attack.targets) arena.emit('blast', { x: target, y: player.y });
    if (time >= arena.invulnerableUntil && attack.targets.some(target => Math.abs(player.x - target) < attack.radius + 10)) {
      arena.loseLife(false);
    }
  }

  startAttack(time, playerX) {
    const pulse = this.generators.length === 0 && this.attackNumber % 2 === 1;
    const laneWidth = this.width / 5;
    const playerLane = Math.min(4, Math.floor(playerX / laneWidth));
    const lanes = pulse ? [playerLane, (playerLane + 2) % 5]
      : [this.attackNumber % 5, (this.attackNumber + 2) % 5, (this.attackNumber + 4) % 5].sort((a, b) => a - b);
    this.attack = {
      type: pulse ? 'pulse' : 'volley',
      targets: lanes.map(lane => laneWidth * (lane + 0.5)),
      radius: laneWidth * 0.31,
      since: time,
      until: time + (pulse ? 1500 : 1100),
      fired: false,
    };
    this.attackNumber++;
  }

  volleyOrigin(index) {
    return { x: this.x + (index - 1) * 39 * this.scale, y: this.y + 17 * this.scale };
  }

  finishAttack(time) {
    this.attack = null;
    this.nextAttack = time + 2250;
  }
}
