import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ accion?: string }> }) {
  await requirePermission("audit.read");
  const { accion } = await searchParams;
  const logs = await db.auditLog.findMany({
    where: accion ? { action: { startsWith: accion } } : {},
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return (
    <div className="space-y-4">
      <h1 className="h1">Auditoría</h1>
      <form className="flex gap-2"><input className="input w-64" name="accion" placeholder="Filtrar acción (ej. auth., user.)" defaultValue={accion} /><button className="btn btn-ghost">Filtrar</button></form>
      <div className="card p-0 overflow-x-auto">
        <table className="table text-xs">
          <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>IP</th><th>Detalle</th></tr></thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">{l.createdAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}</td>
                <td>{l.user?.name ?? "—"}</td>
                <td><span className="badge">{l.action}</span></td>
                <td>{l.entity} {l.entityId?.slice(-6)}</td>
                <td>{l.ip}</td>
                <td className="font-mono max-w-xs truncate">{l.data ? JSON.stringify(l.data) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
