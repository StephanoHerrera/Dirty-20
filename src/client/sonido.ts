import { local } from './api';

let ctx: AudioContext | null = null;

export const sonido = {
  activo: () => local.leer('sonido', true),
  alternar() {
    local.guardar('sonido', !this.activo());
  },
  /** Traqueteo corto de dados hecho con ruido; sin archivos de audio. */
  dados(especial: 'normal' | 'veinte' | 'uno' = 'normal') {
    if (!this.activo()) return;
    try {
      ctx ??= new AudioContext();
      const t0 = ctx.currentTime;
      for (let i = 0; i < 4; i++) {
        const dur = 0.04;
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
        const datos = buf.getChannelData(0);
        for (let j = 0; j < datos.length; j++) datos[j] = (Math.random() * 2 - 1) * (1 - j / datos.length);
        const fuente = ctx.createBufferSource();
        fuente.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = 0.25;
        fuente.connect(g).connect(ctx.destination);
        fuente.start(t0 + i * 0.07 + Math.random() * 0.02);
      }
      if (especial !== 'normal') {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = especial === 'veinte' ? 'triangle' : 'sawtooth';
        const inicio = t0 + 0.32;
        o.frequency.setValueAtTime(especial === 'veinte' ? 523 : 196, inicio);
        o.frequency.linearRampToValueAtTime(especial === 'veinte' ? 1046 : 98, inicio + 0.35);
        g.gain.setValueAtTime(0.12, inicio);
        g.gain.exponentialRampToValueAtTime(0.001, inicio + 0.5);
        o.connect(g).connect(ctx.destination);
        o.start(inicio);
        o.stop(inicio + 0.5);
      }
    } catch {
      /* sin audio */
    }
  },
};
