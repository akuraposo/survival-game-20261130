// Every sound is synthesized live with WebAudio — no audio files, no
// network. Chops, pickups, howls, fire crackle, day and night chimes, and a
// low wind bed that follows the time of day. Mute with M.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let windGain = null;
  let fireGain = null;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      startWind();
      startFire();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startWind() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(3);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    src.connect(filter);
    filter.connect(windGain);
    windGain.connect(master);
    src.start();
  }

  function startFire() {
    // A crackle bed that is silent until a campfire is lit nearby; the game
    // sets its level each frame from the nearest fire's distance.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2);
    src.loop = true;
    src.playbackRate.value = 0.7;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    fireGain = ctx.createGain();
    fireGain.gain.value = 0;
    src.connect(filter);
    filter.connect(fireGain);
    fireGain.connect(master);
    src.start();
  }

  function setFireLevel(level) {
    if (fireGain && ctx) fireGain.gain.setTargetAtTime(level * 0.12, ctx.currentTime, 0.2);
  }

  function setNightBed(nightFactor) {
    if (windGain && ctx) windGain.gain.setTargetAtTime(0.04 + nightFactor * 0.05, ctx.currentTime, 0.5);
  }

  function blip(freq, dur, type, vol, slideTo) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function thump(freq, dur, vol) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  function play(name) {
    if (!ensure() || muted) return;
    if (ctx.state === 'suspended') void ctx.resume();
    switch (name) {
      case 'chop':
        thump(900, 0.12, 0.5);
        blip(180, 0.08, 'triangle', 0.25, 90);
        break;
      case 'stone':
        thump(1600, 0.09, 0.4);
        blip(320, 0.06, 'square', 0.12, 200);
        break;
      case 'pickup':
        blip(660, 0.09, 'sine', 0.3);
        setTimeout(() => blip(880, 0.12, 'sine', 0.3), 70);
        break;
      case 'swing':
        thump(500, 0.16, 0.3);
        break;
      case 'wolfHit':
        blip(300, 0.15, 'sawtooth', 0.25, 120);
        break;
      case 'wolfDown':
        blip(220, 0.4, 'sawtooth', 0.3, 60);
        break;
      case 'howl': {
        // A rising, wavering howl: one sine with a slow vibrato.
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.linearRampToValueAtTime(640, t + 0.7);
        osc.frequency.linearRampToValueAtTime(520, t + 1.4);
        lfo.frequency.value = 6;
        lfoGain.gain.value = 18;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.22, t + 0.3);
        g.gain.linearRampToValueAtTime(0.0001, t + 1.5);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        lfo.start(t);
        osc.stop(t + 1.6);
        lfo.stop(t + 1.6);
        break;
      }
      case 'hurt':
        blip(140, 0.25, 'sawtooth', 0.35, 70);
        thump(300, 0.2, 0.4);
        break;
      case 'eat':
        blip(500, 0.07, 'triangle', 0.25);
        setTimeout(() => blip(420, 0.07, 'triangle', 0.25), 90);
        break;
      case 'build':
        blip(520, 0.1, 'triangle', 0.3);
        setTimeout(() => blip(780, 0.14, 'triangle', 0.3), 90);
        break;
      case 'buildFail':
        blip(160, 0.18, 'square', 0.2, 110);
        break;
      case 'dawn':
        [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.35, 'sine', 0.25), i * 120));
        break;
      case 'dusk':
        [392, 311, 233].forEach((f, i) => setTimeout(() => blip(f, 0.4, 'sine', 0.22), i * 140));
        break;
      case 'win':
        [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.4, 'sine', 0.28), i * 150));
        break;
      case 'lose':
        [330, 262, 196].forEach((f, i) => setTimeout(() => blip(f, 0.5, 'sine', 0.25), i * 180));
        break;
      default:
        break;
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
    return muted;
  }

  return {
    ensure, play, setFireLevel, setNightBed, toggleMute,
    get muted() { return muted; },
    get ready() { return started; },
  };
}
