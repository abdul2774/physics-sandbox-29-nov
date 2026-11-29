// Beamworks sound: everything synthesized with WebAudio, no audio files. A
// thud is a burst of filtered noise plus a low sine; a snap is a short square
// blip; a win is three rising sines. The context is created on the first user
// gesture, so loading the page stays silent, and M mutes it all.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        ctx = new AC();
      } catch {
        ctx = null;
      }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function noiseBurst(duration, filterFreq, gainValue) {
    const ac = ensure();
    if (!ac || muted) return;
    const len = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainValue, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    source.connect(filter).connect(gain).connect(ac.destination);
    source.start();
  }

  function tone(freq, duration, type, gainValue, when = 0) {
    const ac = ensure();
    if (!ac || muted) return;
    const t0 = ac.currentTime + when;
    const osc = ac.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainValue, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  return {
    /** A soft click when a part is placed. */
    click() {
      tone(660, 0.07, 'triangle', 0.12);
    },
    /** A thud scaled to the impact speed (0..1). */
    thud(strength) {
      const s = Math.max(0.1, Math.min(1, strength));
      noiseBurst(0.12 + s * 0.08, 320 + s * 300, 0.1 + s * 0.25);
      tone(70 + s * 40, 0.14, 'sine', 0.15 + s * 0.2);
    },
    /** A beam snapping. */
    snap() {
      noiseBurst(0.09, 1800, 0.22);
      tone(180, 0.08, 'square', 0.08);
    },
    /** The low rumble of a quake. */
    rumble() {
      noiseBurst(0.5, 140, 0.3);
      tone(45, 0.5, 'sine', 0.25);
    },
    /** Three rising notes for a cleared level. */
    win() {
      tone(523.25, 0.16, 'sine', 0.2);
      tone(659.25, 0.16, 'sine', 0.2, 0.13);
      tone(783.99, 0.3, 'sine', 0.22, 0.26);
    },
    /** A dull buzz for a failed level. */
    fail() {
      tone(220, 0.25, 'sawtooth', 0.1);
      tone(164.81, 0.4, 'sawtooth', 0.1, 0.18);
    },
    unlock() {
      ensure();
    },
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
