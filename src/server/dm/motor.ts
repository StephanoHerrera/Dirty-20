import type { DB } from '../db';
import * as repo from '../game/repo';
import type { Salas } from '../game/sala';
import type { Azar } from '../../shared/dice';
import { ErrorLLM, costo, type MensajeLLM, type ProveedorLLM } from '../llm';
import { DEFINICIONES, ErrorHerramienta, agregarObjeto, ejecutar, moverReloj, pasarRondas, resolverTirada, type Contexto, type ImagenParaDM } from './herramientas';
import { promptFinSesion, promptResumen, promptSistema, promptTurno, separarSugerencias, type Entrada } from './prompt';
import type { EstadoJuego, SesionCero } from '../../shared/juego';
import { PREPARABLES } from '../../shared/contenido';
import type { Mensaje, ResumenSesion } from '../../shared/types';
import { normalizar } from '../game/repo';

const MAX_PASOS = 8; // rondas de herramientas por turno
const MAX_ERRORES = 2; // reintentos permitidos ante llamadas inválidas
const HISTORIAL = 20; // mensajes recientes que ve la IA
const RESUMIR_CADA = 15; // turnos

export interface OpcionesMotor {
  maxUsdMes: number;
  azar: Azar;
  /** Imágenes de la biblioteca (Fase 4). */
  imagenes?: (campanaId: string) => ImagenParaDM[];
  /** Quita la marca de secreta cuando el DM muestra una imagen. */
  revelar?: (campanaId: string, id: string) => void;
}

/** El DM: arma el contexto, llama a la IA, valida sus herramientas y guarda todo. */
export class MotorDM {
  /** Una sola llamada de IA en curso por campaña. */
  private enCurso = new Map<string, Promise<void>>();
  /** Lo que llega mientras el DM piensa se aplica al terminar (para no pisar el estado del turno). */
  private cola = new Map<string, (() => void)[]>();

  constructor(
    private db: DB,
    private salas: Salas,
    public proveedor: ProveedorLLM,
    private o: OpcionesMotor,
  ) {}

  ocupado(campanaId: string) {
    return this.enCurso.has(campanaId);
  }

  /** Espera a que termine lo que esté corriendo (útil en pruebas). */
  async esperar(campanaId: string) {
    while (this.enCurso.has(campanaId)) await this.enCurso.get(campanaId);
  }

  private contexto(campanaId: string): Contexto & { campanaId: string } {
    return {
      campanaId,
      estado: repo.leerEstado(this.db, campanaId),
      personajes: repo.listarPersonajes(this.db, campanaId),
      jugadores: repo.listarJugadores(this.db, campanaId),
      imagenes: this.o.imagenes?.(campanaId) ?? [],
      azar: this.o.azar,
      publicar: (m) => this.salas.publicar(campanaId, { autorId: null, ...m }),
      revelar: (id) => this.o.revelar?.(campanaId, id),
    };
  }

  private guardar(ctx: Contexto & { campanaId: string }) {
    repo.guardarEstado(this.db, ctx.campanaId, ctx.estado);
    for (const p of ctx.personajes) repo.guardarPersonaje(this.db, ctx.campanaId, p.jugadorId, p.personaje);
    this.salas.avisarPersonajes(ctx.campanaId);
    this.salas.avisarJuego(ctx.campanaId);
  }

  private cambiarEstado(campanaId: string, cambio: (e: EstadoJuego) => void) {
    const e = repo.leerEstado(this.db, campanaId);
    cambio(e);
    repo.guardarEstado(this.db, campanaId, e);
    this.salas.avisarJuego(campanaId);
    return e;
  }

  /* ---------- Entradas de los jugadores ---------- */

  /** Un jugador declara lo que hace su personaje. */
  accion(campanaId: string, jugadorId: string, texto: string) {
    if (this.encolar(campanaId, () => this.accion(campanaId, jugadorId, texto))) return;
    const jugador = repo.obtenerJugador(this.db, jugadorId)!;
    const pj = repo.personajeDe(this.db, campanaId, jugadorId);
    const personaje = pj?.personaje.nombre ?? jugador.nombre;
    this.salas.publicar(campanaId, { tipo: 'jugador', autor: jugador.nombre, autorId: jugadorId, texto, extra: { accion: true, personaje } });
    const e = this.cambiarEstado(campanaId, (e) => {
      e.acciones.push({ jugadorId, jugador: jugador.nombre, personaje, texto });
      e.ultimaAccion[jugadorId] = e.turnos;
    });
    if (this.listo(campanaId, e)) void this.turno(campanaId, { tipo: 'acciones' });
  }

