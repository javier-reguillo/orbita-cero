import assert from 'node:assert/strict';
import test from 'node:test';
import { readProgress, saveProgress } from '../../src/progress.js';

function memoryStorage(initialValue = null) {
  let value = initialValue;
  return {
    getItem: () => value,
    setItem: (_, next) => { value = next; },
  };
}

test('saving stores only the most recent checkpoint wave and score', () => {
  const storage = memoryStorage();
  assert.equal(readProgress(storage), null);
  saveProgress({ completed: 0, score: 0 }, storage);
  assert.deepEqual(readProgress(storage), { completed: 0, score: 0 });
  saveProgress({ completed: 4, score: 1235, lives: 1 }, storage);
  assert.deepEqual(JSON.parse(storage.getItem()), { completed: 4, score: 1235 });
  assert.deepEqual(readProgress(storage), { completed: 4, score: 1235 });
});

test('invalid checkpoints fail safely and cannot overwrite a valid save', () => {
  const saved = { completed: 4, score: 1235 };
  const storage = memoryStorage(JSON.stringify(saved));
  for (const invalid of [null, { completed: 1.5, score: 100 }, { completed: 4, score: -5 }, { completed: Number.MAX_SAFE_INTEGER, score: 100 }]) {
    assert.throws(() => saveProgress(invalid, storage), RangeError);
    assert.equal(readProgress(memoryStorage(JSON.stringify(invalid))), null);
  }
  assert.equal(readProgress(memoryStorage('bad JSON')), null);
  assert.deepEqual(readProgress(storage), saved);
});
