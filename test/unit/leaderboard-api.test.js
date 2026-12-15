import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createHandler } from '../../backend/handler.mjs';

const submit = data => ({ routeKey: 'POST /scores', body: JSON.stringify(data) });
const read = { routeKey: 'GET /scores' };

function makeHandler() {
  let board = { version: 0, scores: [] };
  return createHandler({
    read: async () => board,
    replace: async (version, scores) => {
      if (version !== board.version) return false;
      board = { version: version + 1, scores };
      return true;
    },
  });
}

test('parallel score submissions and retries preserve both marks without duplicates', async () => {
  const handler = makeHandler();
  const first = submit({ initials: 'abc', score: 100, completed: 1, submissionId: randomUUID() });
  const second = submit({ initials: 'XYZ', score: 100, completed: 2, submissionId: randomUUID() });
  const results = await Promise.all([handler(first), handler(second)]);
  assert.deepEqual(results.map(result => result.statusCode), [201, 201]);
  assert.equal((await handler(first)).statusCode, 200);
  const { scores } = JSON.parse((await handler(read)).body);
  assert.deepEqual(scores.map(score => score.initials), ['XYZ', 'ABC']);
  assert.ok(scores.every(score => !('submissionId' in score)));
});

test('the API rejects malformed scores and stores only ten ranked results', async () => {
  const handler = makeHandler();
  const invalid = await handler(submit({ initials: 'ABC', score: -10, completed: 2, submissionId: randomUUID() }));
  assert.equal(invalid.statusCode, 400);
  for (let score = 1; score <= 11; score++) {
    assert.equal((await handler(submit({ initials: 'ABC', score, completed: 0, submissionId: randomUUID() }))).statusCode, 201);
  }
  const low = await handler(submit({ initials: 'XYZ', score: 1, completed: 0, submissionId: randomUUID() }));
  assert.equal(JSON.parse(low.body).saved, false);
  const { scores } = JSON.parse((await handler(read)).body);
  assert.deepEqual(scores.map(score => score.score), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
});