  private encolar(campanaId: string, f: () => void): boolean {
    if (!this.enCurso.has(campanaId)) return false;
    const c = this.cola.get(campanaId) ?? [];
    c.push(f);
    this.cola.set(campanaId, c);
    return true;
  }

  /** ¿Ya actuaron todos los que se esperaba? En combate basta con el personaje en turno. */
  listo(campanaId: string, e = repo.leerEstado(this.db, campanaId)): boolean {
    if (!e.iniciada || e.tiradasPendientes.length || !e.acciones.length) return false;
    const jugadores = repo.listarJugadores(this.db, campanaId);
    const personajes = repo.listarPersonajes(this.db, campanaId);
    if (e.combate) {
      const actual = e.combate.orden[e.combate.turno];
      if (actual?.tipo !== 'pj') return true;
      const pj = personajes.find((p) => p.id === actual.id);
      return !pj || e.acciones.some((a) => a.jugadorId === pj.jugadorId && !a.giro);
    }
    const esperados = personajes.filter((p) => !jugadores.find((j) => j.id === p.jugadorId)?.ausente).map((p) => p.jugadorId);
    // No se espera a quien cerró la página o se le fue el internet (si nadie está conectado, se espera a todos).
    const conectados = esperados.filter((id) => this.salas.estaConectado(campanaId, id));
    const presentes = conectados.length ? conectados : esperados;
    // Tampoco a un héroe inconsciente: no puede hacer nada hasta que lo ayuden (si cayeron todos, se espera a todos).
    const enPie = presentes.filter((id) => (personajes.find((p) => p.jugadorId === id)?.personaje.estado?.pv ?? 1) > 0);
    return (enPie.length ? enPie : presentes).every((id) => e.acciones.some((a) => a.jugadorId === id && !a.giro));
  }

  /** Alguien se desconectó: si ya solo faltaba esa persona, el DM sigue. */
  revisar(campanaId: string) {
    if (this.ocupado(campanaId)) return;
    const e = repo.leerEstado(this.db, campanaId);
    if (e.dm === 'libre' && this.listo(campanaId, e)) void this.turno(campanaId, { tipo: 'acciones' });
  }

  /** Lo que el grupo decidió por votación va al DM como la acción de todos, y el DM responde. */
  decisionGrupo(campanaId: string, texto: string) {
    if (this.encolar(campanaId, () => this.decisionGrupo(campanaId, texto))) return;
    const e = this.cambiarEstado(campanaId, (e) => {
      e.acciones.push({ jugadorId: 'grupo', jugador: 'votación del grupo', personaje: 'Todo el grupo', texto: `Decidimos por votación: ${texto}` });
    });
    if (e.iniciada && e.dm === 'libre' && !e.tiradasPendientes.length) void this.turno(campanaId, { tipo: 'acciones' });
  }

  /** Cambia lo acordado en la sesión cero (espera a que termine el DM para no pisar su turno). */
  ajustarSesionCero(campanaId: string, cambio: (s: SesionCero) => void) {
    if (this.encolar(campanaId, () => this.ajustarSesionCero(campanaId, cambio))) return;
    this.cambiarEstado(campanaId, (e) => cambio(e.sesionCero));
  }

  /* ---------- Mecánicas de los jugadores ---------- */

