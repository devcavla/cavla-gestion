import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/member-session";
import { BookingStatusView } from "@/components/booking/status-view";

export default async function MyBooking({ params }: { params: Promise<{ code: string }> }) {
  const { m } = await requireMember();
  const { code } = await params;
  const b = await db.booking.findUnique({ where: { code }, select: { memberId: true } });
  if (!b || b.memberId !== m.id) notFound(); // un socio sólo ve SUS reservas
  return (<div className="space-y-4"><Link href="/socios/reservas" className="link text-sm">← Mis reservas</Link><BookingStatusView code={code} token={null} /></div>);
}
