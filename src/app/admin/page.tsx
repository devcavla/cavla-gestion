import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaffArea, scopedActivityIds, hasPerm } from "@/lib/session";
import { addDays, displayDay, todayAR } from "@/lib/dates";
import { getPendingTasks } from "@/lib/pending";
import { PendingList } from "@/components/pending-list";

export default async function Dashboard() {
  const u = await requireStaffArea();
  const scope = scopedActivityIds(u);
  const actFilter = scope ? { activityId: { in: scope } } : {};
  const limit = addDays(todayAR(), 45);

  const [members, staff, groups, expiring] = await Promise.all([
    db.member.count({ where: { status: "ACTIVO" } }),
    db.staff.count({ where: { active: true, ...(scope ? { activities: { some: actFilter } } : {}) } }),
    db.activityGroup.count({ where: { active: true, ...actFilter } }),
    db.staffActivity.findMany({
      where: {
        ...actFilter,
        staff: { active: true },
        OR: [{ certificationExpiry: { lte: limit } }, { insuranceExpiry: { lte: limit } }],
      },
      include: { staff: true, activity: true },
      take: 20,
    }),
  ]);

  const tasks = await getPendingTasks(u);

  const stats = [
    { label: "Socios activos", value: members, href: "/admin/socios", show: hasPerm(u, "members.read") },
    { label: "Profesores activos", value: staff, href: "/admin/profesores", show: hasPerm(u, "staff.read") },
    { label: "Grupos activos", value: groups, href: "/admin/horarios", show: hasPerm(u, "schedules.read") },
  ].filter((x) => x.show);

  return (
    <div className="space-y-6">
      <h1 className="h1">Hola, {u.name.split(" ")[0]}</h1>
      <PendingList tasks={tasks} />
      <div className="grid sm:grid-cols-3 gap-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="card hover:border-brand">
            <div className="text-sm text-muted">{s.label}</div>
            <div className="text-3xl font-semibold text-brand">{s.value}</div>
          </Link>
        ))}
      </div>
      {hasPerm(u, "staff.read") && <div className="card">
        <h2 className="h2 mb-3">Detalle de vencimientos de profesores (45 días)</h2>
        {expiring.length === 0 ? (
          <p className="text-sm text-muted">Sin certificaciones ni seguros por vencer.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Profesor</th><th>Área</th><th>Certificación</th><th>Seguro</th></tr></thead>
            <tbody>
              {expiring.map((e) => (
                <tr key={e.id}>
                  <td><Link className="link" href={`/admin/profesores/${e.staffId}`}>{e.staff.lastName}, {e.staff.firstName}</Link></td>
                  <td>{e.activity.name}</td>
                  <td>{e.certificationExpiry ? <Due d={e.certificationExpiry} /> : "—"}</td>
                  <td>{e.insuranceExpiry ? <Due d={e.insuranceExpiry} /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>}
    </div>
  );
}

function Due({ d }: { d: Date }) {
  const past = d < todayAR();
  return <span className={`badge ${past ? "badge-danger" : "badge-accent"}`}>{past ? "Vencido " : "Vence "}{displayDay(d)}</span>;
}
