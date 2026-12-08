/**
 * Plan de acción para la reconstrucción de la Sede Náutica, como punto de partida.
 * Entra SIN PUBLICAR: la comisión corrige el relato y las líneas antes de mostrarlo al socio.
 * Idempotente: si la obra ya existe, no pisa lo que se haya editado.  →  pnpm db:seed:nautico
 */
import { PrismaClient, type RebuildKind, type RebuildStatus } from "@prisma/client";

const db = new PrismaClient();

const STORY = `El fuego destruyó la sede del Náutico. [Completar: fecha del incendio y qué pasó, en dos o tres renglones.]

Lo primero es poner el predio en condiciones seguras y dejar documentado todo lo que se perdió, porque de eso depende el seguro. En paralelo arrancamos con el proyecto del edificio nuevo y con la campaña para juntar lo que el seguro no cubra.

Esta página es el estado real de la reconstrucción: lo que ya resolvimos, lo que estamos haciendo y lo que todavía nos falta. Se actualiza a medida que avanzamos.

Si podés dar una mano —materiales, una jornada de trabajo, un oficio, equipamiento o un aporte— abajo está la lista de lo que hace falta. También nos sirve que compartas esto con quien pueda ayudar.`;

type Linea = { stage: string; kind: RebuildKind; title: string; detail?: string; qty?: string; days?: number; status?: RebuildStatus; pub?: boolean };

const PLAN: Linea[] = [
  // ── 1
  { stage: "1. Primeros días", kind: "GESTION", title: "Pedir el parte de bomberos y la constancia policial", detail: "Es lo primero que va a pedir la aseguradora.", days: 3 },
  { stage: "1. Primeros días", kind: "GESTION", title: "Denunciar el siniestro a la compañía de seguros", detail: "Dentro del plazo de la póliza (suelen ser 72 horas) y antes de mover nada del lugar.", days: 2 },
  { stage: "1. Primeros días", kind: "TRABAJO", title: "Fotografiar y filmar todo antes de limpiar", detail: "Cada ambiente, lo perdido y la estructura. Sin esto se pierde la prueba del daño.", days: 2 },
  { stage: "1. Primeros días", kind: "TRABAJO", title: "Vallar, señalizar y cerrar el acceso al predio", detail: "Que nadie entre a una estructura comprometida.", days: 2 },
  { stage: "1. Primeros días", kind: "GESTION", title: "Cortar y hacer revisar luz y gas con el prestador", days: 3 },
  { stage: "1. Primeros días", kind: "TRABAJO", title: "Poner a resguardo lo que se salvó", detail: "Embarcaciones, motores, herramientas y documentación.", days: 5 },
  { stage: "1. Primeros días", kind: "GESTION", title: "Inventario de lo perdido, con fotos y valores", detail: "Base del reclamo al seguro y de la lista de reequipamiento.", days: 10 },
  { stage: "1. Primeros días", kind: "GESTION", title: "Dar aviso a Prefectura y a la autoridad del lago si hubo combustible o embarcaciones afectadas", days: 4 },
  { stage: "1. Primeros días", kind: "GESTION", title: "Acta de comisión directiva con la situación y las primeras decisiones", days: 5 },
  { stage: "1. Primeros días", kind: "GESTION", title: "Comunicado a los socios y a la comunidad", days: 3 },

  // ── 2
  { stage: "2. Seguro y peritaje", kind: "GESTION", title: "Acompañar al perito en el relevamiento", detail: "Que el club esté presente y se lleve copia de todo lo que se releva." },
  { stage: "2. Seguro y peritaje", kind: "GESTION", title: "Juntar la documentación del reclamo", detail: "Póliza vigente, inventario, facturas, planos, habilitaciones y el parte de bomberos." },
  { stage: "2. Seguro y peritaje", kind: "GESTION", title: "Tres presupuestos de reconstrucción para la aseguradora", qty: "3 presupuestos" },
  { stage: "2. Seguro y peritaje", kind: "GESTION", title: "Seguimiento del expediente hasta la liquidación", detail: "Con fechas y respuestas por escrito.", pub: false },

  // ── 3
  { stage: "3. Proyecto y permisos", kind: "GESTION", title: "Relevamiento estructural con profesional matriculado", detail: "Qué queda en pie y qué hay que demoler." },
  { stage: "3. Proyecto y permisos", kind: "GESTION", title: "Anteproyecto del edificio nuevo", detail: "Aprovechar para corregir lo que ya no servía: vestuarios, pañol, accesibilidad." },
  { stage: "3. Proyecto y permisos", kind: "GESTION", title: "Aprobación del proyecto por asamblea o comisión" },
  { stage: "3. Proyecto y permisos", kind: "GESTION", title: "Permiso de obra en la Municipalidad de Villa La Angostura" },
  { stage: "3. Proyecto y permisos", kind: "GESTION", title: "Visto bueno de Parques Nacionales / autoridad de la costa, si corresponde" },
  { stage: "3. Proyecto y permisos", kind: "GESTION", title: "Dirección de obra y pliego para contratistas" },

  // ── 4
  { stage: "4. Fondos", kind: "DINERO", title: "Campaña de aportes de socios y vecinos", detail: "Con meta publicada y rendición mensual." },
  { stage: "4. Fondos", kind: "DINERO", title: "Gestionar subsidio provincial y municipal" },
  { stage: "4. Fondos", kind: "DINERO", title: "Evento a beneficio", detail: "Cena, rifa o regata: definir cuál y cuándo." },
  { stage: "4. Fondos", kind: "DINERO", title: "Aportes de empresas de la zona", detail: "Con contraprestación clara (cartelería, menciones)." },
  { stage: "4. Fondos", kind: "GESTION", title: "Cuenta y rendición separadas de la campaña", detail: "Todo lo que entra para la obra, a la vista de los socios." },

  // ── 5
  { stage: "5. Obra", kind: "TRABAJO", title: "Jornada de limpieza y retiro de escombros", qty: "2 jornadas de 15 personas" },
  { stage: "5. Obra", kind: "MATERIAL", title: "Volquetes para escombro", qty: "a definir según relevamiento" },
  { stage: "5. Obra", kind: "TRABAJO", title: "Demolición de lo que no queda en pie", detail: "Con contratista y dirección técnica." },
  { stage: "5. Obra", kind: "MATERIAL", title: "Estructura del edificio", detail: "Según proyecto: perfilería o madera." },
  { stage: "5. Obra", kind: "MATERIAL", title: "Techo: estructura, chapa y aislación" },
  { stage: "5. Obra", kind: "MATERIAL", title: "Aberturas: puertas y ventanas" },
  { stage: "5. Obra", kind: "MATERIAL", title: "Instalación eléctrica completa" },
  { stage: "5. Obra", kind: "MATERIAL", title: "Sanitarios e instalación de agua" },
  { stage: "5. Obra", kind: "TRABAJO", title: "Oficios matriculados: electricista, gasista, plomero" },
  { stage: "5. Obra", kind: "TRABAJO", title: "Jornadas de socios para lo que no necesita oficio", detail: "Pintura, limpieza final, orden del pañol." },

  // ── 6
  { stage: "6. Reequipamiento", kind: "EQUIPAMIENTO", title: "Chalecos salvavidas y elementos de seguridad náutica", qty: "a definir con el inventario" },
  { stage: "6. Reequipamiento", kind: "EQUIPAMIENTO", title: "Herramientas y pañol" },
  { stage: "6. Reequipamiento", kind: "EQUIPAMIENTO", title: "Mobiliario: mesas, sillas y lockers" },
  { stage: "6. Reequipamiento", kind: "EQUIPAMIENTO", title: "Cocina y heladera" },
  { stage: "6. Reequipamiento", kind: "EQUIPAMIENTO", title: "Equipo de la escuela de náutica: remos, velas, cabos" },
  { stage: "6. Reequipamiento", kind: "EQUIPAMIENTO", title: "Reparar o reponer carros de botado y trailers dañados" },
  { stage: "6. Reequipamiento", kind: "GESTION", title: "Actualizar la póliza con los valores nuevos", detail: "Para no quedar con una cobertura desactualizada otra vez." },

  // ── 7
  { stage: "7. Comunicación", kind: "GESTION", title: "Publicar esta página de la reconstrucción en el portal del socio", status: "RESUELTO" },
  { stage: "7. Comunicación", kind: "GESTION", title: "Actualización mensual a los socios con avances y rendición" },
  { stage: "7. Comunicación", kind: "GESTION", title: "Agradecimiento público a quienes colaboran" },
];

