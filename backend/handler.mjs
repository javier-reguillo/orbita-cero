import { normalizeInitials, qualifies, topScores, validResult } from './scores.mjs';

const MAX_WRITE_ATTEMPTS = 5;

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    body: JSON.stringify(body),
  };
}

function publicScores(scores) {
  return scores.map(({ initials, score, completed, savedAt }) => ({ initials, score, completed, savedAt }));
}

function readSubmission(event) {
  if (typeof event.body !== 'string' || event.body.length > 1024) return null;
  try {
    const body = event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body;
    const { initials, score, completed, submissionId } = JSON.parse(body);
    const name = normalizeInitials(initials);
    if (!name || !validResult(score, completed) || typeof submissionId !== 'string'
      || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submissionId)) return null;
    return { initials: name, score, completed, submissionId, savedAt: Date.now() };
  } catch {
    return null;
  }
}

export function createHandler(store) {
  return async event => {
    try {
      if (event.routeKey === 'GET /scores') {
        const { scores } = await store.read();
        return reply(200, { scores: publicScores(scores) });
      }
      if (event.routeKey !== 'POST /scores') return reply(404, { error: 'Route not found' });

      const submission = readSubmission(event);
      if (!submission) return reply(400, { error: 'Invalid score submission' });

      for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
        const { version, scores } = await store.read();
        if (scores.some(score => score.submissionId === submission.submissionId)) {
          return reply(200, { saved: true, scores: publicScores(scores) });
        }
        if (!qualifies(submission.score, submission.completed, scores)) {
          return reply(200, { saved: false, scores: publicScores(scores) });
        }
        const updated = topScores([...scores, submission]);
        if (await store.replace(version, updated)) {
          return reply(201, { saved: true, scores: publicScores(updated) });
        }
      }
      return reply(503, { error: 'Ranking busy, please retry' });
    } catch (error) {
      console.error('Leaderboard request failed', error);
      return reply(503, { error: 'Ranking unavailable' });
    }
  };
}
