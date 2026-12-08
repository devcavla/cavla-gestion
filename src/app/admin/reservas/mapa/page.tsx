import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { ActionForm } from "@/components/action-form";
import { ParcelEditor } from "@/components/booking/parcel-editor";
import { uploadFacilityMap, saveUnit, saveFacilityLocation, removeMapPoint } from "@/server/bookings";
import { LocationCard } from "@/components/booking/location-card";
import { POINT_META } from "@/components/booking/map-points";
import { Field } from "@/components/field";
import { ReservasTabs } from "../tabs";

export default async function MapPage() {
  const u = await requirePermission("facilities.manage");
  const f = await db.facility.findUnique({ where: { slug: "barlovento" }, include: { units: { orderBy: [{ kind: "asc" }, { number: "asc" }] }, mapPoints: true } });
  if (!f) return <p className="card">Falta la instalación Barlovento.</p>;
  assertActivityInScope(u, f.activityId);
  const points = f.mapPoints.map((p) => ({ id: p.id, kind: p.kind, label: p.label, x: p.mapX, y: p.mapY }));
  const units = f.units.map((x) => ({ id: x.id, number: x.number, label: x.label, hasGrill: x.hasGrill, x: x.mapX, y: x.mapY, kind: x.kind, w: x.mapW, h: x.mapH, busy: [] }));
  return (
    <div className="space-y-5">
      <h1 className="h1">Mapa de parcelas · Barlovento</h1>
      <ReservasTabs u={u} active="/admin/reservas/mapa" />
      <LocationCard name={f.name} lat={f.lat} lng={f.lng} address={f.address} />
      <ActionForm action={saveFacilityLocation.bind(null, f.id)} className="card grid sm:grid-cols-4 gap-3">
        <Field label="Latitud"><input className="input font-mono" name="lat" defaultValue={f.lat ?? ""} required maxLength={200} /></Field>
        <Field label="Longitud"><input className="input font-mono" name="lng" defaultValue={f.lng ?? ""} required maxLength={200} /></Field>
        <Field label="Dirección / referencia" className="sm:col-span-2"><input className="input" name="address" defaultValue={f.address ?? ""} maxLength={500} /></Field>
      </ActionForm>
      <ActionForm action={uploadFacilityMap.bind(null, f.id)} submit={f.mapFileId ? "Reemplazar imagen" : "Subir imagen"} className="card flex flex-wrap items-end gap-3">
        <div>
          <h2 className="h2">Imagen aérea</h2>
          <p className="text-xs text-muted">Captura de Google Maps (JPG/PNG). Las posiciones se guardan en % de la imagen: si la reemplazás por otra con el mismo encuadre, siguen sirviendo.</p>
        </div>
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp" required className="text-sm" />
      </ActionForm>
      {f.mapFileId ? <div className="card"><ParcelEditor facilityId={f.id} units={units} mapUrl={`/api/files/${f.mapFileId}`} points={points} /></div> : <p className="card text-sm text-muted">Subí la imagen para ubicar las parcelas.</p>}
      {f.mapPoints.length > 0 && (
        <div className="card">
          <h2 className="h2 mb-2">Puntos de interés</h2>
          <ul className="divide-y divide-border text-sm">
            {f.mapPoints.map((p) => (
              <li key={p.id} className="py-2 flex items-center gap-2"><span>{POINT_META[p.kind]?.icon}</span><span className="flex-1">{p.label}</span>
                <ActionForm action={removeMapPoint.bind(null, p.id)} submit="×" submitClass="btn btn-danger btn-sm" /></li>
            ))}
          </ul>
        </div>
      )}
      <div className="card p-0 overflow-x-auto">
        <h2 className="h2 p-4 pb-0">Parcelas</h2>
        <table className="table">
          <thead><tr><th>Nº</th><th colSpan={5}>Datos</th></tr></thead>
          <tbody>
            {f.units.map((x) => (
              <tr key={x.id}>
                <td className="font-semibold">{x.kind === "COURT" ? "🏐" : x.number}</td>
                <td colSpan={5}>
                  <ActionForm action={saveUnit.bind(null, x.id)} submit="Guardar" submitClass="btn btn-ghost btn-sm" className="flex flex-wrap items-center gap-3">
                    <input className="input w-48" name="label" defaultValue={x.label ?? ""} placeholder="Nombre" maxLength={200} />
                    <input className="input w-24" type="number" name="maxPeople" defaultValue={x.maxPeople ?? ""} placeholder="Máx pers." />
                    <label className="text-sm flex items-center gap-1"><input type="checkbox" name="hasGrill" defaultChecked={x.hasGrill} /> Parrilla</label>
                    <label className="text-sm flex items-center gap-1"><input type="checkbox" name="membersOnly" defaultChecked={x.membersOnly} /> Sólo socios</label>
                    <label className="text-sm flex items-center gap-1"><input type="checkbox" name="active" defaultChecked={x.active} /> Activa</label>
                  </ActionForm>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
