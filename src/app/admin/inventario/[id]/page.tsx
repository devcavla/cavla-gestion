import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Files } from "@/components/files";
import { moveStock, lendItem, returnLoan } from "@/server/inventory";
import { displayDay } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";
import { ItemForm } from "../item-form";

const MOV: Record<string, string> = { ALTA: "Alta", BAJA: "Baja", AJUSTE: "Ajuste", PRESTAMO: "Préstamo", DEVOLUCION: "Devolución" };

export default async function ItemDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("inventory.read");
  const scope = scopedActivityIds(u);
  const it = await db.inventoryItem.findUnique({
    where: { id: (await params).id },
    include: { activity: true, movements: { orderBy: { createdAt: "desc" }, take: 50 }, loans: { orderBy: [{ returnedAt: "asc" }, { createdAt: "desc" }], take: 30 } },
  });
  if (!it || (scope && !scope.includes(it.activityId))) notFound();
  const manage = hasPerm(u, "inventory.manage");
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  const users = await db.user.findMany({ where: { id: { in: it.movements.map((m) => m.userId).filter(Boolean) as string[] } }, select: { id: true, name: true } });
  const open = it.loans.filter((l) => !l.returnedAt);
  const today = arDay(new Date());

  return (
    <div className="space-y-5">
      <Link href={`/admin/inventario?area=${it.activity.slug}`} className="link text-sm">← Inventario {it.activity.name}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1">{it.name}</h1>
        <span className="badge text-base">{it.quantity} {it.unit} en depósito</span>
        {open.length > 0 && <span className="badge badge-accent">{open.reduce((a, l) => a + l.quantity, 0)} prestados</span>}
      </div>
      <ItemForm it={it} activities={activities} readOnly={!manage} />

      {manage && (
        <div className="grid lg:grid-cols-2 gap-4">
          <ActionForm action={moveStock.bind(null, it.id)} submit="Registrar" resetOnOk className="card grid grid-cols-2 gap-2">
            <h2 className="h2 col-span-2">Movimiento de stock</h2>
            <select className="input" name="type"><option value="ALTA">Alta (compra/donación)</option><option value="BAJA">Baja (rotura/pérdida)</option><option value="AJUSTE">Ajuste por conteo</option></select>
            <input className="input" type="number" name="quantity" min={0} placeholder="Cantidad (o total contado)" required />
            <input className="input col-span-2" name="reason" placeholder="Motivo (obligatorio en bajas)" maxLength={1500} />
          </ActionForm>
          {it.loanable && (
            <ActionForm action={lendItem.bind(null, it.id)} submit="Prestar" resetOnOk className="card grid grid-cols-2 gap-2">
              <h2 className="h2 col-span-2">Préstamo</h2>
              <input className="input" type="number" name="quantity" min={1} defaultValue={1} required />
              <input className="input" type="number" name="memberNumber" placeholder="Nº de socio" />
              <input className="input" name="borrowerName" placeholder="…o nombre (profesor, tercero)" maxLength={200} />
              <label className="text-xs text-muted">Devolver antes de<input className="input" type="date" name="dueDate" /></label>
              <input className="input col-span-2" name="notes" placeholder="Notas" maxLength={1500} />
            </ActionForm>
          )}
        </div>
      )}

      {it.loans.length > 0 && (
        <div className="card p-0 overflow-x-auto">
          <h2 className="h2 p-4 pb-0">Préstamos</h2>
          <table className="table">
            <thead><tr><th>Quién</th><th>Cant.</th><th>Desde</th><th>Vence</th><th>Devuelto</th><th></th></tr></thead>
            <tbody>
              {it.loans.map((l) => {
                const overdue = !l.returnedAt && l.dueDate && l.dueDate < today;
                return (
                  <tr key={l.id} className={l.returnedAt ? "opacity-50" : ""}>
                    <td>{l.borrowerName}</td><td>{l.quantity}</td><td>{displayDay(l.createdAt)}</td>
                    <td className={overdue ? "text-danger font-semibold" : ""}>{l.dueDate ? displayDay(l.dueDate) : "—"}{overdue && " · vencido"}</td>
                    <td>{l.returnedAt ? displayDay(l.returnedAt) : "—"}</td>
                    <td>{manage && !l.returnedAt && <ActionForm action={returnLoan.bind(null, l.id)} submit="Devolver" submitClass="btn btn-ghost btn-sm" />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="card p-0 overflow-x-auto">
        <h2 className="h2 p-4 pb-0">Historial de movimientos</h2>
        <table className="table text-sm">
          <thead><tr><th>Fecha</th><th>Tipo</th><th>Cantidad</th><th>Motivo</th><th>Usuario</th></tr></thead>
          <tbody>
            {it.movements.map((m) => (
              <tr key={m.id}>
                <td>{m.createdAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" })}</td>
                <td>{MOV[m.type]}</td>
                <td className={m.delta > 0 ? "text-ok" : "text-danger"}>{m.delta > 0 ? "+" : ""}{m.delta}</td>
                <td>{m.reason}</td>
                <td>{users.find((x) => x.id === m.userId)?.name ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Files entity="InventoryItem" entityId={it.id} canWrite={manage && hasPerm(u, "files.upload")} categories={["Factura", "Foto", "Manual", "Garantía", "Otro"]} />
    </div>
  );
}
