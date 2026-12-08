/**
 * Fotos reales del club (prisma/assets/fotos) para el portal del socio:
 * galería "Nuestra historia", portada que va pasando fotos y los avances de obra.
 * Idempotente: se puede correr de nuevo sin duplicar nada.  →  pnpm db:seed:fotos
 */
import { PrismaClient } from "@prisma/client";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { readFileSync, existsSync } from "fs";
import { randomUUID } from "crypto";
import path from "path";
import { sniff } from "../src/lib/sniff";

const db = new PrismaClient();
const DIR = path.join(__dirname, "assets", "fotos");
const CLUB_ID = "club";
const BUCKET = process.env.S3_BUCKET ?? "cavla-files";

const s3 = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: process.env.S3_ACCESS_KEY_ID
    ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "" }
    : undefined,
});

/** Sube una foto de prisma/assets/fotos y la registra. Si ya estaba subida para esa entidad, la reutiliza. */
async function putAsset(asset: string, entity: string, entityId: string, category: string) {
  const prev = await db.fileObject.findFirst({ where: { entity, entityId, filename: asset } });
  if (prev) return prev;
  const file = path.join(DIR, asset);
  if (!existsSync(file)) {
    console.warn(`⚠ Falta ${asset} en prisma/assets/fotos`);
    return null;
  }
  const body = readFileSync(file);
  const contentType = sniff(body);
  if (!contentType?.startsWith("image/")) {
    console.warn(`⚠ ${asset} no es una imagen JPG/PNG/WEBP`);
    return null;
  }
  const key = `${entity.toLowerCase()}/${entityId}/${randomUUID()}-${asset}`;
  try {
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }));
  } catch (e) {
    console.warn(`⚠ No se pudo subir ${asset} al storage (${(e as Error).message}). ¿Está levantado el contenedor de storage?`);
    return null;
  }
  return db.fileObject.create({ data: { key, filename: asset, contentType, size: body.length, entity, entityId, category } });
}

/** Galería del club: lo que el socio ve en "El club → Nuestra historia". Las `cover` entran en la portada. */
const GALERIA = [
  { asset: "sede-centro-frente.jpg", title: "Nuestra sede en el centro", caption: "La sede de Las Frutillas, puerta de entrada al club.", cover: true },
  { asset: "barlovento-bienvenidos-nieve.jpg", title: "Barlovento en invierno", caption: "La entrada a Barlovento con la primera nieve.", cover: true },
  { asset: "refugio-dormilon-sol.jpg", title: "Refugio Dormilón", caption: "El refugio a pleno sol, en el Parque Nacional Nahuel Huapi.", cover: true },
  { asset: "nautica-regata-ilca.jpg", title: "Regata ILCA", caption: "Nuestros timoneles en competencia en el Nahuel Huapi.", cover: true },
  { asset: "gimnasio-discos.jpg", title: "Gimnasio de la Sede Centro", caption: "La sala donde se dictan Funcional y Stretching." },
  { asset: "gimnasio-mancuernas.jpg", title: "Equipamiento del gimnasio", caption: "Mancuernas y discos que fuimos sumando." },
  { asset: "guarderia-esqui.jpg", title: "Guardería de esquíes", caption: "Los chicos dejan el equipo en la sede durante la temporada." },
  { asset: "guarderia-pelotas-esquis.jpg", title: "Guardado de equipos", caption: "Esquíes y pelotas de las actividades del club." },
];

/** Avances de obra. Si la novedad ya existe (por título), sólo se le cuelgan las fotos. */
const AVANCES = [
  {
    title: "Ampliación de la Sede Centro", area: "sede-centro", status: "EN_CURSO" as const, dias: 6,
    summary: "Avanza la obra de ampliación del SUM.",
    body: "Estamos ampliando la Sede Centro para ganar espacio en el SUM y mejorar los vestuarios. Estas son las fotos del avance.",
    fotos: [
      ["sede-obra-interior.jpg", "El interior del SUM en obra"],
      ["sede-obra-escalera.jpg", "La escalera nueva"],
      ["sede-obra-barra.jpg", "La barra de la confitería"],
      ["sede-obra-mesada.jpg", "La mesada ya colocada"],
    ],
  },
  {
    title: "Mejoras en el Náutico: amarras y puesta a punto", area: "nautica", status: "EN_CURSO" as const, dias: 13,
    summary: "Renovación de amarras y puesta en general de la sede.",
    body: "Se renovaron amarras del fondeadero y se hizo una puesta a punto general de la Sede Náutica: muelle, rampa y sector de guardado.",
    fotos: [
      ["nautica-acceso.jpg", "El acceso a la Sede Náutica"],
      ["nautica-banderas.jpg", "Las banderas, listas para la temporada"],
    ],
  },
  {
    title: "Mejoras en Barlovento", area: "barlovento", status: "EN_CURSO" as const, dias: 20,
    summary: "Puesta a punto de parcelas y parrillas antes de la temporada.",
    body: "Trabajos de mantenimiento en las parcelas, reparación de parrillas y mejoras en los accesos y la cartelería.",
    fotos: [
      ["barlovento-confiteria.jpg", "La confitería de Barlovento"],
      ["barlovento-refugio-otono.jpg", "El refugio en otoño"],
      ["barlovento-ventana-rota.jpg", "Una ventana a reparar: está en la lista de arreglos"],
    ],
  },
  {
    title: "Arreglo del desagüe", area: null, status: "TERMINADO" as const, dias: 9,
    summary: "Una jornada de mantenimiento para resolver el desagüe.",
    body: "Se trabajó en el desagüe para evitar filtraciones. Gracias a los socios que dieron una mano.",
    fotos: [["mantenimiento-desague.jpg", "Trabajos en el desagüe"]],
  },
  {
    title: "El CAVLA en la Legislatura de Neuquén", area: null, status: "TERMINADO" as const, dias: 27,
    summary: "Estuvimos presentes en la Legislatura provincial junto a nuestros deportistas.",
    body: "El club participó de una jornada en la Legislatura de Neuquén acompañando a nuestros deportistas.",
    fotos: [
      ["legislatura-neuquen-1.jpg", "En el recinto de la Legislatura"],
      ["legislatura-neuquen-2.jpg", "Con los deportistas del club"],
    ],
  },
];