  /** 🤝 Ayudar: le da ventaja a la tirada pendiente de otro, a cambio de la acción de quien ayuda. */
  ayudar(campanaId: string, jugadorId: string, tiradaId: string) {
    const e = repo.leerEstado(this.db, campanaId);
    const t = e.tiradasPendientes.find((x) => x.id === tiradaId);
    if (!t) throw new Error('Esa tirada ya no está pendiente');
    const pj = repo.personajeDe(this.db, campanaId, jugadorId);
    if (!pj) throw new Error('Necesitas un personaje para ayudar');
    if (t.jugadorId === jugadorId) throw new Error('No puedes ayudarte a ti mismo');
    if (t.tipo === 'muerte' || t.concentracion) throw new Error('En esa tirada no se puede ayudar');
    if (t.ayuda) throw new Error(`Ya le ayuda ${t.ayuda}`);
    if (e.combate) throw new Error('En combate, ayudar se hace en tu turno: escríbelo como tu acción');
    if ((pj.personaje.estado?.pv ?? 1) <= 0) throw new Error('Tu personaje no está en condiciones de ayudar');
    if (e.acciones.some((a) => a.jugadorId === jugadorId && !a.giro)) throw new Error('Ya usaste tu acción en este turno');
    if (this.encolar(campanaId, () => this.ayudar(campanaId, jugadorId, tiradaId))) return;
    const jugador = repo.obtenerJugador(this.db, jugadorId)!;
    const nombre = pj.personaje.nombre;
    this.cambiarEstado(campanaId, (x) => {
      const y = x.tiradasPendientes.find((z) => z.id === tiradaId);
      if (y) y.ayuda = nombre;
      x.acciones.push({ jugadorId, jugador: jugador.nombre, personaje: nombre, texto: `Ayudo a ${t.nombre} con su tirada (${t.etiqueta.replace(/^Tira /, '')}).` });
      x.ultimaAccion[jugadorId] = x.turnos;
    });
    this.salas.sistema(campanaId, `🤝 ${nombre} ayuda a ${t.nombre}: tira con ventaja.`);
  }

  /** 🌀 Giro del destino: una vez por sesión, un jugador agrega un detalle al mundo. No gasta su acción. */
  giro(campanaId: string, jugadorId: string, texto: string) {
    const e = repo.leerEstado(this.db, campanaId);
    if (!e.iniciada) throw new Error('Primero hay que empezar la aventura');
    const pj = repo.personajeDe(this.db, campanaId, jugadorId);
    if (!pj) throw new Error('Necesitas un personaje');
    if (e.sesion.giros.includes(jugadorId)) throw new Error('Ya usaste tu giro del destino en esta sesión');
    if (this.encolar(campanaId, () => this.giro(campanaId, jugadorId, texto))) return;
    const jugador = repo.obtenerJugador(this.db, jugadorId)!;
    const personaje = pj.personaje.nombre;
    this.salas.publicar(campanaId, { tipo: 'jugador', autor: jugador.nombre, autorId: jugadorId, texto: `🌀 Giro del destino: ${texto}`, extra: { accion: true, personaje } });
    const nuevo = this.cambiarEstado(campanaId, (x) => {
      x.sesion.giros.push(jugadorId);
      x.acciones.push({ jugadorId, jugador: jugador.nombre, personaje, texto, giro: true });
    });
    if (this.listo(campanaId, nuevo)) void this.turno(campanaId, { tipo: 'acciones' });
  }

  /** 🎒 «Ya lo tenía preparado»: paga ahora algo que compró antes de salir (una vez por sesión). */
  preparado(campanaId: string, jugadorId: string, objetoId: string) {
    const e = repo.leerEstado(this.db, campanaId);
    const pj = repo.personajeDe(this.db, campanaId, jugadorId);
    if (!pj) throw new Error('Necesitas un personaje');
    const o = PREPARABLES.find((x) => x.id === objetoId);
    if (!o) throw new Error('Eso no se consigue en una tienda normal (o cuesta más de 50 po)');
    if (e.sesion.preparados.includes(jugadorId)) throw new Error('Ya usaste «ya lo tenía preparado» en esta sesión');
    if (pj.personaje.oro < o.precio.po) throw new Error(`Cuesta ${o.precio.po} po y tienes ${pj.personaje.oro}`);
    if (this.encolar(campanaId, () => this.preparado(campanaId, jugadorId, objetoId))) return;
    const ctx = this.contexto(campanaId);
    const fila = ctx.personajes.find((p) => p.jugadorId === jugadorId)!;
    fila.personaje.oro -= o.precio.po;
    agregarObjeto(fila.personaje, { nombre: o.id, cantidad: o.precio.cantidad });
    ctx.estado.sesion.preparados.push(jugadorId);
    this.guardar(ctx);
    const cuantos = o.precio.cantidad > 1 ? `${o.precio.cantidad} × ` : '';
    this.salas.sistema(campanaId, `🎒 ¡${fila.personaje.nombre} ya lo tenía preparado! Compró ${cuantos}${o.nombre} antes de salir (−${o.precio.po} po).`);
  }

