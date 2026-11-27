import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { GroupForm } from "../group-form";

export default async function NewGroup() {
  const u = await requirePermission("schedules.manage");
  const scope = scopedActivityIds(u);
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" } });
  return (<div className="space-y-4"><h1 className="h1">Nuevo grupo</h1><GroupForm activities={activities} /></div>);
}
