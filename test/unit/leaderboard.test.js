import assert from 'node:assert/strict';
import test from 'node:test';
import { qualifies, readScores, saveScore } from '../../src/leaderboard.js';

function memoryStorage(initialValue = null) {
  let value = initialValue;
  return {
    getItem: () => value,
    setItem: (_, next) => { value = next; },
  };
}

test('the board keeps ten entries and breaks score ties by completed wave', () => {
  const storage = memoryStorage();
  for (let rank = 1; rank <= 12; rank++) saveScore('abc', rank * 10, rank, storage);
  let scores = readScores(storage);
  assert.deepEqual(scores.map(entry => entry.score), [120, 110, 100, 90, 80, 70, 60, 50, 40, 30]);
  assert.equal(qualifies(30, 3, scores), false);
  assert.equal(saveScore('ora', 30, 4, storage), true);
  scores = readScores(storage);
  assert.equal(scores.at(-1).initials, 'ORA');
  assert.equal(scores.at(-1).completed, 4);
});

test('the board skips corrupt data and does not add invalid initials', () => {
  assert.deepEqual(readScores(memoryStorage('broken JSON')), []);
  const entries = [{ initials: 'OK', score: 80, completed: 1, savedAt: 12 }, { initials: 'LONG', score: 90 }];
  const storage = memoryStorage(JSON.stringify(entries));
  assert.deepEqual(readScores(storage), [entries[0]]);
  assert.equal(saveScore('TOO LONG', 200, 1, storage), false);
  assert.equal(readScores(storage).length, 1);
});

test('qualification, saving and reading reject the same invalid results', () => {
  const invalid = [[12.5, 1], ['80', 1], [0, 0], [Infinity, 0], [80, -1], [80, 1.5], [80, '1']];
  const storage = memoryStorage();
  for (const [score, completed] of invalid) {
    assert.equal(qualifies(score, completed, []), false);
    assert.equal(saveScore('AAA', score, completed, storage), false);
  }
  assert.equal(saveScore(123, 80, 1, storage), false);
  assert.equal(storage.getItem(), null);
  const records = invalid.map(([score, completed]) => ({ initials: 'AAA', score, completed, savedAt: 12 }));
  records.push({ initials: 123, score: 80, completed: 1, savedAt: 12 });
  assert.deepEqual(readScores(memoryStorage(JSON.stringify(records))), []);
});

test('an unreadable board is never overwritten when saving', () => {
  const failure = new Error('Storage unavailable');
  const storage = {
    getItem: () => { throw failure; },
    setItem: () => assert.fail('Saving must first read the existing scores'),
  };
  assert.deepEqual(readScores(storage), []);
  assert.throws(() => saveScore('AAA', 80, 1, storage), failure);
});