  /** 💰 Tomar algo del botín común. */
  tomarBotin(campanaId: string, jugadorId: string, indice: number, todo: boolean) {
    const e = repo.leerEstado(this.db, campanaId);
    const o = e.botin[indice];
    if (!o) throw new Error('Eso ya no está en el botín');
    const pj = repo.personajeDe(this.db, campanaId, jugadorId);
    if (!pj) throw new Error('Necesitas un personaje');
    if (this.encolar(campanaId, () => this.tomarBotin(campanaId, jugadorId, indice, todo))) return;
    const ctx = this.contexto(campanaId);
    const fila = ctx.personajes.find((p) => p.jugadorId === jugadorId)!;
    const cantidad = todo ? o.cantidad : 1;
    agregarObjeto(fila.personaje, { nombre: o.nombre, cantidad, ...(o.descripcion ? { descripcion: o.descripcion } : {}) });
    const b = ctx.estado.botin[indice];
    b.cantidad -= cantidad;
    if (b.cantidad <= 0) ctx.estado.botin.splice(indice, 1);
    this.guardar(ctx);
    this.salas.sistema(campanaId, `💰 ${fila.personaje.nombre} toma ${cantidad > 1 ? `${cantidad} × ` : ''}${o.nombre} del botín.`);
  }

  /** 🚫 Saltar esto: alguien, sin decir quién, pide dejar atrás la escena. El DM la cambia. */
  saltar(campanaId: string, tema?: string) {
    const e = repo.leerEstado(this.db, campanaId);
    if (!e.iniciada) throw new Error('La aventura aún no empieza');
    if (e.saltar) throw new Error('Ya se pidió: el DM lo cambiará en su siguiente turno');
    if (this.encolar(campanaId, () => this.saltar(campanaId, tema))) return;
    const nuevo = this.cambiarEstado(campanaId, (x) => {
      x.saltar = true;
      if (tema && x.sesionCero.evitar.length < 20 && !x.sesionCero.evitar.some((t) => normalizar(t) === normalizar(tema))) x.sesionCero.evitar.push(tema);
    });
    this.salas.sistema(campanaId, `🚫 Alguien pidió saltar esto. El DM cambiará la escena${tema ? ' y evitará ese tema' : ''}, sin preguntar quién fue.`);
    // El DM responde ya, salvo que esté esperando tiradas o la partida esté en pausa.
    if (nuevo.dm === 'libre' && !nuevo.tiradasPendientes.length) void this.turno(campanaId, { tipo: nuevo.acciones.length ? 'acciones' : 'continuar' });
  }

  /* ---------- Fin de sesión ---------- */

  /**
   * 🏁 Termina la sesión: arma una tarjeta con lo que pasó, la experiencia y los momentos destacados,
   * y empieza una sesión nueva (se renuevan el giro del destino y «ya lo tenía preparado»).
   */
  async terminarSesion(campanaId: string): Promise<ResumenSesion> {
    if (this.ocupado(campanaId)) throw new Error('Espera a que el DM termine');
    const p = this.armarFinSesion(campanaId);
    this.enCurso.set(campanaId, p.then(() => undefined, () => undefined));
    try {
      return await p;
    } finally {
      this.enCurso.delete(campanaId);
      const cola = this.cola.get(campanaId) ?? [];
      this.cola.delete(campanaId);
      for (const f of cola) {
        try {
          f();
        } catch {
          /* ya no aplica */
        }
      }
    }
  }

