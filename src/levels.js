export const MAX_LIVES = 3;
export const FIRE_INTERVAL = 250;
export const CAPSULE_CARRIERS = ['capsule', 'ammoCapsule'];
const SPECIAL_TYPES = ['sniper', 'splitter', 'guard', 'flanker', 'bomber'];
const AMMO_CARRIER_INCREASE_INTERVAL = 5;
const MAX_AMMO_CARRIERS = 3;

export function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function createWave(number, width) {
  // El número de oleada se usa como semilla para reproducir la misma formación.
  const random = randomFrom(number);
  const progress = Math.min(1, (number - 1) / 7);
  const pressure = 1 - (1 - progress) ** 2;
  const columns = 8 + Math.min(2, Math.floor((number - 1) / 2));
  const rows = 4 + Math.min(2, Math.floor((number - 1) / 3));
  const layout = (number - 1) % 4;
  const spacing = Math.min(40, (width - 100) / columns);
  const copiesPerType = number >= 8 ? 6 : 4;
  const availableTypes = SPECIAL_TYPES.slice(0, Math.min(SPECIAL_TYPES.length, number + 1));
  const enemies = [];

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const center = (columns - 1) / 2;
      if (layout === 1 && row === 0 && Math.abs(column - center) > center - 1) continue;
      if (layout === 2 && column === Math.floor(center) && row !== 0) continue;
      if (layout === 3 && row === rows - 1 && column % 2 === 0) continue;

      const offsetX = (column - center) * spacing + (layout === 3 && row % 2 ? spacing / 3 : 0);
      const offsetY = row * 30 + (layout === 1 ? Math.abs(column - center) * 5 : 0);
      enemies.push({ id: enemies.length, column, offsetX, offsetY, type: 'regular' });
    }
  }

  const columnsFromFront = Array.from({ length: columns }, (_, column) => enemies
    .filter(enemy => enemy.column === column).reverse());
  for (let copy = 0; copy < copiesPerType; copy++) {
    const slots = columnsFromFront.map(column => column[copy]).filter(enemy => enemy?.type === 'regular');
    for (let index = 0; index < availableTypes.length; index++) {
      const availableSlots = slots.length ? slots : enemies.filter(enemy => enemy.type === 'regular');
      const [enemy] = availableSlots.splice(Math.floor(random() * availableSlots.length), 1);
      enemy.type = availableTypes[(number - 1 + index + copy) % availableTypes.length];
    }
  }

  const ammoCarriers = Math.min(MAX_AMMO_CARRIERS, 1 + Math.floor(number / AMMO_CARRIER_INCREASE_INTERVAL));
  const carrierTypes = ['capsule', ...Array(ammoCarriers).fill('ammoCapsule')];
  const eligible = enemies.filter(enemy => enemy.type === 'regular');
  for (const type of carrierTypes) {
    const [carrier] = eligible.splice(Math.floor(random() * eligible.length), 1);
    carrier.type = type;
  }

  return {
    enemies,
    random,
    startY: 87 + pressure * 25,
    speed: 36 + pressure * 28,
    shotInterval: 2100 - pressure * 850,
    enemyShotLimit: 2 + Math.floor(pressure * 3),
  };
}
