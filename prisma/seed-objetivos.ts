/**
 * Propuesta de plan del club: la línea general de objetivos y los de cada área alineados a ella.
 * Todos entran como PROPUESTO: los aprueba (o los cambia) la comisión desde el backoffice.
 * Además engancha los avances y eventos ya cargados al objetivo que empujan, para que se vea la traza.
 * Idempotente: se puede correr de nuevo sin pisar lo que alguien haya editado.  →  pnpm db:seed:objetivos
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

/** Objetivos generales del club. El código es el que se cita en las actas. */
const CLUB = [
  { code: "C1", title: "Sede e instalaciones a la altura del club", horizon: "2026-2029", order: 1,
    description: "Terminar y mantener lo que el club ya tiene: sede, refugios, náutica y Barlovento.",
    metric: "Obras terminadas y habilitadas, y un plan de mantenimiento que se cumple." },
  { code: "C2", title: "Escuelas y actividades deportivas sólidas", horizon: "2027", order: 2,
    description: "Que cada área tenga grupos armados, profesores habilitados y continuidad durante toda la temporada.",
    metric: "Grupos cubiertos, staff con certificación vigente y asistencia por encima del 70%." },
  { code: "C3", title: "Un club ordenado y sustentable", horizon: "2027", order: 3,
    description: "Administración al día: cuotas, acuerdos firmados, presupuesto y rendición a los socios.",
    metric: "Presupuesto anual aprobado y ejecutado, y la mora de cuotas bajando." },
  { code: "C4", title: "Más socios y más participación", horizon: "2027", order: 4,
    description: "Que el socio encuentre motivos para acercarse: eventos, beneficios, comunicación y voluntariado.",
    metric: "Socios activos, voluntarios por evento y uso del portal." },
  { code: "C5", title: "Presencia institucional y vínculos", horizon: "2026-2029", order: 5,
    description: "Sostener la relación con Cerro Bayo, Parques Nacionales, el municipio, la provincia y las federaciones.",
    metric: "Convenios y habilitaciones vigentes, y participación en los espacios donde se decide." },
];

/** Objetivos por área: cada uno cuelga de un objetivo del club. */
const AREAS: { slug: string; code: string; parent: string; title: string; metric?: string; horizon?: string }[] = [
  { slug: "esqui", code: "ESQ-1", parent: "C2", title: "Temporada completa con todos los grupos cubiertos y staff certificado", horizon: "2027", metric: "Ningún grupo sin profesor y las certificaciones AADIDES al día." },
  { slug: "esqui", code: "ESQ-2", parent: "C3", title: "Acuerdos de la escuela firmados y cobrados antes del inicio de temporada", horizon: "2027", metric: "100% de los inscriptos con acuerdo firmado antes de la primera clase." },
  { slug: "nautica", code: "NAU-1", parent: "C1", title: "Amarras, boyas y rampa en condiciones para la temporada", horizon: "2027", metric: "Fondeadero relevado, boyas asignadas y rampa operativa." },
  { slug: "nautica", code: "NAU-2", parent: "C2", title: "Escuela de iniciación náutica con grupos estables", horizon: "2027", metric: "Dos grupos funcionando toda la temporada." },
  { slug: "andinismo", code: "AND-1", parent: "C2", title: "Calendario anual de salidas con guías habilitados", horizon: "2027", metric: "Calendario publicado y cumplido, con guía habilitado en cada salida." },
  { slug: "barlovento", code: "BAR-1", parent: "C1", title: "Las 13 parcelas en condiciones y reservables desde el portal", horizon: "2027", metric: "Parcelas con parrilla en servicio y reservas tomadas por el sistema." },
  { slug: "sede-centro", code: "SED-1", parent: "C1", title: "Terminar la ampliación de la Sede Centro", horizon: "2027", metric: "Obra habilitada y en uso por las actividades." },
  { slug: "sede-centro", code: "SED-2", parent: "C2", title: "Oferta semanal estable: funcional, escalada y parkour", horizon: "2027", metric: "Grilla semanal publicada que se sostiene todo el año." },
  { slug: "colonia", code: "COL-1", parent: "C2", title: "Colonia de verano con cupos completos y presentismo al día", horizon: "2027", metric: "Listas cargadas en el sistema y asistencia tomada todos los días." },
  { slug: "colonia-invierno", code: "COLI-1", parent: "C2", title: "Colonia de invierno con grupos armados y staff asignado", horizon: "2027", metric: "Grupos creados y cubiertos antes del receso." },
  { slug: "dormilon", code: "DOR-1", parent: "C1", title: "Refugio Dormilón con mantenimiento planificado y reservas por el sistema", horizon: "2027", metric: "Plan de mantenimiento cumplido y reservas sin planilla aparte." },
  { slug: "refugio-yeti", code: "YET-1", parent: "C1", title: "Refugio Yeti operativo, con refugiero y reservas", horizon: "2027", metric: "Temporada abierta con responsable asignado." },
];