  private async armarFinSesion(campanaId: string): Promise<ResumenSesion> {
    const campana = repo.obtenerCampana(this.db, campanaId)!;
    const e = repo.leerEstado(this.db, campanaId);
    const personajes = repo.listarPersonajes(this.db, campanaId);
    const mensajes = repo.mensajesDesde(this.db, campanaId, e.sesion.desdeMensaje).filter((m) => !m.ooc);
    const xp = personajes
      .map((p) => ({ nombre: p.personaje.nombre, xp: p.personaje.xp - (e.sesion.xpInicio[p.id] ?? p.personaje.xp) }))
      .filter((x) => x.xp > 0);
    const destacados = momentosDestacados(mensajes);

    let historia = '';
    let frase: string | undefined;
    const narrado = mensajes.filter((m) => m.tipo === 'narracion' || (m.tipo === 'jugador' && m.accion));
    if (narrado.length) {
      try {
        const r = await this.proveedor.completar({
          mensajes: [
            { role: 'system', content: 'Eres el cronista de una partida de rol entre amigos. Resumes con precisión y humor, sin inventar nada.' },
            { role: 'user', content: promptFinSesion(mensajes) },
          ],
          maxTokens: 400,
          json: true,
        });
        this.registrar(campanaId, 'fin_sesion', r);
        const datos = JSON.parse(r.contenido.replace(/^```(json)?|```$/g, '').trim()) as { historia?: unknown; frase?: unknown; autor?: unknown };
        if (typeof datos.historia === 'string') historia = datos.historia.trim().slice(0, 700);
        // La frase tiene que ser de verdad de un jugador: si la IA la inventa, no va.
        if (typeof datos.frase === 'string' && datos.frase.trim().length > 3) {
          const buscada = normalizar(datos.frase.replace(/^[«"“]|[»"”]$/g, ''));
          const real = mensajes.find((m) => m.tipo === 'jugador' && normalizar(m.texto).includes(buscada));
          if (real) frase = `«${datos.frase.replace(/^[«"“]|[»"”]$/g, '').trim()}» — ${real.personaje ?? real.autor}`;
        }
      } catch {
        // Sin IA, la tarjeta sale igual con los números.
      }
    }
    if (!historia) historia = campana.resumen || 'Una sesión de aventuras.';

    const resumen: ResumenSesion = { numero: e.sesion.numero, campana: campana.nombre, historia, ...(frase ? { frase } : {}), xp, destacados };
    this.salas.publicar(campanaId, { tipo: 'sistema', autor: 'Mesa', autorId: null, texto: textoFinSesion(resumen), extra: { resumenSesion: resumen } });
    this.cambiarEstado(campanaId, (x) => {
      x.sesion = {
        numero: x.sesion.numero + 1,
        desdeMensaje: repo.ultimoMensajeId(this.db, campanaId),
        xpInicio: Object.fromEntries(personajes.map((p) => [p.id, p.personaje.xp])),
        giros: [],
        preparados: [],
      };
    });
    return resumen;
  }

  /** "Que actúe el DM ya", sin esperar a los demás. */
  forzar(campanaId: string) {
    const e = repo.leerEstado(this.db, campanaId);
    if (!e.iniciada) throw new Error('La aventura aún no empieza');
    if (e.tiradasPendientes.length) throw new Error('Primero hay que resolver las tiradas pendientes');
    if (!e.acciones.length && !e.resultados.length) throw new Error('Nadie ha dicho qué hace');
    void this.turno(campanaId, { tipo: e.acciones.length ? 'acciones' : 'resultados' });
  }

  /** El jugador pulsa el botón de la tirada que pidió el DM. */
  tirarPendiente(campanaId: string, jugadorId: string, tiradaId: string, usarInspiracion = false) {
    if (this.encolar(campanaId, () => this.tirarPendiente(campanaId, jugadorId, tiradaId, usarInspiracion))) return;
    const ctx = this.contexto(campanaId);
    const t = ctx.estado.tiradasPendientes.find((x) => x.id === tiradaId);
    if (!t) throw new Error('Esa tirada ya no está pendiente');
    if (t.jugadorId !== jugadorId) throw new Error('Esa tirada le toca a otra persona');
    try {
      resolverTirada(ctx, t, usarInspiracion);
    } catch (e) {
      if (e instanceof ErrorHerramienta) throw new Error(e.message);
      throw e;
    }
    this.guardar(ctx);
    if (!ctx.estado.tiradasPendientes.length) void this.turno(campanaId, { tipo: ctx.estado.acciones.length ? 'acciones' : 'resultados' });
  }

  iniciar(campanaId: string) {
    const e = repo.leerEstado(this.db, campanaId);
    if (e.iniciada) throw new Error('La aventura ya empezó');
    if (!repo.listarPersonajes(this.db, campanaId).length) throw new Error('Necesitan al menos un personaje');
    void this.turno(campanaId, { tipo: 'inicio' });
  }

