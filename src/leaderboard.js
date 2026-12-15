import { normalizeInitials, qualifies, topScores, validResult } from '../backend/scores.mjs';

export { qualifies };

const SCORE_KEY = 'orbita-cero.leaderboard.v1';

function parseScores(raw) {
  let data;
  try {
    data = JSON.parse(raw ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return topScores(data);
}

export function readScores(storage) {
  try {
    return parseScores((storage ?? window.localStorage).getItem(SCORE_KEY));
  } catch {
    return [];
  }
}

export function saveScore(initials, score, completed, storage = window.localStorage) {
  const name = normalizeInitials(initials);
  if (!name || !validResult(score, completed)) return false;
  const scores = parseScores(storage.getItem(SCORE_KEY));
  if (!qualifies(score, completed, scores)) return false;
  scores.push({ initials: name, score, completed, savedAt: Date.now() });
  storage.setItem(SCORE_KEY, JSON.stringify(topScores(scores)));
  return true;
}
