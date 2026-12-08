import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DEFAULT_ROLES } from "../src/lib/permissions";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { readFileSync, existsSync } from "fs";
import { randomUUID } from "crypto";
import path from "path";

const db = new PrismaClient();

const ACTIVITIES = [
  { slug: "sede-centro", name: "Sede Centro", color: "#e07b2a", description: "Funcional, Stretching, Acrobungee, Escalada deportiva y Parkour.",
    staffLevels: ["Profesor de Ed. Física", "Instructor", "Instructor de escalada", "Instructor de escalada nivel II", "Instructor de parkour"],
    studentLevels: ["Infantiles", "Juveniles", "Adultos"] },
  { slug: "andinismo", name: "Andinismo", color: "#6b4f2a", description: "Todo el año.", staffLevels: ["Aspirante a guía", "Guía de trekking", "Guía de montaña AAGM"], studentLevels: ["Inicial", "Intermedio", "Avanzado"] },
  { slug: "barlovento", name: "Barlovento", color: "#0e7c86", description: "Concesión con 13 parcelas numeradas con parrilla.", staffLevels: ["Encargado", "Portería", "Mantenimiento"], studentLevels: [] },
  { slug: "colonia", name: "Colonia Verano", color: "#f1b329", description: "Chicos de 4 a 12 años.", staffLevels: ["Coordinador", "Profesor", "Ayudante", "Guardavidas"], studentLevels: ["4-6 años", "7-9 años", "10-12 años"] },
  { slug: "colonia-invierno", name: "Colonia Invierno", color: "#5b8def", description: "Colonia de vacaciones de invierno.", staffLevels: ["Coordinador", "Profesor", "Ayudante"], studentLevels: ["4-6 años", "7-9 años", "10-12 años"] },
  { slug: "nautica", name: "Náutica", color: "#1a8fb5", staffLevels: ["Instructor", "Timonel", "Patrón"], studentLevels: ["Iniciación", "Perfeccionamiento"] },
  { slug: "dormilon", name: "Dormilón", color: "#2e8b57", description: "Refugio Dormilón (PNNH).", staffLevels: ["Refugiero", "Mantenimiento"], studentLevels: [] },
  { slug: "esqui", name: "Escuela de Ski/Snowboard", color: "#2f4fa8", description: "Chicos de 4 a 16 años, toda la temporada.",
    staffLevels: ["Aspirante", "AADIDES Nivel 1", "AADIDES Nivel 2", "AADIDES Nivel 3", "Entrenador"], studentLevels: ["Iniciante", "Intermedio", "Avanzado", "Competencia"] },
  { slug: "refugio-yeti", name: "Refugio Yeti", color: "#7a5c99", description: "Refugio Yeti.", staffLevels: ["Refugiero", "Mantenimiento"], studentLevels: [] },
];

const NO_ATTENDANCE = ["dormilon", "barlovento", "refugio-yeti"];

/**
 * Reorganización de áreas (nov-2026): Funcional + Escalada + Parkour → "Sede Centro"; "refugio" → "Dormilón".
 * Idempotente: mueve profesores, grupos, inventario, instalaciones y alcances de usuarios; combina niveles.
 */
