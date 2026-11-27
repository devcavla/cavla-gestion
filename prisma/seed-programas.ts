/**
 * Programas reales del club: escuelas de ski, colonia de verano y Muro Libre.
 * Fuente: formularios e información pública de inscripción (temporadas 2026/2027).
 * Idempotente: no pisa un grupo ya editado desde el backoffice, sólo crea los que faltan.
 * Correr con: pnpm db:seed:programas
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const d = (s: string) => new Date(`${s}T00:00:00Z`);

type Fee = { label: string; amount: number; period?: string; notes?: string };
type Slot = { dayOfWeek: number; startTime: string; endTime: string; location?: string };
type Group = {
  name: string;
  level?: string;
  ageMin?: number;
  ageMax?: number;
  capacity?: number;
  membersOnly?: boolean;
  season?: string;
  description?: string;
  startDate?: Date;
  endDate?: Date;
  enrollmentUrl?: string;
  active?: boolean;
  slots?: Slot[];
  fees?: Fee[];
};

const SKI_FORM = "https://docs.google.com/forms/d/e/1FAIpQLSeQ3KOmMbqr68Bi-Dfcexhahp2ULvIqWcN0xzfHsslZ2dbm4A/viewform";
const COLONIA_FORM = "https://forms.gle/pb3fn33JqsALgjkCA";
const MURO_FORM = "https://forms.gle/rSJwuz5wHAaY6XBe9";

/** Escuela de Formación y Competición – Nieve y Montaña 2026 */
const SKI: Group[] = [
  { name: "Competición federados U16", level: "Competición", season: "2026", description: "Nacidos 2011/2012. CUPO COMPLETO.", active: false },
  { name: "Competición federados U14", level: "Competición", season: "2026", description: "Nacidos 2013/2014. CUPO COMPLETO.", active: false },
  { name: "Competición federados U12", level: "Competición", season: "2026", description: "Nacidos 2015/2016." },
  { name: "Temporada completa U8/U10", level: "Temporada completa", season: "2026", description: "Nacidos 2017/2018 y 2019/2020." },
  { name: "Temporada completa U8/U10 + combo Pre-Federados", level: "Temporada completa", season: "2026", description: "Nacidos 2017/2018 y 2019/2020. Incluye el costo del profesor para los encuentros." },
  { name: "Temporada completa U14/U18", level: "Temporada completa", season: "2026", description: "Nacidos 2009 a 2014." },
  { name: "Freeride U12/U18", level: "Freeride", season: "2026", description: "Nacidos 2008 a 2016." },
  { name: "Pre Curso Instructor", level: "Formación", season: "2026", description: "CUPO COMPLETO.", active: false },
  { name: "Media y baja · Esquí U8/U18", level: "Media y baja", season: "2026", ageMin: 6, ageMax: 16, description: "Nacidos 2010 a 2019. 14 días, fines de semana de temporada reducida. CUPO COMPLETO.", active: false },
  { name: "Media y baja · Snowboard U8/U18", level: "Media y baja", season: "2026", ageMin: 6, ageMax: 16, description: "Nacidos 2010 a 2019. SÓLO NIVEL PRINCIPIANTE. 14 días, fines de semana de temporada reducida." },
  { name: "Esquí inclusivo", level: "Inclusivo", season: "2026", ageMax: 16, description: "Hasta 16 años. El valor se define según cada caso. La primera convocatoria está completa." },
  { name: "Andinitos", level: "Iniciación", season: "2026", ageMin: 4, ageMax: 5, description: "4 y 5 años. 16 días de esquí durante la temporada, de lunes a viernes." },
];

