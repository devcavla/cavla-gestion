import { notFound, redirect } from "next/navigation";
import { lodgingFormData } from "@/lib/booking/page-data";
import { getCurrentUser } from "@/lib/session";
import { LodgingForm } from "@/components/booking/lodging-form";
import { createLodgingBooking } from "@/server/bookings";
import { money } from "@/lib/dates";

export default async function PublicBooking({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = await getCurrentUser();
  if (u?.role.key === "SOCIO") redirect(`/socios/reservas/nueva?r=${slug}`); // el socio reserva desde su portal
  const data = await lodgingFormData(slug);
  if (!data || !data.facility.active || !data.facility.publicBooking) notFound();
  const { facility: f, settings: s, days, rates } = data;
  return (
    <div className="space-y-6">
      <div className="card space-y-3">
        <h1 className="h1">{f.name}</h1>
        <p className="text-sm">{f.description}</p>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg bg-brand-50 p-3"><div className="text-muted text-xs">Socio CAVLA / CAB (+{s.minorAge} años)</div><div className="text-lg font-semibold">{money(rates.socio)}</div><div className="text-xs text-muted">por persona y noche, con cuota al día</div></div>
          <div className="rounded-lg bg-brand-50 p-3"><div className="text-muted text-xs">No socio (+{s.minorAge} años)</div><div className="text-lg font-semibold">{money(rates.noSocio)}</div><div className="text-xs text-muted">por persona y noche</div></div>
          <div className="rounded-lg bg-accent-50 p-3"><div className="text-muted text-xs">Menores de {s.minorAge} años</div><div className="text-lg font-semibold">{rates.menor ? money(rates.menor) : "Sin cargo"}</div></div>
        </div>
        <details className="text-sm"><summary className="cursor-pointer link">Qué hay en el refugio y qué llevar</summary>
          <ul className="list-disc pl-5 mt-2 space-y-1">{(f.infoText ?? "").split("\n").filter(Boolean).map((l, i) => <li key={i}>{l}</li>)}</ul>
        </details>
        <p className="text-xs text-muted">Capacidad {f.capacity} personas · {f.maxNights} pernocte por grupo · Reservas hasta las {s.cutoffHour} h del día hábil anterior · El día {s.openNextMonthDay} de cada mes se habilita el mes siguiente.</p>
      </div>
      <LodgingForm action={createLodgingBooking.bind(null, slug)} days={days} rates={rates} minorAge={s.minorAge} rulesText={f.rulesText ?? ""} />
    </div>
  );
}
