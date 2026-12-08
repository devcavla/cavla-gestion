import "server-only";
import { db } from "./db";
import { hasPerm, scopedActivityIds, type CurrentUser } from "./session";
import { canAccessStaff } from "./scope";
import type { Permission } from "./permissions";

type Rule = { read: Permission | "any-user"; write: Permission; path: (id: string) => string };

const ENTITIES = {
  Staff: { read: "staff.read", write: "staff.manage", path: (id) => `/admin/profesores/${id}` },
  Member: { read: "members.files", write: "members.files", path: (id) => `/admin/socios/${id}` },
  Booking: { read: "bookings.read", write: "bookings.manage", path: (id) => `/admin/reservas/${id}` },
  InventoryItem: { read: "inventory.read", write: "inventory.manage", path: (id) => `/admin/inventario/${id}` },
  CashMovement: { read: "finance.read", write: "finance.manage", path: () => `/admin/caja` },
  // Imagen aérea de Barlovento: la ve cualquier usuario logueado (socios incluidos) para elegir parcela
  Facility: { read: "any-user", write: "facilities.manage", path: () => `/admin/reservas/configuracion` },
  // Estatuto y fotos del club: los ve cualquier socio desde su portal
  Club: { read: "any-user", write: "club.manage", path: () => `/admin/club` },
  // Imágenes de beneficios y eventos: las ve cualquier socio logueado
  Benefit: { read: "any-user", write: "club.manage", path: () => `/admin/beneficios` },
  ClubEvent: { read: "any-user", write: "events.manage", path: (id) => `/admin/eventos/${id}` },
  ClubUpdate: { read: "any-user", write: "events.manage", path: () => `/admin/novedades` },
  // Fotos del merch: las ve cualquier socio logueado desde la vitrina de su portal
  MerchItem: { read: "any-user", write: "club.manage", path: () => `/admin/merch` },
  // Foto de la credencial: la ve el socio en su portal; afuera sólo se llega con el QR firmado
  MemberPhoto: { read: "any-user", write: "members.manage", path: (id) => `/admin/socios/${id}` },
  // Documentos del área: acuerdos modelo, reglamentos y protocolos. Los lee el staff del área.
  Activity: { read: "schedules.read", write: "activities.files", path: (id) => `/admin/actividades/${id}` },
} satisfies Record<string, Rule>;
export type FileEntity = keyof typeof ENTITIES;

/** Área (actividad) a la que pertenece el objeto, para el alcance por área */
async function activityOf(entity: FileEntity, id: string): Promise<string | null | undefined> {
  if (entity === "Booking") return (await db.booking.findUnique({ where: { id }, select: { facility: { select: { activityId: true } } } }))?.facility.activityId;
  if (entity === "InventoryItem") return (await db.inventoryItem.findUnique({ where: { id }, select: { activityId: true } }))?.activityId;
  if (entity === "Facility") return (await db.facility.findUnique({ where: { id }, select: { activityId: true } }))?.activityId;
  if (entity === "Activity") return id;
  return null;
}

export async function assertFileAccess(u: CurrentUser, entity: string, entityId: string, mode: "read" | "write") {
  const cfg: Rule | undefined = (ENTITIES as Record<string, Rule>)[entity];
  if (!cfg) throw new Error("No autorizado");
  const perm = cfg[mode];
  if (perm !== "any-user" && !hasPerm(u, perm)) throw new Error("No autorizado");
  if (entity === "Staff" && !(await canAccessStaff(u, entityId))) throw new Error("No autorizado");
  const scope = scopedActivityIds(u);
  if (scope && perm !== "any-user" && ["Booking", "InventoryItem", "Facility", "Activity"].includes(entity)) {
    const a = await activityOf(entity as FileEntity, entityId);
    if (!a || !scope.includes(a)) throw new Error("No autorizado");
  }
  return cfg;
}
