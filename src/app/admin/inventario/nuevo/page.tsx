import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { ItemForm } from "../item-form";

export default async function NewItem({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const u = await requirePermission("inventory.manage");
  const scope = scopedActivityIds(u);
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true, slug: true } });
  const area = (await searchParams).area;
  return (<div className="space-y-4"><h1 className="h1">Nuevo ítem de inventario</h1><ItemForm activities={activities} defaultActivity={activities.find((a) => a.slug === area)?.id} /></div>);
}
