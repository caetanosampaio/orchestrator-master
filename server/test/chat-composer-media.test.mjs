// Regras dos anexos (+ arquivos/fotos) e do modo de voz (Web Audio, barra no topo) no modo chat.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {
  attachmentName,
  attachmentsError,
  composeAttachmentMessage,
  extractAttachments,
  isImagePath,
  mergeAttachments,
  removeAttachment,
  toAttachment,
} from '../../client/src/chat-attachments.js';
import {
  SPEAK_HOLD_MS,
  SPEAK_ON_THRESHOLD,
  VOICE_BARS,
  VOICE_BAR_REST,
  computeRms,
  createVoiceDetector,
  createVoiceMonitor,
  normalizeLevel,
  voiceBarScales,
  voiceErrorMessage,
} from '../../client/src/chat-voice.js';
import { messageError, visibleParts } from '../../client/src/chat-view.js';

const ROOT = new URL('../../client/src/', import.meta.url);
const src = (f) => fs.readFileSync(new URL(f, ROOT), 'utf8').replace(/\r\n/g, '\n');

test('anexos: identifica imagens vs documentos, extrai nomes e deduplica por caminho', () => {
  assert.equal(isImagePath('C:\\Users\\Ana\\foto.PNG'), true);
  assert.equal(isImagePath('/tmp/captura.webp'), true);
  assert.equal(isImagePath('/tmp/pasta.png/relatorio.pdf'), false);
  assert.equal(isImagePath('README.md'), false);
  assert.equal(attachmentName('C:\\projeto\\docs\\spec.md'), 'spec.md');
  assert.equal(attachmentName('/Users/ana/Minha Foto.jpg'), 'Minha Foto.jpg');

  const desk = { pathForFile: (f) => f._path || '' };
  const picked = extractAttachments(
    [
      { name: 'a.png', _path: 'C:\\tmp\\a.png' },
      { name: 'a-dup.png', _path: 'C:\\tmp\\a.png' },
      { name: 'doc.pdf', _path: 'C:\\tmp\\doc.pdf' },
      { name: 'sem-caminho.txt', _path: '' },
    ],
    desk,
  );
  assert.equal(picked.hasDesktop, true);
  assert.equal(picked.missingPathCount, 1);
  assert.deepEqual(picked.items, [
    { path: 'C:\\tmp\\a.png', name: 'a.png', kind: 'image' },
    { path: 'C:\\tmp\\doc.pdf', name: 'doc.pdf', kind: 'file' },
  ]);

  const merged = mergeAttachments(picked.items, [toAttachment('C:\\tmp\\doc.pdf'), toAttachment('C:\\tmp\\novo.txt')]);
  assert.equal(merged.length, 3);
  assert.deepEqual(removeAttachment(merged, 'C:\\tmp\\a.png').map((x) => x.name), ['doc.pdf', 'novo.txt']);
});

test('anexos: mensagens de erro no navegador vs desktop e entrega pelo mesmo formato de caminho do drag-and-drop', () => {
  assert.match(attachmentsError({ missingPathCount: 1, hasDesktop: false, addedCount: 0 }), /app desktop/);
  assert.match(attachmentsError({ missingPathCount: 1, hasDesktop: true, addedCount: 0 }), /Não foi possível ler o caminho/);
  assert.equal(attachmentsError({ missingPathCount: 0, hasDesktop: true, addedCount: 1 }), '');

  const atts = [toAttachment('C:\\docs\\Minha Foto.png'), toAttachment('C:\\docs\\notas.md')];
  assert.equal(composeAttachmentMessage('Veja estes arquivos', atts, 'win32'), 'Veja estes arquivos "C:\\docs\\Minha Foto.png" C:\\docs\\notas.md');
  assert.equal(composeAttachmentMessage('', atts, 'win32'), '"C:\\docs\\Minha Foto.png" C:\\docs\\notas.md');

  // Caminho POSIX sem texto digitado nao pode falhar como comando '/' no servidor/chat-view
  const posixOnly = composeAttachmentMessage('', [toAttachment('/Users/ana/foto.png')], 'darwin');
  assert.equal(posixOnly, 'Anexo: /Users/ana/foto.png');
  assert.equal(messageError(posixOnly), null);
});

