import { expect, test } from '@playwright/test';

test('keeps keyboard controls after switching sound and pauses the simulation', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await observeArena(page);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.locator('#game-status')).toHaveText('En partida');
  await expect(page.locator('#hud-ammo')).toHaveText('40');

  const sound = page.getByRole('button', { name: /^Sonido/ });
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#game')).toBeFocused();

  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.testArena.player.x)).toBeGreaterThan(265);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('Space');
  await expect.poll(() => page.evaluate(() => window.testArena.playerShots.length)).toBeGreaterThan(1);
  await page.keyboard.up('Space');
  await expect.poll(async () => Number(await page.locator('#hud-ammo').textContent())).toBeLessThan(40);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Pausa', exact: true })).toBeVisible();
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await expect(sound).toBeFocused();
  const pausedTime = await page.evaluate(() => window.testArena.time);
  await page.keyboard.down('ArrowLeft');
  const nextFrameTime = await page.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.testArena.time)));
  }));
  expect(nextFrameTime).toBe(pausedTime);
  await page.keyboard.up('ArrowLeft');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect.poll(() => page.evaluate(() => window.testArena.time)).toBeGreaterThan(pausedTime);
  expect(errors).toEqual([]);
});

test('shows the automatic reload and restores ten rounds when it finishes', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await observeArena(page);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.locator('#game-status')).toHaveText('En partida');

  await page.evaluate(() => { window.testArena.ammo = 1; });
  await page.keyboard.down('Space');
  await expect(page.locator('#game-status')).toHaveText('Recargando');
  await page.keyboard.up('Space');
  await expect(page.locator('#hud-ammo')).toHaveText('0');
  await expect(page.locator('#hud-ammo')).toHaveText('10');
  await expect(page.locator('#game-status')).toHaveText('En partida');
  expect(errors).toEqual([]);
});

test('saves a qualifying run and shows the record after reloading', async ({ page }) => {
  await openScoreForm(page);
  await expect(page.getByText('Oleadas completadas: 1')).toBeVisible();
  await page.getByLabel('Iniciales').fill('JAV');
  await page.getByRole('button', { name: 'Guardar marca' }).click();
  await expect(page.getByRole('row', { name: /JAV.*000125/ })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Top 10 local' }).click();
  await expect(page.getByRole('row', { name: /JAV.*000125/ })).toBeVisible();
});

test('saves from pause and resumes the same checkpoint and points after reloading', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reanudar partida' })).toBeHidden();
  await observeArena(page);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.locator('#game-status')).toHaveText('En partida');
  await page.evaluate(() => {
    window.testArena.score = 240;
    window.testArena.enemies = [];
  });
  await expect(page.locator('#hud-wave')).toHaveText('02');
  await expect(page.locator('#game-status')).toHaveText('En partida');
  await page.evaluate(() => {
    window.testArena.score += 20;
    window.testArena.loseLife(false);
  });
  await expect(page.locator('#hud-score')).toHaveText('000385');
  await expect(page.locator('#hud-ammo')).toHaveText('40');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Guardar progreso' }).click();
  await expect(page.locator('#progress-feedback')).toHaveText('Progreso guardado. Oleada 2 · 365 puntos.');
  await page.getByRole('button', { name: 'Salir al menú' }).click();
  await expect(page.getByRole('button', { name: 'Reanudar partida' })).toBeVisible();

  await page.reload();
  await expect(page.locator('#saved-progress')).toHaveText('Oleada 2 · 365 puntos guardados');
  await page.getByRole('button', { name: 'Reanudar partida' }).click();
  await expect(page.locator('#hud-wave')).toHaveText('02');
  await expect(page.locator('#hud-score')).toHaveText('000365');
  await expect(page.locator('#hud-lives')).toHaveAttribute('aria-label', '3 vidas');
});

test('stays on the results screen if the record falls out of the top ten', async ({ page }) => {
  await openScoreForm(page);
  await page.evaluate(() => {
    const scores = Array.from({ length: 10 }, (_, index) => ({
      initials: `N${index}`, score: 200 + index, completed: 1, savedAt: index,
    }));
    localStorage.setItem('orbita-cero.leaderboard.v1', JSON.stringify(scores));
  });
  await page.getByLabel('Iniciales').fill('JAV');
  await page.getByRole('button', { name: 'Guardar marca' }).click();
  await expect(page.getByRole('alert')).toHaveText('La marca ya no entra en el top 10 local.');
  await expect(page.getByRole('heading', { name: 'Fin de partida' })).toBeVisible();
  await expect(page.getByLabel('Iniciales')).toHaveValue('JAV');
});

