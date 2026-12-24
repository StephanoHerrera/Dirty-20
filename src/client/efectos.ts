import { local } from './api';
import { sonido } from './sonido';

/* ---------- Voz del DM (la del navegador: gratis, sin IA) ---------- */

/** Prefiere una voz en español de México, luego cualquier español. */
function elegirVoz(): SpeechSynthesisVoice | undefined {
  const voces = speechSynthesis.getVoices();
  return voces.find((v) => v.lang === 'es-MX') ?? voces.find((v) => v.lang === 'es-US') ?? voces.find((v) => v.lang.startsWith('es'));
}

/** Quita lo que no se lee en voz alta (emojis, guiones de lista). */
const paraLeer = (t: string) =>
  t
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/^\s*[-*•]\s*/gm, '')
    .trim();

export const voz = {
  disponible: () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  /** ¿Leer solas las narraciones nuevas? */
  automatica: () => local.leer('voz-automatica', false),
  alternarAutomatica() {
    local.guardar('voz-automatica', !this.automatica());
    if (!this.automatica()) this.callar();
  },
  leer(texto: string) {
    if (!this.disponible()) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(paraLeer(texto));
    const v = elegirVoz();
    if (v) u.voice = v;
    u.lang = v?.lang ?? 'es-MX';
    u.rate = 1;
    speechSynthesis.speak(u);
  },
  callar() {
    if (this.disponible()) speechSynthesis.cancel();
  },
};

/* ---------- «¡Te toca!» ---------- */

const TITULO = 'Dirty 20';
let pendientes = 0;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      pendientes = 0;
      document.title = TITULO;
    }
  });
}

/**
 * Avisa que el jugador tiene algo que hacer: vibra (celular), suena una campanita
 * y, si está en otra pestaña, pone un contador en el título: «(1) Dirty 20».
 */
export function avisarTurno() {
  try {
    navigator.vibrate?.([120, 60, 120]);
  } catch {
    /* sin vibración */
  }
  sonido.campana();
  if (document.hidden) {
    pendientes++;
    document.title = `(${pendientes}) ${TITULO}`;
  }
}

/** Mueve menos la pantalla si la persona lo pidió en su sistema. */
export const pocoMovimiento = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
