import { memo, type CSSProperties, type ReactNode } from 'react';
import type { Ambiente, Motivo } from '../ambiente';

/*
 * Paisajes dibujados con formas planas en un lienzo de 1200 × 600. La luz siempre viene de la derecha
 * (donde está el sol, que es un d20). Lo importante de cada escena va entre x = 560 y 900: así se ve
 * igual en la franja ancha del celular y en la columna angosta de la computadora.
 */

type Trazo = { x: number; y: number; s?: number };
const en = ({ x, y, s = 1 }: Trazo) => `translate(${x} ${y}) scale(${s})`;

/* ---------- Piezas ---------- */

const Pino = ({ capa = 'medio', ...t }: Trazo & { capa?: 'lejos' | 'medio' | 'cerca' }) => (
  <g transform={en(t)}>
    <rect className="p-madera" x="-5" y="-16" width="10" height="18" />
    <path className={`p-${capa}`} d="M0-138 30-86H17l27 38H26L52-8H-52l26-40h-18l27-38h-13z" />
    <path className={`p-${capa}-luz`} d="M0-138 30-86H17l27 38H26L52-8H8L18-48H4l8-38H4z" />
  </g>
);

const Arbol = ({ capa = 'medio', ...t }: Trazo & { capa?: 'lejos' | 'medio' | 'cerca' }) => (
  <g transform={en(t)}>
    <path className="p-madera" d="M-8 2C-6-20-6-34-9-52h18C6-34 6-18 9 2z" />
    <path className={`p-${capa}`} d="M-2-134c24 0 42 16 44 37 14 7 20 19 17 32-4 17-22 23-38 19-13 9-31 9-43 0-17 5-35-3-38-20-2-13 5-25 18-31 1-21 17-37 40-37z" />
    <path className={`p-${capa}-luz`} d="M8-130c19 3 32 17 34 33 14 7 20 19 17 32-3 12-13 19-24 20 8-9 8-20 0-29 5-14 1-27-10-33 1-10-5-19-17-23z" />
  </g>
);

const Arbusto = (t: Trazo) => (
  <g transform={en(t)}>
    <path className="p-cerca-luz" d="M-50 4c-9-20 5-37 24-35 5-17 32-20 42-5 20-5 36 14 28 40z" />
    <path className="p-medio-luz" opacity=".55" d="M6-43c8 0 15 3 18 9 20-5 36 14 28 40H36c4-14-3-25-17-24 1-12-4-21-13-25z" />
  </g>
);

const Casa = ({ w = 92, h = 62, humo, ...t }: Trazo & { w?: number; h?: number; humo?: boolean }) => (
  <g transform={en(t)}>
    {humo && <path className="p-blanco" opacity=".55" d={`M${w / 4 + 4}-${h + 66}c-14-10 6-20-4-34 18 6 20 20 10 34z`} />}
    <rect className="p-techo" x={w / 4 - 2} y={-h - 50} width="13" height="34" />
    <rect className="p-muro" x={-w / 2} y={-h} width={w} height={h + 2} />
    <rect className="p-muro-sombra" x={-w / 2} y={-h} width={w * 0.4} height={h + 2} />
    <path className="p-techo" d={`M${-w / 2 - 12}-${h - 4} 0-${h + 48} ${w / 2 + 12}-${h - 4}z`} />
    <path className="p-techo-luz" d={`M0-${h + 48} ${w / 2 + 12}-${h - 4}H${w * 0.12}z`} />
    <path className="p-madera" d="M-13 2v-26a13 13 0 0 1 26 0V2z" />
    <rect className="p-luz" x={w / 2 - 27} y={-h + 18} width="16" height="17" rx="3" />
  </g>
);

const Torre = ({ alto = 210, bandera = true, ...t }: Trazo & { alto?: number; bandera?: boolean }) => (
  <g transform={en(t)}>
    <path className="p-muro" d={`M-40 4-34-${alto}h68L40 4z`} />
    <path className="p-muro-sombra" d={`M-40 4-34-${alto}h26L-10 4z`} />
    <path className="p-muro" d={`M-46-${alto - 4}v-34h17v13h16v-13h26v13h16v-13h17v34z`} />
    <path className="p-muro-sombra" d={`M-46-${alto - 4}v-34h17v13h16v21z`} />
    <path className="p-hueco" d={`M-9-${alto - 46}v-20a9 9 0 0 1 18 0v20z`} />
    <path className="p-luz" d={`M-8-${alto - 112}v-18a8 8 0 0 1 16 0v18z`} />
    <path className="p-madera" d="M-14 4v-30a14 14 0 0 1 28 0V4z" />
    {bandera && <path className="p-madera" d={`M-2-${alto + 36}v-46h4v46z`} />}
  </g>
);
const Bandera = ({ x, y, s = 1, color = '#e0475c' }: Trazo & { color?: string }) => (
  <g transform={en({ x, y, s })}>
    <path className="bandera" fill={color} d="M0 0h46l-10 11 10 11H0z" />
  </g>
);

const Tienda = ({ rayas = true, ...t }: Trazo & { rayas?: boolean }) => (
  <g transform={en(t)}>
    <path className="p-techo" d="M-84 4 0-112 84 4z" />
    <path className="p-techo-luz" d="M0-112 84 4H26z" />
    {rayas && <path className="p-muro" opacity=".85" d="M0-112-56 4h-14zM0-112 58 4H44z" />}
    <path className="p-hueco" d="M0-78-24 4h48z" />
    <path className="p-luz" opacity=".75" d="M0-52-13 4h26z" />
    <path className="p-madera" d="M-2-128h4v20h-4z" />
  </g>
);

