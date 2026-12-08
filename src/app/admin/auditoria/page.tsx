import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { parseDay, addDays } from "@/lib/dates";
import { describeAction, describeData, entityLink, cleanIp, CATEGORY_LABEL, CATEGORY_PREFIXES, type AuditCategory } from "@/lib/audit-labels";

const PAGE = 60;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ cat?: string; usuario?: string; desde?: string; hasta?: string; q?: string; page?: string }> }) {
  await requirePermission("audit.read");
  const sp = await searchParams;
  const p = Math.max(1, Number(sp.page) || 1);
  const cat = (Object.keys(CATEGORY_LABEL) as AuditCategory[]).find((c) => c === sp.cat);

  const range: Prisma.DateTimeFilter = {};
  try { if (sp.desde) range.gte = parseDay(sp.desde); } catch { /* ignora fecha inválida */ }
  try { if (sp.hasta) range.lt = addDays(parseDay(sp.hasta), 1); } catch { /* ignora fecha inválida */ }

  const where: Prisma.AuditLogWhereInput = {
    ...(cat ? { OR: CATEGORY_PREFIXES[cat].map((prefix) => ({ action: { startsWith: prefix } })) } : {}),
    ...(sp.usuario ? { userId: sp.usuario } : {}),
    ...(Object.keys(range).length ? { createdAt: range } : {}),
    ...(sp.q ? { AND: [{ OR: [{ action: { contains: sp.q, mode: "insensitive" } }, { entityId: sp.q }] }] } : {}),
  };

  const [logs, total, users] = await Promise.all([
    db.auditLog.findMany({ where, include: { user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, skip: (p - 1) * PAGE, take: PAGE }),
    db.auditLog.count({ where }),
    db.user.findMany({ where: { auditLogs: { some: {} } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const qs = (over: Record<string, string | number | undefined>) => ({ query: { ...sp, ...over } });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="h1">Auditoría</h1>
        <p className="text-sm text-muted mt-1">Quién hizo qué y cuándo. Sirve para resolver dudas sobre cobros, cancelaciones y cambios de permisos, y queda como respaldo ante un reclamo.</p>
      </div>

      <form className="card flex flex-wrap gap-3 items-end">
        <label className="text-xs text-muted">Tipo
          <select className="input w-56" name="cat" defaultValue={cat ?? ""}>
            <option value="">Todos</option>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">Usuario
          <select className="input w-48" name="usuario" defaultValue={sp.usuario ?? ""}>
            <option value="">Todos</option>
            {users.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted">Desde<input className="input w-40" type="date" name="desde" defaultValue={sp.desde} /></label>
        <label className="text-xs text-muted">Hasta<input className="input w-40" type="date" name="hasta" defaultValue={sp.hasta} /></label>
        <label className="text-xs text-muted">Buscar<input className="input w-48" name="q" placeholder="Código o ID" defaultValue={sp.q} maxLength={200} /></label>
        <button className="btn btn-ghost">Filtrar</button>
        <Link href="/admin/auditoria" className="btn btn-ghost">Limpiar</Link>
        <span className="ml-auto text-sm text-muted">{total.toLocaleString("es-AR")} {total === 1 ? "registro" : "registros"}</span>
      </form>

      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Qué pasó</th><th>Dónde</th><th>Detalle</th></tr></thead>
          <tbody>
            {logs.map((l) => {
              const d = describeAction(l.action);
              const link = entityLink(l.entity, l.entityId);
              const detail = describeData(l.data);
              return (
                <tr key={l.id}>
                  <td className="whitespace-nowrap text-xs">
                    {l.createdAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "medium" })}
                    <div className="text-muted">{cleanIp(l.ip)}</div>
                  </td>
                  <td className="whitespace-nowrap">{l.user?.name ?? <span className="text-muted">Sistema / público</span>}</td>
                  <td>
                    <span className={d.warn ? "font-medium text-accent" : ""}>{d.label}</span>
                    <div className="text-[11px] text-muted">{CATEGORY_LABEL[d.cat]}</div>
                  </td>
                  <td className="text-xs">{link ? <Link className="link" href={link.href}>{link.label} →</Link> : <span className="text-muted">—</span>}</td>
                  <td className="text-xs">{detail || <span className="text-muted">—</span>}</td>
                </tr>
              );
            })}
            {logs.length === 0 && <tr><td colSpan={5} className="text-muted">No hay registros con esos filtros.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2">
        {p > 1 && <Link className="btn btn-ghost btn-sm" href={qs({ page: p - 1 })}>← Anterior</Link>}
        <span className="text-xs text-muted">Página {p} de {Math.max(1, Math.ceil(total / PAGE))}</span>
        {p * PAGE < total && <Link className="btn btn-ghost btn-sm" href={qs({ page: p + 1 })}>Siguiente →</Link>}
      </div>
    </div>
  );
}
