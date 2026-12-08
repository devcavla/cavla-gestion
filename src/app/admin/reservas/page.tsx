import Link from "next/link";
import type { BookingStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { facilityScopeWhere } from "@/lib/scope";
import { expireHolds, occupancy } from "@/lib/booking/engine";
import { addDays, displayDay, money, parseDay } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";
import { StatusBadge, STATUS_LABEL } from "@/components/booking/status-badge";
import { ReservasTabs } from "./tabs";

export default async function ReservasInbox({ searchParams }: { searchParams: Promise<{ inst?: string; estado?: string; desde?: string; q?: string }> }) {
  const u = await requirePermission("bookings.read");
  await expireHolds();
  const sp = await searchParams;
  const facilities = await db.facility.findMany({ where: { ...facilityScopeWhere(u), active: true }, orderBy: { name: "asc" } });
  const fIds = facilities.map((f) => f.id);
  const current = facilities.find((f) => f.slug === sp.inst);
  const today = arDay(new Date());
  const from = sp.desde ? parseDay(sp.desde) : today;

  const base: Prisma.BookingWhereInput = { facilityId: current ? current.id : { in: fIds } };
  const where: Prisma.BookingWhereInput = {
    ...base,
    checkIn: { gte: from },
    ...(sp.estado ? { status: sp.estado as BookingStatus } : { status: { notIn: ["EXPIRED"] } }),
    ...(sp.q ? { OR: [{ code: { contains: sp.q.toUpperCase() } }, { contactName: { contains: sp.q, mode: "insensitive" } }, { guests: { some: { dni: { contains: sp.q } } } }] } : {}),
  };
  const soon = addDays(today, 3);
  const [rows, receipts, review, codes, trekking, rampReq] = await Promise.all([
    db.booking.findMany({ where, include: { facility: true, unit: true, _count: { select: { guests: true } } }, orderBy: [{ checkIn: "asc" }, { unit: { number: "asc" } }], take: 200 }),
    db.payment.findMany({ where: { status: "PENDING", receiptFileId: { not: null }, booking: base }, include: { booking: true } }),
    db.booking.findMany({ where: { ...base, needsReview: true, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"] } } }),
    db.booking.findMany({ where: { ...base, status: "CONFIRMED", trekkingOk: true, codeReleasedAt: null, checkIn: { gte: today, lte: soon }, facility: { kind: "LODGING" } } }),
    db.booking.findMany({ where: { ...base, status: "CONFIRMED", trekkingOk: false, checkIn: { gte: today, lte: soon }, facility: { kind: "LODGING" } } }),
    db.booking.findMany({ where: { ...base, status: "REQUESTED" }, orderBy: { createdAt: "asc" } }),
  ]);
  const lodgings = facilities.filter((f) => f.kind === "LODGING" && (!current || f.id === current.id));
  const occs = await Promise.all(lodgings.map(async (l) => ({ l, occ: await occupancy(l.id, today, addDays(today, 21)) })));

  const todo = [
    { title: "Rampa: solicitudes a confirmar", items: rampReq.map((b) => ({ id: b.id, text: `${b.code} · ${displayDay(b.checkIn)}${b.startTime ? ` ${b.startTime}` : ""} · ${b.contactName}` })), cls: "border-accent" },
    { title: "Comprobantes a validar", items: receipts.map((p) => ({ id: p.bookingId, text: `${p.booking.code} · ${p.booking.contactName} · ${money(p.amount)}` })), cls: "border-accent" },
    { title: "Socios a verificar / reintegros", items: review.map((b) => ({ id: b.id, text: `${b.code} · ${b.contactName}${b.status === "CANCELLED" ? " · reintegro" : ""}` })), cls: "border-accent" },
    { title: "Trekking PNNH pendiente (próx. 3 días)", items: trekking.map((b) => ({ id: b.id, text: `${b.code} · ${displayDay(b.checkIn)} · ${b.contactName}` })), cls: "border-danger" },
    { title: "Liberar código del candado", items: codes.map((b) => ({ id: b.id, text: `${b.code} · ${displayDay(b.checkIn)} · ${b.contactName}` })), cls: "border-ok" },
  ];

  return (
    <div className="space-y-5">
      <h1 className="h1">Reservas</h1>
      <ReservasTabs u={u} active="/admin/reservas" />

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {todo.map((t) => (
          <div key={t.title} className={`card p-4 border-l-4 ${t.items.length ? t.cls : "border-l-border"}`}>
            <div className="text-sm font-medium">{t.title} <span className="badge ml-1">{t.items.length}</span></div>
            <ul className="mt-2 space-y-1 text-xs">
              {t.items.slice(0, 5).map((i, k) => <li key={k}><Link className="link" href={`/admin/reservas/${i.id}`}>{i.text}</Link></li>)}
              {t.items.length === 0 && <li className="text-muted">Nada pendiente</li>}
            </ul>
          </div>
        ))}
      </div>

      {occs.map(({ l: lodging, occ }) => (
        <div key={lodging.id} className="card">
          <h2 className="h2 mb-3">Ocupación {lodging.name} · próximas 3 semanas</h2>
          <div className="flex gap-1 overflow-x-auto pb-1">
            {[...occ.entries()].map(([day, used]) => {
              const pct = Math.min(100, (used / lodging.capacity) * 100);
              return (
                <Link key={day} href={`?inst=${lodging.slug}&desde=${day}`} className="flex flex-col items-center min-w-9 text-[10px] text-muted" title={`${day}: ${used}/${lodging.capacity}`}>
                  <div className="h-16 w-6 bg-brand-50 rounded flex items-end overflow-hidden"><div className={`w-full ${pct >= 100 ? "bg-danger" : pct > 60 ? "bg-accent" : "bg-brand"}`} style={{ height: `${pct}%` }} /></div>
                  <span>{day.slice(8)}/{day.slice(5, 7)}</span><span className="font-medium text-text">{used}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}

      <form className="card flex flex-wrap gap-3 items-end">
        <select className="input w-44" name="inst" defaultValue={sp.inst ?? ""}><option value="">Todas</option>{facilities.map((f) => <option key={f.id} value={f.slug}>{f.name}</option>)}</select>
        <select className="input w-48" name="estado" defaultValue={sp.estado ?? ""}><option value="">Activas y pasadas</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <label className="text-xs text-muted">Desde<input className="input w-40" type="date" name="desde" defaultValue={sp.desde ?? today.toISOString().slice(0, 10)} /></label>
        <input className="input w-52" name="q" placeholder="Código, titular o DNI" defaultValue={sp.q} maxLength={200} />
        <button className="btn btn-ghost">Filtrar</button>
      </form>

      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Fecha</th><th>Código</th><th>Instalación</th><th>Titular</th><th>Pers.</th><th>Total</th><th>Pagado</th><th>Estado</th></tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap">{displayDay(b.checkIn)}{b.startTime ? ` ${b.startTime}` : ""}</td>
                <td><Link className="link font-mono" href={`/admin/reservas/${b.id}`}>{b.code}</Link></td>
                <td>{b.facility.name}{b.unit ? ` · P${b.unit.number}` : ""}</td>
                <td>{b.contactName}{b.needsReview && <span className="badge badge-accent ml-1">revisar</span>}</td>
                <td>{b._count.guests || b.adultsMember + b.adultsNonMember}</td>
                <td>{money(b.total)}</td>
                <td>{money(b.paid)}</td>
                <td><StatusBadge status={b.status} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={8} className="text-muted">Sin reservas para ese filtro.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
