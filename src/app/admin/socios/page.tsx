import Link from "next/link";
import type { MemberStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission, hasPerm } from "@/lib/session";
import { STATUS_BADGE } from "./member-form";

export default async function Members({ searchParams }: { searchParams: Promise<{ q?: string; estado?: string; page?: string }> }) {
  const u = await requirePermission("members.read");
  const { q, estado, page } = await searchParams;
  const p = Math.max(1, Number(page) || 1);
  const n = Number(q);
  const where: Prisma.MemberWhereInput = {
    ...(estado ? { status: estado as MemberStatus } : {}),
    ...(q
      ? { OR: [
          { firstName: { contains: q, mode: "insensitive" } },
          { lastName: { contains: q, mode: "insensitive" } },
          { dni: { contains: q } },
          ...(Number.isInteger(n) && n > 0 && n < 2 ** 31 ? [{ number: n }] : []),
        ] }
      : {}),
  };
  const [rows, total] = await Promise.all([
    db.member.findMany({ where, orderBy: { lastName: "asc" }, skip: (p - 1) * 50, take: 50, include: { holder: true } }),
    db.member.count({ where }),
  ]);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">Socios <span className="text-muted text-base">({total})</span></h1>
        {hasPerm(u, "members.manage") && (
          <div className="flex gap-2">
            <Link href="/admin/socios/masivo" className="btn btn-ghost">Alta masiva</Link>
            <Link href="/admin/socios/nuevo" className="btn">Nuevo socio</Link>
          </div>
        )}
      </div>
      <form className="card flex flex-wrap gap-3">
        <input className="input w-64" name="q" placeholder="Nombre, DNI o nº de socio" defaultValue={q} maxLength={200} />
        <select className="input w-44" name="estado" defaultValue={estado ?? ""}>
          <option value="">Todos los estados</option>
          {Object.keys(STATUS_BADGE).map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn btn-ghost">Buscar</button>
      </form>
      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Nº</th><th>Nombre</th><th>DNI</th><th>Categoría</th><th>Estado</th><th>Titular</th></tr></thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td>{m.number}</td>
                <td><Link className="link" href={`/admin/socios/${m.id}`}>{m.lastName}, {m.firstName}</Link></td>
                <td>{m.dni}</td>
                <td>{m.category}</td>
                <td><span className={`badge ${STATUS_BADGE[m.status]}`}>{m.status}</span></td>
                <td className="text-xs">{m.holder ? `${m.holder.lastName} (#${m.holder.number})` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-2">
        {p > 1 && <Link className="btn btn-ghost btn-sm" href={{ query: { q, estado, page: p - 1 } }}>← Anterior</Link>}
        {p * 50 < total && <Link className="btn btn-ghost btn-sm" href={{ query: { q, estado, page: p + 1 } }}>Siguiente →</Link>}
      </div>
    </div>
  );
}
