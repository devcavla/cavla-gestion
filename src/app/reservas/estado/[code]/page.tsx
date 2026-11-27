import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { tokenMatches } from "@/lib/booking/engine";
import { BookingStatusView } from "@/components/booking/status-view";

export const metadata = { robots: { index: false } };

export default async function BookingStatus({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ t?: string }> }) {
  const { code } = await params;
  const { t } = await searchParams;
  const b = await db.booking.findUnique({ where: { code }, select: { accessTokenHash: true } });
  // Sin token válido → 404 (no revelar si el código existe)
  if (!b || !tokenMatches(t, b.accessTokenHash)) notFound();
  return <BookingStatusView code={code} token={t!} />;
}
