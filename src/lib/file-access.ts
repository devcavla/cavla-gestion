import "server-only";
import { hasPerm, type CurrentUser } from "./session";
import { canAccessStaff } from "./scope";

const ENTITIES = {
  Staff: { read: "staff.read", write: "staff.manage", path: (id: string) => `/admin/profesores/${id}` },
  Member: { read: "members.files", write: "members.files", path: (id: string) => `/admin/socios/${id}` },
} as const;
export type FileEntity = keyof typeof ENTITIES;

export async function assertFileAccess(u: CurrentUser, entity: string, entityId: string, mode: "read" | "write") {
  const cfg = ENTITIES[entity as FileEntity];
  if (!cfg || !hasPerm(u, cfg[mode])) throw new Error("No autorizado");
  if (entity === "Staff" && !(await canAccessStaff(u, entityId))) throw new Error("No autorizado");
  return cfg;
}

