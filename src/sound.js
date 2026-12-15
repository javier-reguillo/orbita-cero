const tones = {
  fire: [360, 185, 0.065, 0.025], piercing: [640, 350, 0.12, 0.04],
  hit: [180, 90, 0.095, 0.05], shield: [110, 75, 0.08, 0.032],
  sniper: [720, 880, 0.2, 0.06], splitter: [620, 410, 0.24, 0.06],
  guard: [280, 475, 0.24, 0.06], flanker: [270, 640, 0.23, 0.06],
  bomber: [520, 155, 0.31, 0.07], blast: [95, 42, 0.32, 0.085],
  pickup: [480, 1050, 0.28, 0.09],
  damage: [160, 48, 0.35, 0.085], clear: [270, 680, 0.32, 0.075], over: [210, 52, 0.52, 0.075],
  boss: [95, 308, 0.55, 0.105], 'boss-warning': [390, 175, 0.31, 0.07],
  'boss-part': [190, 62, 0.28, 0.08], 'boss-down': [130, 38, 0.6, 0.105],
};

export class ArcadeSound {
  enabled = true;
  context = null;

  unlock() {
    if (!this.enabled || !window.AudioContext) return;
    try {
      this.context ??= new window.AudioContext();
      if (this.context.state === 'suspended') this.context.resume().catch(() => {});
    } catch {
      this.context = null;
    }
  }

  play(name) {
    if (!this.enabled || this.context?.state !== 'running' || !tones[name]) return;
    const [start, end, length, volume] = tones[name];
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = name === 'sniper' || name === 'pickup' ? 'sine' : 'triangle';
    oscillator.frequency.setValueAtTime(start, now);
    oscillator.frequency.exponentialRampToValueAtTime(end, now + length);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + length);
  }
}
