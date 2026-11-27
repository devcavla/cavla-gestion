// Datos de EJEMPLO para ver la interfaz. No usar en producción.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const d = (s: string) => new Date(`${s}T00:00:00Z`);

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("seed-demo no se corre en producción");
  const act = Object.fromEntries((await db.activity.findMany()).map((a) => [a.slug, a]));

  const staff = [
    { firstName: "Lucía", lastName: "Fernández", dni: "30111222", phone: "294 455-1111", area: "esqui", level: "AADIDES Nivel 3", certExp: "2026-12-15" },
    { firstName: "Martín", lastName: "Quiroga", dni: "32444555", phone: "294 455-2222", area: "esqui", level: "AADIDES Nivel 1", certExp: "2027-06-30" },
    { firstName: "Sofía", lastName: "Paz", dni: "35666777", phone: "294 455-3333", area: "nautica", level: "Timonel", certExp: "2026-11-20" },
    { firstName: "Diego", lastName: "Andrade", dni: "28999000", phone: "294 455-4444", area: "andinismo", level: "Guía de montaña AAGM", certExp: "2027-03-01" },
    { firstName: "Valentina", lastName: "Ruiz", dni: "38123456", phone: "294 455-5555", area: "escalada", level: "Instructor", certExp: "2027-09-01" },
  ];
  const staffIds: Record<string, string> = {};
  for (const s of staff) {
    const row = await db.staff.upsert({
      where: { dni: s.dni },
      update: {},
      create: {
        firstName: s.firstName, lastName: s.lastName, dni: s.dni, phone: s.phone, email: `${s.firstName.toLowerCase()}@ejemplo.com`,
        activities: { create: { activityId: act[s.area].id, level: s.level, certificationExpiry: d(s.certExp), insuranceExpiry: d("2027-01-31") } },
      },
    });
    staffIds[s.dni] = row.id;
  }
  // Lucía también da clases de escalada
  await db.staffActivity.upsert({
    where: { staffId_activityId: { staffId: staffIds["30111222"], activityId: act.escalada.id } },
    update: {}, create: { staffId: staffIds["30111222"], activityId: act.escalada.id, level: "Instructor" },
  });

  const names = [["Juan", "Pérez"], ["Ana", "Gómez"], ["Tomás", "López"], ["Mía", "Sosa"], ["Bruno", "Díaz"], ["Emma", "Torres"], ["Lucas", "Romero"], ["Olivia", "Álvarez"], ["Mateo", "Benítez"], ["Julia", "Castro"]];
  for (const [i, [f, l]] of names.entries()) {
    await db.member.upsert({
      where: { number: 1001 + i },
      update: {},
      create: { number: 1001 + i, firstName: f, lastName: l, dni: String(40000000 + i), category: i < 6 ? "Activo" : "Menor", status: i === 9 ? "MOROSO" : "ACTIVO" },
    });
  }

  const groups = [
    { area: "esqui", name: "Ski Infantil Iniciantes", level: "Iniciante", ageMin: 4, ageMax: 8, cap: 12, staff: "32444555", slots: [[6, "09:30", "12:30", "Cerro Bayo"], [0, "09:30", "12:30", "Cerro Bayo"]] },
    { area: "esqui", name: "Ski Competencia", level: "Competencia", ageMin: 10, ageMax: 16, cap: 10, staff: "30111222", slots: [[6, "13:30", "16:30", "Cerro Bayo"], [3, "14:00", "17:00", "Cerro Bayo"]] },
    { area: "escalada", name: "Escalada Juveniles", level: "Juveniles", ageMin: 12, ageMax: 17, cap: 15, staff: "38123456", slots: [[2, "18:00", "19:30", "SUM"], [4, "18:00", "19:30", "SUM"]] },
    { area: "nautica", name: "Náutica Iniciación", level: "Iniciación", ageMin: 8, ageMax: 14, cap: 8, staff: "35666777", slots: [[1, "10:00", "12:00", "Muelle"]] },
  ];
  for (const g of groups) {
    if (await db.activityGroup.findFirst({ where: { name: g.name } })) continue;
    const grp = await db.activityGroup.create({
      data: {
        activityId: act[g.area].id, name: g.name, level: g.level, ageMin: g.ageMin, ageMax: g.ageMax, capacity: g.cap, membersOnly: true, season: "2026",
        slots: { create: g.slots.map(([day, s, e, loc]) => ({ dayOfWeek: day as number, startTime: s as string, endTime: e as string, location: loc as string, staffId: staffIds[g.staff] })) },
      },
    });
    const ms = await db.member.findMany({ where: { status: "ACTIVO" }, take: 4, skip: groups.indexOf(g) });
    for (const m of ms) await db.enrollment.create({ data: { groupId: grp.id, memberId: m.id } });
  }
  console.log("Datos de ejemplo cargados.");
}

main().finally(() => db.$disconnect());