const Fuego = (t: Trazo) => (
  <g transform={en(t)}>
    <path className="p-madera" d="M-34 4-30-8 32 0 30 10zM34 4 30-8-32 0-30 10z" />
    <g className="llama">
      <path className="p-fuego" d="M0-78c6 18 26 28 24 52C22-8 10 0 0 0s-23-8-24-26c0-16 10-20 12-34 8 4 10 10 11 16 3-10 3-22 1-34z" />
      <path className="p-fuego-luz" d="M2-46c3 11 13 16 12 29C13-6 7 0 0 0s-13-6-13-16c0-9 6-12 7-20 4 2 5 6 6 9 2-6 2-12 2-19z" />
    </g>
  </g>
);

const Menhir = ({ alto = 120, ancho = 46, ...t }: Trazo & { alto?: number; ancho?: number }) => (
  <g transform={en(t)}>
    <path className="p-muro-sombra" d={`M${-ancho / 2} 4C${-ancho / 2 - 4}-${alto * 0.5} ${-ancho / 2 + 2}-${alto} ${-2}-${alto}S${ancho / 2 + 2}-${alto * 0.6} ${ancho / 2} 4z`} />
    <path className="p-muro" d={`M2-${alto}C${ancho / 2}-${alto} ${ancho / 2 + 2}-${alto * 0.6} ${ancho / 2} 4H4C8-${alto * 0.4} 6-${alto * 0.7} 2-${alto}z`} />
  </g>
);

const Columna = ({ alto = 150, rota, ...t }: Trazo & { alto?: number; rota?: boolean }) => (
  <g transform={en(t)}>
    <rect className="p-muro-sombra" x="-26" y="-12" width="52" height="16" rx="2" />
    <path className="p-muro" d={rota ? `M-18-12V-${alto}l9 7 8-12 9 9 10-7V-12z` : `M-18-12V-${alto}h36V-12z`} />
    <path className="p-muro-sombra" d={`M-18-12V-${alto - 4}h9V-12zM-2-12V-${alto - 6}h4V-12zM9-12V-${alto - 4}h3V-12z`} />
    {!rota && (
      <>
        <path className="p-muro" d={`M-28-${alto}h56l-8-16h-40z`} />
        <path className="p-muro-sombra" d={`M-28-${alto}h22l2-16h-16z`} />
      </>
    )}
  </g>
);

const Puesto = ({ color = '#e0475c', ...t }: Trazo & { color?: string }) => (
  <g transform={en(t)}>
    <path className="p-madera" d="M-62 4v-92h7V4zM55 4v-92h7V4z" />
    <rect className="p-madera-luz" x="-66" y="-42" width="132" height="46" rx="3" />
    <path className="p-madera" d="M-66-42h132v9H-66z" />
    <circle cx="-38" cy="-49" r="9" fill="#f2b33a" />
    <circle cx="-20" cy="-49" r="9" fill="#e0475c" />
    <circle cx="4" cy="-50" r="10" fill="#7cbf5b" />
    <circle cx="28" cy="-49" r="9" fill="#f2b33a" />
    <path fill="#fff7e8" d="M-76-84-60-126H60l16 42z" />
    <path fill={color} d="M-76-84-60-126h24l-8 42zM-12-84l4-42h16l4 42zM44-84l-8-42h24l16 42z" />
    <path fill={color} d="M-76-84a16 13 0 0 0 32 0zM-12-84a12 13 0 0 0 24 0zM44-84a16 13 0 0 0 32 0z" />
    <path fill="#fff7e8" d="M-44-84a16 13 0 0 0 32 0zM12-84a16 13 0 0 0 32 0z" />
  </g>
);

const Hierba = ({ xs, y = 560 }: { xs: number[]; y?: number }) => (
  <g className="p-cerca-luz">
    {xs.map((x) => (
      <path key={x} d={`M${x} ${y}q-2-16-10-24q9 6 12 18q1-18 7-30q0 16-2 30q5-10 13-14q-7 9-9 20z`} />
    ))}
  </g>
);

const Montes = () => (
  <>
    <path className="p-lejos" d="M0 372 96 300l58 38 116-128 104 116 62-52 124 118 102-140 122 118 92-86 122 104 78-60 122 92v180H0z" />
    <path className="p-lejos-luz" d="m270 210 104 116 24-20-50 74-78-34 28-50zM662 252l122 118-70 20-40-60zM876 284l122 104-92 8-22-50zM154 338l40-44-14 62zM1076 328l124 92h-90z" />
  </>
);

const Colinas = ({ y = 0 }: { y?: number }) => (
  <g transform={`translate(0 ${y})`}>
    <path className="p-medio" d="M0 428c150-66 300-60 470-14 160 42 300-44 450-34 110 6 190 34 280 22v198H0z" />
    <path className="p-medio-luz" d="M612 428c110-24 206-56 308-48 110 6 190 34 280 22v34c-160 24-330-44-588-8z" />
  </g>
);

const Suelo = () => (
  <>
    <path className="p-cerca" d="M0 508c190-44 380-34 580-8s420 26 620-22v122H0z" />
    <path className="p-cerca-luz" d="M640 506c190 18 380 14 560-28v26c-190 40-380 34-560 2z" />
  </>
);

/* ---------- Escenas ---------- */

interface Capas {
  lejos?: ReactNode;
  medio?: ReactNode;
  /** Lo que se mueve: aspas, banderas, fuego. Va en su propia capa para no redibujar lo demás. */
  vivo?: ReactNode;
  cerca?: ReactNode;
}

const Aspas = ({ x, y, s = 1 }: Trazo) => (
  <g transform={en({ x, y, s })}>
    <g className="aspas">
      {[0, 90, 180, 270].map((a) => (
        <g key={a} transform={`rotate(${a + 18})`}>
          <path className="p-madera" d="M-3 0h6v-132h-6z" />
          <path className="p-blanco" d="M3-128h26v96H3z" opacity=".95" />
          <path d="M3-104h26M3-80h26M3-56h26M16-128v96" stroke="#b98d63" strokeWidth="2.500" />
        </g>
      ))}
      <circle r="9" className="p-madera-luz" />
    </g>
  </g>
);

