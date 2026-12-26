import type { ComponentType, SVGProps } from 'react';
import {
  ArrowDownToLine,
  Axe,
  Backpack,
  Ban,
  BatteryLow,
  Biohazard,
  Bone,
  BowArrow,
  Brain,
  Bug,
  Clover,
  Coins,
  Droplets,
  EarOff,
  Eye,
  EyeClosed,
  EyeOff,
  Flag,
  Flame,
  Ghost,
  Gift,
  Grab,
  Hammer,
  HandFist,
  HandHelping,
  HeartHandshake,
  HeartPulse,
  Hourglass,
  Image,
  Info,
  Lasso,
  Leaf,
  Lightbulb,
  Moon,
  MoonStar,
  Mountain,
  Music,
  NotebookPen,
  Orbit,
  PackageMinus,
  PawPrint,
  Pause,
  PersonStanding,
  Play,
  Pickaxe,
  Ruler,
  ShieldAlert,
  ShieldPlus,
  Siren,
  Skull,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Swords,
  TriangleAlert,
  UserRound,
  VenetianMask,
  Vote,
  WandSparkles,
  Wrench,
  Zap,
  type LucideProps,
} from 'lucide-react';

export type Icono = ComponentType<LucideProps>;
export type Familia = 'rubi' | 'oro' | 'bosque' | 'cielo' | 'violeta' | 'turquesa' | 'brasa' | 'rosa' | 'piedra' | 'amb';

/** El d20 de la casa, dibujado con el mismo trazo que los demás iconos. */
export function IconoD20(p: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p} className={`lucide ${p.className ?? ''}`}>
      <path d="M12 1.900 20.800 7v10L12 22.100 3.200 17V7z" />
      <path d="M12 7.200 17.300 15.900H6.700z" />
      <path d="M12 1.900v5.300M20.800 7l-3.500 8.900M3.200 7l3.500 8.900M20.800 17l-3.500-1.100M3.200 17l3.500-1.100M12 22.100l5.300-6.200M12 22.100l-5.300-6.200M12 7.200 20.800 7M12 7.200 3.200 7" strokeWidth="1.300" opacity=".7" />
    </svg>
  );
}

export const ICONO_CLASE: Record<string, Icono> = {
  barbaro: Axe,
  bardo: Music,
  brujo: Eye,
  clerigo: Sun,
  druida: Leaf,
  explorador: BowArrow,
  guerrero: Swords,
  hechicero: Flame,
  mago: WandSparkles,
  monje: HandFist,
  paladin: ShieldPlus,
  picaro: VenetianMask,
  inventor: Wrench,
};

export const COLOR_CLASE: Record<string, Familia> = {
  barbaro: 'rubi',
  bardo: 'rosa',
  brujo: 'violeta',
  clerigo: 'oro',
  druida: 'bosque',
  explorador: 'bosque',
  guerrero: 'cielo',
  hechicero: 'brasa',
  mago: 'violeta',
  monje: 'turquesa',
  paladin: 'oro',
  picaro: 'piedra',
  inventor: 'brasa',
};

export const ICONO_RAZA: Record<string, [Icono, Familia]> = {
  humano: [UserRound, 'cielo'],
  elfo: [Leaf, 'bosque'],
  enano: [Pickaxe, 'brasa'],
  mediano: [Clover, 'turquesa'],
  draconido: [Flame, 'rubi'],
  gnomo: [Lightbulb, 'oro'],
  semielfo: [Star, 'violeta'],
  semiorco: [Hammer, 'piedra'],
  tiefling: [Moon, 'rosa'],
};

/** Por tipo de criatura del catálogo. */
export const ICONO_CRIATURA: Record<string, Icono> = {
  bestia: PawPrint,
  'muerto viviente': Bone,
  infernal: Flame,
  elemental: Mountain,
  cieno: Droplets,
  monstruosidad: Bug,
  gigante: HandFist,
  humanoide: Swords,
};