test('voz: medicao RMS, deteccao de fala com histerese/retencao e barras param no silencio ou em movimento reduzido', () => {
  const silent = new Uint8Array(64).fill(128);
  assert.equal(computeRms(silent), 0);
  assert.equal(normalizeLevel(0), 0);

  const loud = new Uint8Array(64);
  for (let i = 0; i < loud.length; i++) loud[i] = i % 2 === 0 ? 178 : 78; // ~0.39 amplitude
  const rms = computeRms(loud);
  assert.ok(rms > SPEAK_ON_THRESHOLD);
  assert.ok(normalizeLevel(rms) > 0.5);

  const f32 = new Float32Array([0.5, -0.5, 0.5, -0.5]);
  assert.ok(Math.abs(computeRms(f32) - 0.5) < 1e-6);

  const det = createVoiceDetector();
  assert.equal(det.step(0, 0).speaking, false);
  assert.equal(det.step(0.1, 100).speaking, true, 'volume acima do limiar liga fala');
  assert.equal(det.step(0.002, 200).speaking, true, 'pausa curta entre silabas mantem fala ativa');
  assert.equal(det.step(0.002, 100 + SPEAK_HOLD_MS).speaking, false, 'silencio apos holdMs desliga fala');

  const activeBars = voiceBarScales({ level: 0.8, speaking: true, reducedMotion: false, phase: 0.4 });
  assert.equal(activeBars.length, VOICE_BARS);
  assert.ok(activeBars.some((b) => b > VOICE_BAR_REST));

  assert.deepEqual(voiceBarScales({ level: 0.8, speaking: false, reducedMotion: false }), Array(VOICE_BARS).fill(VOICE_BAR_REST));
  assert.deepEqual(voiceBarScales({ level: 0.8, speaking: true, reducedMotion: true }), Array(VOICE_BARS).fill(VOICE_BAR_REST));

  assert.match(voiceErrorMessage({ name: 'NotAllowedError' }), /Permissão do microfone negada/);
  assert.match(voiceErrorMessage({ name: 'NotFoundError' }), /Nenhum microfone encontrado/);
});

test('voz: monitor Web Audio conecta source apenas no analyser e libera faixas/AudioContext ao parar', async () => {
  let stoppedTrack = false, disconnected = false, closedCtx = false, connectedToDest = false;
  let sampleValue = 128;
  const rafQueue = [];
  let rafId = 0;

  class FakeAudioContext {
    constructor() { this.state = 'running'; this.destination = { kind: 'dest' }; }
    createMediaStreamSource() {
      return {
        connect: (target) => { if (target === this.destination) connectedToDest = true; },
        disconnect: () => { disconnected = true; },
      };
    }
    createAnalyser() {
      return {
        fftSize: 256,
        smoothingTimeConstant: 0.65,
        disconnect: () => {},
        getByteTimeDomainData: (arr) => arr.fill(sampleValue),
      };
    }
    close() { closedCtx = true; return Promise.resolve(); }
  }

  const updates = [];
  let now = 0;
  const mon = createVoiceMonitor({
    onUpdate: (u) => updates.push(u),
    onError: (e) => assert.fail(`nao deveria errar: ${e}`),
    getUserMediaImpl: async () => ({ getTracks: () => [{ stop: () => { stoppedTrack = true; } }] }),
    AudioContextImpl: FakeAudioContext,
    rafImpl: (fn) => { rafQueue.push(fn); return ++rafId; },
    cancelRafImpl: () => { rafQueue.length = 0; },
    nowImpl: () => now,
  });

  const ok = await mon.start();
  assert.equal(ok, true);
  assert.equal(mon.isActive(), true);
  assert.equal(connectedToDest, false, 'nao envia microfone para os alto-falantes');
  assert.equal(updates.at(-1).speaking, false);

  // Simula fala
  sampleValue = 178; now = 50;
  rafQueue.shift()();
  assert.equal(updates.at(-1).speaking, true);
  assert.ok(updates.at(-1).bars.some((b) => b > VOICE_BAR_REST));

  // Simula silencio por tempo suficiente para parar
  sampleValue = 128; now = 50 + SPEAK_HOLD_MS + 10;
  rafQueue.shift()();
  assert.equal(updates.at(-1).speaking, false);
  assert.deepEqual(updates.at(-1).bars, Array(VOICE_BARS).fill(VOICE_BAR_REST));

  mon.stop();
  assert.equal(mon.isActive(), false);
  assert.equal(stoppedTrack, true);
  assert.equal(disconnected, true);
  assert.equal(closedCtx, true);
  assert.equal(updates.at(-1).active, false);
});

test('voz: start concorrente compartilha uma captura pendente e desmontagem cancela getUserMedia', async () => {
  let resolveMedia, calls = 0, stopped = false;
  const media = new Promise((resolve) => { resolveMedia = resolve; });
  class FakeAudioContext { createMediaStreamSource() { assert.fail('não deve criar source após cancelamento'); } close() {} }
  const mon = createVoiceMonitor({
    getUserMediaImpl: () => { calls++; return media; },
    AudioContextImpl: FakeAudioContext,
    rafImpl: () => 1,
    cancelRafImpl: () => {},
  });
  const first = mon.start(), second = mon.start();
  assert.equal(calls, 1, 'só uma permissão/captura é solicitada');
  mon.stop(); // mesmo caminho de cancelamento usado no cleanup do modo de voz
  resolveMedia({ getTracks: () => [{ stop: () => { stopped = true; } }] });
  assert.equal(await first, false);
  assert.equal(await second, false);
  assert.equal(mon.isActive(), false);
  assert.equal(stopped, true, 'a faixa que chegou após desmontar é liberada');
});

