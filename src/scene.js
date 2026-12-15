import Phaser from 'phaser';
import { randomFrom } from './levels.js';

import { drawMothershipWarning, drawSpecialWarning } from './attack-art.js';
import { AMBER, BOSS, CYAN, ENEMY_COLORS, ORANGE, VIOLET, alien, diamond, drawMothership, ship } from './ship-art.js';

const STEP = 1000 / 60;
const menuFormation = [
  '....#####....',
  '..#########..',
  '.###########.',
  '#############',
  '##...###...##',
  '.##...#...##.',
  '.###..#..###.',
  '..#########..',
  '...##...##...',
  '....#####....',
  '.....###.....',
];

function beam(g, x, y, color, length) {
  g.fillStyle(color, 0.17).fillRoundedRect(x - 5, y - length / 2 - 3, 10, length + 6, 5);
  g.fillStyle(color, 1).fillRoundedRect(x - 2, y - length / 2, 4, length, 2);
}

function drawReload(g, x, y, progress) {
  const width = 30;
  const left = x - width / 2;
  const top = y + 25;
  g.fillStyle(0x10273b).fillRoundedRect(left - 3, top - 3, width + 6, 10, 3);
  g.lineStyle(1, CYAN, 0.65).strokeRoundedRect(left - 3, top - 3, width + 6, 10, 3);
  g.fillStyle(CYAN).fillRect(left, top, width * Math.max(0, progress), 4);
}

export class GameScene extends Phaser.Scene {
  constructor(controller) {
    super('arena');
    this.controller = controller;
    this.particles = [];
    this.accumulator = 0;
    this.displayTime = 0;
  }

  create() {
    this.background = this.add.graphics();
    this.objects = this.add.graphics();
    this.message = this.add.text(this.scale.width / 2, this.scale.height * 0.61, '', {
      fontFamily: 'Consolas, monospace', fontStyle: 'bold', fontSize: '22px', color: '#eafaff',
      stroke: '#070b17', strokeThickness: 6, align: 'center',
    }).setOrigin(0.5);
    this.drawBackground();
    this.controller.ready(this);
  }

  resetFrameState() {
    this.accumulator = 0;
    this.particles = [];
  }

  drawBackground() {
    const g = this.background;
    const { width, height } = this.scale;
    const random = randomFrom(742);
    g.fillStyle(0x070d21).fillRect(0, 0, width, height);
    for (let index = 0; index < 70; index++) {
      const x = random() * width;
      const y = random() * height;
      const opacity = 0.15 + random() * 0.45;
      g.fillStyle(index % 5 === 0 ? 0x63bfff : 0x9caee7, opacity).fillCircle(x, y, index % 8 === 0 ? 1.4 : 0.7);
    }
    const horizon = height * 0.71;
    g.lineStyle(1, 0x355d9c, 0.19);
    for (let index = -7; index <= 7; index++) {
      g.lineBetween(width / 2 + index * 13, horizon, width / 2 + index * 102, height);
    }
    for (let index = 0; index < 9; index++) {
      const y = horizon + ((index / 8) ** 2) * (height - horizon);
      g.lineBetween(0, y, width, y);
    }
    g.lineStyle(1, 0x5888d3, 0.2).strokeCircle(width / 2, height * 0.36, width * 0.35);
    g.lineStyle(1, 0x5888d3, 0.11).strokeCircle(width / 2, height * 0.36, width * 0.41);
    g.lineStyle(1, CYAN, 0.12).lineBetween(18, height - 85, width - 18, height - 85);
    for (const x of [18, width - 18]) {
      for (const y of [16, height - 16]) {
        g.lineStyle(1, CYAN, 0.48).lineBetween(x, y, x + (x < width / 2 ? 11 : -11), y);
      }
    }
  }

  addEffect(event, position) {
    if (!position) return;
    const color = event === 'pickup' ? ENEMY_COLORS[position.type]
      : { hit: VIOLET, shield: 0x69ffd5, damage: ORANGE, blast: ENEMY_COLORS.bomber, 'boss-part': AMBER, 'boss-down': BOSS }[event];
    if (!color) return;
    const count = event === 'boss-down' ? 24 : 9;
    for (let index = 0; index < count; index++) {
      const angle = index * Math.PI * 2 / count;
      const speed = (event === 'boss-down' ? 75 : 25) + (index % 3) * 24;
      this.particles.push({ x: position.x, y: position.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, color, life: 360 });
    }
  }

