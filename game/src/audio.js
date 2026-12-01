export function createSaltglassAudio() {
  let ctx = null;

  function ensureContext() {
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freqStart, freqEnd, duration, type, gainPeak) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoiseBurst(duration, cutoff, gainPeak) {
    const audio = ensureContext();
    if (!audio) return;
    const sampleCount = Math.max(1, Math.floor(audio.sampleRate * duration));
    const buffer = audio.createBuffer(1, sampleCount, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(gainPeak, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);
    src.start();
  }

  return {
    unlock: ensureContext,
    playGather() {
      playTone(620, 980, 0.11, 'triangle', 0.12);
      playTone(1180, 1520, 0.08, 'sine', 0.06);
    },
    playSpearSwing() {
      playNoiseBurst(0.11, 1400, 0.11);
      playTone(340, 140, 0.12, 'sawtooth', 0.07);
    },
    playHit() {
      playTone(190, 68, 0.14, 'square', 0.14);
      playNoiseBurst(0.09, 900, 0.12);
    },
    playBuild() {
      playTone(260, 440, 0.14, 'triangle', 0.11);
      playTone(520, 660, 0.12, 'sine', 0.08);
    },
    playStoke() {
      playNoiseBurst(0.24, 520, 0.13);
      playTone(220, 360, 0.2, 'sine', 0.07);
    },
    playHurt() {
      playTone(150, 58, 0.2, 'sawtooth', 0.16);
    },
    playTelegraph() {
      playTone(440, 620, 0.14, 'sine', 0.06);
    },
  };
}