/** Avances ya cargados → objetivo que empujan, y cuáles son hitos de la historia del área. */
const UPDATES: { match: string; code: string; milestone?: boolean }[] = [
  { match: "Ampliación de la Sede Centro", code: "SED-1", milestone: true },
  { match: "Mejoras en Barlovento", code: "BAR-1" },
  { match: "Mejoras en el Náutico", code: "NAU-1" },
  { match: "Arreglo del desagüe", code: "C1" },
  { match: "Legislatura", code: "C5", milestone: true },
];

const EVENTS: { match: string; code: string }[] = [
  { match: "Barlovento", code: "BAR-1" },
  { match: "HARLEY", code: "NAU-1" },
  { match: "Fiesta de los Jardines", code: "C4" },
  { match: "Asamblea", code: "C3" },
];

async function main() {
  // 1. Línea general del club
  for (const o of CLUB) {
    await db.objective.upsert({
      where: { code: o.code },
      update: {}, // si la comisión ya lo editó, no se pisa
      create: { ...o, activityId: null, parentId: null, status: "PROPUESTO" },
    });
    console.log(`club  ${o.code} · ${o.title}`);
  }

  // 2. Objetivos de área, colgando de los del club
  for (const o of AREAS) {
    const activity = await db.activity.findUnique({ where: { slug: o.slug } });
    if (!activity) { console.warn(`⚠ no existe el área ${o.slug}, salteo ${o.code}`); continue; }
    const parent = await db.objective.findUnique({ where: { code: o.parent } });
    if (!parent) { console.warn(`⚠ no existe el objetivo ${o.parent}, salteo ${o.code}`); continue; }
    await db.objective.upsert({
      where: { code: o.code },
      update: {},
      create: {
        code: o.code, title: o.title, metric: o.metric ?? null, horizon: o.horizon ?? null,
        activityId: activity.id, parentId: parent.id, status: "PROPUESTO",
        order: Number(o.code.split("-")[1] ?? 1),
      },
    });
    console.log(`área  ${o.code} · ${activity.name} · ${o.title}  →  ${o.parent}`);
  }

  // 3. Traza: enganchar lo que ya pasó con el objetivo que empuja (sin pisar lo elegido a mano)
  for (const u of UPDATES) {
    const up = await db.clubUpdate.findFirst({ where: { title: { contains: u.match, mode: "insensitive" } } });
    const obj = await db.objective.findUnique({ where: { code: u.code } });
    if (!up || !obj) { console.warn(`⚠ sin enganchar: "${u.match}" → ${u.code}`); continue; }
    if (up.objectiveId) continue;
    await db.clubUpdate.update({ where: { id: up.id }, data: { objectiveId: obj.id, milestone: u.milestone ?? up.milestone } });
    console.log(`traza ${u.code} ← ${up.title}${u.milestone ? " (hito)" : ""}`);
  }

  for (const e of EVENTS) {
    const ev = await db.clubEvent.findFirst({ where: { title: { contains: e.match, mode: "insensitive" } } });
    const obj = await db.objective.findUnique({ where: { code: e.code } });
    if (!ev || !obj || ev.objectiveId) continue;
    await db.clubEvent.update({ where: { id: ev.id }, data: { objectiveId: obj.id } });
    console.log(`traza ${e.code} ← ${ev.title}`);
  }

  const total = await db.objective.count();
  const sueltos = await db.objective.count({ where: { activityId: { not: null }, parentId: null } });
  console.log(`\n${total} objetivos cargados · ${sueltos} sin alinear`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