async function main() {
  const nautica = await db.activity.findUnique({ where: { slug: "nautica" } });
  const existente = await db.rebuild.findUnique({ where: { slug: "nautico" }, include: { _count: { select: { items: true } } } });

  const obra = existente ?? (await db.rebuild.create({
    data: {
      slug: "nautico",
      title: "Reconstrucción de la Sede Náutica",
      summary: "Se incendió la sede del Náutico. Esto es lo que hay que hacer y en qué podés dar una mano.",
      story: STORY,
      activityId: nautica?.id ?? null,
      published: false,
      contact: "Escribinos por WhatsApp o acercate a secretaría.",
    },
  }));

  if (existente && existente._count.items > 0) {
    console.log(`la obra ya tiene ${existente._count.items} líneas cargadas: no toco nada`);
    return;
  }

  const hoy = new Date();
  await db.rebuildItem.createMany({
    data: PLAN.map((l, i) => ({
      rebuildId: obra.id,
      stage: l.stage,
      kind: l.kind,
      title: l.title,
      detail: l.detail ?? null,
      qty: l.qty ?? null,
      status: l.status ?? "PENDIENTE",
      public: l.pub ?? true,
      order: i,
      dueDate: l.days ? new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + l.days)) : null,
    })),
  });

  const etapas = [...new Set(PLAN.map((l) => l.stage))];
  console.log(`plan cargado: ${PLAN.length} líneas en ${etapas.length} etapas`);
  for (const e of etapas) console.log(`  ${e}: ${PLAN.filter((l) => l.stage === e).length}`);
  console.log(`\nLa obra quedó SIN PUBLICAR. Revisá el relato en Backoffice → Reconstrucción y tildá "Publicada en el portal".`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => db.$disconnect());
