import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { rampPageData } from "@/lib/booking/ramp";
import { RampForm } from "@/components/booking/ramp-form";
import { RampMap } from "@/components/booking/ramp-map";
import { requestRamp } from "@/server/bookings";
import { db } from "@/lib/db";

export default async function PublicRamp() {
  const u = await getCurrentUser();
  if (u?.role.key === "SOCIO") redirect("/socios/rampa");
  const d = await rampPageData();
  if (!d || !d.facility.active || !d.facility.publicBooking) notFound();
  const unit = await db.unit.findFirst({ where: { facilityId: d.facility.id } });
  return (
    <div className="space-y-5">
      <div className="card space-y-2">
        <h1 className="h1">{d.facility.name}</h1>
        <p className="text-sm">{d.facility.description}</p>
        <p className="text-xs text-muted">Turnos de {d.settings.slotMinutes} min entre las {d.settings.openTime} y las {d.settings.closeTime}. El club confirma fecha y hora dentro de las {d.settings.confirmHours} h; el turno queda reservado al abonar.</p>
      </div>
      <RampMap mapUrl={d.mapUrl} generalUrl={d.generalUrl} x={unit?.mapX ?? null} y={unit?.mapY ?? null} />
      <RampForm action={requestRamp} slots={d.slots} busy={d.busy} closed={d.closed} minDate={d.minDate} maxDate={d.maxDate} rulesText={d.facility.rulesText ?? ""} rates={d.rates} slotMinutes={d.settings.slotMinutes} />
    </div>
  );
}
