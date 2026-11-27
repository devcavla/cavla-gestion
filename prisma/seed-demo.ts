// Datos de EJEMPLO para ver la interfaz. No usar en producción.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "crypto";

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
    { firstName: "Valentina", lastName: "Ruiz", dni: "38123456", phone: "294 455-5555", area: "sede-centro", level: "Instructor", certExp: "2027-09-01" },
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
  // Lucía también da clases de escalada (Sede Centro)
  await db.staffActivity.upsert({
    where: { staffId_activityId: { staffId: staffIds["30111222"], activityId: act["sede-centro"].id } },
    update: {}, create: { staffId: staffIds["30111222"], activityId: act["sede-centro"].id, level: "Instructor" },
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
    { area: "sede-centro", name: "Escalada Juveniles", level: "Juveniles", ageMin: 12, ageMax: 17, cap: 15, staff: "38123456", slots: [[2, "18:00", "19:30", "SUM"], [4, "18:00", "19:30", "SUM"]] },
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
  // ───── Usuarios de ejemplo por rol ─────
  const pw = process.env.SEED_DEMO_PASSWORD ?? "DemoCavla2026!";
  const hash = await bcrypt.hash(pw, 12);
  const role = async (key: string) => (await db.role.findUniqueOrThrow({ where: { key } })).id;
  const socio = await db.member.findUniqueOrThrow({ where: { number: 1001 } });
  // Grupo familiar del socio de ejemplo
  await db.member.updateMany({ where: { number: { in: [1007, 1008] } }, data: { holderId: socio.id } });
  const demoUsers = [
    { email: "reservas@cavla.com.ar", name: "Laura Reservas", role: "RESERVAS", scopes: ["dormilon", "refugio-yeti", "barlovento", "nautica"] },
    { email: "coord.ski@cavla.com.ar", name: "Pablo Coordinador Ski", role: "COORDINADOR", scopes: ["esqui"] },
    { email: "profesor@cavla.com.ar", name: "Martín Quiroga", role: "PROFESOR", scopes: ["esqui"] },
    { email: "secretaria@cavla.com.ar", name: "Carla Secretaría", role: "ADMINISTRATIVO", scopes: [] },
    { email: "porteria@cavla.com.ar", name: "Jorge Portería", role: "PORTERIA", scopes: ["barlovento"] },
    { email: "socio@cavla.com.ar", name: "Juan Pérez", role: "SOCIO", scopes: [], memberId: socio.id },
  ];
  for (const du of demoUsers) {
    await db.user.upsert({
      where: { email: du.email },
      // update: mantiene los alcances de ejemplo al día (ej. se agregó el Refugio Yeti)
      update: { activityScopes: { connect: du.scopes.map((slug) => ({ id: act[slug].id })) } },
      create: {
        email: du.email, name: du.name, roleId: await role(du.role), passwordHash: hash, memberId: du.memberId ?? null,
        activityScopes: { connect: du.scopes.map((slug) => ({ id: act[slug].id })) },
      },
    });
  }

  // ───── Reservas de ejemplo ─────
  const dorm = await db.facility.findUniqueOrThrow({ where: { slug: "dormilon" } });
  const barlo = await db.facility.findUniqueOrThrow({ where: { slug: "barlovento" }, include: { units: { orderBy: { number: "asc" } } } });
  const today = new Date(new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10) + "T00:00:00Z");
  const day = (n: number) => new Date(today.getTime() + n * 86400000);
  const tok = () => createHash("sha256").update(randomBytes(24).toString("base64url")).digest("hex");
  if ((await db.booking.count()) === 0) {
    // 1) No socio: pendiente con comprobante subido (para validar)
    const b1 = await db.booking.create({ data: {
      code: "DOR-DEMO01", facilityId: dorm.id, checkIn: day(9), checkOut: day(10), status: "PENDING_PAYMENT", channel: "WEB_PUBLICA", holdExpiresAt: new Date(Date.now() + 20 * 3600000),
      contactName: "Carolina Méndez", contactPhone: "11 5555-1234", contactEmail: "caro@ejemplo.com", contactDni: "33111222", adultsNonMember: 3, minorsNonMember: 1, total: 135000,
      accessTokenHash: tok(), rulesAcceptedAt: new Date(), rulesVersion: 1, rulesAcceptIp: "190.0.0.10",
      lines: { create: [{ description: "No socio × 1 noche", quantity: 3, unitPrice: 45000, subtotal: 135000 }, { description: "Menor × 1 noche", quantity: 1, unitPrice: 0, subtotal: 0 }] },
      guests: { create: [{ fullName: "Carolina Méndez", dni: "33111222" }, { fullName: "Pedro Méndez", dni: "32999888" }, { fullName: "Lucía Ramos", dni: "35444333" }, { fullName: "Tomi Méndez", dni: "55666777", isMinor: true }] },
    } });
    await db.payment.create({ data: { bookingId: b1.id, provider: "manual", method: "TRANSFERENCIA", status: "PENDING", amount: 135000 } });
    // 2) Socio: confirmada, falta trekking
    await db.booking.create({ data: {
      code: "DOR-DEMO02", facilityId: dorm.id, checkIn: day(2), checkOut: day(3), status: "CONFIRMED", channel: "PORTAL_SOCIO", memberId: socio.id,
      contactName: "Juan Pérez", contactPhone: "294 455-0001", contactDni: socio.dni, adultsMember: 2, total: 30000, paid: 30000, accessTokenHash: tok(), rulesAcceptedAt: new Date(), rulesVersion: 1,
      lines: { create: [{ description: "Socio (CAVLA/CAB) × 1 noche", quantity: 2, unitPrice: 15000, subtotal: 30000 }] },
      guests: { create: [{ fullName: "Juan Pérez", dni: socio.dni, isMember: true, affiliation: "CAVLA", memberId: socio.id, verified: true }, { fullName: "Tomás López", dni: "40000002", isMember: true, affiliation: "CAVLA", verified: true }] },
      payments: { create: { provider: "manual", method: "TRANSFERENCIA", status: "APPROVED", amount: 30000 } },
    } });
    // 3) Socio CAB a verificar
    await db.booking.create({ data: {
      code: "DOR-DEMO03", facilityId: dorm.id, checkIn: day(9), checkOut: day(10), status: "PENDING_PAYMENT", channel: "WEB_PUBLICA", holdExpiresAt: new Date(Date.now() + 22 * 3600000),
      contactName: "Andrés Villalba (CAB)", contactPhone: "294 466-7788", contactDni: "29888777", adultsMember: 2, adultsNonMember: 1, total: 75000, needsReview: true, accessTokenHash: tok(), rulesAcceptedAt: new Date(), rulesVersion: 1,
      lines: { create: [{ description: "Socio (CAVLA/CAB) × 1 noche", quantity: 2, unitPrice: 15000, subtotal: 30000 }, { description: "No socio × 1 noche", quantity: 1, unitPrice: 45000, subtotal: 45000 }] },
      guests: { create: [{ fullName: "Andrés Villalba", dni: "29888777", isMember: true, affiliation: "CAB" }, { fullName: "Sol Villalba", dni: "31222333", isMember: true, affiliation: "CAB" }, { fullName: "Iván Torres", dni: "36777888" }] },
    } });
    // Barlovento hoy: 3 parcelas asignadas
    const parcels: [number, string, string, number, boolean, number, boolean][] = [[2, "Ana Gómez", "40000001", 6, true, 15000, true], [5, "Lucas Romero", "40000006", 4, false, 10000, false], [9, "Familia Ortega", "30555444", 8, true, 38000, true]];
    for (const [n, name, dniX, ppl, grill, total, paid] of parcels) {
      const m = await db.member.findUnique({ where: { dni: dniX } });
      await db.booking.create({ data: {
        code: `BAR-DEMO${n}`, facilityId: barlo.id, unitId: barlo.units[n - 1].id, checkIn: today, checkOut: day(1),
        status: paid ? "CONFIRMED" : "PENDING_PAYMENT", holdExpiresAt: paid ? null : new Date(Date.now() + 8 * 3600000), channel: "BACKOFFICE",
        memberId: m?.id ?? null, contactName: name, contactDni: dniX, adultsMember: m ? ppl : 0, adultsNonMember: m ? 0 : ppl, useGrill: grill, total, paid: paid ? total : 0, accessTokenHash: tok(),
        lines: { create: [{ description: `Parcela ${n}`, quantity: 1, unitPrice: total - (grill ? (m ? 5000 : 8000) : 0), subtotal: total - (grill ? (m ? 5000 : 8000) : 0) }, ...(grill ? [{ description: "Uso de parrilla", quantity: 1, unitPrice: m ? 5000 : 8000, subtotal: m ? 5000 : 8000 }] : [])] },
      } });
    }
  }

  // ───── Cancha de vóley: un turno hoy ─────
  const cancha = await db.unit.findFirst({ where: { facility: { slug: "barlovento" }, kind: "COURT" } });
  if (cancha && (await db.booking.count({ where: { unitId: cancha.id } })) === 0) {
    const m = await db.member.findUniqueOrThrow({ where: { number: 1003 } });
    await db.booking.create({ data: {
      code: "BAR-VOLEY1", facilityId: barlo.id, unitId: cancha.id, checkIn: today, checkOut: day(1), startTime: "17:00", endTime: "19:00", status: "CONFIRMED", channel: "PORTAL_SOCIO",
      memberId: m.id, contactName: `${m.firstName} ${m.lastName}`, contactDni: m.dni, adultsMember: 10, total: 10000, paid: 10000, accessTokenHash: tok(),
      lines: { create: [{ description: "Cancha de vóley 17:00–19:00 (2 h) – socio", quantity: 1, unitPrice: 10000, subtotal: 10000 }] },
      payments: { create: { provider: "manual", method: "EFECTIVO", status: "APPROVED", amount: 10000 } },
    } });
  }

  // ───── Rampa: una solicitud a confirmar y un turno confirmado ─────
  const rampa = await db.facility.findUnique({ where: { slug: "rampa" }, include: { units: true } });
  if (rampa && (await db.booking.count({ where: { facilityId: rampa.id } })) === 0) {
    const det = (op: string, name: string, reg: string, len: string, beam: string, veh: string, p: number) => ({ operation: op, boatName: name, registration: reg, length: len, beam, vehicle: veh, people: p });
    await db.booking.create({ data: {
      code: "RAM-DEMO01", facilityId: rampa.id, unitId: rampa.units[0]?.id, checkIn: day(3), checkOut: day(4), startTime: "10:00", endTime: "10:15", status: "REQUESTED", channel: "WEB_PUBLICA",
      contactName: "Martín Etchegoyen", contactPhone: "294 412-3344", contactEmail: "martin@ejemplo.com", contactDni: "27444555", adultsNonMember: 2, total: 40000, accessTokenHash: tok(),
      details: det("BOTADO", "Cormorán", "REY 12345", "6.5", "2.4", "CAMIONETA", 2), rulesAcceptedAt: new Date(), rulesVersion: 1,
      lines: { create: [{ description: "Maniobra de botado (15 min)", quantity: 1, unitPrice: 40000, subtotal: 40000 }] },
    } });
    await db.booking.create({ data: {
      code: "RAM-DEMO02", facilityId: rampa.id, unitId: rampa.units[0]?.id, checkIn: day(1), checkOut: day(2), startTime: "16:00", endTime: "16:15", status: "CONFIRMED", channel: "PORTAL_SOCIO", memberId: socio.id,
      contactName: "Juan Pérez", contactPhone: "294 455-0001", contactDni: socio.dni, adultsMember: 3, total: 40000, paid: 40000, insuranceOk: true, accessTokenHash: tok(),
      details: det("VARADO", "Nahuel II", "REY 98765", "7.2", "2.6", "DOBLE_TRACCION", 3), rulesAcceptedAt: new Date(), rulesVersion: 1,
      lines: { create: [{ description: "Maniobra de varado (15 min) – socio", quantity: 1, unitPrice: 40000, subtotal: 40000 }] },
      payments: { create: { provider: "manual", method: "TRANSFERENCIA", status: "APPROVED", amount: 40000 } },
    } });
  }

  // ───── Inventario de ejemplo ─────
  if ((await db.inventoryItem.count()) === 0) {
    const items: [string, string, string, number, number | null, string, boolean][] = [
      ["esqui", "Esquí infantil 110 cm", "Equipamiento", 14, 10, "Depósito Cerro Bayo", true],
      ["esqui", "Botas de esquí talle 30-34", "Equipamiento", 6, 8, "Depósito Cerro Bayo", true],
      ["esqui", "Cascos", "Seguridad", 20, 12, "Depósito Cerro Bayo", true],
      ["nautica", "Kayak doble", "Embarcaciones", 4, null, "Muelle", true],
      ["nautica", "Chalecos salvavidas", "Seguridad", 18, 15, "Muelle", true],
      ["barlovento", "Rejilla de parrilla", "Parrillas y fogones", 13, 13, "Galpón Barlovento", false],
      ["barlovento", "Mesa de madera", "Mobiliario", 13, null, "Parcelas", false],
      ["dormilon", "Colchón", "Mobiliario", 15, 15, "Refugio Dormilón", false],
      ["dormilon", "Garrafa 10 kg", "Consumibles", 2, 2, "Refugio Dormilón", false],
      ["sede-centro", "Arnés", "Seguridad", 10, 6, "SUM", true],
    ];
    for (const [slug, name, category, qty, min, location, loanable] of items) {
      await db.inventoryItem.create({ data: { activityId: act[slug].id, name, category, quantity: qty, minQuantity: min, location, loanable, movements: { create: { type: "ALTA", delta: qty, reason: "Alta inicial" } } } });
    }
    const botas = await db.inventoryItem.findFirstOrThrow({ where: { name: { startsWith: "Botas" } } });
    const ana = await db.member.findUniqueOrThrow({ where: { number: 1002 } });
    await db.inventoryItem.update({ where: { id: botas.id }, data: { quantity: { decrement: 1 } } });
    await db.inventoryLoan.create({ data: { itemId: botas.id, quantity: 1, memberId: ana.id, borrowerName: "Ana Gómez (#1002)", dueDate: day(-2) } });
  }

  // ───── Asistencia de ejemplo (últimas 4 clases de cada grupo) ─────
  const grps = await db.activityGroup.findMany({ include: { slots: true, enrollments: true, activity: true } });
  for (const g of grps.filter((x) => x.activity.tracksAttendance)) {
    const dows = new Set(g.slots.map((s) => s.dayOfWeek));
    let found = 0;
    for (let i = 1; i < 30 && found < 4; i++) {
      const d = day(-i);
      if (!dows.has(d.getUTCDay())) continue;
      found++;
      const sess = await db.classSession.upsert({ where: { groupId_date: { groupId: g.id, date: d } }, update: {}, create: { groupId: g.id, date: d } });
      for (const [k, e] of g.enrollments.entries()) {
        const status = (k + i) % 5 === 0 ? "AUSENTE" : (k + i) % 7 === 0 ? "TARDE" : "PRESENTE";
        await db.attendance.upsert({ where: { sessionId_memberId: { sessionId: sess.id, memberId: e.memberId } }, update: {}, create: { sessionId: sess.id, memberId: e.memberId, status } });
      }
    }
  }
  // ───── Lo que venimos haciendo ─────
  if ((await db.clubUpdate.count()) === 0) {
    const ago = (n: number) => { const t = new Date(Date.now() - n * 86400000); return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate())); };
    await db.clubUpdate.createMany({
      data: [
        {
          title: "Ampliación de la Sede Centro", status: "EN_CURSO", happenedAt: ago(6), activityId: act["sede-centro"].id, order: 1,
          summary: "Avanza la obra de ampliación del SUM.",
          body: "Estamos ampliando la Sede Centro para ganar espacio en el SUM y mejorar los vestuarios. Subimos fotos del avance.",
        },
        {
          title: "Mejoras en el Náutico: amarras y puesta a punto", status: "EN_CURSO", happenedAt: ago(13), activityId: act.nautica.id, order: 2,
          summary: "Renovación de amarras y puesta en general de la sede.",
          body: "Se renovaron amarras del fondeadero y se hizo una puesta a punto general de la Sede Náutica: muelle, rampa y sector de guardado.",
        },
        {
          title: "Mejoras en Barlovento", status: "EN_CURSO", happenedAt: ago(20), activityId: act.barlovento.id, order: 3,
          summary: "Puesta a punto de parcelas y parrillas antes de la temporada.",
          body: "Trabajos de mantenimiento en las parcelas, reparación de parrillas y mejoras en los accesos y la cartelería.",
        },
      ],
    });
  }

  // ───── Beneficios y eventos de ejemplo ─────
  if ((await db.benefit.count()) === 0) {
    await db.benefit.createMany({
      data: [
        { business: "Fischer Ski Rental", title: "50% de descuento", category: "Deportes y equipamiento", howTo: "Presentando la credencial de socio", featured: true, validUntil: new Date("2030-01-01"), order: 1 },
        { business: "40 Bramadores", title: "20% de descuento", category: "Turismo y alojamiento", description: "Refugio de mar & estepa", featured: true, validUntil: new Date("2027-03-31"), order: 2 },
        { business: "Barber Club", title: "20% de descuento", category: "Servicios", order: 3 },
        { business: "El Capricho Pueblo", title: "15% de descuento", category: "Gastronomía", order: 4 },
        { business: "Sasso Café", title: "10% de descuento", category: "Gastronomía", order: 5 },
        { business: "Yerbas Agroecológicas Caleufú", title: "10% de descuento para socios", category: "Otros", order: 6 },
      ],
    });
  }
  if ((await db.clubEvent.count()) === 0) {
    const at = (n: number, h: number) => { const t = new Date(Date.now() + n * 86400000); t.setHours(h, 0, 0, 0); return t; };
    const barloFac = await db.facility.findUnique({ where: { slug: "barlovento" } });
    await db.clubEvent.create({ data: {
      title: "Fiesta de los Jardines · puesto de rabas del CAVLA", kind: "EVENTO", published: true,
      summary: "Como todos los años ponemos el puesto de rabas. Es nuestra principal recaudación del verano.",
      description: "Armamos el puesto el viernes a la tarde y atendemos sábado y domingo. Se necesita gente para la parrilla, para atender y para el armado y desarme.",
      startAt: at(12, 18), endAt: at(14, 23), location: "Plaza de los Jardines",
      needsVolunteers: true, volunteersNeeded: 20,
      volunteerCall: "Necesitamos parrilleros, gente para atender el puesto y para el armado. Con dos horas que puedas dar ya nos ayudás un montón.",
      volunteerRoles: ["Parrilla", "Atención al público", "Armado y desarme", "Compras y logística"],
    } });
    await db.clubEvent.create({ data: {
      title: "Jornada de mantenimiento del HARLEY", kind: "JORNADA_TRABAJO", published: true,
      summary: "Ponemos a punto el Harley, el micro del club que nos lleva a todos lados.",
      description: "Service general, limpieza a fondo, revisión de butacas y chapa y pintura de lo que haga falta. Es el micro que usan las escuelas de ski, la colonia y las salidas de andinismo: mantenerlo al día nos sirve a todos.",
      startAt: at(9, 9), endAt: at(9, 17), location: "Sede Centro · Las Frutillas 47",
      needsVolunteers: true, volunteersNeeded: 10,
      volunteerCall: "Buscamos gente con maña para la mecánica, y manos para la limpieza y la pintura. Traé ropa que puedas ensuciar.",
      volunteerRoles: ["Mecánica", "Limpieza interior", "Chapa y pintura", "Tapicería y butacas", "Compra de repuestos"],
    } });
    await db.clubEvent.create({ data: {
      title: "Asamblea General Ordinaria", kind: "ASAMBLEA", published: true,
      summary: "Memoria y balance del ejercicio, y elección de la comisión directiva.",
      description: "Se trata la memoria y el balance, y se renuevan los cargos de la comisión directiva. Participan los socios con la cuota al día.",
      startAt: at(25, 19), location: "Sede Centro · Las Frutillas 47",
      needsVolunteers: false,
    } });
    await db.clubEvent.create({ data: {
      title: "Jornada de mantenimiento en Barlovento", kind: "JORNADA_TRABAJO", published: true,
      summary: "Ponemos a punto las parcelas y las parrillas antes de la temporada.",
      startAt: at(5, 9), endAt: at(5, 17), location: "Barlovento",
      facilityId: barloFac?.id ?? null,
      needsVolunteers: true, volunteersNeeded: 12,
      volunteerCall: "Llevá guantes si tenés. El club pone el almuerzo.",
      volunteerRoles: ["Limpieza y desmalezado", "Reparación de parrillas", "Pintura"],
    } });
  }

  console.log(`Datos de ejemplo cargados. Usuarios demo con contraseña: ${process.env.SEED_DEMO_PASSWORD ? "(SEED_DEMO_PASSWORD)" : pw}`);
}

main().finally(() => db.$disconnect());
