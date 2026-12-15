import assert from 'node:assert/strict';
import test from 'node:test';
import { Arena } from '../../src/arena.js';

const frame = 1000 / 60;
const idle = { left: false, right: false, fire: false };

function begin(arena, wave = 1) {
  arena.wave = wave;
  arena.beginWave();
  advanceUntil(arena, () => arena.phase === 'active');
}

function advanceUntil(arena, condition, milliseconds = 16000) {
  const limit = arena.time + milliseconds;
  while (!condition() && arena.time < limit) arena.step(frame, idle);
  assert.ok(condition(), `State not reached within ${milliseconds} ms`);
}

test('holding fire launches every 250 ms and a capsule equips three piercing shots', () => {
  const shots = [];
  const arena = new Arena(480, 640, event => {
    if (event === 'fire' || event === 'piercing') shots.push({ event, time: arena.time });
  });
  begin(arena);
  arena.capsules.push({ ...arena.player });
  arena.step(frame, idle);
  assert.equal(arena.ammo, 3);

  for (let tick = 0; tick < 60; tick++) arena.step(frame, { ...idle, fire: true });

  assert.deepEqual(shots.map(shot => shot.event), ['piercing', 'piercing', 'piercing', 'fire']);
  assert.ok(shots.slice(1).every((shot, index) => Math.abs(shot.time - shots[index].time - 250) < 0.000001));
  assert.ok(arena.playerShots.length > 1);
  assert.equal(arena.ammo, 0);
});

test('an invasion costs a life, and clearing the wave rewards the surviving lives', () => {
  const arena = new Arena(480, 640);
  begin(arena);
  arena.enemies = arena.enemies.slice(0, 3);
  const survivors = arena.enemies.map(enemy => enemy.id);
  arena.fleetY = arena.defenseY;
  arena.step(frame, idle);

  assert.equal(arena.lives, 2);
  assert.deepEqual(arena.enemies.map(enemy => enemy.id), survivors);
  assert.equal(arena.fleetY, arena.level.startY);
  arena.enemies = [];
  arena.step(frame, idle);
  assert.equal(arena.score, 100);
  assert.equal(arena.completed, 1);
  advanceUntil(arena, () => arena.wave === 2);
  assert.equal(arena.lives, 3);
});

test('resuming a checkpoint restores only the completed wave and its score', () => {
  const arena = new Arena(480, 640, undefined, { completed: 4, score: 1200 });
  advanceUntil(arena, () => arena.phase === 'active');
  assert.equal(arena.wave, 5);
  assert.equal(arena.score, 1200);
  assert.equal(arena.lives, 3);
  assert.equal(arena.ammo, 0);

  arena.score += 20;
  arena.enemies = [];
  arena.step(frame, idle);
  assert.equal(arena.phase, 'boss-ready');
  assert.deepEqual(arena.progress, { completed: 4, score: 1200 });

  advanceUntil(arena, () => arena.phase === 'active');
  arena.mothership.core.hp = 0;
  arena.step(frame, idle);
  assert.deepEqual(arena.progress, { completed: 5, score: 1495 });
});

test('the sniper tracks before locking and launches at 900 ms', () => {
  const arena = new Arena(480, 640);
  begin(arena);
  arena.enemies = [arena.enemies.find(enemy => enemy.type === 'sniper')];
  advanceUntil(arena, () => arena.special?.type === 'sniper');
  const attack = arena.special;
  assert.equal(attack.lockAt - attack.since, 400);
  assert.equal(attack.until - attack.since, 900);

  arena.player.x = 110;
  arena.step(frame, idle);
  advanceUntil(arena, () => arena.time >= attack.lockAt);
  arena.player.x = 370;
  advanceUntil(arena, () => arena.enemyShots.some(shot => shot.type === 'sniper'));
  const shot = arena.enemyShots.find(projectile => projectile.type === 'sniper');
  assert.equal(attack.targetX, 110);
  assert.ok(Math.abs(shot.x + (arena.player.y - shot.y) * shot.vx / shot.vy - 110) < 0.001);
});

test('the splitter leaves room for both fragments under the first wave cap', () => {
  const arena = new Arena(480, 640);
  begin(arena);
  arena.enemies = [arena.enemies.find(enemy => enemy.type === 'splitter')];
  advanceUntil(arena, () => arena.special?.type === 'splitter');
  arena.spawnEnemyShot({ x: 25, y: 170 }, 0, 100, 'regular');
  advanceUntil(arena, () => arena.time >= arena.special.until);
  assert.equal(arena.special.type, 'splitter');
  assert.equal(arena.enemyShots.length, 1);

  arena.enemyShots[0].y = arena.height + 15;
  advanceUntil(arena, () => arena.enemyShots.some(shot => shot.type === 'splitter'));
  advanceUntil(arena, () => arena.enemyShots.some(shot => shot.type === 'fragment'));
  assert.deepEqual(arena.enemyShots.map(shot => shot.vx), [-66, 66]);
});

