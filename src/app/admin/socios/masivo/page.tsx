import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, hasPerm, scopedActivityIds } from "@/lib/session";
import { CATEGORIES } from "../member-form";
import { BulkForm } from "./bulk-form";

/** Alta masiva: se pega la planilla de inscriptos y se cargan las fichas (y la lista del grupo). */
export default async function BulkMembersPage() {
  const u = await requirePermission("members.manage");
  const scope = scopedActivityIds(u);
  const [last, groups] = await Promise.all([
    db.member.aggregate({ _max: { number: true } }),
    hasPerm(u, "schedules.manage")
      ? db.activityGroup.findMany({
          where: { active: true, ...(scope ? { activityId: { in: scope } } : {}) },
          include: { activity: { select: { name: true } }, _count: { select: { enrollments: { where: { status: "CONFIRMADA" } } } } },
          orderBy: [{ activity: { name: "asc" } }, { name: "asc" }],
        })
      : [],
  ]);

  return (
    <div className="space-y-4">
      <Link href="/admin/socios" className="link text-sm">← Socios</Link>
      <div>
        <h1 className="h1">Alta masiva de socios</h1>
        <p className="text-sm text-muted mt-1">
          Para cargar de una vez una lista completa: los inscriptos de una colonia, de la escuela de ski o un padrón.
          Primero se revisa fila por fila y recién después se carga.
        </p>
      </div>
      <BulkForm
        nextNumber={(last._max.number ?? 0) + 1}
        categories={CATEGORIES}
        groups={groups.map((g) => ({
          id: g.id,
          label: `${g.activity.name} · ${g.name}${g.season ? ` (${g.season})` : ""} — ${g._count.enrollments}${g.capacity ? `/${g.capacity}` : ""} inscriptos`,
        }))}
      />
    </div>
  );
}