  reintentar(campanaId: string) {
    const e = repo.leerEstado(this.db, campanaId);
    if (e.dm !== 'error' && e.dm !== 'sin_presupuesto') throw new Error('No hay nada que reintentar');
    this.cambiarEstado(campanaId, (x) => {
      x.dm = 'libre';
      x.error = undefined;
    });
    const entrada: Entrada = !e.iniciada ? { tipo: 'inicio' } : e.acciones.length ? { tipo: 'acciones' } : e.resultados.length ? { tipo: 'resultados' } : { tipo: 'continuar' };
    void this.turno(campanaId, entrada);
  }

  /* ---------- Controles del anfitrión ---------- */

  deshacer(campanaId: string) {
    if (this.ocupado(campanaId)) throw new Error('Espera a que el DM termine');
    const t = repo.ultimoTurno(this.db, campanaId);
    if (!t) throw new Error('No hay turnos que deshacer');
    repo.restaurarTurno(this.db, campanaId, t);
    this.cambiarEstado(campanaId, (e) => {
      e.dm = 'libre';
      e.error = undefined;
    });
    this.salas.reenviarEstado(campanaId);
    this.salas.sistema(campanaId, '↩️ El anfitrión deshizo el último turno del DM.');
    return t.entrada as Entrada;
  }

  rehacer(campanaId: string) {
    const entrada = this.deshacer(campanaId);
    void this.turno(campanaId, entrada);
  }

  pausar(campanaId: string, pausada: boolean) {
    repo.ponerPausa(this.db, campanaId, pausada);
    this.salas.sistema(campanaId, pausada ? '⏸️ El anfitrión pausó la partida.' : '▶️ La partida continúa.');
    this.salas.avisarJuego(campanaId);
    if (!pausada && this.listo(campanaId)) void this.turno(campanaId, { tipo: 'acciones' });
  }

  /* ---------- El turno del DM ---------- */

  turno(campanaId: string, entrada: Entrada): Promise<void> {
    if (this.enCurso.has(campanaId)) return this.enCurso.get(campanaId)!;
    const p = this.ejecutarTurno(campanaId, entrada).finally(() => {
      this.enCurso.delete(campanaId);
      const cola = this.cola.get(campanaId) ?? [];
      this.cola.delete(campanaId);
      for (const f of cola) {
        try {
          f();
        } catch {
          // p. ej. una tirada que ya no está pendiente
        }
      }
      if (this.enCurso.has(campanaId)) return;
      // Si llegaron acciones mientras el DM pensaba, se atienden ahora.
      const e = repo.leerEstado(this.db, campanaId);
      if (e.dm === 'libre' && this.listo(campanaId, e)) void this.turno(campanaId, { tipo: 'acciones' });
    });
    this.enCurso.set(campanaId, p);
    return p;
  }

