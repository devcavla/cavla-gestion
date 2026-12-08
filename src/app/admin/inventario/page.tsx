import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { money } from "@/lib/dates";

export default async function Inventory({ searchParams }: { searchParams: Promise<{ area?: string; q?: string; bajo?: string }> }) {
  const u = await requirePermission("inventory.read");
  const { area, q, bajo } = await searchParams;
  const scope = scopedActivityIds(u);
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" } });
  const current = activities.find((a) => a.slug === area);
  const where: Prisma.InventoryItemWhereInput = {
    active: true,
    activityId: current ? current.id : { in: activities.map((a) => a.id) },
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }, { serialNumber: { contains: q } }] } : {}),
  };
  const items = await db.inventoryItem.findMany({
    where, include: { activity: true, loans: { where: { returnedAt: null }, select: { quantity: true, dueDate: true } } },
    orderBy: [{ activity: { name: "asc" } }, { category: "asc" }, { name: "asc" }],
  });
  const rows = items.filter((i) => !bajo || (i.minQuantity != null && i.quantity <= i.minQuantity));
  const lent = (i: (typeof items)[number]) => i.loans.reduce((a, l) => a + l.quantity, 0);
  const totalValue = rows.reduce((a, i) => a + Number(i.unitValue ?? 0) * (i.quantity + lent(i)), 0);
  const low = items.filter((i) => i.minQuantity != null && i.quantity <= i.minQuantity).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="h1">Inventario</h1>
        {hasPerm(u, "inventory.manage") && <Link href={`/admin/inventario/nuevo${current ? `?area=${current.slug}` : ""}`} className="btn">Nuevo ítem</Link>}
      </div>
      <div className="flex gap-2 flex-wrap">
        <Link href="/admin/inventario" className={`badge ${!current ? "badge-accent" : ""}`}>Todas</Link>
        {activities.map((a) => <Link key={a.id} href={`?area=${a.slug}`} className={`badge ${current?.id === a.id ? "badge-accent" : ""}`}>{a.name}</Link>)}
      </div>
      <form className="card flex flex-wrap gap-3 items-center">
        {current && <input type="hidden" name="area" value={current.slug} />}
        <input className="input w-64" name="q" placeholder="Nombre, código o serie" defaultValue={q} maxLength={200} />
        <label className="text-sm flex items-center gap-1"><input type="checkbox" name="bajo" value="1" defaultChecked={!!bajo} /> Sólo stock bajo {low > 0 && <span className="badge badge-danger">{low}</span>}</label>
        <button className="btn btn-ghost">Filtrar</button>
        <span className="ml-auto text-sm text-muted">{rows.length} ítems · valor estimado {money(totalValue)}</span>
      </form>
      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Ítem</th><th>Área</th><th>Categoría</th><th>Código</th><th>En depósito</th><th>Prestados</th><th>Ubicación</th><th>Estado</th></tr></thead>
          <tbody>
            {rows.map((i) => {
              const isLow = i.minQuantity != null && i.quantity <= i.minQuantity;
              return (
                <tr key={i.id}>
                  <td><Link className="link" href={`/admin/inventario/${i.id}`}>{i.name}</Link></td>
                  <td><span className="badge" style={{ background: `${i.activity.color}1a`, color: i.activity.color }}>{i.activity.name}</span></td>
                  <td>{i.category}</td>
                  <td className="font-mono text-xs">{i.code ?? "—"}</td>
                  <td className={isLow ? "text-danger font-semibold" : ""}>{i.quantity} {i.unit}{isLow && " ⚠"}</td>
                  <td>{lent(i) || "—"}</td>
                  <td>{i.location ?? "—"}</td>
                  <td><span className={`badge ${i.condition === "A_REPARAR" ? "badge-accent" : i.condition === "BAJA" ? "badge-danger" : ""}`}>{i.condition}</span></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={8} className="text-muted">Sin ítems.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