test('protectors alternate with attackers and drop their shields when destroyed', () => {
  const arena = new Arena(480, 640);
  begin(arena, 2);
  advanceUntil(arena, () => Boolean(arena.special));
  const firstAttack = arena.special;
  assert.notEqual(firstAttack.type, 'guard');
  advanceUntil(arena, () => arena.special?.type === 'guard');
  const guard = arena.special;
  const protectedEnemy = arena.enemies.find(enemy => guard.protectedIds.includes(enemy.id));
  assert.equal(guard.until - guard.since, 350);
  assert.ok(protectedEnemy);
  assert.equal(arena.isProtected(protectedEnemy), false);
  advanceUntil(arena, () => guard.stage === 'shield');
  assert.equal(arena.isProtected(protectedEnemy), true);

  arena.enemies = arena.enemies.filter(enemy => enemy.id !== guard.enemyId);
  arena.step(frame, idle);
  assert.equal(arena.isProtected(protectedEnemy), false);
  advanceUntil(arena, () => Boolean(arena.special));
  assert.notEqual(arena.special.type, 'guard');
});

test('the raider leaves its slot, fires at the bottom of its dive and returns', () => {
  const arena = new Arena(480, 640);
  begin(arena, 3);
  const raider = arena.enemies.find(enemy => enemy.type === 'raider');
  arena.enemies = [raider];
  advanceUntil(arena, () => arena.special?.stage === 'dive');
  const attack = arena.special;
  assert.equal(attack.until - attack.since, 550);
  advanceUntil(arena, () => arena.enemyPosition(raider).y > arena.fleetY + raider.offsetY + 40);
  advanceUntil(arena, () => attack.stage === 'return');
  assert.ok(arena.enemyShots.some(shot => shot.type === 'raider'));
  advanceUntil(arena, () => arena.special === null);
  assert.equal(arena.enemyPosition(raider).y, arena.fleetY + raider.offsetY);
});

test('the bomber hits once inside its marked area and can be dodged', () => {
  for (const dodge of [false, true]) {
    const arena = new Arena(480, 640);
    begin(arena, 4);
    arena.enemies = [arena.enemies.find(enemy => enemy.type === 'bomber')];
    advanceUntil(arena, () => arena.special?.type === 'bomber');
    if (dodge) arena.player.x = 35;
    advanceUntil(arena, () => arena.special?.stage === 'blast');
    assert.equal(arena.lives, dodge ? 3 : 2);
    arena.step(frame, idle);
    assert.equal(arena.lives, dodge ? 3 : 2);
  }
});

test('the mothership shields its core, fires both attacks, and completes the fifth wave', () => {
  const arena = new Arena(480, 640);
  begin(arena, 5);
  arena.lives = 2;
  arena.enemies = [];
  arena.step(frame, idle);
  const boss = arena.mothership;
  assert.equal(arena.phase, 'boss-ready');
  assert.equal(arena.lives, 2);
  assert.equal(arena.completed, 0);

  advanceUntil(arena, () => arena.phase === 'active');
  function hit(part) {
    const position = boss.position(part);
    arena.playerShots.push({ x: position.x, y: position.y + 5, hitIds: new Set(), piercing: true });
    arena.step(frame, idle);
    arena.playerShots = [];
  }
  hit(boss.core);
  assert.equal(boss.core.hp, boss.core.maxHp);
  arena.player.x = 145;
  advanceUntil(arena, () => boss.attack?.type === 'volley');
  advanceUntil(arena, () => arena.enemyShots.length > 0);
  assert.equal(arena.enemyShots.length, 3);
  for (const generator of boss.generators) {
    for (let shot = generator.hp; shot > 0; shot--) hit(generator);
    assert.equal(generator.hp, 0);
  }

  advanceUntil(arena, () => boss.attack?.type === 'pulse');
  arena.player.x = boss.attack.targets[0];
  advanceUntil(arena, () => boss.attack?.fired);
  assert.equal(arena.lives, 1);
  for (let shot = boss.core.hp; shot > 0; shot--) hit(boss.core);
  assert.equal(arena.completed, 5);
  assert.equal(arena.score, 225);
  advanceUntil(arena, () => arena.wave === 6);
  assert.equal(arena.lives, 3);
  assert.equal(arena.mothership, null);
});