  private async ejecutarTurno(campanaId: string, entrada: Entrada) {
    const campana = repo.obtenerCampana(this.db, campanaId);
    if (!campana || campana.pausada) return;
    if (repo.gastoMes(this.db) >= this.o.maxUsdMes) {
      const e = repo.leerEstado(this.db, campanaId);
      if (e.dm !== 'sin_presupuesto') {
        this.cambiarEstado(campanaId, (x) => (x.dm = 'sin_presupuesto'));
        this.salas.sistema(
          campanaId,
          `💸 Se alcanzó el tope de gasto de IA de este mes (US$${this.o.maxUsdMes}). El DM queda en pausa hasta el próximo mes, o hasta que el anfitrión suba MAX_USD_MES en .env.`,
        );
      }
      return;
    }

    const ctx = this.contexto(campanaId);
    const mensajeDesde = repo.ultimoMensajeId(this.db, campanaId);
    // Para el resumen de fin de sesión: la experiencia con la que cada personaje empezó la sesión.
    for (const p of ctx.personajes) ctx.estado.sesion.xpInicio[p.id] ??= p.personaje.xp;
    const snap: repo.Instantanea = { estado: structuredClone(ctx.estado), personajes: structuredClone(ctx.personajes), resumen: campana.resumen };
    ctx.estado.dm = 'pensando';
    ctx.estado.error = undefined;
    this.guardar(ctx);

    const historial = repo
      .ultimosMensajes(this.db, campanaId, HISTORIAL * 3)
      .filter((m) => !m.ooc)
      .slice(-HISTORIAL);
    const mensajes: MensajeLLM[] = [
      { role: 'system', content: promptSistema(campana.tono, repo.leerAventura(this.db, campanaId)) },
      {
        role: 'user',
        content: promptTurno({ estado: ctx.estado, personajes: ctx.personajes, jugadores: ctx.jugadores, imagenes: ctx.imagenes, resumen: campana.resumen, historial, entrada }),
      },
    ];

    let texto = '';
    let errores = 0;
    try {
      for (let paso = 0; paso < MAX_PASOS; paso++) {
        const conHerramientas = errores <= MAX_ERRORES && paso < MAX_PASOS - 1;
        const antes = texto;
        const r = await this.proveedor.completar({
          mensajes,
          herramientas: conHerramientas ? DEFINICIONES : undefined,
          maxTokens: 700,
          alTexto: (d) => {
            texto += d;
            this.salas.parcial(campanaId, texto);
          },
          // Si una IA falla a media respuesta y entra la de respaldo, se borra lo que alcanzó a escribir.
          alReiniciar: () => {
            texto = antes;
            this.salas.parcial(campanaId, texto || null);
          },
        });
        this.registrar(campanaId, 'turno', r);
        if (!r.llamadas.length) break;
        if (r.contenido && !texto.endsWith('\n')) texto += '\n\n';

        mensajes.push({
          role: 'assistant',
          content: r.contenido || null,
          tool_calls: r.llamadas.map((l) => ({ id: l.id, type: 'function' as const, function: { name: l.nombre, arguments: l.argumentos }, ...(l.extra ? { extra_content: l.extra } : {}) })),
        });
        for (const l of r.llamadas) {
          let resultado: string;
          try {
            resultado = ejecutar(ctx, l.nombre, l.argumentos);
            this.guardar(ctx);
          } catch (e) {
            if (!(e instanceof ErrorHerramienta)) throw e;
            errores++;
            resultado = `ERROR: ${e.message}${errores > MAX_ERRORES ? ' (ya no reintentes: narra sin esta herramienta)' : ''}`;
          }
          mensajes.push({ role: 'tool', tool_call_id: l.id, content: resultado });
        }
      }
    } catch (e) {
      // La partida no se pierde: se vuelve al estado previo y se ofrece reintentar.
      repo.restaurarTurno(this.db, campanaId, { id: -1, entrada, snap, mensajeDesde });
      const msg = e instanceof ErrorLLM ? e.message : 'Algo falló al hablar con la IA';
      if (!(e instanceof ErrorLLM)) console.error('[DM]', e instanceof Error ? e.message : e);
      this.cambiarEstado(campanaId, (x) => {
        x.dm = 'error';
        x.error = msg;
      });
      this.salas.parcial(campanaId, null);
      this.salas.reenviarEstado(campanaId);
      return;
    }

    const { narracion, sugerencias } = separarSugerencias(texto);
    this.salas.parcial(campanaId, null);
    if (narracion) this.salas.publicar(campanaId, { tipo: 'narracion', autor: 'DM', autorId: null, texto: narracion });
    const e = ctx.estado;
    if (sugerencias.length) e.sugerencias = sugerencias;
    e.acciones = [];
    // Los resultados ya narrados se limpian; los de tiradas nuevas (pedidas en este turno) aún no existen.
    e.resultados = [];
    e.iniciada = true;
    // Fuera de combate, cada turno del DM es más o menos un minuto: pasan 10 rondas de efectos.
    if (!e.combate && entrada.tipo !== 'inicio') {
      pasarRondas(ctx, 10);
      // Los relojes que avanzan solos suben un paso: el grupo se tarda.
      for (const r of e.relojes) if (r.solo && r.actual < r.total) {
        const aviso = moverReloj(ctx, r, 1);
        if (r.actual >= r.total) e.resultados.push(aviso);
      }
    }
    e.saltar = false;
    e.turnos++;
    e.turnosDesdeResumen++;
    e.dm = 'libre';
    repo.guardarTurno(this.db, campanaId, entrada, snap, mensajeDesde);
    this.guardar(ctx);

    if (e.turnosDesdeResumen >= RESUMIR_CADA) await this.resumir(campanaId);
  }