async function reorganizeAreas() {
  const bySlug = async (slug: string) => db.activity.findUnique({ where: { slug } });
  const funcional = await bySlug("funcional");
  if (funcional && !(await bySlug("sede-centro"))) await db.activity.update({ where: { id: funcional.id }, data: { slug: "sede-centro", name: "Sede Centro" } });
  const refugio = await bySlug("refugio");
  if (refugio && !(await bySlug("dormilon"))) await db.activity.update({ where: { id: refugio.id }, data: { slug: "dormilon", name: "Dormilón" } });
  const colonia = await bySlug("colonia");
  if (colonia?.name === "Colonia de verano") await db.activity.update({ where: { id: colonia.id }, data: { name: "Colonia Verano" } });
  const esqui = await bySlug("esqui");
  if (esqui?.name === "Escuela de Esquí / Snowboard") await db.activity.update({ where: { id: esqui.id }, data: { name: "Escuela de Ski/Snowboard" } });

  const target = await bySlug("sede-centro");
  if (!target) return;
  for (const slug of ["escalada", "parkour"]) {
    const src = await bySlug(slug);
    if (!src) continue;
    await db.$transaction(async (tx) => {
      // Fichas de profesores: si ya tenía ficha en Sede Centro, se conserva esa
      for (const sa of await tx.staffActivity.findMany({ where: { activityId: src.id } })) {
        const dup = await tx.staffActivity.findUnique({ where: { staffId_activityId: { staffId: sa.staffId, activityId: target.id } } });
        if (dup) await tx.staffActivity.delete({ where: { id: sa.id } });
        else await tx.staffActivity.update({ where: { id: sa.id }, data: { activityId: target.id } });
      }
      await tx.activityGroup.updateMany({ where: { activityId: src.id }, data: { activityId: target.id } });
      await tx.facility.updateMany({ where: { activityId: src.id }, data: { activityId: target.id } });
      for (const it of await tx.inventoryItem.findMany({ where: { activityId: src.id } })) {
        const clash = it.code ? await tx.inventoryItem.findFirst({ where: { activityId: target.id, code: it.code } }) : null;
        await tx.inventoryItem.update({ where: { id: it.id }, data: { activityId: target.id, ...(clash ? { code: `${it.code}-${slug}` } : {}) } });
      }
      for (const u of await tx.user.findMany({ where: { activityScopes: { some: { id: src.id } } }, select: { id: true } })) {
        await tx.user.update({ where: { id: u.id }, data: { activityScopes: { disconnect: { id: src.id }, connect: { id: target.id } } } });
      }
      const t = await tx.activity.findUniqueOrThrow({ where: { id: target.id } });
      await tx.activity.update({ where: { id: target.id }, data: { staffLevels: [...new Set([...t.staffLevels, ...src.staffLevels])], studentLevels: [...new Set([...t.studentLevels, ...src.studentLevels])] } });
      await tx.activity.delete({ where: { id: src.id } });
    });
    console.log(`Área "${src.name}" fusionada en Sede Centro`);
  }
}

/** Sube una imagen de prisma/assets al bucket y la asocia a la instalación (si no estaba). Si S3 no responde, avisa y sigue. */
async function ensureFacilityImage(facilityId: string, asset: string, category: "Mapa" | "Vista general") {
  const exists = await db.fileObject.findFirst({ where: { entity: "Facility", entityId: facilityId, category } });
  if (exists) return exists.id;
  const file = path.join(__dirname, "assets", asset);
  if (!existsSync(file)) return null;
  try {
    const s3 = new S3Client({
      region: process.env.S3_REGION ?? "us-east-1", endpoint: process.env.S3_ENDPOINT || undefined, forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: process.env.S3_ACCESS_KEY_ID ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "" } : undefined,
    });
    const body = readFileSync(file);
    const key = `facility/${facilityId}/${randomUUID()}-${asset}`;
    await s3.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET ?? "cavla-files", Key: key, Body: body, ContentType: "image/png" }));
    const fo = await db.fileObject.create({ data: { key, filename: asset, contentType: "image/png", size: body.length, entity: "Facility", entityId: facilityId, category } });
    if (category === "Mapa") await db.facility.update({ where: { id: facilityId }, data: { mapFileId: fo.id } });
    return fo.id;
  } catch (e) {
    console.warn(`⚠ No se pudo subir ${asset} al storage (${(e as Error).message}). Subila desde el backoffice.`);
    return null;
  }
}

async function ensureLodgingRates(facilityId: string) {
  if ((await db.rate.count({ where: { facilityId } })) > 0) return;
  const validFrom = new Date("2026-01-01T00:00:00Z");
  await db.rate.createMany({
    data: [
      { facilityId, concept: "NIGHT_PER_PERSON", category: "SOCIO", amount: 15000, validFrom, label: "Socio CAVLA/CAB mayor de 10" },
      { facilityId, concept: "NIGHT_PER_PERSON", category: "NO_SOCIO", amount: 45000, validFrom, label: "No socio mayor de 10" },
      { facilityId, concept: "NIGHT_PER_PERSON", category: "MENOR_SOCIO", amount: 0, validFrom, label: "Menor de 10" },
      { facilityId, concept: "NIGHT_PER_PERSON", category: "MENOR_NO_SOCIO", amount: 0, validFrom, label: "Menor de 10" },
    ],
  });
}

