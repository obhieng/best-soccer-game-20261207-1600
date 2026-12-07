// All sound is synthesised with WebAudio — no audio files, no network. The crowd is
// filtered noise, the whistle is two detuned square waves, the kick is a falling sine.

export function createAudio() {
  let context = null;
  let crowdGain = null;
  let crowdOn = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 700;
      filter.Q.value = 0.6;
      crowdGain = context.createGain();
      crowdGain.gain.value = 0.0;
      noise.connect(filter);
      filter.connect(crowdGain);
      crowdGain.connect(context.destination);
      noise.start();
    } catch {
      context = null;
    }
    return context;
  }

  /** Resume (or create) the context from a user gesture; safe to call any time. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function blip(frequency, duration, type, volume) {
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  return {
    unlock,
    /** The low murmur under play; it swells on a goal and fades back. */
    setCrowd(level) {
      if (!ensure() || !crowdGain) return;
      crowdGain.gain.setTargetAtTime(level, context.currentTime, 0.4);
    },
    kick(power) {
      const ctx = ensure();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160 + power * 120, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.35, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    },
    whistle(times) {
      const ctx = ensure();
      if (!ctx) return;
      for (let i = 0; i < times; i += 1) {
        const start = ctx.currentTime + i * 0.28;
        for (const frequency of [2350, 2420]) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'square';
          osc.frequency.value = frequency;
          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
          gain.gain.setValueAtTime(0.08, start + 0.2);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.26);
        }
      }
    },
    /** A rising cheer: crowd swell plus a short horn. */
    cheer() {
      this.setCrowd(0.5);
      blip(220, 0.5, 'sawtooth', 0.12);
      blip(277, 0.5, 'sawtooth', 0.1);
      blip(330, 0.7, 'sawtooth', 0.12);
      window.setTimeout(() => this.setCrowd(0.06), 2400);
    },
  };
}
