import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaffArea, scopedActivityIds, hasPerm } from "@/lib/session";

export default async function ActivitiesPage() {
  const u = await requireStaffArea();
  const scope = scopedActivityIds(u);
  const acts = await db.activity.findMany({
    where: scope ? { id: { in: scope } } : {},
    orderBy: { name: "asc" },
    include: { _count: { select: { staff: true, groups: true, facilities: true, inventory: true } } },
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Áreas y actividades</h1>
        {hasPerm(u, "activities.manage") && <Link href="/admin/actividades/nueva" className="btn">Nueva área</Link>}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {acts.map((a) => (
          <Link key={a.id} href={`/admin/actividades/${a.id}`} className="card hover:border-brand" style={{ borderTop: `4px solid ${a.color}` }}>
            <div className="flex items-center justify-between">
              <span className="font-semibold">{a.name}</span>
              {!a.active && <span className="badge badge-danger">Inactiva</span>}
            </div>
            <p className="text-sm text-muted mt-1 line-clamp-2">{a.description}</p>
            <div className="text-xs text-muted mt-3 flex gap-3">
              <span>{a._count.staff} {a._count.staff === 1 ? "profesor" : "profesores"}</span><span>{a._count.groups} {a._count.groups === 1 ? "grupo" : "grupos"}</span>
              {a._count.facilities > 0 && <span>{a._count.facilities} {a._count.facilities === 1 ? "instalación" : "instalaciones"}</span>}
              {a._count.inventory > 0 && <span>{a._count.inventory} ítems</span>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
