/**
 * Sound Chime for New Orders & Notifications at Triveni Coffee Houzz
 * Uses the Web Audio API to create a gentle, warm two-tone chime (C6 -> G6)
 * without needing external MP3 asset downloads.
 */

let isMuted = false;

export function setChimeMuted(muted: boolean): void {
  isMuted = muted;
  try {
    localStorage.setItem('tch_admin_chime_muted', muted ? '1' : '0');
  } catch {
    // ignore
  }
}

export function isChimeMuted(): boolean {
  try {
    return localStorage.getItem('tch_admin_chime_muted') === '1';
  } catch {
    return isMuted;
  }
}

export function playOrderChime(): void {
  if (isChimeMuted()) return;

  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    const now = ctx.currentTime;

    // Tone 1: C6 (1046.5 Hz)
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(1046.5, now);
    gain1.gain.setValueAtTime(0, now);
    gain1.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.5);

    // Tone 2: G6 (1567.98 Hz) - played 0.12s later
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(1567.98, now + 0.12);
    gain2.gain.setValueAtTime(0, now + 0.12);
    gain2.gain.linearRampToValueAtTime(0.22, now + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.7);
  } catch (e) {
    console.warn('Audio chime playback error:', e);
  }
}
