import { requirePermission } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { lodgingFormData } from "@/lib/booking/page-data";
import { LodgingForm } from "@/components/booking/lodging-form";
import { staffCreateLodging } from "@/server/bookings";
import { ReservasTabs } from "../tabs";

export default async function NewLodging() {
  const u = await requirePermission("bookings.manage");
  const data = await lodgingFormData("dormilon", { staff: true });
  if (!data) return <p className="card">Falta la instalación del refugio.</p>;
  assertActivityInScope(u, data.facility.activityId);
  return (
    <div className="space-y-5">
      <h1 className="h1">Nueva reserva · {data.facility.name}</h1>
      <ReservasTabs u={u} active="/admin/reservas/nueva" />
      <p className="text-sm text-muted">Carga desde el club (ej. reserva por WhatsApp). Podés elegir fechas fuera de la ventana pública; la capacidad se respeta siempre.</p>
      <LodgingForm action={staffCreateLodging.bind(null, "dormilon")} days={data.days} rates={data.rates} minorAge={data.settings.minorAge} rulesText={data.facility.rulesText ?? ""} staff />
    </div>
  );
}
