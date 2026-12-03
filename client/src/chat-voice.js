// Modo de voz do chat: captura local de microfone e medicao de volume via Web Audio (sem gravar nem enviar audio para fora).

export const VOICE_BARS = 7;
export const VOICE_BAR_REST = 0.22;
export const SPEAK_ON_THRESHOLD = 0.025;
export const SPEAK_OFF_THRESHOLD = 0.015;
export const SPEAK_HOLD_MS = 420;
export const VOICE_NOISE_FLOOR = 0.01;
export const VOICE_PEAK_RMS = 0.22;

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

/** Calcula o volume RMS (0..1) a partir de amostras no dominio do tempo (Uint8Array 0..255 ou Float32Array -1..1). */
export function computeRms(samples) {
  if (!samples || typeof samples.length !== 'number' || samples.length === 0) return 0;
  const isFloat = typeof Float32Array !== 'undefined' && samples instanceof Float32Array;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const v = Number(samples[i]);
    if (!Number.isFinite(v)) continue;
    const norm = isFloat ? clamp(v, -1, 1) : clamp((v - 128) / 128, -1, 1);
    sum += norm * norm;
  }
  return Math.sqrt(sum / samples.length);
}

/** Normaliza o RMS para 0..1 com piso de ruido e curva suave para voz humana. */
export function normalizeLevel(rms, { floor = VOICE_NOISE_FLOOR, peak = VOICE_PEAK_RMS } = {}) {
  if (!Number.isFinite(rms) || rms <= floor || peak <= floor) return 0;
  const linear = clamp((rms - floor) / (peak - floor), 0, 1);
  return Math.pow(linear, 0.7);
}

/**
 * Detector de fala por volume com histerese e tempo de retencao:
 * evita piscar entre silabas e para com folga quando o usuario silencia.
 */
export function createVoiceDetector({ onThreshold = SPEAK_ON_THRESHOLD, offThreshold = SPEAK_OFF_THRESHOLD, holdMs = SPEAK_HOLD_MS } = {}) {
  let speaking = false;
  let lastLoudAt = -Infinity;

  return {
    step(rms, nowMs = 0) {
      const value = Number.isFinite(rms) ? Math.max(0, rms) : 0;
      const now = Number.isFinite(nowMs) ? nowMs : 0;
      if (!speaking) {
        if (value >= onThreshold) {
          speaking = true;
          lastLoudAt = now;
        }
      } else if (value >= offThreshold) {
        lastLoudAt = now;
      } else if (now - lastLoudAt >= holdMs) {
        speaking = false;
      }
      return { speaking, rms: value, level: normalizeLevel(value) };
    },
    reset() {
      speaking = false;
      lastLoudAt = -Infinity;
    },
    isSpeaking: () => speaking,
  };
}

/** Escalas verticais (VOICE_BAR_REST..1) para as barras do indicador no topo do chat; parado ou movimento reduzido = barras quietas. */
export function voiceBarScales({ level = 0, speaking = false, reducedMotion = false, bars = VOICE_BARS, phase = 0 } = {}) {
  const count = Math.max(1, Math.floor(bars));
  if (!speaking || reducedMotion) return Array(count).fill(VOICE_BAR_REST);
  const amp = clamp(level, 0.08, 1);
  const center = (count - 1) / 2;
  const out = [];
  for (let i = 0; i < count; i++) {
    const dist = center > 0 ? Math.abs(i - center) / center : 0;
    const envelope = 1 - dist * 0.42;
    const wave = 0.72 + 0.28 * Math.sin(phase + i * 1.15);
    const scale = VOICE_BAR_REST + (1 - VOICE_BAR_REST) * amp * envelope * wave;
    out.push(Number(clamp(scale, VOICE_BAR_REST, 1).toFixed(3)));
  }
  return out;
}

