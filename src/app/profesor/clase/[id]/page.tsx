import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffUser } from "@/lib/staff-session";
import { AttendanceSheet } from "@/components/attendance-sheet";
import { arDay } from "@/lib/booking/rules";
import { parseDay } from "@/lib/dates";

export default async function ClaseProfesor({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ fecha?: string }> }) {
  const { u, staff } = await requireStaffUser();
  const g = await db.activityGroup.findUnique({
    where: { id: (await params).id },
    include: { activity: { select: { name: true } }, slots: { where: { staffId: staff.id }, select: { id: true } } },
  });
  // Sólo los grupos en los que el club lo asignó
  if (!g || g.slots.length === 0) notFound();
  let date = arDay(new Date());
  try { const f = (await searchParams).fecha; if (f) date = parseDay(f); } catch { /* hoy */ }

  return (
    <div className="space-y-5">
      <Link href="/profesor" className="link text-sm">← Mis clases</Link>
      <h1 className="h1">{g.name}</h1>
      <p className="text-sm text-muted -mt-3">{g.activity.name}</p>
      <AttendanceSheet groupId={g.id} date={date} u={u} />
    </div>
  );
}
