// Modelo de datos de Pizarra BI. Recibe los JSON del torneo y devuelve un modelo en estrella:
//   equipos (dimensión) · partidos (dos filas por partido, una por equipo) · goles · asistencias
// La página solo dibuja lo que sale de aquí, así que cada regla vive en un solo lugar.

const GOL = { goal: 'Jugada', pen: 'Penal', og: 'Autogol' };
export const TRAMOS = ['1–15', '16–30', '31–45+', '46–60', '61–75', '76–90+'];

export function construir(season, estad, asist) {
  const nombre = id => season.teams[id].name;
  const mesa = season.mesa || {};
  const regular = season.matches.filter(m => m.hs != null && m.as != null && m.r != null);
  // Se analiza el torneo más reciente que ya tenga partidos jugados
  const torneo = regular.some(m => m.round.startsWith('Clausura')) ? 'Clausura' : 'Apertura';
  const jugados = regular.filter(m => m.round.startsWith(torneo));

  const partidos = [], goles = [];
  for (const m of jugados) {
    const cambio = mesa[m.id];                    // el marcador de mesa manda sobre el de cancha
    const enMesa = !!cambio || /award/i.test(m.s);  // la fuente marca "Awarded" los adjudicados
    const [hs, as] = cambio ? [cambio.hs, cambio.as] : [m.hs, m.as];
    const e = estad.matches?.[m.id] || {};
    for (const casa of [true, false]) {
      const gf = casa ? hs : as, gc = casa ? as : hs, s = (casa ? e.h : e.a) || {};
      partidos.push({
        id: m.id, j: m.r, fecha: m.d, equipo: casa ? m.h : m.a, rival: casa ? m.a : m.h, casa, gf, gc,
        pts: gf > gc ? 3 : gf === gc ? 1 : 0, mesa: enMesa,
        tiros: s.son ?? null, fuera: s.soff ?? null, corners: s.cor ?? null, posesion: s.pos ?? null,
      });
    }
    if (enMesa) continue;                         // esos goles no ocurrieron en cancha: sin detalle por minuto
    for (const [min, tipo, local, jugador] of m.ev || []) {
      if (!GOL[tipo]) continue;
      const equipo = local ? m.h : m.a, minuto = parseInt(min, 10);
      const largo = estad.names?.[`${equipo}|${jugador}`];
      goles.push({
        id: m.id, j: m.r, equipo, rival: local ? m.a : m.h, minuto, tipo: GOL[tipo],
        tramo: Math.min(5, Math.max(0, Math.ceil(minuto / 15) - 1)),
        jugador: tipo === 'og' || !jugador ? null : largo?.includes(' ') ? largo : jugador,
      });
    }
  }

  const equipos = [...new Set(partidos.map(p => p.equipo))].map(id => ({ id, nombre: nombre(id), escudo: season.teams[id].logo }));
  return {
    torneo: `${torneo} ${torneo === 'Apertura' ? season.league.season : season.league.season + 1}`,
    actualizado: season.updated, tramos: TRAMOS, equipos, partidos, goles,
    asistencias: (asist?.lista || []).map(a => ({ jugador: a.jugador, equipo: a.equipo, n: a.a })),
    asistenciasJornada: asist?.jornada ?? null,
    controles: controlar(season, estad, { equipos, partidos, goles }),
  };
}

// Controles de calidad: comparan el modelo con la fuente cada vez que se abre la página
function controlar(season, estad, { equipos, partidos, goles }) {
  const suma = (l, k) => l.reduce((s, x) => s + x[k], 0);
  const iguales = equipos.filter(e => {
    const f = season.standings.find(s => s.t === e.id), p = partidos.filter(x => x.equipo === e.id);
    return f && f.pts === suma(p, 'pts') && f.total.scoredGoals === suma(p, 'gf') && f.total.receivedGoals === suma(p, 'gc');
  }).length;
  const enCancha = partidos.filter(p => !p.mesa), conTiros = partidos.filter(p => p.tiros != null);
  const jugadores = estad.players || [];
  const sinTiros = equipos.filter(e => !conTiros.some(p => p.equipo === e.id)).map(e => e.nombre);
  return {
    equipos: equipos.length, tablaIgual: iguales,
    golesMarcador: suma(enCancha, 'gf'), golesDetalle: goles.length, golesMesa: suma(partidos.filter(p => p.mesa), 'gf'),
    partidos: partidos.length / 2, partidosConTiros: conTiros.length / 2, sinTiros,
    jugadores: jugadores.length, jugadoresConDatos: jugadores.filter(j => j.min != null).length,
  };
}