/** Frase em portugues para falhas ao abrir o microfone. */
export function voiceErrorMessage(err) {
  const code = String(err?.name || err?.code || '');
  if (code === 'NotAllowedError' || code === 'PermissionDeniedError') return 'Permissão do microfone negada. Libere o acesso nas configurações do sistema.';
  if (code === 'NotFoundError' || code === 'DevicesNotFoundError') return 'Nenhum microfone encontrado neste computador.';
  if (code === 'NotReadableError' || code === 'TrackStartError') return 'Não foi possível abrir o microfone (ele pode estar em uso por outro app).';
  if (code === 'NotSupportedError') return 'Captura de áudio indisponível nesta janela.';
  return 'Não foi possível iniciar o modo de voz.';
}

/**
 * Controla a captura local do microfone e mede o volume com Web Audio (AnalyserNode).
 * Dependencias sao injetaveis para testes sem hardware.
 */
export function createVoiceMonitor({
  onUpdate = () => {},
  onError = () => {},
  reducedMotion = false,
  getUserMediaImpl = () => globalThis.navigator?.mediaDevices?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }),
  AudioContextImpl = globalThis.AudioContext || globalThis.webkitAudioContext,
  rafImpl = (fn) => globalThis.requestAnimationFrame(fn),
  cancelRafImpl = (id) => globalThis.cancelAnimationFrame(id),
  nowImpl = () => Date.now(),
} = {}) {
  const detector = createVoiceDetector();
  let active = false;
  let stopped = false;
  let startPromise = null;
  let reduced = !!reducedMotion;
  let stream = null;
  let ctx = null;
  let source = null;
  let analyser = null;
  let samples = null;
  let rafId = null;
  let phase = 0;

  const emitIdle = (isActive) => {
    onUpdate({ active: isActive, speaking: false, level: 0, bars: voiceBarScales({ speaking: false, reducedMotion: reduced }) });
  };

  function cleanup() {
    if (rafId !== null) { cancelRafImpl(rafId); rafId = null; }
    if (source) { try { source.disconnect(); } catch { /* ja desconectado */ } source = null; }
    if (analyser) { try { analyser.disconnect(); } catch { /* ja desconectado */ } analyser = null; }
    if (stream) { try { for (const t of stream.getTracks()) t.stop(); } catch { /* ignora */ } stream = null; }
    if (ctx) { try { ctx.close?.(); } catch { /* ignora */ } ctx = null; }
    samples = null;
    detector.reset();
  }

  function frame() {
    if (!active || stopped || !analyser || !samples) return;
    analyser.getByteTimeDomainData(samples);
    const rms = computeRms(samples);
    const { speaking, level } = detector.step(rms, nowImpl());
    phase = speaking && !reduced ? (phase + 0.38) % (Math.PI * 2) : 0;
    onUpdate({ active: true, speaking, level, bars: voiceBarScales({ level, speaking, reducedMotion: reduced, phase }) });
    rafId = rafImpl(frame);
  }

  async function start() {
    if (active) return true;
    if (startPromise) return startPromise;
    stopped = false;
    if (typeof getUserMediaImpl !== 'function' || typeof AudioContextImpl !== 'function') {
      const err = new Error('Captura de áudio indisponível.');
      err.name = 'NotSupportedError';
      onError(voiceErrorMessage(err));
      return false;
    }
    startPromise = (async () => {
      try {
        const nextStream = await getUserMediaImpl();
        if (stopped) { try { for (const t of nextStream?.getTracks?.() ?? []) t.stop(); } catch { /* ignora */ } return false; }
        stream = nextStream;
        ctx = new AudioContextImpl();
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') await ctx.resume();
        if (stopped) { cleanup(); active = false; return false; }
        source = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.65;
        source.connect(analyser); // nunca conecta ao destination: evita retorno/microfonia e nao grava audio
        samples = new Uint8Array(analyser.fftSize);
        active = true;
        emitIdle(true);
        rafId = rafImpl(frame);
        return true;
      } catch (err) {
        const wasStopped = stopped;
        cleanup();
        active = false;
        emitIdle(false);
        if (!wasStopped) onError(voiceErrorMessage(err));
        return false;
      } finally {
        startPromise = null;
      }
    })();
    return startPromise;
  }

  function stop() {
    stopped = true;
    const wasActive = active;
    active = false;
    cleanup();
    if (wasActive) emitIdle(false);
  }

  return {
    start,
    stop,
    setReducedMotion(v) { reduced = !!v; },
    isActive: () => active,
  };
}
