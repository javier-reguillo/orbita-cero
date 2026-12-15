const PROGRESS_KEY = 'orbita-cero.progress.v1';

function validProgress(progress) {
  if (!progress || typeof progress !== 'object') return false;
  const { completed, score } = progress;
  return Number.isSafeInteger(completed) && completed >= 0 && completed < Number.MAX_SAFE_INTEGER
    && Number.isSafeInteger(score) && score >= 0;
}

export function readProgress(storage) {
  try {
    const saved = JSON.parse((storage ?? window.localStorage).getItem(PROGRESS_KEY));
    if (!validProgress(saved)) return null;
    return { completed: saved.completed, score: saved.score };
  } catch {
    return null;
  }
}

export function saveProgress(progress, storage = window.localStorage) {
  if (!validProgress(progress)) throw new RangeError('Invalid wave or score');
  const { completed, score } = progress;
  storage.setItem(PROGRESS_KEY, JSON.stringify({ completed, score }));
}