  update(_, delta) {
    // La simulación avanza en pasos fijos y limita el tiempo que recupera tras un fotograma lento.
    const elapsed = Math.min(delta, 80);
    const { arena, paused, input } = this.controller;
    if (paused) return;
    this.displayTime += elapsed;
    if (arena) {
      this.accumulator += elapsed;
      while (this.accumulator >= STEP) {
        arena.step(STEP, input);
        this.accumulator -= STEP;
      }
      this.controller.sync();
      this.drawArena(arena);
    } else {
      this.accumulator = 0;
      this.drawAttract();
    }
    this.drawEffects(elapsed);
  }

  drawAttract() {
    const g = this.objects.clear();
    const { width, height } = this.scale;
    const offset = this.controller.reducedMotion ? 0 : Math.sin(this.displayTime / 1100) * 18;
    for (const [row, line] of menuFormation.entries()) {
      const center = (line.length - 1) / 2;
      for (let column = 0; column < line.length; column++) {
        if (line[column] !== '#') continue;
        alien(g, width / 2 + (column - center) * 30 + offset, height * 0.19 + row * 26, 'regular', 0.88);
      }
    }
    ship(g, width / 2, height - 46, 1);
    this.message.setText('');
  }

  drawArena(arena) {
    const g = this.objects.clear();
    drawSpecialWarning(g, arena, arena.guardAbility);
    drawSpecialWarning(g, arena, arena.special);
    if (arena.mothership) {
      drawMothershipWarning(g, arena);
      drawMothership(g, arena.mothership);
    }
    for (const enemy of arena.enemies) {
      const { x, y } = arena.enemyPosition(enemy);
      if (arena.isProtected(enemy)) g.lineStyle(1, 0x69ffd5, 0.8).strokeCircle(x, y, 17);
      alien(g, x, y, enemy.type);
    }
    for (const shot of arena.playerShots) beam(g, shot.x, shot.y, shot.piercing ? AMBER : CYAN, shot.piercing ? 22 : 14);
    for (const shot of arena.enemyShots) {
      if (shot.type === 'splitter') {
        diamond(g, shot.x, shot.y, 7, ORANGE);
      } else {
        beam(g, shot.x, shot.y, ENEMY_COLORS[shot.type] ?? ORANGE, shot.type === 'sniper' ? 19 : 12);
      }
    }
    for (const capsule of arena.capsules) {
      const { x, y, type } = capsule;
      const color = ENEMY_COLORS[type];
      g.fillStyle(color, 0.18).fillCircle(x, y, 13);
      diamond(g, x, y, 7, color);
      if (type === 'ammoCapsule') {
        g.fillStyle(0x144666).fillRect(x - 4, y - 1, 8, 2).fillRect(x - 1, y - 4, 2, 8);
      } else {
        diamond(g, x, y, 3, 0xfffae7);
      }
    }
    if (arena.lives > 0) {
      const { x, y } = arena.player;
      const recovering = arena.time < arena.invulnerableUntil;
      ship(g, x, y, recovering ? 0.46 : 1);
      if (recovering) g.lineStyle(1, CYAN, 0.7).strokeCircle(x, y, 22);
      const progress = arena.reloadProgress;
      if (progress !== null) drawReload(g, x, y, progress);
    }
    let message = '';
    if (arena.phase === 'ready') message = `OLEADA ${arena.wave}`;
    if (arena.phase === 'boss-ready') message = 'NAVE NODRIZA';
    if (arena.phase === 'clear') message = `OLEADA SUPERADA\n+${arena.lastBonus} PUNTOS`;
    if (arena.phase === 'over') message = 'FIN DE PARTIDA';
    if (this.message.text !== message) this.message.setText(message);
  }

  drawEffects(elapsed) {
    const seconds = elapsed / 1000;
    this.particles = this.particles.filter(particle => {
      particle.life -= elapsed;
      if (particle.life <= 0) return false;
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      this.objects.fillStyle(particle.color, particle.life / 360).fillCircle(particle.x, particle.y, 1.8);
      return true;
    });
  }
}