const ESCENAS: Record<Motivo, Capas> = {
  camino: {
    lejos: <Montes />,
    medio: (
      <>
        <Colinas />
        <path className="p-agua" d="M735 410c30 22-60 38-20 62s120 26 60 58-150 40-180 70h230c20-34 130-46 130-86 0-34-140-32-150-56-6-18 20-34-10-50z" />
        <path className="p-agua-luz" d="M752 412c30 22-46 38-10 60s118 24 78 60-90 36-110 68h34c22-32 104-40 104-80 0-36-114-32-114-56 0-20 40-36 18-52z" />
        <path className="p-madera" d="M640 486q92-52 190 0v14q-96-44-190 0z" />
        <path className="p-madera-luz" d="M652 470h6v26h-6zM700 452h6v28h-6zM748 450h6v28h-6zM796 462h6v28h-6zM646 470q94-48 178 2v6q-92-46-178-2z" />
        <Arbol x={520} y={452} s={0.9} />
        <Arbol x={930} y={440} s={1.05} />
        <Arbol x={1010} y={452} s={0.8} />
        <Pino x={330} y={450} s={0.8} />
        <Pino x={390} y={458} s={1} />
      </>
    ),
    cerca: (
      <>
        <path className="p-cerca" d="M0 500c140-30 330-34 470 14 60 22 90 52 110 86H0zM1200 470c-120 6-250 30-300 72-22 18-34 38-40 58h340z" />
        <path className="p-cerca-luz" d="M1200 470c-120 6-250 30-300 72 100-28 200-34 300-34z" />
        <Arbusto x={150} y={540} s={1.1} />
        <Arbusto x={1080} y={536} s={1.2} />
        <Hierba xs={[280, 380, 990, 1160]} />
      </>
    ),
  },
  molino: {
    lejos: <Montes />,
    medio: (
      <>
        <Colinas />
        <Casa x={905} y={452} s={0.95} humo />
        <g transform="translate(740 462)">
          <path className="p-muro" d="M-64 4-40-196h80L64 4z" />
          <path className="p-muro-sombra" d="M-64 4-40-196h30L-20 4z" />
          <path className="p-techo" d="M-50-190q50-84 100 0z" />
          <path className="p-techo-luz" d="M2-232q32 8 48 42H14q-2-26-12-42z" />
          <path className="p-luz" d="M-10-116v-20a10 10 0 0 1 20 0v20z" />
          <path className="p-luz" d="M16-62v-16a8 8 0 0 1 16 0v16z" />
          <path className="p-madera" d="M-18 4v-36a18 18 0 0 1 36 0V4z" />
        </g>
        <Arbol x={560} y={450} s={0.8} />
        <Arbol x={1040} y={440} s={1} />
      </>
    ),
    vivo: <Aspas x={740} y={262} s={1.02} />,
    cerca: (
      <>
        <Suelo />
        <g className="p-cerca-luz">
          {Array.from({ length: 34 }, (_, i) => (
            <path key={i} d={`M${i * 37 + (i % 3) * 7} ${566 + (i % 4) * 6}q3-34 ${i % 2 ? 9 : -6}-58l7-13 4 15q-3 30-1 56z`} />
          ))}
        </g>
        <path className="p-madera-luz" d="M0 520h330v9H0zM0 546h330v9H0zM40 500h10v80H40zM130 500h10v80h-10zM220 500h10v80h-10zM310 500h10v80h-10z" />
      </>
    ),
  },
  aldea: {
    lejos: <Montes />,
    medio: (
      <>
        <Colinas />
        <Arbol x={470} y={444} s={0.85} />
        <Casa x={590} y={456} s={1.05} humo />
        <g transform="translate(728 462)">
          <path className="p-muro" d="M-32 4v-150h64V4z" />
          <path className="p-muro-sombra" d="M-32 4v-150h25V4z" />
          <path className="p-techo" d="M-42-146 0-238l42 92z" />
          <path className="p-techo-luz" d="M0-238l42 92H12z" />
          <path className="p-luz" d="M-9-96v-16a9 9 0 0 1 18 0v16z" />
          <path className="p-madera" d="M-15 4v-30a15 15 0 0 1 30 0V4zM-2-262h4v26h-4zM-9-254H9v4H-9z" />
        </g>
        <Casa x={860} y={458} s={1.2} w={104} />
        <Casa x={1000} y={450} s={0.9} humo />
        <Arbol x={1090} y={446} s={0.95} />
        <Casa x={330} y={452} s={0.8} />
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path fill="#f0dcae" opacity=".85" d="M700 470c-10 40-120 60-140 130h240c-10-60-60-92-56-130z" />
        <Arbusto x={120} y={552} s={1.2} />
        <Arbusto x={1100} y={548} s={1.1} />
        <Hierba xs={[260, 420, 900, 1010]} />
      </>
    ),
  },
  bosque: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 330 30 262l30 60 34-96 36 92 32-70 36 84 40-112 40 104 32-78 40 88 36-102 38 96 30-60 34 74 40-110 42 106 32-72 38 84 40-104 38 92 34-66 36 78 40-98 42 94 34-58 40 70 34-86 40 84 36-60 36 66v280H0z" />
        <path className="p-lejos-luz" d="m354 262 40 104h-26zM594 216l42 106h-28zM872 248l38 92h-24zM1062 250l42 94h-26z" />
      </>
    ),
    medio: (
      <>
        <path className="p-medio" d="M0 446c200-50 380-30 600-20s400-30 600-6v180H0z" />
        {[60, 170, 268, 380, 470].map((x, i) => (
          <Pino key={x} x={x} y={470 - (i % 2) * 16} s={1.35 + (i % 3) * 0.2} />
        ))}
        {[850, 950, 1050, 1150].map((x, i) => (
          <Pino key={x} x={x} y={468 - (i % 2) * 14} s={1.4 + (i % 2) * 0.35} />
        ))}
        <linearGradient id="rayo-de-sol" x2="0" y2="1">
          <stop stopColor="#fff6c9" stopOpacity=".6" />
          <stop offset="1" stopColor="#fff6c9" stopOpacity="0" />
        </linearGradient>
        <path fill="url(#rayo-de-sol)" d="M690 0h120L770 470H590z" />
        <Pino x={600} y={450} s={0.8} />
        <Pino x={760} y={446} s={0.75} />
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path fill="#e9dca4" opacity=".6" d="M668 452c10 40-90 80-130 148h240c-10-60-80-100-64-148z" />
        <g transform="translate(1090 600)">
          <path className="p-madera" d="M-44 0c10-80 6-190-8-330L36-352C28-220 34-90 62 0z" />
          <path className="p-madera-luz" d="M2-340 36-352C28-220 34-90 62 0H24C4-110-4-220 2-340z" />
        </g>
        <path className="p-cerca" d="M960 250c-20-90 60-150 130-130 40-60 110-40 110-40v230c-60 40-120 20-140-10-50 20-90-10-100-50z" />
        <path className="p-cerca-luz" d="M1090 120c40-60 110-40 110-40v120c-40-40-80-60-110-80z" />
        <Arbusto x={90} y={560} s={1.5} />
        <Hierba xs={[230, 330, 860, 960]} />
      </>
    ),
  },
  torre: {
    lejos: <Montes />,
    medio: (
      <>
        <path className="p-medio" d="M0 446c200-40 380-10 520-40 90-20 160-60 260-60s160 40 420 70v184H0z" />
        <path className="p-medio-luz" d="M780 346c100 0 160 40 420 70v40c-160-20-260-90-420-110z" />
        <g transform="translate(770 400)">
          <path className="p-muro" d="M-150 10v-92h22v14h20v-14h22v14h20v-14h172v14h20v-14h22v14h20v-14h22v92z" />
          <path className="p-muro-sombra" d="M-150 10v-92h22v14h20v-14h22v92z" />
          <path className="p-hueco" d="M-22 10v-40a22 22 0 0 1 44 0v40z" />
        </g>
        <Torre x={630} y={408} s={0.95} alto={150} />
        <Torre x={770} y={330} s={0.95} alto={130} />
        <Torre x={912} y={410} s={1} alto={176} />
      </>
    ),
    vivo: (
      <>
        <Bandera x={632} y={188} s={0.8} />
        <Bandera x={772} y={129} s={0.8} color="#f2b33a" />
        <Bandera x={914} y={150} s={0.85} />
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path fill="#efe0c0" opacity=".8" d="M752 420c10 40-150 80-190 180h250c0-70-20-140-14-180z" />
        <Pino x={300} y={500} s={1.1} capa="cerca" />
        <Pino x={372} y={512} s={0.85} capa="cerca" />
        <Pino x={1080} y={508} s={1.1} capa="cerca" />
        <Hierba xs={[180, 460, 940]} />
      </>
    ),
  },
  montana: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 390 160 230l90 80 170-200 130 170 60-50 130-160 190 220 90-70 180 170v220H0z" />
        <path className="p-lejos-luz" d="m420 110 130 170-60 60-30-90zM740 70l190 220-90 40-60-110zM160 230l90 80-60 20z" />
        <path className="p-blanco" d="m420 110-62 74 32-8 18 22 26-20 30 12zM740 70l-66 80 34-6 22 24 30-26 38 16 2-10z" />
      </>
    ),
    medio: (
      <>
        <path className="p-medio" d="M0 452 130 340l120 90 150-60 170 90 140-100 130 60 180-110 180 100v190H0z" />
        <path className="p-medio-luz" d="m1020 310 180 100v50l-150-50zM710 360l130 60-90 20zM130 340l120 90-80 0z" />
        <Pino x={560} y={470} s={0.7} />
        <Pino x={610} y={478} s={0.85} />
        <Pino x={900} y={458} s={0.75} />
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path fill="#efe6d4" opacity=".7" d="M790 440c30 30-120 40-90 74s-60 50-110 86h180c40-30 90-56 60-92s60-40 0-68z" />
        <Pino x={180} y={520} s={1.25} capa="cerca" />
        <Pino x={270} y={532} s={0.95} capa="cerca" />
        <Pino x={1070} y={516} s={1.3} capa="cerca" />
        <g transform="translate(960 560)">
          <path className="p-muro-sombra" d="M-60 6c0-30 20-48 46-46 26-14 64 4 66 46z" />
          <path className="p-muro" d="M0-46c30-6 52 16 52 52H20C22-16 14-36 0-46z" />
        </g>
      </>
    ),
  },
  nieve: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 390 150 240l100 90 160-190 140 170 60-40 130-150 180 200 100-70 180 160v240H0z" />
        <path className="p-lejos-luz" d="m410 140 140 170-60 40-40-80zM740 120l180 200-90 30-50-100zM150 240l100 90-60 10z" />
      </>
    ),
    medio: (
      <>
        <Colinas y={6} />
        <Casa x={780} y={462} s={1.1} humo />
        <path className="p-blanco" d="M702 398 780 340l80 60-10 8-70-50-68 50z" />
        {[430, 500, 960, 1040].map((x, i) => (
          <Pino key={x} x={x} y={466 - (i % 2) * 10} s={1 + (i % 2) * 0.3} />
        ))}
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path className="p-medio-luz" opacity=".6" d="M0 540c200-30 420-20 640 6s380 10 560-20v74H0z" />
        <Pino x={150} y={530} s={1.3} capa="medio" />
        <Pino x={1110} y={530} s={1.4} capa="medio" />
      </>
    ),
  },
  puerto: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 392c60-50 140-60 210-20 60-40 150-30 190 24v40H0zM960 400c40-60 130-70 240-30v60H960z" />
        <path className="p-medio" d="M0 408h1200v192H0z" />
        <path className="p-medio-luz" d="M620 408h580v24c-200 6-400 2-580-24zM80 440h180v5H80zM340 462h140v5H340zM960 456h170v5H960z" />
      </>
    ),
    vivo: (
      <g className="barco">
        <g transform="translate(730 470)">
          <path className="p-madera" d="M-4-8v-262h8V-8zM-92-20v-190h7v190zM84-16v-170h7v170z" />
          <path className="p-blanco" d="M8-262c56 20 74 80 52 132H8zM-82-204c44 16 56 62 40 100h-40zM94-180c36 14 46 50 32 84H94z" />
          <path fill="#ead9bd" d="M8-120c62 6 78 46 60 88H8zM-82-96c44 4 54 32 42 64h-42z" />
          <path className="p-techo" d="M-150-46h300c-6 46-40 78-86 78h-140c-40 0-70-30-74-78z" />
          <path className="p-techo-luz" d="M30-46h120c-6 46-40 78-86 78H20c20-24 20-50 10-78z" />
          <path className="p-muro" d="M-156-56h312v12h-312z" />
          <circle cx="-86" cy="-18" r="8" className="p-luz" />
          <circle cx="-46" cy="-18" r="8" className="p-luz" />
          <circle cx="86" cy="-18" r="8" className="p-luz" />
          <path fill="#e0475c" d="M4-270h40l-9 9 9 9H4z" />
        </g>
      </g>
    ),
    cerca: (
      <>
        <g className="ola">
          <path className="p-cerca" d="M-40 500q40-24 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0v110H-40z" />
          <path className="p-cerca-luz" d="M-40 536q40-20 80 0t80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0 80 0v8q-40-20-80 0t-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0-80 0z" opacity=".7" />
        </g>
        <path className="p-madera" d="M40 496h22v110H40zM180 496h22v110h-22zM320 496h22v110h-22z" />
        <path className="p-madera-luz" d="M0 486h380v20H0z" />
        <path className="p-madera" d="M0 506h380v8H0zM70 452h52v36H70z" />
        <path className="p-techo-luz" d="M240 446a22 20 0 0 1 44 0v42h-44z" />
      </>
    ),
  },
  cueva: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 0h1200v600H0z" opacity=".55" />
        <path fill="#a9e6e0" opacity=".28" d="M560 470V250a180 180 0 0 1 360 0v220z" />
        <path className="p-lejos-luz" opacity=".5" d="M600 470V256a140 140 0 0 1 280 0v214z" />
      </>
    ),
    medio: (
      <>
        <path className="p-medio" d="M0 0h1200v130l-40 60-34-70-46 100-38-90-30 40-60-70H790L740 40l-56 60-96 20-40 90-36-80-40 60-46-70-60 30-50 110-46-110-60 30L170 90l-60 120-44-90L0 190z" />
        <path className="p-medio-luz" d="m1160 190-34-70 30 20zM1080 220l-38-90 34 26zM548 210l-36-80 34 24zM270 290l-46-110 40 30z" />
        <path className="p-medio" d="M0 470c180-40 360-20 560-16h360c120-4 200 0 280 10v136H0z" />
        <Columna x={560} y={462} s={1.2} alto={190} />
        <Columna x={920} y={462} s={1.2} alto={190} />
        <path className="p-muro" d="M520 236q220-150 440 0v-26q-220-150-440 0z" />
        <g transform="translate(740 470)">
          <path className="p-muro-sombra" d="M-84 4-72-52H72L84 4z" />
          <path className="p-muro" d="M-94-52-80-72H80l14 20zM10 4l4-56h58L84 4z" />
          <path fill="#7ff0e0" d="M0-46l9 14-9 14-9-14z" />
        </g>
      </>
    ),
    vivo: (
      <>
        {[440, 1040].map((x) => (
          <g key={x} transform={`translate(${x} 330)`}>
            <circle r="78" cy="-20" fill="#ffc46b" fillOpacity=".2" className="pulso" />
            <path className="p-madera" d="M-6 60-10 0h20L6 60z" />
            <g className="llama">
              <path className="p-fuego" d="M0-58c5 16 20 24 18 42C16-4 8 2 0 2s-17-6-18-18c0-13 8-17 10-28 6 4 8 8 8 13 2-8 2-18 0-27z" />
              <path className="p-fuego-luz" d="M1-32c2 8 9 12 9 21C9-3 5 1 0 1s-9-4-9-11c0-7 4-9 5-15 3 2 4 5 4 7z" />
            </g>
          </g>
        ))}
      </>
    ),
    cerca: (
      <>
        <path className="p-cerca" d="M0 520c80-90 130-20 220-30 80 20 200 16 400 16s360-20 440-10 70-60 140-20v124H0z" />
        <path className="p-cerca-luz" d="M1060 496c60 10 80-50 140-20v26c-50-20-80 20-140-6zM60 474c50-30 90 10 130 12-50 10-90-20-130-12z" />
        <path className="p-cerca" d="M80 520 116 390l34 130zM150 530l22-84 26 84zM1010 520l26-104 28 104z" />
        <path className="p-cerca-luz" d="m116 390 34 130h-22zM1036 416l28 104h-20z" />
      </>
    ),
  },
  taberna: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 0h1200v600H0z" />
        <path className="p-lejos-luz" d="M0 120h1200v10H0zM0 240h1200v8H0zM0 360h1200v8H0z" opacity=".6" />
        <path className="p-medio" d="M0 0h1200v62H0zM150 62h34v400h-34zM470 62h30v400h-30zM1080 62h34v400h-34z" />
        <path className="p-medio-luz" d="M0 52h1200v12H0zM174 64h10v398h-10zM492 64h8v398h-8zM1104 64h10v398h-10z" />
      </>
    ),
    medio: (
      <>
        <g transform="translate(770 470)">
          <path className="p-muro-sombra" d="M-150 4v-250h300V4z" />
          <path className="p-muro" d="M-150-246 -120-410h240l30 164zM60 4v-250h90V4z" />
          <path className="p-muro-sombra" d="M-150-246-120-410h60l-20 164z" />
          <path className="p-madera-luz" d="M-170-256h340v24h-340z" />
          <path className="p-hueco" d="M-92 4v-120a92 92 0 0 1 184 0V4z" />
        </g>
        <g transform="translate(310 300)">
          <path className="p-madera" d="M-100 40h210v12h-210zM-100-50h210v12h-210z" />
          <path fill="#7cbf8a" d="M-80 40v-40l8-10v-14h10v14l8 10v40z" />
          <path fill="#e0846a" d="M-36 40V6h26v34zM80 40V-6h22v46z" />
          <path fill="#f2c14a" d="M10 40V-4l8-8v-12h10v12l8 8v44z" />
          <path fill="#9aa8e0" d="M-84-50v-34h24v34zM-20-50v-44h20v44zM50-50v-30h34v30z" />
        </g>
        <g transform="translate(1010 470)">
          <path className="p-madera-luz" d="M-44 4c-14-40-14-70 0-110h84c14 40 14 70 0 110z" />
          <path className="p-madera" d="M-44 4c-14-40-14-70 0-110h24c-12 40-12 70 0 110zM-52-86h100v10H-52zM-52-28h100v10H-52z" />
        </g>
      </>
    ),
    vivo: (
      <>
        <circle cx="770" cy="420" r="190" fill="#ffcf7a" fillOpacity=".2" className="pulso" />
        <Fuego x={770} y={466} s={1.35} />
      </>
    ),
    cerca: (
      <>
        <path className="p-cerca" d="M0 470h1200v130H0z" />
        <path className="p-cerca-luz" d="M0 470h1200v10H0zM0 512h1200v5H0zM0 552h1200v5H0z" />
        <g transform="translate(300 560)">
          <path className="p-madera-luz" d="M-180-92h360v18h-360z" />
          <path className="p-madera" d="M-180-74h360v10h-360zM-140-64h18V30h-18zM122-64h18V30h-18z" />
          <path fill="#f4d9a0" d="M-60-92v-34h32v34zM60-92v-28h30v28z" />
          <path className="p-blanco" d="M-64-126a20 9 0 0 1 40 0zM56-120a19 8 0 0 1 38 0z" />
        </g>
      </>
    ),
  },
  ritual: {
    lejos: <Montes />,
    medio: (
      <>
        <Colinas y={10} />
        <Menhir x={560} y={468} alto={150} ancho={50} />
        <Menhir x={650} y={452} alto={190} ancho={52} />
        <Menhir x={830} y={452} alto={196} ancho={52} />
        <path className="p-muro" d="M618 262 640 236h202l26 24-8 18H624z" />
        <path className="p-muro-sombra" d="m618 262 22-26h60l-6 42h-70z" />
        <Menhir x={925} y={468} alto={156} ancho={50} />
        <Menhir x={1020} y={480} alto={110} ancho={44} />
        <Menhir x={470} y={482} alto={100} ancho={42} />
      </>
    ),
    vivo: (
      <g className="pulso">
        <ellipse cx="740" cy="478" rx="150" ry="26" fill="#ffb7e4" opacity=".35" />
        <ellipse cx="740" cy="478" rx="118" ry="19" fill="none" stroke="#ffe3f6" strokeWidth="4" />
        <ellipse cx="740" cy="478" rx="78" ry="12" fill="none" stroke="#ffe3f6" strokeWidth="3" />
        <path d="M740 460 806 484H674zM740 496 676 470h128z" fill="none" stroke="#ffe3f6" strokeWidth="3" />
        <path fill="#ffd9f1" opacity=".45" d="M690 474 706 280h68l16 194z" />
        <path fill="#fff" opacity=".9" d="m740 330 16 26-16 26-16-26z" />
      </g>
    ),
    cerca: (
      <>
        <Suelo />
        <Arbusto x={140} y={552} s={1.2} />
        <Hierba xs={[250, 400, 620, 860, 1090]} />
      </>
    ),
  },
  ruinas: {
    lejos: <Montes />,
    medio: (
      <>
        <Colinas />
        <path className="p-muro-sombra" d="M560 470h400v14H560zM580 456h360v14H580z" />
        <Columna x={620} y={458} s={1.05} alto={170} />
        <Columna x={706} y={458} s={1.05} alto={170} />
        <Columna x={800} y={458} s={1.05} alto={112} rota />
        <Columna x={894} y={458} s={1.05} alto={170} />
        <path className="p-muro" d="M584 262h170v-20H584zM574 244l94-56 60 34 26 22zM862 262h64l10-22-66 4z" />
        <path className="p-muro-sombra" d="m574 244 94-56-20 56z" />
        <path className="p-medio" d="M604 300q8 60-6 96 18-30 18-92zM880 300q10 50 2 86 14-34 8-88z" />
        <Arbol x={1040} y={446} s={1.05} />
        <Arbol x={450} y={452} s={0.9} />
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path className="p-muro" d="M930 556h90v-24h-90zM240 566l70-24 14 24z" />
        <path className="p-muro-sombra" d="M930 556h34v-24h-34zM240 566l70-24-28 24z" />
        <Arbusto x={120} y={556} s={1.1} />
        <Hierba xs={[360, 500, 860, 1100]} />
      </>
    ),
  },
  pantano: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 380c100-60 220-70 330-30 90-50 220-40 300 10 110-50 260-40 340 0 80-30 160-20 230 10v230H0z" />
        <path className="p-lejos-luz" d="M970 360c80-30 160-20 230 10v40c-70-30-150-46-230-50z" />
      </>
    ),
    medio: (
      <>
        <path fill="#7fae9b" d="M0 440h1200v160H0z" />
        <path fill="#a9cdb2" d="M560 452h330v7H560zM660 480h180v6H660zM120 470h160v6H120zM940 474h180v6H940z" />
        <g className="p-madera">
          <path d="M610 470c16-90 4-150-34-210l14-8c22 24 34 48 40 74 6-34 26-60 60-78l8 12c-34 24-50 58-52 98 14-20 32-32 56-36l4 12c-38 14-54 40-52 136z" />
          <path d="M900 468c-8-80 0-140 22-196-16-24-36-38-60-44l4-12c32 6 54 22 66 46 14-26 34-44 62-54l6 12c-40 22-60 70-62 118 18-16 34-22 52-20v12c-34 6-50 40-46 138z" />
        </g>
        <path className="p-medio" d="M560 250c6 50-6 70 2 96M690 256c-8 40 4 56-4 90M862 218c4 44-8 60 0 96M994 222c-6 40 6 60-2 88" fill="none" stroke="var(--medio)" strokeWidth="9" strokeLinecap="round" />
      </>
    ),
    cerca: (
      <>
        <path className="p-cerca" d="M0 520c110-40 260-36 370 0 60 20 90 50 100 80H0zM1200 500c-120-20-240 0-310 40-34 20-50 40-56 60h366z" />
        <path className="p-cerca-luz" d="M1200 500c-120-20-240 0-310 40 110-24 210-26 310-10z" />
        <ellipse className="p-medio-luz" cx="600" cy="552" rx="42" ry="10" />
        <ellipse className="p-medio-luz" cx="730" cy="574" rx="54" ry="12" />
        <circle cx="742" cy="564" r="8" fill="#f7b2cf" />
        <g className="p-madera">
          <path d="M210 540c4-60 0-90-4-130h6c6 40 10 74 8 130zM240 546c0-60 8-100 18-140h6c-10 44-14 84-12 140zM1040 540c0-60-6-90-14-124h6c12 40 18 70 18 124z" />
        </g>
        <path className="p-techo-luz" d="M202 372h13v44h-13zM256 368h13v44h-13zM1021 376h13v44h-13z" />
      </>
    ),
  },
  desierto: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 420c160-70 320-60 460-10 160-80 340-90 480-10 90-30 180-30 260 0v200H0z" />
        <path className="p-techo" d="M560 420 740 214l180 206z" />
        <path className="p-techo-luz" d="M740 214 920 420H790z" />
        <path className="p-lejos-luz" d="M620 420c100-50 220-70 320-20 90-30 180-30 260 0v30H620z" />
      </>
    ),
    medio: (
      <>
        <path className="p-medio" d="M0 470c200-80 380-20 560-14s360-70 640-30v174H0z" />
        <path className="p-medio-luz" d="M560 456c190 6 360-70 640-30v30c-240-30-420 40-640 0z" />
        <Columna x={990} y={460} s={0.9} alto={120} rota />
        <Columna x={1050} y={464} s={0.9} alto={76} rota />
        <g transform="translate(470 470)">
          <path fill="#4f9a6b" d="M-13 4v-110a13 13 0 0 1 26 0v40h10v-24a10 10 0 0 1 20 0v26a18 18 0 0 1-18 18H13V4z" />
          <path fill="#4f9a6b" d="M-13-40h-12a16 16 0 0 1-16-16v-20a9 9 0 0 1 18 0v16h10z" />
          <path fill="#79b987" d="M4-118q9 3 9 12V4H4z" />
        </g>
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path className="p-muro" d="M180 560c0-16 16-24 34-20 8-12 30-8 32 6 10 0 16 6 16 14z" />
        <Hierba xs={[340, 900, 1080]} />
      </>
    ),
  },
  feria: {
    lejos: (
      <>
        <path className="p-lejos" d="M0 420V330h50v-40l30-30 30 30v60h60V270h16v-26h14v26h16v80h70v-60l40-36 40 36v50h64V250l34-60 34 60v90h60v-60l36-34 36 34v70h70V240h18v-30h14v30h18v100h60v-60l44-40 44 40v70h60v-90l32-50 32 50v100h70v250H0z" />
        <path className="p-lejos-luz" d="m564 190 34 60v90h-20zM936 240l44 40v70h-30zM1072 210l32 50v100h-20z" />
      </>
    ),
    medio: (
      <>
        <path className="p-medio" d="M0 440h1200v160H0z" />
        <path className="p-medio-luz" d="M0 440h1200v14H0z" />
        <Puesto x={620} y={476} s={1.12} />
        <Puesto x={820} y={470} s={1.12} color="#3b86c8" />
        <Puesto x={1020} y={478} s={1.05} color="#8a5cc9" />
        <Puesto x={420} y={478} s={1} color="#3a9a6a" />
        <path d="M300 200q180 90 340 10t340 6 300-10" fill="none" stroke="#fff7e8" strokeWidth="4" />
        {[340, 400, 460, 520, 580, 680, 740, 800, 860, 920, 1000, 1060, 1120].map((x, i) => (
          <path key={x} fill={['#e0475c', '#f2b33a', '#3b86c8', '#3a9a6a'][i % 4]} d={`M${x - 14} ${[219, 236, 244, 244, 234, 197, 188, 192, 204, 216, 214, 206, 202][i]}h28l-14 32z`} />
        ))}
      </>
    ),
    cerca: (
      <>
        <path className="p-cerca" d="M0 510h1200v90H0z" />
        <path className="p-cerca-luz" d="M40 532h70v12H40zM160 556h90v12h-90zM330 530h80v12h-80zM500 560h90v12h-90zM660 532h80v12h-80zM830 558h90v12h-90zM990 530h80v12h-80zM1100 560h90v12h-90z" />
      </>
    ),
  },
  campamento: {
    lejos: <Montes />,
    medio: (
      <>
        <Colinas />
        {[90, 170, 250, 1010, 1090, 1170].map((x, i) => (
          <Pino key={x} x={x} y={462 - (i % 2) * 12} s={1.2 + (i % 3) * 0.2} />
        ))}
        <Tienda x={600} y={474} s={1.2} />
        <Tienda x={890} y={478} s={1.35} />
      </>
    ),
    vivo: (
      <>
        <circle cx="742" cy="470" r="130" fill="#ffcf7a" fillOpacity=".28" className="pulso" />
        <Fuego x={742} y={498} s={1.05} />
        <Bandera x={602} y={320} s={0.7} />
        <Bandera x={892} y={305} s={0.8} color="#f2b33a" />
      </>
    ),
    cerca: (
      <>
        <Suelo />
        <path className="p-madera-luz" d="M640 540h84a11 11 0 0 1 0 22h-84a11 11 0 0 1 0-22zM770 544h90a11 11 0 0 1 0 22h-90a11 11 0 0 1 0-22z" />
        <circle className="p-madera" cx="724" cy="551" r="8" />
        <circle className="p-madera" cx="860" cy="555" r="8" />
        <Arbusto x={140} y={560} s={1.2} />
        <Hierba xs={[300, 420, 980, 1100]} />
      </>
    ),
  },
};

