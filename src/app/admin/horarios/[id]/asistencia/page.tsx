import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { AttendanceSheet } from "@/components/attendance-sheet";
import { arDay } from "@/lib/booking/rules";
import { parseDay } from "@/lib/dates";

export default async function AttendancePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fecha?: string }> }) {
  const u = await requirePermission("schedules.read");
  const scope = scopedActivityIds(u);
  const g = await db.activityGroup.findUnique({ where: { id: (await params).id }, include: { activity: { select: { name: true } } } });
  if (!g || (scope && !scope.includes(g.activityId))) notFound();
  let date = arDay(new Date());
  try { const f = (await searchParams).fecha; if (f) date = parseDay(f); } catch { /* hoy */ }

  return (
    <div className="space-y-5">
      <Link href={`/admin/horarios/${g.id}`} className="link text-sm">← {g.name}</Link>
      <h1 className="h1">Asistencia · {g.activity.name} · {g.name}</h1>
      <AttendanceSheet groupId={g.id} date={date} u={u} />
    </div>
  );
}