export const ICONO_CONDICION: Record<string, Icono> = {
  agarrado: Grab,
  apresado: Lasso,
  asustado: Ghost,
  aturdido: Orbit,
  cegado: EyeOff,
  derribado: ArrowDownToLine,
  ensordecido: EarOff,
  cansancio: BatteryLow,
  envenenado: Biohazard,
  hechizado: HeartHandshake,
  incapacitado: Ban,
  inconsciente: MoonStar,
  invisible: EyeClosed,
  paralizado: Snowflake,
  petrificado: Mountain,
  estable: HeartPulse,
  muerto: Skull,
};

/** Cada característica con su color: ayuda a ver de cuál depende cada habilidad. */
export const COLOR_CAR: Record<string, Familia> = { fue: 'rubi', des: 'bosque', con: 'brasa', int: 'cielo', sab: 'turquesa', car: 'rosa' };

/**
 * Los avisos del juego empiezan con un emoji que dice de qué tratan. Aquí se cambia por un icono
 * y un color, para reconocerlos de un vistazo.
 */
const AVISOS: Record<string, [Icono, Familia]> = {
  '🎲': [IconoD20 as unknown as Icono, 'violeta'],
  '💥': [Zap, 'rubi'],
  '💀': [Skull, 'rubi'],
  '⚔️': [Swords, 'rubi'],
  '👹': [Swords, 'rubi'],
  '🏳️': [Flag, 'bosque'],
  '💚': [HeartPulse, 'bosque'],
  '✅': [HeartPulse, 'bosque'],
  '🧍': [PersonStanding, 'bosque'],
  '🤝': [HandHelping, 'bosque'],
  '⭐': [Star, 'oro'],
  '✨': [Sparkles, 'oro'],
  '💰': [Coins, 'oro'],
  '🪙': [Coins, 'oro'],
  '🎁': [Gift, 'oro'],
  '🎒': [Backpack, 'oro'],
  '📦': [PackageMinus, 'piedra'],
  '⚠️': [TriangleAlert, 'brasa'],
  '⏳': [Hourglass, 'brasa'],
  '⏰': [Siren, 'brasa'],
  '🧠': [Brain, 'violeta'],
  '🌀': [WandSparkles, 'violeta'],
  '🌙': [Moon, 'cielo'],
  '☕': [Moon, 'cielo'],
  '🗳️': [Vote, 'cielo'],
  '👁️': [Eye, 'turquesa'],
  '📜': [NotebookPen, 'turquesa'],
  '📏': [Ruler, 'turquesa'],
  '🖼️': [Image, 'turquesa'],
  '🏞️': [Image, 'turquesa'],
  '⏸️': [Pause, 'cielo'],
  '▶️': [Play, 'cielo'],
  '🧭': [ShieldAlert, 'rosa'],
  '🛡️': [ShieldAlert, 'rosa'],
  '🚫': [Ban, 'rosa'],
};

const INICIO_EMOJI = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u;
const sinVariante = (e: string) => e.replace(/\uFE0F/g, '');
const POR_EMOJI = new Map(Object.entries(AVISOS).map(([e, x]) => [sinVariante(e), x]));

export function leerAviso(texto: string): { Icono: Icono; familia: Familia; texto: string } {
  const m = texto.match(INICIO_EMOJI);
  const conocido = m && POR_EMOJI.get(sinVariante(m[1]));
  // Un emoji sin icono propio se queda como está: también dice algo.
  if (!conocido) return { Icono: Info, familia: 'piedra', texto };
  // Ya hay un icono al frente: los demás emojis sobran (menos ⚠️, que separa el riesgo de una tirada).
  const limpio = texto
    .slice(m[0].length)
    .replace(/(?!⚠)\p{Extended_Pictographic}[\uFE0F\u200D]*\s?/gu, '')
    .replace(/\s+([.,;:])/g, '$1')
    .trimEnd();
  return { Icono: conocido[0], familia: conocido[1], texto: limpio };
}
