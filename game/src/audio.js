// Sound for Senja Circuit: everything is synthesised with WebAudio, no
// audio files. A sawtooth engine whose pitch follows speed, filtered noise
// for skids, and short blips for the countdown, laps and the finish.

export function makeAudio() {
  const audio = {
    ctx: null,
    muted: false,
    engineOsc: null,
    engineGain: null,
    engineFilter: null,
    skidGain: null,
    started: false,
  };

  function ensure() {
    if (audio.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audio.ctx = new AC();
      audio.engineOsc = audio.ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      audio.engineOsc.frequency.value = 60;
      audio.engineFilter = audio.ctx.createBiquadFilter();
      audio.engineFilter.type = 'lowpass';
      audio.engineFilter.frequency.value = 900;
      audio.engineGain = audio.ctx.createGain();
      audio.engineGain.gain.value = 0;
      audio.engineOsc
        .connect(audio.engineFilter)
        .connect(audio.engineGain)
        .connect(audio.ctx.destination);
      audio.engineOsc.start();
      // Skid: a looping noise buffer through a bandpass, gain driven by play.
      const len = audio.ctx.sampleRate * 1;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = audio.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const band = audio.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      audio.skidGain = audio.ctx.createGain();
      audio.skidGain.gain.value = 0;
      noise.connect(band).connect(audio.skidGain).connect(audio.ctx.destination);
      noise.start();
      audio.started = true;
      return true;
    } catch {
      return false;
    }
  }

  // Call from the first user gesture; browsers keep audio suspended until then.
  audio.unlock = function unlock() {
    if (ensure() && audio.ctx.state === 'suspended') audio.ctx.resume();
  };

  audio.setMuted = function setMuted(muted) {
    audio.muted = muted;
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.skidGain) audio.skidGain.gain.value = 0;
  };

  // Per-frame engine + skid levels, driven by the player car.
  audio.update = function update(speedKmh, skidding, offTrack, racing) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const rpm = 55 + (speedKmh / 240) * 165;
    audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    audio.engineFilter.frequency.setTargetAtTime(500 + speedKmh * 6, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(racing ? 0.045 + speedKmh / 240 * 0.03 : 0, t, 0.1);
    audio.skidGain.gain.setTargetAtTime(skidding || offTrack ? 0.05 : 0, t, 0.05);
  };

  audio.blip = function blip(freq, dur, type, vol) {
    if (!ensure() || audio.muted) return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(audio.ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  };

  audio.countdown = function countdown(final) {
    audio.blip(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.1);
  };

  audio.lapChime = function lapChime() {
    audio.blip(660, 0.12, 'sine', 0.14);
    setTimeout(() => audio.blip(990, 0.2, 'sine', 0.14), 120);
  };

  audio.fanfare = function fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => audio.blip(f, 0.35, 'triangle', 0.14), i * 140);
    });
  };

  return audio;
}
