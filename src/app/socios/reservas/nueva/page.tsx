import Link from "next/link";
import { requireMember } from "@/lib/member-session";
import { lodgingFormData } from "@/lib/booking/page-data";
import { LodgingForm } from "@/components/booking/lodging-form";
import { createLodgingBooking } from "@/server/bookings";

export default async function MemberNewBooking() {
  const { u, m } = await requireMember();
  if (m.status !== "ACTIVO") return <p className="card">Tu ficha figura como <b>{m.status}</b>: para reservar con tarifa de socio regularizá tu situación en secretaría.</p>;
  const data = await lodgingFormData("dormilon");
  if (!data) return null;
  const familyAll = [...(m.holder ? [m.holder, ...m.holder.family] : m.family)].filter((f) => f.id !== m.id && f.status === "ACTIVO");
  const asGuest = (x: { firstName: string; lastName: string; dni: string }) => ({ fullName: `${x.firstName} ${x.lastName}`, dni: x.dni, isMinor: false, affiliation: "CAVLA" as const });
  return (
    <div className="space-y-5">
      <Link href="/socios/reservas" className="link text-sm">← Mis reservas</Link>
      <h1 className="h1">Reservar {data.facility.name}</h1>
      <LodgingForm
        action={createLodgingBooking.bind(null, "dormilon")} days={data.days} rates={data.rates} minorAge={data.settings.minorAge}
        rulesText={data.facility.rulesText ?? ""} initialGuests={[asGuest(m)]} familyOptions={familyAll.map(asGuest)}
        contact={{ name: `${m.firstName} ${m.lastName}`, email: m.email ?? u.email, phone: m.phone ?? "" }}
      />
    </div>
  );
}
