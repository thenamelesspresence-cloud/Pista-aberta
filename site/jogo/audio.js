const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function createRaceAudio(onError = () => {}) {
  const AudioContextType = window.AudioContext || window.webkitAudioContext;
  let context = null;
  let masterGain = null;
  let engineFilter = null;
  let engineGain = null;
  let engineSaw = null;
  let engineTriangle = null;
  let surfaceFilter = null;
  let surfaceGain = null;
  let surfaceNoise = null;
  let noiseBuffer = null;
  let muted = false;
  let disposed = false;
  let reportedUnavailable = false;
  let wasDrsActive = false;
  let wasErsActive = false;
  let interactionsListening = true;

  function reportError(error) {
    if (reportedUnavailable) return;
    reportedUnavailable = true;
    onError(error);
  }

  function makeNoiseBuffer() {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function createGraph() {
    if (context || disposed) return Boolean(context);
    if (!AudioContextType) {
      reportError(new Error("Este navegador não suporta Web Audio API."));
      return false;
    }

    try {
      context = new AudioContextType();
      masterGain = context.createGain();
      masterGain.gain.value = muted ? 0 : 0.68;
      masterGain.connect(context.destination);

      engineFilter = context.createBiquadFilter();
      engineFilter.type = "lowpass";
      engineFilter.frequency.value = 700;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);

      engineSaw = context.createOscillator();
      engineSaw.type = "sawtooth";
      engineSaw.frequency.value = 42;
      engineSaw.connect(engineFilter);
      engineSaw.start();

      engineTriangle = context.createOscillator();
      engineTriangle.type = "triangle";
      engineTriangle.frequency.value = 21;
      engineTriangle.connect(engineFilter);
      engineTriangle.start();

      noiseBuffer = makeNoiseBuffer();
      surfaceFilter = context.createBiquadFilter();
      surfaceFilter.type = "lowpass";
      surfaceFilter.frequency.value = 800;
      surfaceGain = context.createGain();
      surfaceGain.gain.value = 0;
      surfaceNoise = context.createBufferSource();
      surfaceNoise.buffer = noiseBuffer;
      surfaceNoise.loop = true;
      surfaceNoise.connect(surfaceFilter);
      surfaceFilter.connect(surfaceGain);
      surfaceGain.connect(masterGain);
      surfaceNoise.start();
      return true;
    } catch (error) {
      reportError(error);
      return false;
    }
  }

  function unlock() {
    if (!createGraph()) return Promise.resolve(false);
    if (context.state !== "suspended") return Promise.resolve(true);
    return context.resume().then(() => true).catch(error => {
      reportError(error);
      return false;
    });
  }

  function onFirstInteraction() {
    if (!interactionsListening) return;
    interactionsListening = false;
    document.removeEventListener("pointerdown", onFirstInteraction);
    document.removeEventListener("keydown", onFirstInteraction);
    unlock();
  }

  document.addEventListener("pointerdown", onFirstInteraction);
  document.addEventListener("keydown", onFirstInteraction);

  function setTarget(parameter, value, timeConstant = 0.08) {
    if (!context || !parameter) return;
    parameter.setTargetAtTime(value, context.currentTime, timeConstant);
  }

  function playTone(startFrequency, endFrequency, duration, volume, wave = "sine", delay = 0) {
    if (!context || !masterGain || disposed) return;
    const start = context.currentTime + delay;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(startFrequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.018);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + duration + 0.01);
  }

  function playNoiseBurst(delay, duration, volume, centerFrequency) {
    if (!context || !noiseBuffer || !masterGain || disposed) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = noiseBuffer;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(centerFrequency, start);
    filter.Q.value = 0.8;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(masterGain);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  function toggleMute() {
    muted = !muted;
    unlock().then(available => {
      if (!available || !context || !masterGain) return;
      const now = context.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.68, now, 0.025);
    });
    return muted;
  }

  function update({
    rpm = 1200,
    throttle = false,
    speed = 0,
    drs = false,
    ers = false,
    wetness = 0,
    offTrack = false,
    running = false
  } = {}) {
    if (!context || disposed) return;
    const engineRpm = clamp(rpm, 900, 14000);
    const pitch = 24 + engineRpm / 58;
    setTarget(engineSaw && engineSaw.frequency, pitch);
    setTarget(engineTriangle && engineTriangle.frequency, pitch * 0.5);
    setTarget(engineFilter && engineFilter.frequency, 420 + engineRpm * 0.17 + (throttle ? 620 : 0));
    const speedMix = clamp(speed / 95, 0, 1);
    const engineVolume = running ? 0.022 + speedMix * 0.045 + (throttle ? 0.035 : 0) : 0;
    setTarget(engineGain && engineGain.gain, engineVolume);

    const rainMix = clamp(wetness, 0, 1);
    const gravelMix = offTrack ? 0.09 : 0;
    setTarget(surfaceGain && surfaceGain.gain, rainMix * 0.038 + gravelMix);
    setTarget(surfaceFilter && surfaceFilter.frequency, offTrack ? 1800 : 620 + rainMix * 900);

    if (drs && !wasDrsActive) playTone(380, 760, 0.22, 0.09, "sine");
    if (ers && !wasErsActive) playTone(260, 680, 0.34, 0.12, "triangle");
    wasDrsActive = drs;
    wasErsActive = ers;
  }

  function playRadio() {
    playTone(980, 980, 0.075, 0.1, "sine", 0);
    playTone(720, 720, 0.09, 0.1, "sine", 0.13);
  }

  function playStartBeep(lightNumber) {
    const frequency = 1050 + clamp(lightNumber, 1, 5) * 55;
    playTone(frequency, frequency * 0.94, 0.12, 0.17, "sine");
  }

  function playLightsOut() {
    playTone(760, 1180, 0.2, 0.2, "triangle");
    playTone(1180, 640, 0.28, 0.16, "sine", 0.13);
  }

  function playPitGun() {
    [0, 0.12, 0.27, 0.43].forEach((delay, index) => {
      playNoiseBurst(delay, 0.1 + (index % 2) * 0.035, 0.16, 1700 + index * 260);
    });
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    if (interactionsListening) {
      document.removeEventListener("pointerdown", onFirstInteraction);
      document.removeEventListener("keydown", onFirstInteraction);
      interactionsListening = false;
    }
    [engineSaw, engineTriangle, surfaceNoise].forEach(source => {
      if (source) {
        try {
          source.stop();
        } catch (error) {
          if (error.name !== "InvalidStateError") reportError(error);
        }
        source.disconnect();
      }
    });
    [engineFilter, engineGain, surfaceFilter, surfaceGain, masterGain].forEach(node => {
      if (node) node.disconnect();
    });
    if (context && context.state !== "closed") {
      context.close().catch(error => reportError(error));
    }
  }

  return {
    unlock,
    toggleMute,
    update,
    playStartBeep,
    playLightsOut,
    playRadio,
    playPitGun,
    destroy,
    get muted() {
      return muted;
    }
  };
}