test('reports a storage error and allows retrying the same record', async ({ page }) => {
  await openScoreForm(page);
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'orbita-cero.leaderboard.v1') throw new DOMException('Storage full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
    window.restoreScoreWrites = () => { Storage.prototype.setItem = setItem; };
  });
  await page.getByLabel('Iniciales').fill('JAV');
  await page.getByRole('button', { name: 'Guardar marca' }).click();
  await expect(page.getByRole('alert')).toHaveText('No se pudo guardar la marca en este navegador.');
  await expect(page.getByRole('heading', { name: 'Fin de partida' })).toBeVisible();

  await page.evaluate(() => window.restoreScoreWrites());
  await page.getByRole('button', { name: 'Guardar marca' }).click();
  await expect(page.getByRole('row', { name: /JAV.*000125/ })).toBeVisible();
});

test('keeps animating during all five enemy warnings in wave five', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await observeArena(page);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.locator('#game-status')).toHaveText('En partida');

  const warnings = [
    ['sniper', 'Francotirador'], ['splitter', 'Bifurcador'], ['guard', 'Protector'],
    ['flanker', 'Flanqueador'], ['bomber', 'Bombardero'],
  ];
  for (const [type, name] of warnings) {
    await test.step(name, async () => {
      const { time, until } = await page.evaluate(enemyType => {
        const arena = window.testArena;
        arena.wave = 5;
        arena.beginWave();
        arena.phase = 'active';
        arena.attacks.start(arena, arena.enemies.find(enemy => enemy.type === enemyType));
        return { time: arena.time, until: (arena.special ?? arena.guardAbility).until };
      }, type);
      await expect(page.getByRole('status')).toContainText(name);
      await expect.poll(async () => {
        const timeNow = await page.evaluate(() => window.testArena.time);
        return errors[0] ?? (timeNow > time + 90);
      }, { timeout: 2000 }).toBe(true);
      await expect.poll(async () => {
        const timeNow = await page.evaluate(() => window.testArena.time);
        return errors[0] ?? (timeNow > until + 100);
      }, { timeout: 3500 }).toBe(true);
      if (type === 'flanker') {
        await expect.poll(() => page.evaluate(() => window.testArena.special?.shotsFired), { timeout: 4000 }).toBe(3);
      }
    });
  }
  expect(errors).toEqual([]);
});

test('shows the mothership warnings and advances after defeating it', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await observeArena(page);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.locator('#game-status')).toHaveText('En partida');

  await page.evaluate(() => {
    const arena = window.testArena;
    arena.wave = 5;
    arena.ammo = 0;
    arena.enemies = [];
  });
  await expect(page.locator('#special-count')).toContainText('Generadores activos: 2');
  await expect(page.locator('#hud-ammo')).toHaveText('40');
  await expect(page.getByRole('status')).toContainText('Ráfaga de la nodriza');

  await page.evaluate(() => {
    const arena = window.testArena;
    arena.mothership.generators.forEach(part => { part.hp = 0; });
    arena.mothership.attack = null;
    arena.mothership.nextAttack = arena.time;
    arena.enemyShots = [];
  });
  await expect(page.getByRole('status')).toContainText('Pulso de la nodriza');
  await page.evaluate(() => { window.testArena.mothership.core.hp = 0; });
  await expect(page.locator('#hud-wave')).toHaveText('06');
  await expect(page.locator('#hud-lives')).toHaveAttribute('aria-label', '3 vidas');
  expect(errors).toEqual([]);
});

async function observeArena(page) {
  await page.evaluate(async () => {
    const { name: moduleUrl } = performance.getEntriesByType('resource')
      .find(entry => new URL(entry.name).pathname === '/src/arena.js');
    const { Arena } = await import(moduleUrl);
    const step = Arena.prototype.step;
    Arena.prototype.step = function (...args) {
      window.testArena = this;
      return step.apply(this, args);
    };
  });
}

async function openScoreForm(page) {
  await page.goto('/');
  await expect(page.locator('#game canvas')).toBeVisible();
  await observeArena(page);
  await page.getByRole('button', { name: 'Jugar', exact: true }).click();
  await expect(page.locator('#game-status')).toHaveText('En partida');

  // Jump to the end of a run instead of relying on a long playthrough to lose three lives.
  await page.evaluate(() => {
    const arena = window.testArena;
    arena.enemies = [];
    arena.step(1000 / 60, { left: false, right: false, fire: false });
    for (let life = 0; life < 3; life++) arena.loseLife(false);
  });
  await expect(page.getByRole('heading', { name: 'Fin de partida' })).toBeVisible();
}