  /** Actualiza el resumen de la historia (se manda en cada turno en lugar del historial completo). */
  async resumir(campanaId: string) {
    const campana = repo.obtenerCampana(this.db, campanaId)!;
    const e = repo.leerEstado(this.db, campanaId);
    const nuevos = repo.mensajesDesde(this.db, campanaId, e.resumenHasta).filter((m) => !m.ooc);
    if (!nuevos.length) return;
    try {
      const r = await this.proveedor.completar({
        mensajes: [
          { role: 'system', content: 'Eres el cronista de una partida de rol. Resumes con precisión, sin inventar nada.' },
          { role: 'user', content: promptResumen(campana.resumen, nuevos) },
        ],
        maxTokens: 450,
      });
      this.registrar(campanaId, 'resumen', r);
      if (r.contenido.trim()) repo.guardarResumen(this.db, campanaId, r.contenido.trim());
      this.cambiarEstado(campanaId, (x) => {
        x.turnosDesdeResumen = 0;
        x.resumenHasta = nuevos.at(-1)!.id;
      });
    } catch {
      // Si falla, se intenta en el siguiente turno.
    }
  }

  private registrar(campanaId: string, tipo: string, r: { modelo: string; uso: { cacheHit: number; cacheMiss: number; salida: number }; usd?: number }) {
    repo.registrarUso(this.db, campanaId, tipo, r.modelo, r.uso, r.usd ?? costo(r.modelo, r.uso));
  }
}

/* ---------- Tarjeta de fin de sesión ---------- */

/** Lo memorable de la sesión, contado por el servidor: el mejor tiro, los 20 y los 1, enemigos derrotados… */
export function momentosDestacados(mensajes: Mensaje[]): string[] {
  const tiradas = mensajes.filter((m) => m.tipo === 'tirada' && m.tirada && m.autorId && m.tirada.pedidaPorDm);
  const veintes = tiradas.filter((m) => m.tirada!.natural20);
  const unos = tiradas.filter((m) => m.tirada!.natural1);
  const r: string[] = [];
  const mejor = veintes[0] ?? [...tiradas].sort((a, b) => b.tirada!.total - a.tirada!.total)[0];
  if (mejor) r.push(`🎲 Mejor tirada: ${mejor.autor} sacó ${mejor.tirada!.natural20 ? '¡20 natural!' : mejor.tirada!.total} en ${mejor.tirada!.etiqueta ?? 'una tirada'}`);
  if (veintes.length > 1) r.push(`🍀 ${veintes.length} veintes naturales`);
  if (unos.length) r.push(`💀 ${unos.length} ${unos.length === 1 ? 'uno natural' : 'unos naturales'} (${[...new Set(unos.map((m) => m.autor))].join(', ')})`);
  const caidos = mensajes.filter((m) => m.texto.includes('¡Queda fuera de combate!')).length;
  if (caidos) r.push(`⚔️ ${caidos} ${caidos === 1 ? 'enemigo derrotado' : 'enemigos derrotados'}`);
  const inspirados = mensajes.filter((m) => m.tipo === 'sistema' && m.texto.startsWith('✨') && m.texto.includes('gana inspiración'));
  if (inspirados.length) r.push(`✨ Inspiración para ${[...new Set(inspirados.map((m) => m.texto.slice(2).split(' gana inspiración')[0]))].join(', ')}`);
  const giros = mensajes.filter((m) => m.tipo === 'jugador' && m.texto.startsWith('🌀 Giro del destino:'));
  for (const g of giros) r.push(`🌀 Giro de ${g.personaje ?? g.autor}: ${g.texto.replace('🌀 Giro del destino: ', '')}`);
  return r.slice(0, 8);
}

/** La tarjeta en texto simple, lista para pegar en WhatsApp. */
export function textoFinSesion(r: ResumenSesion): string {
  return [
    `📜 ${r.campana} — Sesión ${r.numero}`,
    r.historia,
    r.xp.length ? `⭐ Experiencia: ${r.xp.map((x) => `${x.nombre} +${x.xp} PX`).join(', ')}` : '',
    ...r.destacados,
    r.frase ? `💬 ${r.frase}` : '',
    '— Jugado en Dirty 20 🎲',
  ]
    .filter(Boolean)
    .join('\n');
}
