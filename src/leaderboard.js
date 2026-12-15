const SCORE_KEY = 'orbita-cero.leaderboard.v1';
const MAX_SCORES = 10;

function validInitials(initials) {
  return typeof initials === 'string' && /^[A-Z0-9]{1,3}$/.test(initials);
}

function validResult(score, completed) {
  return Number.isSafeInteger(score) && score > 0 && Number.isSafeInteger(completed) && completed >= 0;
}

function compare(a, b) {
  return b.score - a.score || b.completed - a.completed || a.savedAt - b.savedAt;
}

function parseScores(raw) {
  let data;
  try {
    data = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data.filter(record => record && validInitials(record.initials)
    && validResult(record.score, record.completed) && Number.isFinite(record.savedAt))
    .sort(compare).slice(0, MAX_SCORES);
}

export function readScores(storage) {
  try {
    return parseScores((storage ?? window.localStorage).getItem(SCORE_KEY));
  } catch {
    return [];
  }
}

export function qualifies(score, completed, scores) {
  return validResult(score, completed) && (scores.length < MAX_SCORES
    || compare({ score, completed, savedAt: Infinity }, scores[MAX_SCORES - 1]) < 0);
}

export function saveScore(initials, score, completed, storage = window.localStorage) {
  if (typeof initials !== 'string' || !validResult(score, completed)) return false;
  const name = initials.trim().toUpperCase();
  if (!validInitials(name)) return false;
  const scores = parseScores(storage.getItem(SCORE_KEY));
  if (!qualifies(score, completed, scores)) return false;
  scores.push({ initials: name, score, completed, savedAt: Date.now() });
  storage.setItem(SCORE_KEY, JSON.stringify(scores.sort(compare).slice(0, MAX_SCORES)));
  return true;
}
