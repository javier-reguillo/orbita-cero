const MAX_SCORES = 10;

export function normalizeInitials(initials) {
  if (typeof initials !== 'string') return null;
  const name = initials.trim().toUpperCase();
  return /^[A-Z0-9]{1,3}$/.test(name) ? name : null;
}

export function validResult(score, completed) {
  return Number.isSafeInteger(score) && score > 0 && Number.isSafeInteger(completed) && completed >= 0;
}

function compare(a, b) {
  return b.score - a.score || b.completed - a.completed || a.savedAt - b.savedAt;
}

export function topScores(scores) {
  return scores.filter(record => record && typeof record.initials === 'string'
    && normalizeInitials(record.initials) === record.initials
    && validResult(record.score, record.completed) && Number.isFinite(record.savedAt))
    .sort(compare).slice(0, MAX_SCORES);
}

export function qualifies(score, completed, scores) {
  return validResult(score, completed) && (scores.length < MAX_SCORES
    || compare({ score, completed, savedAt: Infinity }, scores[MAX_SCORES - 1]) < 0);
}
