import { PIERCING_SHOTS, STARTING_AMMO } from './arena.js';
import { MAX_LIVES } from './levels.js';

const screens = ['menu', 'playing', 'ranking', 'results'];
const attackNotices = {
  sniper: 'Francotirador · sal de la línea al fijarse',
  splitter: 'Bifurcador · esquiva las dos trayectorias',
  guard: 'Protector · derriba la nave que enlaza los escudos',
  flanker: 'Flanqueador · esquiva los disparos de la pasada',
  bomber: 'Bombardero · sal del área marcada',
};
const mothershipNotices = {
  volley: 'Ráfaga de la nodriza · busca un carril libre',
  pulse: 'Pulso de la nodriza · sal de las zonas marcadas',
};

function formattedScore(score) {
  return String(score).padStart(6, '0');
}

function setText(node, value) {
  const text = String(value);
  if (node.textContent !== text) node.textContent = text;
}

export class GameView {
  constructor(document) {
    this.document = document;
    this.elements = Object.fromEntries([...document.querySelectorAll('[id]')].map(node => [node.id, node]));
    this.layout = document.querySelector('.layout');
    this.screen = 'menu';
  }

  show(screen, focus) {
    this.screen = screen;
    for (const id of screens) this.elements[id].hidden = id !== screen;
    this.layout.classList.toggle('playing-layout', screen === 'playing');
    if (focus) this.elements[focus].focus();
  }

  status(message) {
    setText(this.elements['game-status'], message);
  }

  hud(score, wave, lives, ammo) {
    const ui = this.elements;
    setText(ui['hud-score'], formattedScore(score));
    setText(ui['hud-wave'], String(wave).padStart(2, '0'));
    setText(ui['hud-ammo'], ammo);
    const icons = Array.from({ length: MAX_LIVES }, (_, index) => index < lives ? '◆' : '◇').join(' ');
    setText(ui['hud-lives'], icons);
    const label = `${lives} ${lives === 1 ? 'vida' : 'vidas'}`;
    if (ui['hud-lives'].getAttribute('aria-label') !== label) ui['hud-lives'].setAttribute('aria-label', label);
  }

  renderIdle(bestScore, progress) {
    const ui = this.elements;
    ui['pause-overlay'].hidden = true;
    ui['resume-saved'].hidden = !progress;
    ui['saved-progress'].hidden = !progress;
    setText(ui['saved-progress'], progress ? `Oleada ${progress.completed + 1} · ${progress.score} puntos guardados` : '');
    this.hud(0, 1, MAX_LIVES, STARTING_AMMO);
    this.status('En espera');
    this.renderBest(bestScore);
  }

  renderBest(score) {
    setText(this.elements.best, formattedScore(score));
  }

  renderMatch(arena) {
    const ui = this.elements;
    this.hud(arena.score, arena.wave, arena.lives, arena.ammo);
    ui.weapon.hidden = arena.piercingShots === 0;
    setText(ui.weapon, `Perforantes ${arena.piercingShots}/${PIERCING_SHOTS}`);

    const boss = arena.mothership;
    let notice = [attackNotices[arena.special?.type], attackNotices[arena.guardAbility?.type]].filter(Boolean).join(' · ');
    if (boss) {
      const generators = boss.generators.length;
      setText(ui['special-count'], generators ? `Nodriza · Generadores activos: ${generators}` : `Nodriza · Núcleo: ${boss.core.hp}/${boss.core.maxHp}`);
      notice = mothershipNotices[boss.attack?.type]
        ?? (generators > 0 ? 'Derriba los generadores de las alas' : 'Núcleo expuesto · apunta al centro');
    } else {
      const count = arena.enemies.filter(enemy => attackNotices[enemy.type]).length;
      setText(ui['special-count'], `Naves especiales restantes: ${count}`);
    }
    ui['attack-notice'].hidden = !notice;
    setText(ui['attack-notice'], notice ?? '');
    if (arena.phase === 'active') this.status(arena.reloadProgress === null ? 'En partida' : 'Recargando');
  }

  renderRanking(scores, emptyMessage = 'Las mejores partidas aparecerán aquí.') {
    const ui = this.elements;
    setText(ui['ranking-empty'], emptyMessage);
    ui['ranking-empty'].hidden = scores.length > 0;
    ui['score-table'].hidden = scores.length === 0;
    ui['score-rows'].replaceChildren();
    scores.forEach(({ initials, completed, score }, index) => {
      const row = this.document.createElement('tr');
      for (const value of [index + 1, initials, completed, formattedScore(score)]) {
        const cell = this.document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      ui['score-rows'].append(row);
    });
    if (this.screen !== 'ranking') this.show('ranking', 'ranking-back');
  }

  renderResults(score, completed, canSave) {
    const ui = this.elements;
    ui.record.reset();
    ui['save-score'].disabled = false;
    ui.record.hidden = !canSave;
    ui['save-error'].hidden = true;
    setText(ui['final-score'], formattedScore(score));
    setText(ui['final-wave'], `Oleadas completadas: ${completed}`);
    this.status('Fin de partida');
    this.show('results', canSave ? 'initials' : 'retry');
  }

  showScoreError(message) {
    const error = this.elements['save-error'];
    setText(error, message);
    error.hidden = false;
  }

  renderPause(paused, focus = true) {
    this.elements['pause-overlay'].hidden = !paused;
    this.elements['progress-feedback'].hidden = true;
    this.status(paused ? 'En pausa' : 'En partida');
    if (focus) this.elements[paused ? 'resume' : 'game'].focus();
  }

  showProgressFeedback(message) {
    const feedback = this.elements['progress-feedback'];
    setText(feedback, message);
    feedback.hidden = false;
  }

  renderSound(enabled) {
    this.elements.sound.setAttribute('aria-pressed', String(enabled));
    setText(this.elements['sound-state'], enabled ? 'ON' : 'OFF');
  }
}
