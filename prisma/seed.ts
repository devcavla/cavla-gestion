import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_ROLES } from "../src/lib/permissions";

const db = new PrismaClient();

const ACTIVITIES = [
  { slug: "esqui", name: "Escuela de Esquí / Snowboard", color: "#2f4fa8", description: "Chicos de 4 a 16 años, toda la temporada.",
    staffLevels: ["Aspirante", "AADIDES Nivel 1", "AADIDES Nivel 2", "AADIDES Nivel 3", "Entrenador"], studentLevels: ["Iniciante", "Intermedio", "Avanzado", "Competencia"] },
  { slug: "nautica", name: "Náutica", color: "#1a8fb5", staffLevels: ["Instructor", "Timonel", "Patrón"], studentLevels: ["Iniciación", "Perfeccionamiento"] },
  { slug: "andinismo", name: "Andinismo", color: "#6b4f2a", description: "Todo el año.", staffLevels: ["Aspirante a guía", "Guía de trekking", "Guía de montaña AAGM"], studentLevels: ["Inicial", "Intermedio", "Avanzado"] },
  { slug: "escalada", name: "Escalada deportiva", color: "#c0392b", staffLevels: ["Instructor", "Instructor nivel II"], studentLevels: ["Infantiles", "Juveniles", "Adultos"] },
  { slug: "funcional", name: "Funcional / Stretching / Acrobungee", color: "#e07b2a", staffLevels: ["Profesor de Ed. Física", "Instructor"], studentLevels: ["Adultos"] },
  { slug: "parkour", name: "Parkour", color: "#8e44ad", staffLevels: ["Instructor"], studentLevels: ["Infantiles", "Juveniles"] },
  { slug: "colonia", name: "Colonia de verano", color: "#f1b329", description: "Chicos de 4 a 12 años.", staffLevels: ["Coordinador", "Profesor", "Ayudante", "Guardavidas"], studentLevels: ["4-6 años", "7-9 años", "10-12 años"] },
  { slug: "refugio", name: "Refugio Dormilón", color: "#2e8b57", staffLevels: ["Refugiero", "Ayudante"], studentLevels: [] },
  { slug: "barlovento", name: "Barlovento", color: "#0e7c86", description: "Concesión con parcelas numeradas y parrillas.", staffLevels: ["Encargado", "Portería", "Mantenimiento"], studentLevels: [] },
];

async function main() {
  for (const r of DEFAULT_ROLES) {
    await db.role.upsert({ where: { key: r.key }, update: {}, create: { ...r, system: true } });
  }
  for (const a of ACTIVITIES) {
    await db.activity.upsert({ where: { slug: a.slug }, update: {}, create: a });
  }

  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@cavla.com.ar").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password || password.length < 10) throw new Error("Definí SEED_ADMIN_PASSWORD (mín. 10 caracteres)");
  const admin = await db.role.findUniqueOrThrow({ where: { key: "ADMIN" } });
  await db.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "Administrador", roleId: admin.id, passwordHash: await bcrypt.hash(password, 12) },
  });

  // Instalaciones reservables (se completan en Fase 2: unidades, tarifas)
  const refugio = await db.activity.findUniqueOrThrow({ where: { slug: "refugio" } });
  const barlo = await db.activity.findUniqueOrThrow({ where: { slug: "barlovento" } });
  await db.facility.upsert({ where: { slug: "dormilon" }, update: {}, create: { slug: "dormilon", name: "Refugio Dormilón", kind: "LODGING", capacity: 20, maxNights: 5, activityId: refugio.id } });
  await db.facility.upsert({ where: { slug: "barlovento" }, update: {}, create: { slug: "barlovento", name: "Barlovento", kind: "DAY_USE", capacity: 300, activityId: barlo.id } });

  console.log(`Seed OK. Admin: ${email}`);
}

main().finally(() => db.$disconnect());
