import assert from 'node:assert/strict';
import test from 'node:test';
import { createWave } from '../../src/levels.js';

const specialists = ['sniper', 'splitter', 'guard', 'raider', 'bomber'];

test('waves use a repeatable formation and repeat each introduced specialist', () => {
  for (const [wave, regular, copies, types] of [[1, 28, 2, 2], [4, 30, 2, 5], [8, 40, 3, 5]]) {
    const { enemies } = createWave(wave, 480);
    assert.deepEqual(enemies, createWave(wave, 480).enemies);
    assert.equal(enemies.filter(enemy => enemy.type === 'regular').length, regular);
    assert.deepEqual(specialists.map(type => enemies.filter(enemy => enemy.type === type).length),
      specialists.map((_, index) => index < types ? copies : 0));
  }
});

test('late waves still fit the arena and keep the speed and projectile caps', () => {
  const maximum = createWave(8, 480);
  for (let wave = 1; wave <= 1000; wave++) {
    const setup = createWave(wave, 480);
    assert.ok(setup.enemies.every(enemy => Math.abs(enemy.offsetX) < 205 && enemy.offsetY < 210));
    assert.equal(new Set(setup.enemies.map(enemy => enemy.id)).size, setup.enemies.length);
    assert.equal(setup.enemies.filter(enemy => enemy.type === 'capsule').length, Number(wave % 3 === 0));
    assert.ok(setup.speed <= maximum.speed);
    assert.ok(setup.enemyShotLimit <= maximum.enemyShotLimit);
  }
});