async function main() {
  for (const r of DEFAULT_ROLES) {
    const existing = await db.role.findUnique({ where: { key: r.key } });
    if (!existing) await db.role.create({ data: { ...r, system: true } });
    // Roles de sistema: agregar permisos nuevos por defecto sin quitar los que el admin haya sumado
    else if (existing.system) await db.role.update({ where: { id: existing.id }, data: { permissions: [...new Set([...existing.permissions, ...r.permissions])] } });
  }
  await reorganizeAreas();
  for (const a of ACTIVITIES) {
    await db.activity.upsert({ where: { slug: a.slug }, update: {}, create: { ...a, tracksAttendance: !NO_ATTENDANCE.includes(a.slug) } });
  }
  await db.activity.updateMany({ where: { slug: { in: NO_ATTENDANCE } }, data: { tracksAttendance: false } });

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
  const refugio = await db.activity.findUniqueOrThrow({ where: { slug: "dormilon" } });
  const barlo = await db.activity.findUniqueOrThrow({ where: { slug: "barlovento" } });
  const dormilonData = {
      slug: "dormilon", name: "Refugio Dormilón", kind: "LODGING" as const, capacity: 15, maxNights: 1, activityId: refugio.id,
      description: "Refugio de montaña dentro del Parque Nacional Nahuel Huapi. Sin refugiero: se mantiene cerrado con candado electrónico.",
      settings: { cutoffHour: 13, openNextMonthDay: 15, holdHours: 24, minorAge: 10, holidays: [] },
      infoText: [
        "15 colchones en el sector para dormir: cada persona lleva su bolsa de dormir.",
        "Cocina económica a leña (cocinar y calefaccionarse) y dos garrafas con hornalla. Ollas, pavas, platos y cubiertos disponibles.",
        "Sin electricidad: luces LED a pilas y solares (llevar pilas AAA). No se permiten velas.",
        "Agua en bidones: reponer desde las tomas cercanas al irse. Baño seco.",
        "Reponer la leña usada (cajón completo, trozos de ~30 cm). Bajar TODOS los residuos.",
        "Hay señal de teléfono en la senda y en el refugio.",
      ].join("\n"),
      rulesText: [
        "Prohibido hacer fuego dentro y fuera del refugio, salvo en la cocina económica.",
        "No dejar alimentos ni envases. Bajar todos los residuos hasta Villa La Angostura.",
        "Reponer agua en los bidones y la leña utilizada.",
        "Baño seco: cubrir con tierra o ceniza. No desviarse de las sendas (PNNH).",
        "Registro de trekking del Parque Nacional Nahuel Huapi obligatorio (hasta 48 h antes).",
        "El refugio no tiene refugiero. El titular de la reserva es responsable ante cualquier inconveniente.",
        "El CAVLA no es responsable por daños que pudieran sufrir los visitantes; cada usuario debe contar con conocimientos y equipo adecuados.",
        "El CAVLA puede aplicar sanciones ante incumplimientos.",
      ].join("\n"),
      paymentInfo: "Transferencia a la cuenta del Club Andino Villa La Angostura (Banco Provincia del Neuquén). Alias: CLUBANDINOVLA. Subí el comprobante en tu reserva.",
  };
  let dormilon = await db.facility.upsert({ where: { slug: "dormilon" }, update: {}, create: dormilonData });
  // Instalación creada por una versión anterior del seed sin reglas → completarla (no pisa una configuración existente)
  if (!dormilon.settings) dormilon = await db.facility.update({ where: { id: dormilon.id }, data: dormilonData });
  await ensureLodgingRates(dormilon.id);

  // Refugio Yeti: mismas reglas y tarifas que el Dormilón, 6 lugares
  const yetiArea = await db.activity.findUniqueOrThrow({ where: { slug: "refugio-yeti" } });
  const yeti = await db.facility.upsert({
    where: { slug: "yeti" },
    update: {},
    create: {
      ...dormilonData,
      slug: "yeti", name: "Refugio Yeti", capacity: 6, activityId: yetiArea.id,
      description: "Refugio de montaña del CAVLA. Sin refugiero: se mantiene cerrado con candado.",
      infoText: ["6 lugares: cada persona lleva su bolsa de dormir.", "Completar servicios, acceso y qué llevar en Reservas → Configuración."].join("\n"),
    },
  });
  await ensureLodgingRates(yeti.id);

  const barlovento = await db.facility.upsert({
    where: { slug: "barlovento" },
    update: {},
    create: { slug: "barlovento", name: "Barlovento", kind: "DAY_USE", capacity: 300, activityId: barlo.id, publicBooking: false, description: "Concesión con 13 parcelas numeradas, cada una con parrilla, y cancha de vóley reservable por horario." },
  });
  if (barlovento.lat == null) {
    // Ubicación GPS (Google Maps: "BARLOVENTO", Villa La Angostura)
    await db.facility.update({ where: { id: barlovento.id }, data: { lat: -40.8088755, lng: -71.5844179, address: "Barlovento, Villa La Angostura, Neuquén" } });
  }
  // Posición (% sobre la imagen aérea) de cada parcela, numeradas de norte a sur siguiendo la costa
  const PARCEL_POS: [number, number][] = [
    [11.4, 17.8], [16.2, 25.6], [10.8, 31.6], [21.3, 35.3], [13.9, 38.0], [27.3, 49.5], [19.8, 53.5],
    [23.2, 60.5], [32.0, 61.5], [39.9, 66.3], [30.1, 69.4], [48.7, 72.2], [41.9, 76.2],
  ];
  for (let n = 1; n <= 13; n++) {
    const [mapX, mapY] = PARCEL_POS[n - 1];
    const unit = await db.unit.upsert({
      where: { facilityId_number: { facilityId: barlovento.id, number: n } },
      update: {},
      create: { facilityId: barlovento.id, number: n, label: `Parcela ${n}`, hasGrill: true, membersOnly: true, mapX, mapY },
    });
    if (unit.mapX == null) await db.unit.update({ where: { id: unit.id }, data: { mapX, mapY } });
  }
  if ((await db.rate.count({ where: { facilityId: barlovento.id, concept: "GRILL_PER_DAY" } })) === 0) {
    // Parrilla: adicional opcional y pago (valores de EJEMPLO)
    const validFrom = new Date("2026-01-01T00:00:00Z");
    await db.rate.createMany({
      data: [
        { facilityId: barlovento.id, concept: "GRILL_PER_DAY", category: "SOCIO", amount: 5000, validFrom, label: "Parrilla por día – socio (ejemplo)" },
        { facilityId: barlovento.id, concept: "GRILL_PER_DAY", category: "NO_SOCIO", amount: 8000, validFrom, label: "Parrilla por día – no socio (ejemplo)" },
      ],
    });
  }
  if ((await db.rate.count({ where: { facilityId: barlovento.id } })) === 0) {
    // ⚠️ Valores de EJEMPLO: editarlos en Reservas → Configuración
    const validFrom = new Date("2026-01-01T00:00:00Z");
    await db.rate.createMany({
      data: [
        { facilityId: barlovento.id, concept: "UNIT_PER_DAY", category: "SOCIO", amount: 10000, validFrom, label: "Parcela por día – socio (ejemplo)" },
        { facilityId: barlovento.id, concept: "UNIT_PER_DAY", category: "NO_SOCIO", amount: 30000, validFrom, label: "Parcela por día – no socio (ejemplo)" },
        { facilityId: barlovento.id, concept: "ENTRY_PER_PERSON", category: "SOCIO", amount: 0, validFrom, label: "Ingreso socio (ejemplo)" },
        { facilityId: barlovento.id, concept: "ENTRY_PER_PERSON", category: "NO_SOCIO", amount: 5000, validFrom, label: "Ingreso no socio (ejemplo)" },
      ],
    });
  }

  await ensureFacilityImage(barlovento.id, "barlovento-aerea.png", "Mapa");
  // Cancha de vóley: sector de Barlovento reservable por horario (rectángulo rojo de la imagen aérea)
  await db.unit.upsert({
    where: { facilityId_number: { facilityId: barlovento.id, number: 100 } },
    update: {},
    create: { facilityId: barlovento.id, number: 100, kind: "COURT", label: "Cancha de vóley", hasGrill: false, membersOnly: false, maxPeople: 20, mapX: 51.0, mapY: 43.7, mapW: 24.5, mapH: 34.0 },
  });
  if ((await db.rate.count({ where: { facilityId: barlovento.id, concept: "COURT_PER_HOUR" } })) === 0) {
    const validFrom = new Date("2026-01-01T00:00:00Z");
    await db.rate.createMany({
      data: [
        { facilityId: barlovento.id, concept: "COURT_PER_HOUR", category: "SOCIO", amount: 5000, validFrom, label: "Cancha de vóley por hora – socio (ejemplo)" },
        { facilityId: barlovento.id, concept: "COURT_PER_HOUR", category: "NO_SOCIO", amount: 10000, validFrom, label: "Cancha de vóley por hora – no socio (ejemplo)" },
      ],
    });
  }

  // ───── Rampa de la Sede Náutica (condiciones del formulario "Solicitud de servicio de rampa") ─────
  const nautica = await db.activity.findUniqueOrThrow({ where: { slug: "nautica" } });
  const rampa = await db.facility.upsert({
    where: { slug: "rampa" },
    update: {},
    create: {
      slug: "rampa", name: "Rampa · Sede Náutica", kind: "RAMP", capacity: 1, activityId: nautica.id, publicBooking: true,
      description: "Servicio de rampa y varadero de la Sede Náutica del CAVLA: botado (bajar) y varado (sacar) de embarcaciones.",
      settings: { openTime: "08:00", closeTime: "19:00", slotMinutes: 15, minLeadHours: 24, confirmHours: 72 },
      paymentInfo: "Transferencia a la cuenta del Club Andino Villa La Angostura. Alias: CLUBANDINOVLA. Subí el comprobante en tu solicitud.",
      rulesText: [
        "La reserva del turno queda confirmada al abonar el importe del servicio.",
        "El uso de la rampa tiene un valor de 4 cuotas sociales de adulto por maniobra.",
        "Por razones de fuerza mayor el CAVLA puede reprogramar la fecha y hora del servicio.",
        "La maniobra tiene un límite de 15 minutos por socio; si se excede, se abonan 4 cuotas por cada 15 minutos adicionales.",
        "El usuario debe contar con lingas si la maniobra lo requiere según el nivel del lago.",
        "Recibida la solicitud, el CAVLA confirma fecha y hora dentro de las 72 hs.",
        "El estacionamiento es de uso exclusivo de socios del CAVLA.",
        "Los trailers no permanecen en el Club: deben retirarse después de la maniobra.",
        "Seguro obligatorio: póliza de responsabilidad civil por daños a terceros vigente, con cláusula de no repetición a favor del CAVLA (CUIT 30-67297494-8). El Club no se responsabiliza por daños, robos, incendios, hundimientos, temporales o hechos de terceros; el usuario responde por los daños que cause.",
        "El usuario debe cumplir las normas de PNA, Parques Nacionales y del Club (velocidades y zonas de maniobra); no verter combustibles, aceites, aguas grises/negras ni residuos; cumplir la limpieza y desinfección de cascos contra especies exóticas (didymo, mejillón dorado); y hacer mantenimiento sólo en sectores autorizados. El costo de mitigar derrames imputables se carga a su cuenta.",
        "Condición fiscal: el CAVLA es entidad exenta; la facturación se ajusta a esa condición.",
      ].join("\n"),
    },
  });
  await db.unit.upsert({
    where: { facilityId_number: { facilityId: rampa.id, number: 1 } },
    update: {},
    create: { facilityId: rampa.id, number: 1, label: "Rampa", hasGrill: false, mapX: 39.5, mapY: 33.8 },
  });
  if ((await db.rate.count({ where: { facilityId: rampa.id } })) === 0) {
    const validFrom = new Date("2026-01-01T00:00:00Z");
    // ⚠️ EJEMPLO: 4 cuotas sociales de adulto. Actualizar con el valor real de la cuota en Configuración.
    await db.rate.createMany({
      data: [
        { facilityId: rampa.id, concept: "MANEUVER", category: "SOCIO", amount: 40000, validFrom, label: "4 cuotas sociales de adulto (ejemplo)" },
        { facilityId: rampa.id, concept: "MANEUVER", category: "NO_SOCIO", amount: 40000, validFrom, label: "4 cuotas sociales de adulto (ejemplo)" },
      ],
    });
  }
  await ensureFacilityImage(rampa.id, "nautico-rampa-detalle.png", "Mapa");
  await ensureFacilityImage(rampa.id, "nautico-general.png", "Vista general");

  // ───── Caja: cuentas y categorías ─────
  const ACCOUNTS = [
    { name: "Efectivo", kind: "EFECTIVO" as const, order: 1 },
    { name: "Banco Provincia del Neuquén", kind: "BANCO" as const, order: 2 },
    { name: "Mercado Pago", kind: "MERCADOPAGO" as const, order: 3 },
  ];
  for (const a of ACCOUNTS) {
    if (!(await db.cashAccount.findFirst({ where: { name: a.name } }))) await db.cashAccount.create({ data: a });
  }
  const CATEGORIES = [
    ["reservas", "Reservas e instalaciones", "INGRESO"], ["cuotas", "Cuotas sociales", "INGRESO"],
    ["inscripciones", "Inscripciones a actividades", "INGRESO"], ["subsidios", "Subsidios y donaciones", "INGRESO"],
    ["merchandising", "Merchandising y ropa del club", "INGRESO"],
    ["otros_ingresos", "Otros ingresos", "INGRESO"],
    ["honorarios", "Honorarios y sueldos", "EGRESO"], ["compras", "Compras y equipamiento", "EGRESO"],
    ["mantenimiento", "Mantenimiento y obras", "EGRESO"], ["servicios", "Servicios e impuestos", "EGRESO"],
    ["seguros", "Seguros", "EGRESO"], ["transporte", "Transporte y combustible", "EGRESO"],
    ["otros_egresos", "Otros egresos", "EGRESO"],
  ] as const;
  for (const [i, [key, name, direction]] of CATEGORIES.entries()) {
    await db.cashCategory.upsert({ where: { key }, update: {}, create: { key, name, direction, system: true, order: i } });
  }

  // ───── Boyas de la Sede Náutica (se ubican en el mapa desde el backoffice) ─────
  const boyas = await db.facility.upsert({
    where: { slug: "boyas" },
    update: {},
    create: {
      slug: "boyas", name: "Boyas · Sede Náutica", kind: "MOORINGS", capacity: 0, activityId: nautica.id, publicBooking: false,
      description: "Fondeadero de la Sede Náutica. Las boyas se asignan por temporada a un socio y su embarcación.",
      lat: -40.8088755, lng: -71.5844179,
    },
  });
  // Comparte la vista aérea del Náutico
  const nauticaMap = await db.fileObject.findFirst({ where: { entity: "Facility", entityId: rampa.id, category: "Mapa" } });
  if (nauticaMap && !boyas.mapFileId) await db.facility.update({ where: { id: boyas.id }, data: { mapFileId: nauticaMap.id } });

  // ───── Datos institucionales (del sitio público cavla.com.ar) ─────
  await db.clubInfo.upsert({
    where: { id: "club" },
    update: {},
    create: {
      id: "club",
      name: "Club Andino Villa La Angostura",
      shortName: "CAVLA",
      foundedYear: 1974,
      motto: "Incentivando al deporte",
      address: "Las Frutillas 47, Villa La Angostura, Neuquén",
      lat: -40.7676266,
      lng: -71.646652,
      email: "cavla@cavla.com.ar",
      instagram: "https://www.instagram.com/clubandinovla/",
      facebook: "https://www.facebook.com/people/Club-Andino-Villa-La-Angostura/100063542053140/",
      website: "https://cavla.com.ar/",
      whatsapp: "+54 9 2944 127158",
      officeHours: "Completar los horarios de atención de secretaría.",
      about: "El Club Andino Villa La Angostura nuclea desde 1974 las actividades de montaña, náutica y deportivas de la Villa.",
      brioUrl: "https://cavla.brio.club",
      brioNote: "Las cuotas y el estado de cuenta se gestionan en Brio, con tu usuario de socio. También está la app CAVLA Sede Virtual.",
    },
  });

  console.log(`Seed OK. Admin: ${email}`);
}

main().finally(() => db.$disconnect());