/** Artículos del merch. Sin precio: lo define el club desde el backoffice. */
const MERCH = [
  {
    name: "Buzo CAVLA", asset: "merch-chaleco-buzo.jpg", category: "Abrigo",
    description: "Buzo del club, con el escudo bordado.",
    sizes: ["S", "M", "L", "XL", "XXL"], stockNote: "Consultá disponibilidad de talles en secretaría.",
  },
  {
    name: "Campera CAVLA", asset: "merch-buzos-camperas.jpg", category: "Abrigo",
    description: "Campera del club para el día a día y la montaña.",
    sizes: ["S", "M", "L", "XL", "XXL"], stockNote: "Se hacen a pedido.",
  },
];

const diasAtras = (n: number) => {
  const t = new Date(Date.now() - n * 86400000);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
};

async function main() {
  const areas = Object.fromEntries((await db.activity.findMany()).map((a) => [a.slug, a.id]));

  // ───── Galería del club y fotos de portada ─────
  for (const [i, g] of GALERIA.entries()) {
    const fo = await putAsset(g.asset, "Club", CLUB_ID, "Foto");
    if (!fo) continue;
    const prev = await db.clubPhoto.findFirst({ where: { fileId: fo.id } });
    if (prev) {
      if (!!g.cover !== prev.cover) await db.clubPhoto.update({ where: { id: prev.id }, data: { cover: !!g.cover } });
      continue;
    }
    await db.clubPhoto.create({
      data: { fileId: fo.id, title: g.title, caption: g.caption, cover: !!g.cover, order: i + 1 },
    });
    console.log(`Foto de galería: ${g.title}`);
  }

  // Portada del portal: si el club todavía no eligió una, usamos la primera de la galería
  const info = await db.clubInfo.findUnique({ where: { id: CLUB_ID }, select: { coverFileId: true } });
  if (info && !info.coverFileId) {
    const first = await db.clubPhoto.findFirst({ where: { active: true, cover: true }, orderBy: { order: "asc" } });
    if (first) await db.clubInfo.update({ where: { id: CLUB_ID }, data: { coverFileId: first.fileId } });
  }

  // ───── Lo que venimos haciendo: fotos de los avances ─────
  for (const [i, a] of AVANCES.entries()) {
    let up = await db.clubUpdate.findFirst({ where: { title: a.title } });
    if (!up) {
      up = await db.clubUpdate.create({
        data: {
          title: a.title, summary: a.summary, body: a.body, status: a.status, order: i + 1,
          happenedAt: diasAtras(a.dias), published: true,
          activityId: a.area ? areas[a.area] ?? null : null,
        },
      });
      console.log(`Avance: ${a.title}`);
    }
    let order = (await db.clubUpdatePhoto.findFirst({ where: { updateId: up.id }, orderBy: { order: "desc" } }))?.order ?? 0;
    for (const [asset, caption] of a.fotos) {
      const fo = await putAsset(asset, "ClubUpdate", up.id, "Imagen");
      if (!fo) continue;
      if (await db.clubUpdatePhoto.findFirst({ where: { updateId: up.id, fileId: fo.id } })) continue;
      await db.clubUpdatePhoto.create({ data: { updateId: up.id, fileId: fo.id, caption, order: ++order } });
      console.log(`  + ${asset}`);
    }
  }

  // ───── Merchandising: artículos con sus fotos ─────
  for (const [i, m] of MERCH.entries()) {
    let item = await db.merchItem.findFirst({ where: { name: m.name } });
    if (!item) {
      item = await db.merchItem.create({
        data: { name: m.name, description: m.description, category: m.category, sizes: m.sizes, stockNote: m.stockNote, featured: i === 0, order: i + 1 },
      });
      console.log(`Artículo de merch: ${m.name}`);
    }
    const fo = await putAsset(m.asset, "MerchItem", item.id, "Imagen");
    if (fo && !(await db.merchPhoto.findFirst({ where: { itemId: item.id, fileId: fo.id } }))) {
      await db.merchPhoto.create({ data: { itemId: item.id, fileId: fo.id, order: 1 } });
      console.log(`  + ${m.asset}`);
    }
  }

  // ───── Foto del evento del Harley, si está cargado ─────
  const harley = await db.clubEvent.findFirst({ where: { title: { contains: "Harley", mode: "insensitive" } } });
  if (harley && !harley.imageFileId) {
    const fo = await putAsset("harley-colectivo.jpg", "ClubEvent", harley.id, "Imagen");
    if (fo) {
      await db.clubEvent.update({ where: { id: harley.id }, data: { imageFileId: fo.id } });
      console.log(`Foto del evento: ${harley.title}`);
    }
  }

  console.log("Fotos del club OK.");
}

main().finally(() => db.$disconnect());
