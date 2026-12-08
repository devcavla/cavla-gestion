import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";

export default async function StaffList({ searchParams }: { searchParams: Promise<{ q?: string; area?: string; nivel?: string }> }) {
  const u = await requirePermission("staff.read");
  const { q, area, nivel } = await searchParams;
  const scope = scopedActivityIds(u);
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" } });
  const current = activities.find((a) => a.slug === area);

  const saFilter: Prisma.StaffActivityWhereInput = {
    ...(current ? { activityId: current.id } : scope ? { activityId: { in: scope } } : {}),
    ...(nivel ? { level: nivel } : {}),
  };
  const where: Prisma.StaffWhereInput = {
    ...(current || scope || nivel ? { activities: { some: saFilter } } : {}),
    ...(q ? { OR: [{ firstName: { contains: q, mode: "insensitive" } }, { lastName: { contains: q, mode: "insensitive" } }, { dni: { contains: q } }] } : {}),
  };
  const staff = await db.staff.findMany({
    where,
    orderBy: [{ active: "desc" }, { lastName: "asc" }],
    include: { activities: { include: { activity: true }, where: scope ? { activityId: { in: scope } } : undefined } },
    take: 200,
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Profesores e instructores</h1>
        {hasPerm(u, "staff.manage") && <Link href="/admin/profesores/nuevo" className="btn">Nuevo</Link>}
      </div>
      <form className="card flex flex-wrap gap-3 items-end">
        <input className="input w-56" name="q" placeholder="Nombre o DNI" defaultValue={q} maxLength={200} />
        <select className="input w-48" name="area" defaultValue={area ?? ""}>
          <option value="">Todas las áreas</option>
          {activities.map((a) => <option key={a.id} value={a.slug}>{a.name}</option>)}
        </select>
        {current && current.staffLevels.length > 0 && (
          <select className="input w-48" name="nivel" defaultValue={nivel ?? ""}>
            <option value="">Todos los niveles</option>
            {current.staffLevels.map((l) => <option key={l}>{l}</option>)}
          </select>
        )}
        <button className="btn btn-ghost">Filtrar</button>
      </form>
      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Nombre</th><th>DNI</th><th>Contacto</th><th>Áreas / nivel</th></tr></thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} className={s.active ? "" : "opacity-50"}>
                <td><Link className="link font-medium" href={`/admin/profesores/${s.id}`}>{s.lastName}, {s.firstName}</Link></td>
                <td>{s.dni ?? "—"}</td>
                <td className="text-xs">{s.phone}<br />{s.email}</td>
                <td className="space-x-1">
                  {s.activities.map((sa) => (
                    <span key={sa.id} className="badge" style={{ background: `${sa.activity.color}1a`, color: sa.activity.color }}>
                      {sa.activity.name}{sa.level ? ` · ${sa.level}` : ""}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
            {staff.length === 0 && <tr><td colSpan={4} className="text-muted">Sin resultados.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
