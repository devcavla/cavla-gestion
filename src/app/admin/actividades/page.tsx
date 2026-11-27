import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";

export default async function ActivitiesPage() {
  await requirePermission("activities.manage");
  const acts = await db.activity.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { staff: true, groups: true, facilities: true } } },
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Áreas y actividades</h1>
        <Link href="/admin/actividades/nueva" className="btn">Nueva área</Link>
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
              <span>{a._count.staff} profesores</span><span>{a._count.groups} grupos</span>
              {a._count.facilities > 0 && <span>{a._count.facilities} instalaciones</span>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
