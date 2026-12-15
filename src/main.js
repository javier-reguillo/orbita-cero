import Phaser from 'phaser';
import { Arena } from './arena.js';
import { GameView } from './game-view.js';
import { qualifies, readScores, saveScore } from './leaderboard.js';
import { readProgress, saveProgress } from './progress.js';
import { GameScene } from './scene.js';
import { ArcadeSound } from './sound.js';
import './style.css';

const WIDTH = 480;
const HEIGHT = 640;
const view = new GameView(document);
const ui = view.elements;
const sound = new ArcadeSound();
const keyActions = { ArrowLeft: 'left', ArrowRight: 'right', Space: 'fire' };
let gameScene;

try {
  sound.enabled = window.localStorage.getItem('orbita-cero.sound') !== 'off';
} catch {
  // Sound can still be controlled for this visit.
}

const controller = {
  arena: null,
  input: { left: false, right: false, fire: false },
  paused: false,
  reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  ready(scene) {
    gameScene = scene;
    ui.start.disabled = false;
    ui['resume-saved'].disabled = false;
  },
  sync() {
    view.renderMatch(this.arena);
  },
};

function resetKeys() {
  controller.input.left = false;
  controller.input.right = false;
  controller.input.fire = false;
}

function resetToMenu() {
  resetKeys();
  controller.paused = false;
  controller.arena = null;
  gameScene?.resetFrameState();
  view.renderIdle(readScores()[0]?.score ?? 0, readProgress());
}

function showMenu() {
  resetToMenu();
  view.show('menu', 'start');
}

function showRanking() {
  const scores = readScores();
  resetToMenu();
  view.renderRanking(scores);
}

function showResults() {
  const { score, completed } = controller.arena;
  resetKeys();
  view.renderResults(score, completed, qualifies(score, completed, readScores()));
}

function gameEvent(name, position) {
  sound.play(name === 'warning' ? position.type : name);
  gameScene.addEffect(name, position);
  if (name === 'over') showResults();
  if (name === 'clear') view.status('Oleada completada');
  if (name === 'wave') view.status('Preparando oleada');
  if (name === 'boss') view.status('Llega una nodriza');
}

function start(progress) {
  if (!gameScene) return;
  resetKeys();
  sound.unlock();
  gameScene.resetFrameState();
  controller.paused = false;
  controller.arena = new Arena(WIDTH, HEIGHT, gameEvent, progress);
  controller.sync();
  ui['pause-overlay'].hidden = true;
  view.show('playing', 'game');
}

function savePausedProgress() {
  if (view.screen !== 'playing' || !controller.paused) return;
  const progress = controller.arena.progress;
  try {
    saveProgress(progress);
    view.showProgressFeedback(`Progreso guardado. Oleada ${progress.completed + 1} · ${progress.score} puntos.`);
  } catch {
    view.showProgressFeedback('No se pudo guardar el progreso en este navegador.');
  }
}

function setPaused(paused, focus = true) {
  if (view.screen !== 'playing') return;
  controller.paused = paused;
  resetKeys();
  view.renderPause(paused, focus);
}

const actions = {
  start: () => start(),
  retry: () => start(),
  'resume-saved': () => {
    const progress = readProgress();
    if (progress) start(progress);
    else showMenu();
  },
  'save-progress': savePausedProgress,
  scores: showRanking,
  'ranking-back': showMenu,
  'results-back': showMenu,
  brand: showMenu,
  quit: showMenu,
  pause: () => setPaused(true),
  resume: () => {
    sound.unlock();
    setPaused(false);
  },
  sound: () => {
    sound.enabled = !sound.enabled;
    try { window.localStorage.setItem('orbita-cero.sound', sound.enabled ? 'on' : 'off'); } catch { /* Optional preference. */ }
    sound.unlock();
    view.renderSound(sound.enabled);
    if (view.screen === 'playing' && !controller.paused) ui.game.focus({ preventScroll: true });
  },
};

for (const [id, action] of Object.entries(actions)) ui[id].addEventListener('click', action);

ui.record.addEventListener('submit', event => {
  event.preventDefault();
  if (view.screen !== 'results' || !ui.record.reportValidity()) return;
  const { score, completed } = controller.arena;
  let saved;
  try {
    saved = saveScore(ui.initials.value, score, completed);
  } catch {
    view.showScoreError('No se pudo guardar la marca en este navegador.');
    return;
  }
  if (saved) showRanking();
  else view.showScoreError('La marca ya no entra en el top 10 local.');
});

window.addEventListener('keydown', event => {
  if (view.screen !== 'playing') return;
  if (event.code === 'Escape' && !event.repeat) {
    event.preventDefault();
    setPaused(!controller.paused);
    return;
  }
  const action = keyActions[event.code];
  if (!action || controller.paused || event.target.closest?.('button, input')) return;
  event.preventDefault();
  controller.input[action] = true;
});
window.addEventListener('keyup', event => {
  if (keyActions[event.code]) controller.input[keyActions[event.code]] = false;
});
window.addEventListener('blur', resetKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && !controller.paused) setPaused(true, false);
});

document.documentElement.style.setProperty('--game-ratio', String(WIDTH / HEIGHT));
ui.start.disabled = true;
ui['resume-saved'].disabled = true;
view.renderSound(sound.enabled);
resetToMenu();

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#070d21',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: WIDTH, height: HEIGHT },
  scene: new GameScene(controller),
  audio: { noAudio: true },
  banner: false,
});
