/* Records voice notes with the microphone (WhatsApp voice-note ready). */
'use strict';

// Voice notes: recorder + player
const Voice = {
  supported() {
    return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  },
  whyNot() {
    if (!window.isSecureContext)
      return 'The microphone only works on https:// or http://localhost. Open the app that way to record.';
    return 'This browser cannot record audio.';
  },
  pickType() {
    // Ogg/Opus (Firefox) and WebM/Opus (Chrome, Edge) become WhatsApp voice notes; Safari records MP4/AAC
    for (const t of [
      'audio/ogg;codecs=opus',
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4;codecs=mp4a.40.2',
      'audio/mp4',
    ]) {
      if (MediaRecorder.isTypeSupported(t)) return t;
    }
    return '';
  },
  extFor(type) {
    return /ogg/.test(type) ? '.ogg' : /webm/.test(type) ? '.webm' : /mp4|aac/.test(type) ? '.m4a' : '.webm';
  },

  /** Start recording. onLevel(0..1) is called ~30x/sec for a live meter. */
  async start(onLevel) {
    if (window.DEMO_API)
      throw new Error(
        'Voice recording works in your own copy of the CRM — the live demo cannot use the microphone. Play the sample voice notes instead.',
      );
    if (!this.supported() || !window.isSecureContext) throw new Error(this.whyNot());
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (e) {
      throw new Error(
        e.name === 'NotAllowedError'
          ? 'Microphone permission was blocked. Allow it in the browser address bar.'
          : 'No microphone found.',
      );
    }
    const type = this.pickType();
    const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    let ctx, raf;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        onLevel && onLevel(Math.min(1, peak / 70));
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* meter is optional */
    }
    rec.start(250);
    const started = Date.now();
    const cleanup = () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      if (ctx) ctx.close().catch(() => {});
    };
    return {
      elapsed: () => (Date.now() - started) / 1000,
      stop: () =>
        new Promise((resolve) => {
          rec.onstop = () => {
            cleanup();
            const t = rec.mimeType || type || 'audio/webm';
            const blob = new Blob(chunks, { type: t });
            resolve({ blob, name: 'voice' + this.extFor(t), seconds: (Date.now() - started) / 1000 });
          };
          rec.state !== 'inactive' ? rec.stop() : rec.onstop();
        }),
      cancel: () => {
        rec.onstop = null;
        try {
          rec.stop();
        } catch {
          /* */
        }
        cleanup();
      },
    };
  },
};
