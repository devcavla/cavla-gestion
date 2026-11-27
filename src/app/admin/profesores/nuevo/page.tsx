import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { StaffForm } from "../staff-form";

export default async function NewStaff() {
  const u = await requirePermission("staff.manage");
  const scope = scopedActivityIds(u);
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <div className="space-y-4">
      <h1 className="h1">Nuevo profesor / instructor</h1>
      <p className="text-sm text-muted">Después de crearlo vas a poder completar nivel, certificaciones y subir documentación.</p>
      <StaffForm activities={activities} areaRequired={!!scope} />
    </div>
  );
}