/** Propuesta de verano 2027 (del 4/1 al 19/2/2027) */
const COLONIA: Group[] = [
  {
    name: "Pequeños Exploradores",
    level: "2 y 3 años", ageMin: 2, ageMax: 3, season: "Verano 2027",
    description: "Juegos, circuitos motrices y desafíos para descubrir, aprender y compartir.",
    startDate: d("2027-01-04"), endDate: d("2027-02-19"), enrollmentUrl: COLONIA_FORM,
    slots: [1, 2, 3, 4, 5].map((dw) => ({ dayOfWeek: dw, startTime: "09:00", endTime: "12:00" })),
    fees: [{ label: "Enero 2027", amount: 372000, period: "2027-01" }, { label: "Febrero 2027", amount: 277500, period: "2027-02" }],
  },
  {
    name: "Escuela de Vida en la Naturaleza · turno mañana",
    level: "4 a 10 años", ageMin: 4, ageMax: 10, season: "Verano 2027",
    description: "Bicicleteadas, natación en los lagos, caminatas, campamentos y juegos. Incluye transporte.",
    startDate: d("2027-01-04"), endDate: d("2027-02-19"), enrollmentUrl: COLONIA_FORM,
    slots: [1, 2, 3, 4, 5].map((dw) => ({ dayOfWeek: dw, startTime: "09:00", endTime: "13:00" })),
    fees: [{ label: "Enero 2027", amount: 500000, period: "2027-01", notes: "Incluye transporte" }, { label: "Febrero 2027", amount: 375000, period: "2027-02", notes: "Incluye transporte" }],
  },
  {
    name: "Escuela de Vida en la Naturaleza · turno tarde",
    level: "4 a 10 años", ageMin: 4, ageMax: 10, season: "Verano 2027",
    description: "Bicicleteadas, natación en los lagos, caminatas, campamentos y juegos. Incluye transporte.",
    startDate: d("2027-01-04"), endDate: d("2027-02-19"), enrollmentUrl: COLONIA_FORM,
    slots: [1, 2, 3, 4, 5].map((dw) => ({ dayOfWeek: dw, startTime: "14:00", endTime: "18:00" })),
    fees: [{ label: "Enero 2027", amount: 500000, period: "2027-01", notes: "Incluye transporte" }, { label: "Febrero 2027", amount: 375000, period: "2027-02", notes: "Incluye transporte" }],
  },
  {
    name: "Escuela de Montaña",
    level: "10 a 17 años", ageMin: 10, ageMax: 17, season: "Verano 2027",
    description: "Senderismo, bicicleta y actividades de montaña. Aproximadamente 2 encuentros semanales de 5 a 6 horas según el clima, y 2 campamentos mensuales. Incluye transporte.",
    startDate: d("2027-01-04"), endDate: d("2027-02-19"), enrollmentUrl: COLONIA_FORM,
    fees: [{ label: "Enero 2027", amount: 300000, period: "2027-01", notes: "Incluye transporte" }, { label: "Febrero 2027", amount: 225000, period: "2027-02", notes: "Incluye transporte" }],
  },
];

/** Muro Libre (escalada, Sede Centro) */
const MURO: Group[] = [
  {
    name: "Muro Libre · turno mañana", level: "Adultos", description: "Uso libre del muro de escalada.",
    enrollmentUrl: MURO_FORM,
    slots: [2, 4].map((dw) => ({ dayOfWeek: dw, startTime: "09:00", endTime: "10:30", location: "SUM" })),
  },
  {
    name: "Muro Libre · turno noche", level: "Adultos", description: "Uso libre del muro de escalada.",
    enrollmentUrl: MURO_FORM,
    slots: [1, 3, 5].map((dw) => ({ dayOfWeek: dw, startTime: "20:30", endTime: "22:30", location: "SUM" })),
  },
];

async function ensureGroups(slug: string, groups: Group[], defaults: Partial<Group> = {}) {
  const activity = await db.activity.findUnique({ where: { slug } });
  if (!activity) {
    console.warn(`⚠ No existe el área "${slug}": corré primero pnpm db:seed`);
    return 0;
  }
  let created = 0;
  for (const g of groups) {
    const { slots = [], fees = [], ...data } = { ...defaults, ...g };
    const existing = await db.activityGroup.findFirst({ where: { activityId: activity.id, name: data.name } });
    if (existing) continue; // ya cargado: no se pisa lo que haya editado el club
    await db.activityGroup.create({
      data: {
        activityId: activity.id,
        name: data.name!,
        level: data.level ?? null,
        ageMin: data.ageMin ?? null,
        ageMax: data.ageMax ?? null,
        capacity: data.capacity ?? null,
        membersOnly: data.membersOnly ?? true,
        season: data.season ?? null,
        description: data.description ?? null,
        startDate: data.startDate ?? null,
        endDate: data.endDate ?? null,
        enrollmentUrl: data.enrollmentUrl ?? null,
        active: data.active ?? true,
        slots: { create: slots },
        fees: { create: fees.map((f) => ({ label: f.label, amount: f.amount, period: f.period ?? null, notes: f.notes ?? null })) },
      },
    });
    created++;
  }
  return created;
}

async function main() {
  // Niveles reales de la escuela de ski, para que se puedan elegir en cada grupo y ficha
  const ski = await db.activity.findUnique({ where: { slug: "esqui" } });
  if (ski) {
    const levels = ["Iniciación", "Media y baja", "Temporada completa", "Freeride", "Competición", "Inclusivo", "Formación"];
    await db.activity.update({
      where: { id: ski.id },
      data: {
        studentLevels: [...new Set([...ski.studentLevels, ...levels])],
        description: ski.description ?? "Escuela de Formación y Competición – Nieve y Montaña. Requisitos: ser socio, residente de Villa La Angostura, cuota al día y sin deudas. Se presenta la Ficha Única de Salud vigente. Un grupo se conforma con un mínimo de 7 inscriptos.",
      },
    });
  }

  const n1 = await ensureGroups("esqui", SKI, { membersOnly: true, enrollmentUrl: SKI_FORM });
  const n2 = await ensureGroups("colonia", COLONIA);
  const n3 = await ensureGroups("sede-centro", MURO, { membersOnly: false });
  console.log(`Programas cargados · ski: ${n1} · colonia: ${n2} · muro libre: ${n3}`);
}

main().finally(() => db.$disconnect());
