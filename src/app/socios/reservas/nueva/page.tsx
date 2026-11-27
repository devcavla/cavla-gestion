import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/member-session";
import { lodgingFormData } from "@/lib/booking/page-data";
import { LodgingForm } from "@/components/booking/lodging-form";
import { LodgingPicker } from "@/components/booking/lodging-picker";
import { createLodgingBooking } from "@/server/bookings";

export default async function MemberNewBooking({ searchParams }: { searchParams: Promise<{ r?: string }> }) {
  const { u, m } = await requireMember();
  if (m.status !== "ACTIVO") return <p className="card">Tu ficha figura como <b>{m.status}</b>: para reservar con tarifa de socio regularizá tu situación en secretaría.</p>;
  const options = await db.facility.findMany({ where: { kind: "LODGING", active: true }, orderBy: { name: "asc" }, select: { slug: true, name: true, capacity: true } });
  const r = (await searchParams).r;
  const slug = options.find((o) => o.slug === r)?.slug ?? options[0]?.slug;
  const data = slug ? await lodgingFormData(slug) : null;
  if (!data) return <p className="card">No hay refugios disponibles.</p>;
  const familyAll = [...(m.holder ? [m.holder, ...m.holder.family] : m.family)].filter((f) => f.id !== m.id && f.status === "ACTIVO");
  const asGuest = (x: { firstName: string; lastName: string; dni: string }) => ({ fullName: `${x.firstName} ${x.lastName}`, dni: x.dni, isMinor: false, affiliation: "CAVLA" as const });
  return (
    <div className="space-y-5">
      <Link href="/socios/reservas" className="link text-sm">← Mis reservas</Link>
      <h1 className="h1">Reservar {data.facility.name}</h1>
      <LodgingPicker options={options} current={slug!} basePath="/socios/reservas/nueva" />
      {data.facility.description && <p className="text-sm text-muted">{data.facility.description}</p>}
      <LodgingForm
        key={slug}
        action={createLodgingBooking.bind(null, slug!)} days={data.days} rates={data.rates} minorAge={data.settings.minorAge}
        rulesText={data.facility.rulesText ?? ""} initialGuests={[asGuest(m)]} familyOptions={familyAll.map(asGuest)}
        contact={{ name: `${m.firstName} ${m.lastName}`, email: m.email ?? u.email, phone: m.phone ?? "" }}
      />
    </div>
  );
}
