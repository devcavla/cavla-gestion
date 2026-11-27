import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { assertActivityInScope, facilityScopeWhere } from "@/lib/scope";
import { lodgingFormData } from "@/lib/booking/page-data";
import { LodgingForm } from "@/components/booking/lodging-form";
import { LodgingPicker } from "@/components/booking/lodging-picker";
import { staffCreateLodging } from "@/server/bookings";
import { ReservasTabs } from "../tabs";

export default async function NewLodging({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const u = await requirePermission("bookings.manage");
  const options = await db.facility.findMany({ where: { kind: "LODGING", active: true, ...facilityScopeWhere(u) }, orderBy: { name: "asc" }, select: { slug: true, name: true, capacity: true } });
  if (options.length === 0) return <p className="card">No tenés refugios a cargo.</p>;
  const r = (await searchParams).r;
  const slug = options.find((o) => o.slug === r)?.slug ?? options[0].slug;
  const data = await lodgingFormData(slug, { staff: true });
  if (!data) return null;
  assertActivityInScope(u, data.facility.activityId);
  return (
    <div className="space-y-5">
      <h1 className="h1">Nueva reserva · {data.facility.name}</h1>
      <ReservasTabs u={u} active="/admin/reservas/nueva" />
      <LodgingPicker options={options} current={slug} basePath="/admin/reservas/nueva" />
      <p className="text-sm text-muted">Carga desde el club (ej. reserva por WhatsApp). Podés elegir fechas fuera de la ventana pública; la capacidad se respeta siempre.</p>
      <LodgingForm key={slug} action={staffCreateLodging.bind(null, slug)} days={data.days} rates={data.rates} minorAge={data.settings.minorAge} rulesText={data.facility.rulesText ?? ""} staff />
    </div>
  );
}