/* ---------- Lo que flota en el aire ---------- */

type Mota = 'luciernaga' | 'ascua' | 'copo';
const AIRE: Partial<Record<Motivo, Mota>> = { bosque: 'luciernaga', pantano: 'luciernaga', ritual: 'luciernaga', cueva: 'luciernaga', nieve: 'copo', campamento: 'ascua', taberna: 'ascua' };

function Motas({ tipo, n = 9 }: { tipo: Mota; n?: number }) {
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        // Posiciones repartidas y fijas: al azar cambiarían en cada dibujo.
        const x = (i * 61.8 + 7) % 100;
        const y = tipo === 'copo' ? -4 : tipo === 'ascua' ? 74 + ((i * 7) % 20) : 40 + ((i * 23) % 42);
        const tam = tipo === 'copo' ? 4 + (i % 3) * 2 : 3 + (i % 3);
        const estilo: CSSProperties = {
          left: `${x}%`,
          top: `${y}%`,
          width: tam,
          height: tam,
          background: tipo === 'copo' ? '#fff' : tipo === 'ascua' ? '#ffb257' : '#fff3a6',
          animationName: tipo,
          animationDuration: `${(tipo === 'copo' ? 6 : 3.4) + (i % 4) * 0.9}s`,
          animationDelay: `${-(i * 0.83).toFixed(2)}s`,
        };
        return <span key={i} className="mota" style={estilo} />;
      })}
    </>
  );
}