test('voz: desmontagem durante AudioContext.resume libera a captura e não cria nós', async () => {
  let resolveResume, resumeStarted, stopped = false, createdSource = false, closed = false;
  const resumed = new Promise((resolve) => { resolveResume = resolve; });
  const enteredResume = new Promise((resolve) => { resumeStarted = resolve; });
  class FakeAudioContext {
    constructor() { this.state = 'suspended'; }
    resume() { resumeStarted(); return resumed; }
    createMediaStreamSource() { createdSource = true; return { disconnect() {} }; }
    close() { closed = true; }
  }
  const mon = createVoiceMonitor({
    getUserMediaImpl: async () => ({ getTracks: () => [{ stop: () => { stopped = true; } }] }),
    AudioContextImpl: FakeAudioContext,
    rafImpl: () => 1,
    cancelRafImpl: () => {},
  });
  const pending = mon.start();
  await enteredResume;
  mon.stop();
  resolveResume();
  assert.equal(await pending, false);
  assert.equal(stopped, true);
  assert.equal(closed, true);
  assert.equal(createdSource, false, 'não continua a inicialização depois do await cancelado');
  assert.equal(mon.isActive(), false);
});

test('fonte: botoes de anexo e microfone, indicador no topo do chat, permissao no Electron e sem webkitSpeechRecognition', () => {
  const comp = src('components/chat/Composer.jsx');
  const pane = src('components/chat/ChatPane.jsx');
  const start = src('components/chat/ChatStart.jsx');
  const banner = src('components/chat/VoiceBanner.jsx');
  const useChat = src('use-chat.js');
  const mainCjs = fs.readFileSync(new URL('../../desktop/main.cjs', import.meta.url), 'utf8');

  assert.match(comp, /type="file" multiple/);
  assert.match(comp, /Anexar documentos e fotos/);
  assert.match(comp, /ch-files/);
  assert.match(comp, /Remover anexo/);
  assert.match(comp, /ch-mic/);

  assert.match(pane, /<div className="ch" data-state=\{st\.kind\}>\s*<VoiceBanner /);
  assert.match(start, /<div className="ch-start">\s*<VoiceBanner /);
  assert.match(banner, /ch-voice-bars/);
  assert.match(banner, /Falando…/);

  assert.match(mainCjs, /setPermissionCheckHandler/);
  assert.match(mainCjs, /setPermissionRequestHandler/);
  assert.match(mainCjs, /getMediaAccessStatus\('microphone'\)/);
  assert.match(mainCjs, /askForMediaAccess\('microphone'\)/);
  assert.match(useChat, /if \(disabled \|\| starting\.current\) return/);
  assert.match(useChat, /useEffect\(\(\) => \(\) => stop\(\), \[stop\]\)/, 'desmontar o chat para o monitor de voz');
  assert.match(mainCjs, /permission === 'media'\) return isAudioPermissionCheck\(details\)/);
  assert.match(mainCjs, /!isAudioPermissionRequest\(details\)/);

  const predicate = (name) => {
    const match = new RegExp(`const ${name} = \\(details\\) => ([^;]+);`).exec(mainCjs);
    assert.ok(match, `${name} existe no handler Electron`);
    return vm.runInNewContext(`(details) => ${match[1]}`);
  };
  const checkMedia = predicate('isAudioPermissionCheck'), requestMedia = predicate('isAudioPermissionRequest');
  assert.equal(checkMedia({ mediaType: 'audio' }), true);
  assert.equal(checkMedia({ mediaType: 'video' }), false);
  assert.equal(checkMedia({}), false);
  assert.equal(requestMedia({ mediaTypes: ['audio'] }), true);
  assert.equal(requestMedia({ mediaTypes: ['video'] }), false);
  assert.equal(requestMedia({ mediaTypes: ['audio', 'video'] }), false);
  assert.equal(requestMedia({}), false);

  for (const f of ['chat-attachments.js', 'chat-voice.js', 'components/chat/Composer.jsx', 'components/chat/VoiceBanner.jsx']) {
    assert.doesNotMatch(src(f), /webkitSpeechRecognition|SpeechRecognition/, `${f} nao usa speech API externa`);
    assert.deepEqual(visibleParts(src(f)).filter((p) => p.esc), [], `${f} sem caractere invisivel`);
  }
});
