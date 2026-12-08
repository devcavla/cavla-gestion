import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, hasPerm } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { ActionForm } from "@/components/action-form";
import { MooringBoard } from "@/components/booking/mooring-board";
import { assignMooring, releaseMooring, setMooringInsurance, chargeMooring, removeMooringUnit, createMoorings } from "@/server/moorings";
import { currentSeason } from "@/lib/season";
import { Field } from "@/components/field";
import { displayDay, money } from "@/lib/dates";
import { ReservasTabs } from "../tabs";

export default async function Boyas({ searchParams }: { searchParams: Promise<{ temporada?: string }> }) {
  const u = await requirePermission("bookings.read");
  const f = await db.facility.findFirst({ where: { kind: "MOORINGS" }, include: { units: { orderBy: { number: "asc" } } } });
  if (!f) return <p className="card">Falta la instalación de boyas (correr el seed).</p>;
  assertActivityInScope(u, f.activityId);
  const manage = hasPerm(u, "bookings.manage");
  const season = (await searchParams).temporada || currentSeason();

  const assignments = await db.mooringAssignment.findMany({
    where: { season, unit: { facilityId: f.id } },
    include: { unit: true, member: { select: { number: true } } },
    orderBy: [{ unit: { number: "asc" } }],
  });
  const seasons = await db.mooringAssignment.findMany({ distinct: ["season"], select: { season: true }, orderBy: { season: "desc" } });
  const options = [...new Set([season, ...seasons.map((s) => s.season)])];

  const active = (unitId: string) => assignments.find((a) => a.unitId === unitId && a.status === "ACTIVA");
  const units = f.units.map((x) => {
    const a = active(x.id);
    return { id: x.id, number: x.number, label: x.label, x: x.mapX, y: x.mapY, active: x.active, holder: a ? { name: a.holderName, boat: a.boatName, paid: !!a.cashMovementId } : null };
  });

  return (
    <div className="space-y-5">
      <h1 className="h1">Boyas · Sede Náutica</h1>
      <ReservasTabs u={u} active="/admin/reservas/boyas" />
      <form className="card flex flex-wrap gap-3 items-end">
        <label className="text-xs text-muted">Temporada
          <select className="input w-36" name="temporada" defaultValue={season}>{options.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <button className="btn btn-ghost">Ver</button>
        <span className="ml-auto text-sm text-muted">{f.units.length} boyas · {assignments.filter((a) => a.status === "ACTIVA").length} asignadas en {season}</span>
      </form>

      {hasPerm(u, "facilities.manage") && (
        <details className="card" open={f.units.length === 0}>
          <summary className="cursor-pointer font-medium text-brand">Crear boyas en serie</summary>
          <p className="text-xs text-muted mt-2">
            Las crea numeradas y las acomoda en filas sobre el agua. Después arrastrá cada una a su lugar
            en el mapa: la posición se guarda en porcentaje de la imagen, así que si cambiás la foto por
            otra con el mismo encuadre, siguen sirviendo.
          </p>
          <ActionForm action={createMoorings} submit="Crear" className="flex flex-wrap items-end gap-3 mt-3">
            <Field label="Desde el nº"><input className="input w-24" type="number" name="from" defaultValue={1} min={1} required /></Field>
            <Field label="Hasta el nº"><input className="input w-24" type="number" name="to" defaultValue={120} min={1} required /></Field>
            <Field label="Filas"><input className="input w-20" type="number" name="rows" defaultValue={8} min={1} max={20} /></Field>
          </ActionForm>
        </details>
      )}

      {manage ? (
        <MooringBoard units={units} mapUrl={f.mapFileId ? `/api/files/${f.mapFileId}` : null} season={season} action={assignMooring} editable={hasPerm(u, "facilities.manage")} />
      ) : (
        <div className="card"><MooringBoard units={units} mapUrl={f.mapFileId ? `/api/files/${f.mapFileId}` : null} season={season} action={assignMooring} editable={false} /></div>
      )}

      <div className="card p-0 overflow-x-auto">
        <h2 className="h2 p-4 pb-0">Asignaciones {season}</h2>
        <table className="table">
          <thead><tr><th>Boya</th><th>Titular</th><th>Embarcación</th><th>Desde</th><th>Seguro</th><th>Arancel</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {assignments.map((a) => (
              <tr key={a.id} className={a.status === "ACTIVA" ? "" : "opacity-50"}>
                <td className="font-semibold">{a.unit.number}</td>
                <td>{a.holderName}{a.member && <span className="badge ml-1">socio #{a.member.number}</span>}{a.holderPhone && <div className="text-xs text-muted">{a.holderPhone}</div>}</td>
                <td className="text-xs">{a.boatName}{a.registration && ` · ${a.registration}`}{a.length && ` · ${a.length} m`}</td>
                <td className="text-xs">{displayDay(a.startDate)}</td>
                <td>
                  {a.insuranceOk ? <span className="badge badge-ok">OK</span> : <span className="badge badge-accent">Pendiente</span>}
                  {manage && a.status === "ACTIVA" && <ActionForm action={setMooringInsurance.bind(null, a.id, !a.insuranceOk)} submit={a.insuranceOk ? "deshacer" : "validar"} submitClass="btn btn-ghost btn-sm" />}
                </td>
                <td className="text-xs">
                  {a.cashMovementId ? <span className="text-ok">Cobrado {a.amount ? money(a.amount) : ""}</span> : (
                    hasPerm(u, "payments.manage") && a.status === "ACTIVA" ? (
                      <ActionForm action={chargeMooring.bind(null, a.id)} submit="Cobrar" submitClass="btn btn-sm" className="flex gap-1 items-end">
                        <input className="input w-24" type="number" step="0.01" name="amount" defaultValue={a.amount ? String(a.amount) : ""} required />
                        <select className="input w-28" name="method"><option>EFECTIVO</option><option>TRANSFERENCIA</option><option>TARJETA</option><option>OTRO</option></select>
                      </ActionForm>
                    ) : <span className="text-danger">Sin cobrar</span>
                  )}
                </td>
                <td><span className={`badge ${a.status === "ACTIVA" ? "badge-ok" : ""}`}>{a.status}</span></td>
                <td>{manage && a.status === "ACTIVA" && (
                  <ActionForm action={releaseMooring.bind(null, a.id, "LIBERADA")} submit="Liberar" submitClass="btn btn-danger btn-sm" confirm="¿Liberar la boya? Queda disponible para otro socio." className="flex gap-1 items-end">
                    <input className="input w-28" name="notes" placeholder="Motivo" maxLength={1500} />
                  </ActionForm>
                )}</td>
              </tr>
            ))}
            {assignments.length === 0 && <tr><td colSpan={8} className="text-muted">Sin asignaciones en {season}.</td></tr>}
          </tbody>
        </table>
      </div>

      {hasPerm(u, "facilities.manage") && f.units.some((x) => !assignments.some((a) => a.unitId === x.id)) && (
        <details className="card">
          <summary className="cursor-pointer text-sm text-brand font-medium">Boyas sin uso</summary>
          <div className="flex flex-wrap gap-2 mt-3">
            {f.units.filter((x) => !assignments.some((a) => a.unitId === x.id)).map((x) => (
              <ActionForm key={x.id} action={removeMooringUnit.bind(null, x.id)} submit={`Boya ${x.number} ×`} submitClass="btn btn-ghost btn-sm" confirm={`¿Eliminar la boya ${x.number}?`} />
            ))}
          </div>
        </details>
      )}

      <p className="text-xs text-muted">Las boyas se asignan por temporada. Un socio puede tener una sola boya por temporada, y una boya un solo titular.</p>
      <Link href="/admin/reservas/rampa" className="link text-sm">← Rampa náutica</Link>
    </div>
  );
}