const NUBE = 'M24 60a19 19 0 0 1-1-38 30 30 0 0 1 56-9 22 22 0 0 1 28 19 14.500 14.500 0 0 1-3 28z';

/** El sol y la luna de este mundo son un d20. */
function Astro() {
  return (
    <span className="astro">
      <svg viewBox="0 0 100 100" aria-hidden>
        <path fill="var(--astro)" d="M50 4 90 27v46L50 96 10 73V27z" />
        <path fill="#fff" opacity=".5" d="m50 28 23 39H27z" />
        <path fill="#fff" opacity=".28" d="M50 4 90 27 50 28zM90 27 73 67 50 28zM90 27v46L73 67z" />
        <path fill="#b8701c" opacity=".14" d="M10 27 27 67 10 73zM10 73l40 23-23-29zM50 96l23-29H27z" />
      </svg>
    </span>
  );
}

/** Paisaje del lugar. `quieto` lo deja sin animaciones (miniaturas). */
export const Paisaje = memo(function Paisaje({ ambiente, quieto = false }: { ambiente: Ambiente; quieto?: boolean }) {
  const { motivo, paleta: p, combate } = ambiente;
  const e = ESCENAS[motivo];
  const interior = motivo === 'cueva' || motivo === 'taberna';
  const aire = combate ? 'ascua' : AIRE[motivo];
  const vars = {
    '--cielo-1': p.cielo[0],
    '--cielo-2': p.cielo[1],
    '--cielo-3': p.cielo[2],
    '--astro': p.astro,
    '--nube': p.nube,
    '--lejos': p.lejos,
    '--lejos-luz': p.lejosLuz,
    '--medio': p.medio,
    '--medio-luz': p.medioLuz,
    '--cerca': p.cerca,
    '--cerca-luz': p.cercaLuz,
    '--muro': p.muro,
    '--muro-sombra': p.muroSombra,
    '--techo': p.techo,
    '--techo-luz': p.techoLuz,
  } as CSSProperties;
  const capa = (contenido: ReactNode, viaje: string, clase = '') =>
    contenido && (
      <svg className={`capa ${quieto ? '' : 'viaja'} ${clase}`} style={{ ['--viaje' as string]: viaje }} viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice">
        {contenido}
      </svg>
    );
  return (
    <div className="paisaje" style={vars} aria-hidden>
      {!interior && <Astro />}
      {!interior && !quieto && (
        <>
          <span className="nube" style={{ top: '16%', animationDuration: '95s', animationDelay: '-34s' }}>
            <svg viewBox="0 0 124 62" opacity=".85" style={{ width: 98 }}>
              <path d={NUBE} />
            </svg>
          </span>
          <span className="nube" style={{ top: '5%', animationDuration: '130s', animationDelay: '-88s' }}>
            <svg viewBox="0 0 124 62" opacity=".7" style={{ width: 72 }}>
              <path d={NUBE} />
            </svg>
          </span>
          <span className="nube" style={{ top: '30%', animationDuration: '150s', animationDelay: '-20s' }}>
            <svg viewBox="0 0 124 62" opacity=".55" style={{ width: 54 }}>
              <path d={NUBE} />
            </svg>
          </span>
        </>
      )}
      {/* Al llegar a un lugar nuevo, las capas entran a distinta velocidad: se siente el viaje. */}
      <div key={motivo} style={{ position: 'absolute', inset: 0 }}>
        {capa(e.lejos, '3%')}
        {capa(e.medio, '7%')}
        {capa(e.vivo, '7%')}
        {capa(e.cerca, '14%')}
      </div>
      {aire && !quieto && <Motas tipo={aire} />}
    </div>
  );
});
